import assert from "node:assert/strict"
import {spawnSync} from "node:child_process"
import {writeFileSync} from "node:fs"
import paths from "./paths.json" with {type:"json"}
import {solve,sample,csv,parse} from "../engine.mjs"
import {demo,real,ring,miss,graze} from "../cases.mjs"
const at=(lat,lon,start,end)=>({...real,track:[[start,lat,lon],[end,lat,lon]]})
const help=spawnSync(process.execPath,["cli.mjs","--help"],{encoding:"utf8"})
assert.equal(help.status,0)
assert.match(help.stdout,/Eclipse geometry.*日食几何/)
const nasa=paths.map(([event,time,lat,lon,duration])=>{
  const [h,m]=time.split(":").map(Number),s=h*3600+m*60
  const input={...at(lat,lon,s-600,s+600),event}
  const {fixed,moving}=solve(input)
  assert.deepEqual(fixed,moving)
  assert.equal(fixed.spans.length,5)
  const [a,b,state]=fixed.spans[2]
  assert.equal(state,"in")
  assert(sample(input,s).altitude>15)
  const middleOffset=(a+b)/2-s,difference=(fixed.low+fixed.high)/2-duration
  assert(Math.abs(middleOffset)<5&&Math.abs(difference)<3)
  return {event,time,middleOffset,difference,low:fixed.low,high:fixed.high}
})
assert(nasa.length>=15)
const dusk=at(-19,75.625,4200,6000)
const sunrise=solve(dusk).moving
assert(sunrise.low>16&&sunrise.high<17)
const first=sunrise.spans[2][0]
assert(Math.abs(sample(dusk,first).altitude)<.00001)
const night=sample(dusk,first-1)
assert(night.altitude<0&&Math.hypot(night.dx,night.dy)<night.radius)
const seam={...real,track:[[100,0,179],[200,0,-179]]}
assert.equal(Math.abs(sample(seam,150).lon),180)
assert.equal(solve(at(90,0,0,21300)).moving.high,0)
assert.equal(solve(at(-90,0,0,21300)).moving.high,0)
assert.equal(solve(miss).moving.high,0)
assert.equal(solve(ring).kind,"annular")
assert.equal(solve(demo).kind,"total")
const moving=solve(demo).moving
assert(moving.low>273&&moving.high<274)
const near=solve(graze).moving
assert(near.low>.13&&near.high<.15)
assert.equal(solve(at(-34.077627,152.98,14040,15240)).moving.high,0)
const centre=at(-35.188333,152.98,14639,14641)
assert.equal(solve(centre).moving.low,2)
const shifted=solve({...demo,shift:75})
assert.deepEqual(shifted.moving,solve({...demo,track:demo.track.map(([s,a,b])=>[s+75,a,b])}).moving)
const bad=[{event:2028},{event:"2029"},{height:-1},{height:20001},{height:2.1},{shift:-1801},
  {track:[]},{track:[[100,0,0],[99,0,0]]},{track:[[0,0,0],[10,90,180]]},
  {track:[[0,90,0],[1,0,0]],shift:-1},{track:[[0,91,0],[1,0,0]]},
  {track:[[0,0,0],[1,0,-181]]},{track:[[0,0,0],[1,0,.0000001]]},
  {track:Array.from({length:65},(_,i)=>[i,0,0])},{other:4}]
for(const v of bad)assert.throws(()=>solve({...demo,...v}))
assert.throws(()=>sample(demo,0))
for(const text of ['{"a":1,"\\u0061":3}',"1.0000000000000000001","1e900",
  '{"input":{"track":[[1,2,3.000000000000000000001]]}}'])assert.throws(()=>parse(text))
for(const input of [Buffer.from([255])," ".repeat(2**21+1)]){
  const r=spawnSync(process.execPath,["cli.mjs","-"],{input,encoding:"utf8"})
  assert.equal(r.status,1);assert.equal(r.stdout,"")
}
const broken=solve(demo)
assert.equal(csv(broken).trim().split("\n").length,11)
broken.moving.spans[2][0]+=1
writeFileSync("dist/broken.json",JSON.stringify(broken,null,2)+"\n")
const failure=spawnSync(process.execPath,["cli.mjs","--verify","dist/broken.json"],{encoding:"utf8"})
assert.equal(failure.status,1);assert.equal(failure.stderr.trim(),"Report differs from replay")
writeFileSync("dist/failure.log",failure.stderr)
console.log(JSON.stringify({nasa,maxTime:Math.max(...nasa.map(v=>Math.abs(v.middleOffset))),
  maxDuration:Math.max(...nasa.map(v=>Math.abs(v.difference))),moving,near,sunrise,
  mutation:failure.stderr.trim()},null,2))
