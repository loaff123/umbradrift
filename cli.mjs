import {isDeepStrictEqual} from "node:util"
import {parse} from "./parse.mjs"
import {openSync,readSync,closeSync} from "node:fs"
import {solve,csv} from "./engine.mjs"
import {demo,real} from "./cases.mjs"

function read(path,mib=2){
  if(path==="-")path=undefined
  const fd=path?openSync(path,"r"):0, chunks=[]
  try{
    let bytes=0
    for(;;){
      const chunk=Buffer.alloc(65536)
      const n=readSync(fd,chunk)
      if(!n)break
      if((bytes+=n)>mib*1024*1024)throw Error("Input exceeds "+mib+" MiB")
      chunks.push(chunk.subarray(0,n))
    }
    const text=new TextDecoder("utf-8",{fatal:true}).decode(Buffer.concat(chunks))
    return parse(text,mib===8)
  }finally{if(path)closeSync(fd)}
}

try{
  const [op,file,...extra]=process.argv.slice(2)
  if(extra.length||file!==undefined&&!["--csv","--verify"].includes(op))
    throw Error("Use [input.json | - | --example | --real | --batch | --csv FILE | --verify FILE]")
  const print=x=>console.log(JSON.stringify(x,null,2))
  if(op==="--help")console.log(`UmbraDrift · Eclipse geometry / 日食几何
Model only. Never use for eye safety or navigation.
仅供几何教学，切勿用于判断观测安全或导航。
node cli.mjs                       Moving example / 移动示例
node cli.mjs --example             Example input / 示例输入
node cli.mjs --real | node cli.mjs -   NASA path example / 中心线路径复算
node cli.mjs track.json            Calculate a track / 计算轨迹
node cli.mjs --batch < tracks.json     Array of up to 250 inputs / 批量最多 250 条
node cli.mjs --csv track.json      Export intervals / 导出时段
node cli.mjs --verify report.json  Recalculate and compare / 重算核对
low = seconds inside / 影内秒数
high = low + unresolved seconds / 上限含未判定秒数
fixed = held at first position / 固定于起点
See README.md for units and limits. 单位和限制见 README.md。`)
  else if(op==="--batch"){
    const cases=read()
    if(!Array.isArray(cases)||cases.length>250)throw Error("Expected up to 250 tracks")
    console.log(JSON.stringify(cases.map(solve)))
  }else if(op==="--verify"){
    const r=read(file,8)
    if(!isDeepStrictEqual(r,JSON.parse(JSON.stringify(solve(r.input)))))throw Error("Report differs from replay")
    console.log("Verified")
  }else if(op==="--csv")process.stdout.write(csv(solve(read(file))))
  else if(op==="--example")print(demo)
  else if(op==="--real")print(real)
  else print(solve(op?read(op):demo))
}catch(e){console.error(e.message);process.exitCode=1}
