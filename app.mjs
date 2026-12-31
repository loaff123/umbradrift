import {solve,sample,csv,parse} from "./engine.mjs"
import {demo,real,ring,miss,graze} from "./cases.mjs"

const examples={demo,real,ring,miss,graze}
const $=id=>document.getElementById(id)
const put=(id,s)=>$(id).textContent=s
const t=(en,cn)=>zh?cn:en
const label=(el,text)=>el.setAttribute('aria-label',text)
const copy=Array.from(document.querySelectorAll('[data-cn]'),el=>[el,el.textContent])
const pad=x=>String(x).padStart(2,'0')
const time=s=>[Math.floor(s/3600),Math.floor(s/60)%60,Math.floor(s)%60].map(pad).join(':')
const precise=(s,digits=3)=>time(s)+'.'+String(Math.floor((s%1)*10**digits)).padStart(digits,'0')
const seconds=x=>/^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(x)?x.split(':').reduce((s,v)=>s*60+Number(v),0):NaN
const number=(x,coordinate=false)=>(coordinate?/^-?\d+(?:\.\d{1,6})?$/:/^-?\d+$/).test(x)?Number(x):NaN
const base=year=>year==='2028'?0:54000
const spanName=s=>({in:t('Inside','食内'),out:t('Outside','食外'),uncertain:t('Unresolved','未判定')})[s]
function duration({low,high}){
  if(low===high)return low+' s'
  const a=Math.floor(low*1000)/1000,b=Math.ceil(high*1000)/1000
  return a.toFixed(3)+' – '+b.toFixed(3)+' s'
}
let zh=false,preset='demo',year,report,from,to,fixed,paths,scale

function translate(){
  document.documentElement.lang=t('en','zh-CN')
  document.title='UmbraDrift · '+t('Eclipse tracks','日食与观测轨迹')
  for(const [el,en] of copy)el.textContent=t(en,el.dataset.cn)
  $('lang').lang=t('zh-CN','en')
  put('lang',t('简中','English'))
  label($('example'),t('Scenario','示例'))
  label($('slider'),t('Time UT','世界时'))
  labels()
}
function labels(){
  document.querySelectorAll('.waypoint').forEach((row,i)=>{
    const names=[t('UT time','世界时'),t('Latitude','纬度'),t('Longitude','经度'),t('Remove','删除')]
    Array.from(row.children).forEach((el,k)=>label(el,names[k]+' '+(i+1)))
    row.lastElementChild.disabled=$('rows').childElementCount<=2
  })
  put('size',$('rows').childElementCount+' / 64')
}
function waypoint([s,a,b]){
  const row=document.createElement('div')
  row.className='waypoint'
  row.innerHTML='<input class="time" type="text" placeholder="HH:MM:SS"><input class="lat" type="number" min="-90" max="90" step="any"><input class="lon" type="number" min="-180" max="180" step="any"><button class="remove">×</button>'
  ;[time(s),a,b].forEach((v,i)=>row.children[i].value=v)
  row.lastElementChild.onclick=()=>{
    const focus=row.nextElementSibling??row.previousElementSibling
    row.remove();labels();edit();focus.firstChild.focus()
  }
  return row
}
function fill(data){
  $('height').value=data.height
  $('shift').value=data.shift
  $('event').value=year=data.event
  $('rows').replaceChildren(...data.track.map(waypoint))
  labels()
}
function read(){
  return {event:year,height:number($('height').value),shift:number($('shift').value),
    track:Array.from($('rows').children,row=>{
      const [s,a,b]=row.children
      return [seconds(s.value),number(a.value,true),number(b.value,true)]
    })}
}
function load(id){
  $('example').value=preset=id
  $('notice').hidden=true
  fill(examples[id])
  update()
}
function edit(){
  $('example').value='custom'
  $('notice').hidden=true
  update()
}
$('example').onchange=()=>load($('example').value)
$('reset').onclick=()=>load(preset)
$('method').onclick=()=>$('guide').showModal()
$('lang').onclick=()=>{
  zh=!zh
  $('notice').hidden=true
  translate();update(+$('slider').value)
}
$('event').onchange=()=>{
  const next=$('event').value
  for(const el of document.querySelectorAll('.time')){
    const s=seconds(el.value)
    if(Number.isFinite(s)&&base(next)!==base(year))el.value=time((s+base(next)-base(year)+86400)%86400)
  }
  year=next
  edit()
}
for(const id of ['rows','height','shift'])$(id).oninput=edit
$('add').onclick=()=>{
  const {track,shift}=report.input
  let k=1
  for(let i=2;i<track.length;i++)if(track[i][0]-track[i-1][0]>track[k][0]-track[k-1][0])k=i
  const s=Math.floor((track[k][0]+track[k-1][0])/2)
  const {lat,lon}=sample(report.input,s+shift)
  const row=waypoint([s,+lat.toFixed(6),+lon.toFixed(6)])
  $('rows').insertBefore(row,$('rows').children[k])
  labels();edit();row.firstChild.focus()
}

