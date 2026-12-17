/* global AAT_TERMS, AAT_INSTALLS, AAT_FILTERS, AAT_PLACES */
import {fabricCatalog,roofForms} from '../Elsewhere/src/fabric.js'
import {findBuilding} from './architecture-study.mjs'
import {renderBuilding} from './architecture-render.mjs'

const get=id=>document.getElementById(id)
const canvas=document.querySelector('canvas'),form=document.querySelector('form')
const text=s=>s.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/[-_]/g,' ').replace(/^./,c=>c.toUpperCase())
const names={suburban:'Suburban house',stilt:'Stilt house',terrace:'Terraced house',beehive:'Beehive house',
  ger:'Ger',courtyard:'Courtyard house',industrial:'Industrial building',commercial:'Office building',retail:'Shop'}
const choices=Object.entries(AAT_FILTERS).sort((a,b)=>a[1][0].localeCompare(b[1][0]))
const stops=get('place')
for(const [i,p] of AAT_PLACES.entries()){
  const description=p.outlet==='wind'?'Wind tower':(names[p.type]||text(p.type))+' · '+text(p.roof)
  stops.add(new Option(description+' — '+p.address+', '+p.city,i))
}
function visit(){
  const {seed,p,street}=AAT_PLACES[+stops.value]
  const point=([x,y])=>'#'+new URLSearchParams({seed,x:x.toFixed(3),y:y.toFixed(3),z:19})
  get('map').href='Elsewhere.html'+point(p)
  get('game').href='Elsewhere%203D.html?capture=off'+point(street)
}
stops.onchange=visit
visit()
for(const [id,[label]] of choices)get('terms').append(new Option('',label+' · '+id))
for(const [id,name] of Object.entries(AAT_INSTALLS).sort((a,b)=>a[1].localeCompare(b[1])))
  get('fitting').add(new Option(name+' · '+id.replace(/^stair-/,''),id))
get('fitting').onchange=()=>{get('inside').href='Interiors.html?aat='+get('fitting').value}
get('fitting').value='300004031'
get('fitting').onchange()
function subject(input){
  const match=input.match(/(?:^| · )(\d{9})$/)
  if(match)return AAT_FILTERS[match[1]]
  const named=choices.filter(([, [label]])=>label.toLowerCase()===input.toLowerCase())
  if(named.length===1)return named[0][1]
}
for(const use of ['house','apartments','commercial','retail','industrial','warehouse'])get('use').add(new Option(text(use),use))
for(const roof of roofForms){
  const id=fabricCatalog.roof[roof]
  get('roof').add(new Option(text(roof)+(Number.isInteger(id)?' · '+id:''),roof))
}
const climates={
  wet:{heat:.81,wet:.84},dry:{heat:.84,wet:.17},
  cold:{heat:.16,wet:.63},mild:{heat:.45,wet:.51}
}
let batches,angle=.63,parcel,drag,frame,overhead=false
function draw(target,size){
  const image=renderBuilding(batches,size,angle,overhead?1.43:.487)
  target.width=target.height=size
  target.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(image.buffer),size),0,0)
}
function preview(size){
  cancelAnimationFrame(frame)
  frame=requestAnimationFrame(()=>draw(canvas,size))
}
function update(start){
  const use=get('use').value||undefined,roof=get('roof').value
  const options={use,context:climates[get('climate').value]}
  const query=get('concept').value.trim(),filter=query&&subject(query)
  if(query&&!filter){
    get('status').textContent='Choose a listed term or enter a Getty ID with a modelled descendant.'
    return
  }
  const terms=filter?[new Set(filter[1])]:[]
  const found=findBuilding({seed:start,terms,roof,...options})
  if(!found){
    get('status').textContent='No match in 4,096 seeds. Showing the previous design. Try clearing a filter.'
    return
  }
  parcel=found.parcel
  const result=found.model
  batches=result.batches
  const {design:d,seed,w,h,f}=parcel
  get('seed').value=seed
  get('name').textContent=names[d.type]||text(d.type)
  get('serial').textContent='#'+seed+'  /  '+d.year+'  /  '+text(d.roof)+' roof'
  get('scale').textContent=w.toFixed(1)+' × '+h.toFixed(1)+' m lot · '+f.tags['building:levels']+' fl.'
  get('status').textContent=''
  const ids=[...new Set(result.concepts.map(String))]
  if(filter)ids.sort((a,b)=>terms[0].has(b)-terms[0].has(a))
  const links=ids.map(id=>{
    const a=document.createElement('a'),code=document.createElement('code')
    const [name,note]=AAT_TERMS[id]??['Getty entry','']
    a.href='https://vocab.getty.edu/aat/'+id
    a.target='_blank';a.rel='noopener noreferrer'
    a.title=note||name
    if(terms[0]?.has(id))a.className='matched'
    code.textContent=id
    a.append(name,code)
    return a
  })
  get('count').textContent='Getty AAT  /  '+links.length+' concepts'
  get('facts').replaceChildren(...links)
  get('facts').scrollTop=0
  preview(576)
}
form.onsubmit=e=>{e.preventDefault();update(+get('seed').value)}
form.onreset=e=>{
  e.preventDefault()
  for(const el of form.querySelectorAll('select'))el.value=''
  get('concept').value=''
  update(parcel.seed)
}
for(const el of form.querySelectorAll('select'))el.onchange=()=>form.requestSubmit()
get('next').onclick=()=>{if(form.reportValidity())update(+get('seed').value+1)}
function view(above){
  overhead=above
  get('above').setAttribute('aria-pressed',String(above))
  get('above').textContent=above?'Street view':'Overhead'
  preview(576)
}
get('above').onclick=()=>view(!overhead)
get('reset').onclick=()=>{angle=.63;view(false)}
canvas.onpointerdown=e=>{
  canvas.setPointerCapture(e.pointerId)
  drag={x:e.clientX,angle}
}
canvas.onpointermove=e=>{
  if(!drag)return
  angle=drag.angle+(e.clientX-drag.x)*5/canvas.clientWidth
  preview(208)
}
canvas.onlostpointercapture=()=>{drag=null;preview(576)}
canvas.onkeydown=e=>{
  if(!['ArrowLeft','ArrowRight'].includes(e.key))return
  e.preventDefault()
  angle+=e.key==='ArrowLeft'?-.23:.23
  preview(576)
}
get('save').onclick=()=>{
  const out=document.createElement('canvas'),a=document.createElement('a')
  draw(out,1024)
  a.download='Elsewhere-'+parcel.seed+'.png'
  a.href=out.toDataURL()
  a.click()
}
update(+get('seed').value)
