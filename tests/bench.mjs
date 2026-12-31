import {solve,sample} from "../engine.mjs"
import {cpus} from "node:os"
import assert from "node:assert/strict"
const seed=404818
let state=seed
function random(){
  state=(Math.imul(1664525,state)+1013904223)>>>0
  return state/2**32
}
const round=x=>Math.round(x*1e6)/1e6
const dense=[]
for(let i=0;i<30;i++){
  const [event,s,lat,lon]=[["2028",14640,-35.188333,152.98],
    ["2024",67320,32.283333,-96.7],["2023",64080,14.121667,-85.353333]][i%3]
  // Oscillating synthetic waypoints deliberately force repeated crossings.
  const track=Array.from({length:64},(_,j)=>[s-315+j*10,
    round(lat+(j%2?1:-1)*(1.3+random())),round(lon+random()-.5)])
  const input={event,shift:0,height:i*600,track}
  const t=performance.now()
  const {moving:m,fixed:f}=solve(input)
  const ms=performance.now()-t
  assert(!m.limited&&!f.limited&&m.high-m.low<.2)
  for(const [a,b,status] of m.spans){
    if(status==="uncertain")continue
    const v=sample(input,(a+b)/2)
    assert.equal(status==="in",v.sun>0&&Math.hypot(v.dx,v.dy)<v.radius)
  }
  dense.push({i,event,ms,visits:m.spans.filter(x=>x[2]==="in").length,
    evaluations:m.evaluations,low:m.low,high:m.high})
}
const p95ms=dense.map(x=>x.ms).sort((a,b)=>a-b)[28],peakMiB=process.resourceUsage().maxRSS/1024
console.log(JSON.stringify({seed,node:process.version,cpu:cpus()[0].model,platform:process.platform,arch:process.arch,
  p95ms,peakMiB,dense},null,2))
assert(p95ms<500&&peakMiB<350)