const errorText={
  'Invalid height':'高度须为 0 至 20,000 的整数',
  'Invalid time shift':'时间偏移须为 −1,800 到 1,800 的整数',
  'Invalid coordinates':'纬度 ±90°，经度 ±180°，最多 6 位小数',
  'Ambiguous 180 degree turn':'相邻经度不能恰好相差 180°',
  'Use increasing UT seconds in the event window after shift':'使用递增的 HH:MM:SS 时间。偏移后须在时窗内'
}
function update(at){
  report=null
  $("stress").hidden=$("example").value!=="graze"
  const data=read(),start=base(year)
  put('window',t('After shift, UT ','偏移后世界时 ')+time(start)+' – '+time(start+21300))
  try{report=solve(data)}catch(e){
    put('issue',t(e.message+'. Use HH:MM:SS and up to six decimal places for coordinates.',errorText[e.message]??'输入无效，请检查数据。'))
  }
  $('issue').hidden=Boolean(report)
  $('results').hidden=!report
  $('empty').hidden=Boolean(report)
  $('json').disabled=$('csv').disabled=!report
  $('add').disabled=!report||data.track.length===64||data.track.at(-1)[0]-data.track[0][0]===data.track.length-1
  $('status').dataset.status=report?'ok':'invalid'
  put('status',report?t('Calculated','已计算'):t('Check data','检查输入'))
  $('phase').hidden=!report
  if(!report)return
  const {moving:m,fixed:f}=report
  put('moving',duration(m));put('fixed',duration(f))
  from=m.spans[0][0];to=m.spans.at(-1)[1]
  fixed={...data,track:data.track.map(([s])=>[s,...data.track[0].slice(1)])}
  const resolution=t('Track above, fixed below. Gold marks unresolved time, drawn at least one pixel wide. Central phase only, Sun above horizon.','上为轨迹，下为固定点。金色为未判定时段，至少显示一像素。只计太阳在地平线上方时的全食或环食。')
  put('key',(m.limited||f.limited?t('Work limit reached. ','已达计算上限。 '):'')+resolution)
  const spans=$('spans')
  spans.replaceChildren()
  const lanes=[m,f].map((r,i)=>{
    const h=document.createElement('h3')
    h.textContent=(i?t('Fixed','固定点'):t('Track','移动轨迹'))+' · UT · '+r.evaluations+t(' evaluations',' 次求值')
    spans.append(h)
    const lane=document.createElement('div')
    lane.className='lane'
    for(const [a,b,state] of r.spans){
      if(state!=='out'){
        const segment=document.createElement('span')
        if(state==='uncertain')segment.className='edge'
        segment.style.left=100*(a-from)/(to-from)+'%'
        segment.style.width=100*(b-a)/(to-from)+'%'
        lane.append(segment)
      }
      const line=document.createElement('div')
      line.textContent=precise(a,6)+' – '+precise(b,6)+' · '+spanName(state)
      spans.append(line)
    }
    return lane
  })
  const cursor=document.createElement('div')
  cursor.id='cursor'
  $('timelines').replaceChildren(...lanes,cursor)
  put('start',time(from));put('end',time(to))
  const target=m.spans.find(x=>x[2]==='in')??m.spans.find(x=>x[2]==='uncertain')
  $('centre').disabled=!target
  const focus=target?(target[0]+target[1])/2:(from+to)/2
  $('centre').onclick=()=>{ $('slider').value=focus;draw() }
  Object.assign($('slider'),{min:from,max:to,value:at??focus})
  const times=data.track.flatMap(([s],i)=>{
    const k=Math.max(3,Math.ceil(128/data.track.length))
    return i===data.track.length-1?[s+data.shift]:Array.from({length:k},(_,j)=>s+data.shift+(data.track[i+1][0]-s)*j/k)
  })
  paths=[data,fixed].map(input=>times.map(x=>sample(input,x)))
  const points=paths.flat()
  scale=Math.min(212/Math.max(...points.map(p=>Math.max(Math.abs(p.dx),p.radius))),
    132/Math.max(...points.map(p=>Math.max(Math.abs(p.dy),p.radius))))
  draw()
}

