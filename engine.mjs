// Numerical coefficients from F. Espenak, NASA GSFC. See REPORT.md.
import events from "./elements.json" with {type:"json"}
import {parse as decode} from "./parse.mjs"
export const parse=text=>decode(text,true)
const D=Math.PI/180,R=6378.137,F=1/298.257223563,E=F*(2-F)
const poly=(a,t)=>a.reduceRight((v,k)=>v*t+k,0)
const wrap=x=>x>180?x-360:x< -180?x+360:x
const number=(x,max)=>Number.isFinite(x)&&Math.abs(x)<=max&&Math.round(x*1e6)/1e6===x
function check(ok,message){if(!ok)throw Error(message)}
function validate(input){
  check(input&&Object.getPrototypeOf(input)===Object.prototype&&
    Object.keys(input).sort().join("|")==="event|height|shift|track"&&Object.keys(input).length===4,
    "Expected event, height, shift and track")
  const {event,height,shift,track}=input
  check(typeof event==="string"&&Object.hasOwn(events,event),"Unknown eclipse")
  check(Number.isInteger(height)&&height>=0&&height<=20000,"Invalid height")
  check(Number.isInteger(shift)&&Math.abs(shift)<=1800,"Invalid time shift")
  check(Array.isArray(track)&&track.length>=2&&track.length<=64,"Use 2 to 64 waypoints")
  const start=event==="2028"?0:54000
  let last=-1,lon
  for(const row of track){
    check(Array.isArray(row)&&row.length===3,"Expected [UT seconds, latitude, longitude]")
    const [t,a,b]=row
    check(Number.isInteger(t)&&t>last&&t<86400&&t+shift>=start&&t+shift<=start+21300,
      "Use increasing UT seconds in the event window after shift")
    check(number(a,90)&&number(b,180),"Invalid coordinates")
    check(Math.abs(Math.round(b*1e6)-Math.round(lon*1e6))!==180000000,"Ambiguous 180 degree turn")
    last=t;lon=b
  }
}

// Observer displacement in the Besselian fundamental plane. Lengths in km.
// The geometric elevation uses the geodetic normal, not the radius vector.
function project(e,h,s,lat,lon){
  const t=(s+e.dt)/3600-e.t0,phi=lat*D
  const H=(poly(e.mu,t)+lon-1.00273790935*e.dt/240)*D
  const d=poly(e.d,t)*D,cd=Math.cos(d),sd=Math.sin(d)
  const a=Math.cos(phi),b=Math.sin(phi),C=Math.cos(H)
  const N=1/Math.sqrt(1-E*b*b)
  const p=(N+h)*a,q=(N*(1-E)+h)*b
  const z=p*C*cd+q*sd
  return {
    dx:R*(p*Math.sin(H)-poly(e.x,t)),
    dy:R*(q*cd-p*C*sd-poly(e.y,t)),
    radius:R*Math.abs(poly(e.l2,t)-z*e.tan),
    sun:a*C*cd+b*sd
  }
}
function leg(input,i,fixed){
  const {event,height,shift,track}=input
  const t0=track[i][0]+shift,t1=track[i+1][0]+shift
  const [,a,b]=track[fixed?0:i],[,c,d]=track[fixed?0:i+1]
  const A=(c-a)/(t1-t0),B=wrap(d-b)/(t1-t0)
  function at(s){
    const lat=a+A*(s-t0),lon=wrap(b+B*(s-t0))
    return {lat,lon,...project(events[event],height/(1000*R),s,lat,lon)}
  }
  const rate=D*(Math.abs(A)+Math.abs(B))+0.27/3600
  return {t0,t1,at,rate}
}
export function sample(input,t){
  validate(input)
  const k=input.track.findIndex((r,i)=>i>0&&t<=r[0]+input.shift)
  check(Number.isFinite(t)&&k>0&&t>=input.track[0][0]+input.shift,"Time outside track")
  const v=leg(input,k-1,false).at(t)
  return {...v,altitude:Math.asin(Math.min(1,Math.max(-1,v.sun)))/D}
}

// A chord plus a second-derivative remainder encloses each component.
// The disk test uses the minimum distance to the whole chord, so it
// also detects a short passage with both endpoints outside.
function classify(a,b,angle){
  const err=20*angle*angle/8+1e-12
  if(Math.max(a.sun,b.sun)< -err)return "out"
  const x=b.dx-a.dx,y=b.dy-a.dy
  const t=Math.min(1,Math.max(0,-(a.dx*x+a.dy*y)/(x*x+y*y||1)))
  const nearest=Math.hypot(a.dx+t*x,a.dy+t*y)
  const pad=3*R*err
  if(nearest>Math.max(a.radius,b.radius)+pad)return "out"
  const farthest=Math.max(Math.hypot(a.dx,a.dy),Math.hypot(b.dx,b.dy))
  if(farthest<Math.min(a.radius,b.radius)-pad&&Math.min(a.sun,b.sun)>err)return "in"
  return null
}
function trace(input,fixed){
  const spans=[]
  let evaluations=0,limited=false
  function add(start,end,state){
    const last=spans.at(-1)
    if(last?.[2]===state)last[1]=end
    else spans.push([start,end,state])
  }
  for(let i=0;i<input.track.length-1;i++){
    const {t0,t1,at,rate}=leg(input,i,fixed)
    function split(l,r,a,b){
      const status=classify(a,b,rate*(r-l))
      if(status)return add(l,r,status)
      if(r-l<=0.001||evaluations>=50000){
        if(r-l>0.001)limited=true
        return add(l,r,"uncertain")
      }
      const m=(l+r)/2,v=at(m)
      evaluations++
      split(l,m,a,v);split(m,r,v,b)
    }
    evaluations+=2
    split(t0,t1,at(t0),at(t1))
  }
  let low=0,high=0
  for(const [a,b,state] of spans){
    if(state==="in")low+=b-a
    if(state!=="out")high+=b-a
  }
  return {low,high,spans,evaluations,limited}
}
export function solve(input){
  validate(input)
  return {input,kind:input.event==="2023"?"annular":"total",
    moving:trace(input,false),fixed:trace(input,true)}
}
export function csv(report){
  const rows=["event,phase,observer,from_ut_s,to_ut_s,state,duration_s"]
  for(const id of ["moving","fixed"])for(const [a,b,state] of report[id].spans)
    rows.push([report.input.event,report.kind,id,a,b,state,b-a].join(","))
  return rows.join("\n")+"\n"
}
