import {chromium} from "playwright"
import {createServer} from "node:http"
import {mkdirSync,readFileSync} from "node:fs"
import {resolve} from "node:path"
import {createRequire} from "node:module"
import {execFileSync} from "node:child_process"
import assert from "node:assert/strict"
import {demo,real,ring,miss,graze} from "../cases.mjs"

const dir=resolve(process.env.CAPTURE||"dist/shots")
mkdirSync(dir,{recursive:true})
const root=resolve(process.env.STATIC_ROOT||".")
const files=["index.html","style.css","app.mjs","engine.mjs","cases.mjs","parse.mjs","elements.json","LICENSE"]
const disk=f=>readFileSync(resolve(root,f))
const prefix="/umbradrift/"
let url=process.argv[2], server
if(!url){
  server=createServer((req,res)=>{
    const f=req.url.slice(prefix.length)||"index.html"
    if(!req.url.startsWith(prefix)||!files.includes(f))return res.writeHead(404).end()
    const mime=f.endsWith(".json")?"application/json":f.endsWith(".mjs")?"text/javascript":f==="LICENSE"?"text/plain":f.endsWith(".css")?"text/css":"text/html"
    res.writeHead(200,{"Content-Type":mime+";charset=utf-8"}).end(disk(f))
  })
  await new Promise(done=>server.listen(0,"127.0.0.1",done))
  url="http://127.0.0.1:"+server.address().port+prefix
}
assert.equal(new URL(url).pathname,prefix)
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||"/usr/bin/chromium"})
console.log("Chromium", browser.version(),process.argv[2]||prefix)
try{
 await Promise.all([1280,390,320].map(async width=>{
  const page=await browser.newPage({viewport:{width,height:width>500?950:844},isMobile:width<500,hasTouch:width<500})
  const errors=[],seen=new Set(), checks=[]
  page.setDefaultTimeout(45000)
  page.on("pageerror",e=>errors.push(e.message))
  page.on("console",m=>{if(["error","warning"].includes(m.type()))errors.push(m.text())})
  page.on("requestfailed",r=>errors.push(r.url()))
  page.on("response",r=>{
    const name=r.url().slice(url.length)||"index.html"
    if(!r.ok()||!r.url().startsWith(url)||!files.includes(name))errors.push(r.url())
    else{
      seen.add(name)
      checks.push(r.body().then(b=>b.equals(disk(name))||name).catch(e=>e.message))
    }
  })
  const get=id=>page.locator("#"+id)
  const shot=async label=>page.screenshot({path:resolve(dir,width+"-"+label+".png"),fullPage:true})
  let scans=0,replays=0
  async function audit(){
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    assert(await page.evaluate(()=>[...document.querySelectorAll(".head span")].every((el,i)=>{
      const a=el.getBoundingClientRect(),b=document.querySelector(".waypoint").children[i].getBoundingClientRect()
      return Math.abs(a.left-b.left)<1
    })))
    const violations=await page.evaluate(async()=>(await axe.run()).violations.map(v=>[v.id,v.impact,v.nodes.map(n=>n.target)]))
    assert.deepEqual(violations,[])
    scans++
  }
  async function save(id){
    const [dl]=await Promise.all([page.waitForEvent("download"),get(id).click()])
    return dl
  }
  async function download(label,expected){
    const file=resolve(dir,width+"-"+label+".json")
    await (await save("json")).saveAs(file)
    const data=JSON.parse(readFileSync(file))
    assert.deepEqual(data.input,expected)
    assert.equal(execFileSync(process.execPath,["cli.mjs","--verify",file],{encoding:"utf8"}).trim(),"Verified")
    replays++
    return data
  }
  async function table(input){
    const dl=await save("csv")
    assert.equal(readFileSync(await dl.path(),"utf8"),execFileSync(process.execPath,["cli.mjs","--csv"],{input:JSON.stringify(input),encoding:"utf8"}))
  }
  const status=async expected=>assert.equal(await get("status").getAttribute("data-status"),expected)
  const upload=async obj=>get("import").setInputFiles({name:"test.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(obj))})
  await page.goto(url,{waitUntil:"networkidle"})
  assert.equal(await page.locator("html").getAttribute("lang"),"en")
  await page.addScriptTag({path:createRequire(import.meta.url).resolve("axe-core/axe.min.js")})
  await status("ok")
  assert.match(await get("moving").innerText(),/273\.944/)
  assert.match(await get("fixed").innerText(),/230\.258/)
  await shot("demo");await audit()
  await download("demo",demo);await table(demo)
  await get("slider").press("Home")
  assert.match(await get("clock").innerText(),/03:52:00/)
  await get("centre").press("Enter")
  assert.match(await get("clock").innerText(),/04:01:/)
  await get("details").locator("summary").press("Enter")
  assert(await get("spans").isVisible())
  await get("details").locator("summary").press("Enter")
  await get("height").fill("7000")
  await get("shift").fill("-35")
  await download("shifted",{...demo,height:7000,shift:-35})
  await get("reset").click()
  await get("add").click()
  assert.equal(await page.locator(".waypoint").count(),5)
  await page.locator(".remove").nth(1).click()
  await download("restored",demo)
  await get("example").selectOption("real")
  assert.match(await get("moving").innerText(),/221\.90/)
  assert.equal(await get("moving").innerText(),await get("fixed").innerText())
  await shot("real");await audit()
  const imported=await download("real",real)
  await get("example").selectOption("ring")
  await shot("ring");await audit()
  await download("ring",ring);await table(ring)
  await get("example").selectOption("miss")
  assert.equal(await get("moving").innerText(),"0 s")
  assert(await get("centre").isDisabled())
  await download("miss",miss);await audit()
  await get("example").selectOption("graze")
  assert.match(await get("moving").innerText(),/0\.13/)
  await shot("graze");await audit()
  await download("graze",graze)
  await get("example").selectOption("demo")
  await get("lang").click()
  assert.equal(await page.locator("html").getAttribute("lang"),"zh-CN")
  await page.evaluate(()=>scrollTo(0,0))
  await shot("zh");await audit()
  await get("method").press("Enter")
  assert(await get("guide").isVisible())
  await page.keyboard.press("Escape")
  await page.locator(".lat").first().fill("1.0000000000000001")
  await status("invalid");assert(await get("json").isDisabled())
  await get("reset").click()
  await page.locator(".time").first().fill("23:59:59")
  await status("invalid")
  await get("reset").click()
  await upload({track:[1,2]})
  await get("notice").waitFor({state:"visible"})
  await status("ok")
  imported.moving.low=1
  await upload(imported)
  await page.waitForFunction(()=>document.querySelector("#moving").innerText.includes("221.90"))
  await download("recomputed",real);await audit()
  await page.reload({waitUntil:"networkidle"})
  await status("ok")
  assert.equal(await get("example").inputValue(),"demo")
  const license=await page.locator('a[download="LICENSE.txt"]').evaluate(async a=>{
    const response=await fetch(a.href)
    return response.ok ? Array.from(new Uint8Array(await response.arrayBuffer())) : []
  })
  assert(Buffer.from(license).equals(disk("LICENSE")))
  assert.deepEqual(seen,new Set(files))
  assert.deepEqual((await Promise.all(checks)).filter(x=>x!==true),[])
  assert.deepEqual(errors,[])
  console.log({width,scans,replays,files:files.length,errors})
  await page.close()
 }))
} finally {await browser.close();server?.close()}