const grid=Array.from({length:13},(_,i)=>'<path d="M'+(40*i)+' 0V310 M0 '+(35+i*40)+'H480"/>').join('')
function draw(){
  const at=Math.max(from,Math.min(to,+$('slider').value))
  const a=sample(report.input,at),b=sample(fixed,at)
  const state=report.moving.spans.find(s=>s[1]>at)??report.moving.spans.at(-1)
  const phase=report.kind==='total'?t('Total','全食'):t('Annular','环食')
  put('phase',phase+' · '+spanName(state[2]))
  put('clock',precise(at)+' UT')
  $('slider').setAttribute('aria-valuetext',precise(at)+' UT')
  $('cursor').style.left='calc('+100*(at-from)/(to-from)+'% - 1px)'
  put('coords',a.lat.toFixed(4)+'°, '+a.lon.toFixed(4)+'°')
  put('altitude',a.altitude.toFixed(2)+'°')
  put('radius',a.radius.toFixed(2)+' km')
  put('distance',Math.hypot(a.dx,a.dy).toFixed(2)+' km')
  const x=p=>240+p.dx*scale,y=p=>155-p.dy*scale
  const path=i=>paths[i].map(p=>x(p)+','+y(p)).join(' ')
  const r=a.radius*scale
  const unit=10**Math.floor(Math.log10(100/scale))
  $('plot').innerHTML=`
    <defs><radialGradient id="halo"><stop offset="0.64" stop-color="#ffb451" stop-opacity=".32"/><stop offset="1" stop-color="#ffad45" stop-opacity="0"/></radialGradient></defs>
    <g stroke="#385571" stroke-width=".7" opacity=".54">${grid}</g>
    <circle cx="240" cy="155" r="${r*1.45}" fill="url(#halo)"/>
    <circle cx="240" cy="155" r="${r}" fill="#060f1c" stroke="#ffc477" stroke-width="2"/>
    <path d="M240 145v20 M230 155h20" stroke="#ffc477" stroke-width="1.6"/>
    <g fill="none" stroke-linejoin="round">
    <polyline points="${path(1)}" stroke="#cbc4ff" stroke-dasharray="6 5" stroke-width="2.5"/>
    <polyline points="${path(0)}" stroke="#82ebde" stroke-width="2.6" opacity=".88"/>
    </g>
    <path transform="translate(${x(b)},${y(b)})" d="M0 -9L9 0 0 9 -9 0Z" fill="#cbc4ff" stroke="#0c1928" stroke-width="2"/>
    <circle cx="${x(a)}" cy="${y(a)}" r="6" fill="#82ebde" stroke="#07121e" stroke-width="2"/>
    <g fill="#d8e9ff" font-size="16" font-family="system-ui">
    <text x="15" y="24">↑ ${t('N','北')}</text><text x="430" y="24">${t('E','东')} →</text>
    <text x="15" y="285">${unit} km</text></g>
    <path d="M15 292V298H${15+unit*scale}V292" fill="none" stroke="#d8e9ff" stroke-width="1.6"/>`
}
$('slider').oninput=draw
function save(suffix,text){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([text],{type:suffix==='json'?'application/json':'text/csv'}))
  a.download='umbradrift.'+suffix
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
$('csv').onclick=()=>save('csv',csv(report))
$('json').onclick=()=>save('json',JSON.stringify(report,null,2)+'\n')
$('import').onchange=async e=>{
  const file=e.target.files[0]
  if(!file)return
  e.target.value=''
  try{
    if(file.size>2**21)throw Error()
    const raw=parse(new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()))
    const data=raw?.input??raw
    solve(data)
    fill(data);edit()
    put('notice',t('Imported and recalculated.','已导入并重新计算。'))
  }catch{
    put('notice',t('Choose valid UmbraDrift JSON up to 2 MiB.','请选择有效的 UmbraDrift JSON 文件，最大 2 MiB。'))
  }
  $('notice').hidden=false
}
translate();load('demo')
