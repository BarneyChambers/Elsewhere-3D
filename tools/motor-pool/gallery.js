import {bodies,buildOrder,orderCode} from '../../src/coach/catalogue.js'
import {bicycles,motorbikes} from '../../src/cycles/catalogue.js'
import {seedPart} from '../../src/coach/design.js'
import {draft} from '../../src/coach/plan.js'
import {colours} from '../../src/coach/finish.js'
import {Studio} from './studio.js'
import {icon} from './icons.js'

// Alternate distant families in the strip, even on small screens showing
// two cards. The catalogue itself keeps the printed body-style order.
const front=['pickup','brass','police','citybus','military','convertible','supercar','box','limousine','tuner','ambulance','kei']
// Starting examples are ordinary seeds, sometimes with a chosen enamel.
// Typing a catalogue seed bypasses the whole selection, including paint.
const showcase={
  superbike:[2,36],chopper:[4,22],mx:[1,18],scooter:[2,17],outfit:[1,7],cafe:[7,8],
  interceptor:[2,0],streetfighter:[8,20],adventure:[1,29],oldtimer:[0,16],retrogrid:[3,33],bagger:[3,50],
  gp:[0,28],naked:[11,23],dragbike:[6,48],bobber:[1,1],club:[4,19],lowbike:[2,44],hillbike:[1,29],
  salt:[8,20],rallyraid:[4,33],enduro:[8,36],supermoto:[5,21],sand:[8,20],tourer:[4,35],response:[6,0],
  highway:[7,44],roadking:[4,8],dispatch:[4,7],delivery:[9,8],postie:[5,23],cub:[5,25],moped:[2,13],
  mod:[6,28],springer:[4,16],boardtrack:[2,8],dustbin:[3,34],scrambler:[6,16],electric:[5,49],
  citybike:[5,17],roadcycle:[6,42],bmx:[5,22],cargo:[5,17],downhill:[5,28],tourcycle:[3,16],
  folding:[2,20],beach:[5,39],banana:[0,23],mountain:[2,18],timetrial:[5,20],bikepack:[5,37],
  trackcycle:[4,8],utility:[5,34],safety:[0,1],baker:[2,7],trailcycle:[3,23],klunker:[4,29],
  pickup:[2,8],brass:[7,1],police:[4,44],citybus:[0,0],military:[2,13],convertible:[3,8],
  supercar:[1069,20],box:[6,0],limousine:[4,44],tuner:[4,33],ambulance:[5,0],kei:[4,20],
  sedan:[3],executive:[2],estate:[3],keivan:[3],keitruck:[6],hypercar:[8],gt:[2],
  fastback:[3],muscle:[2],prototype:[10],hillclimb:[3],monster:[3],crawler:[1],
  overland:[4],dually:[5],field:[9],convoy:[1],panel:[2],camper:[3],plumber:[2],
  reefer:[5],minibus:[9],double:[9],jeepney:[2]
}
const groups=[...new Set(bodies.map(b=>b.group))]
const rest=groups.map(g=>bodies.filter(b=>b.group===g&&!front.includes(b.key)).map(b=>b.key))
const sequence=[...front]
while(rest.some(row=>row.length))for(const row of rest)if(row.length)sequence.push(row.shift())

export const collections={car:bodies,motorbike:motorbikes,bicycle:bicycles}
const opening={
  motorbike:['chopper','mx','scooter','outfit','cafe','interceptor','adventure','retrogrid','superbike','streetfighter','oldtimer','bagger'],
  bicycle:['roadcycle','downhill','bmx','cargo','beach','timetrial','bikepack','folding','citybike','utility','safety','banana']
}
const sequences={car:sequence}
for(const [kind,first] of Object.entries(opening)){
  const rest=collections[kind].map(v=>v.key).filter(key=>!first.includes(key))
  sequences[kind]=first.concat(rest.sort((a,b)=>collections[kind].findIndex(t=>t.key===a)%10-collections[kind].findIndex(t=>t.key===b)%10))
}
export const make=(seed,body,paint)=>({seed:String(seed),order:buildOrder(seed,body,paint)})
export function catalogueBuild(seed,key){
  const choice=!seed&&showcase[key]
  return choice?make(choice[0],key,choice[1]):make(seed||'1168',key)
}
// Pick a seed, never modify its output. Compare real dimensions, equipment
// and paint so a row of four distinct profiles doesn't read as four nearly
// identical cars. Only the chosen builds ever need a mesh.
function features(order){
  const p=draft(order),{kit}=p,{paint,mask}=colours(p,order)
  return {profile:p.design.index,scheme:order.scheme,
    values:[p.L/2,p.roof*2,p.front-p.rear,p.radius*5,(paint>>16)/191,(paint>>8&255)/191,(paint&255)/191],
    parts:[p.open,kit.wheel,p.face.lamp,p.face.grille,kit.carrier,kit.payload,kit.wings,kit.guard,mask]}
}
function difference(a,b){
  let score=0
  for(let i=0;i<a.values.length;i++)score+=Math.abs(a.values[i]-b.values[i])
  for(let i=0;i<a.parts.length;i++)if(a.parts[i]!==b.parts[i])score+=.42
  return score
}
function choose(next,previous,profile){
  let result,highest=-Infinity,count=0
  for(let k=0;k<112&&count<12;k++){
    const item=next(k)
    if(profile!=null&&seedPart(item.order,'profile').int(0,3)!==profile)continue
    count++
    const candidate=features(item.order)
    const same=previous.filter(other=>other.scheme===candidate.scheme).length
    const score=Math.min(...previous.map(other=>difference(candidate,other)))-12*same-
      (previous.at(-1).scheme===candidate.scheme?5:0)-
      (profile==null&&candidate.profile===previous[0].profile?20:0)
    if(score>highest){highest=score;result={item,candidate}}
  }
  if(!result)return next(0)
  previous.push(result.candidate)
  return result.item
}
export function reroll(order,next){
  return choose(next,[features(order)])
}
export function lineUp(page,seed,key,size,kind='car'){
  const sequence=sequences[kind]
  const at=page*size,previous=key?[features(buildOrder(seed,key))]:[]
  return Array.from({length:size},(_,i)=>{
    const n=i+at
    if(key)return choose(k=>{
      const suffix='-'+(n+1)+(k?'.'+k:'')
      const prefix=seed.slice(0,96-suffix.length).replace(/[\uD800-\uDBFF]$/,'')
      return make(prefix+suffix,key)
    },previous,(n%4+4)%4)
    const style=sequence[(n%sequence.length+sequence.length)%sequence.length]
    return catalogueBuild(seed,style)
  })
}
export function galleryEntry(item){
  const p=draft(item.order)
  return {...item,p,code:orderCode(item.order),body:p.type}
}
export function matches(entry,group,term){
  const {body,seed,p}=entry
  const synonyms={military:'military army',brass:'antique veteran model t',field:'military army',
    convoy:'military army',kei:'key car',keivan:'key van',keitruck:'key truck',tuner:'street racing',
    limousine:'limo',plumber:'plumber work van',sedan:'saloon',pickup:'truck',stepside:'truck',citybus:'transit bus'}
  const text=[body.name,body.key,body.group,seed,p.era,p.design.name,p.face.lamp,p.kit.wheel,body.kind,p.pedal?'cycle pedal bike':p.cycle?'motorcycle bike':'car',p.unit,synonyms[body.key]].join(' ').toLowerCase()
  return (!group||body.group===group)&&term.trim().toLowerCase().split(/\s+/).every(t=>text.includes(t))
}
export function fileName(order){
  return 'Elsewhere-'+orderCode(order)
}
export function download(blob,name){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob)
  a.download=name
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
export function savePNG(canvas,name){
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>{
    if(!blob){reject(new Error('Could not write image.'));return}
    download(blob,name+'.png')
    resolve()
  },'image/png'))
}
// A single secondary renderer serves the entire thumbnail queue and image
// sheet. Visible tiles take priority. The cache never holds WebGL resources.
export class Gallery{
  images=new Map()
  waiting=new Map()
  frame=0
  constructor(){
    this.visible=new IntersectionObserver(entries=>{
      for(const {target,isIntersecting} of entries){
        if(isIntersecting)this.schedule(target)
        else this.waiting.delete(target)
      }
    },{rootMargin:'200px'})
  }
  get preview(){
    return this.renderer??=new Studio(document.createElement('canvas'))
  }
  schedule(element){
    if(!element.isConnected||element.hasAttribute('src'))return
    this.waiting.set(element,element.order)
    if(!this.frame)this.frame=requestAnimationFrame(()=>this.next())
  }
  next(){
    this.frame=0
    for(const [img,order] of this.waiting){
      this.waiting.delete(img)
      if(!img.isConnected)continue
      const code=orderCode(order)
      if(!this.images.has(code)){
        const studio=this.preview
        studio.set(order)
        studio.draw(440,238,studio.p.cycle?1.141:-.965,studio.p.cycle?.169:.219,1.067)
        this.images.set(code,studio.gl.domElement.toDataURL('image/webp',.92))
        if(this.images.size>132)this.images.delete(this.images.keys().next().value)
      }
      img.src=this.images.get(code)
      this.visible.unobserve(img)
      break
    }
    if(this.waiting.size)this.frame=requestAnimationFrame(()=>this.next())
  }
  render(parent,items,{current,saved,select,pin,variant}){
    this.visible.disconnect()
    this.waiting.clear()
    parent.replaceChildren()
    const fragment=document.createDocumentFragment()
    for(const entry of items){
      const {seed,p,order,code,body}=entry
      const card=document.createElement('article')
      card.className='card'
      card.innerHTML='<button class="open"><span class="art"><img alt="" draggable="false"></span><strong></strong><small></small></button>'+
        '<button class="fav" title="Save build">'+icon('bookmark')+'</button>'
      const open=card.firstChild,img=open.querySelector('img'),fav=card.lastChild
      const held=saved.has(code)
      open.setAttribute('aria-current',String(current===code))
      open.querySelector('strong').textContent=variant==='profiles'?p.design.name:body.name
      open.querySelector('small').textContent=p.era+' / '+(variant&&seed?'Seed '+seed:body.group)
      open.onclick=()=>select({seed,order})
      fav.dataset.code=code
      fav.title=(held?'Remove from saved':'Save build')
      fav.setAttribute('aria-label',fav.title+' · '+body.name)
      fav.setAttribute('aria-pressed',String(held))
      fav.onclick=()=>pin({seed,order})
      img.order=order
      if(this.images.has(code))img.src=this.images.get(code)
      else this.visible.observe(img)
      fragment.append(card)
    }
    parent.append(fragment)
  }
  async sheet(items,start=0){
    const list=items.slice(start,start+12)
    if(!list.length)return
    await document.fonts.ready
    const cols=list.length<=1?1:list.length<=4?2:3
    const rows=Math.ceil(list.length/cols),W=980,H=604
    const canvas=document.createElement('canvas')
    canvas.width=cols*W+110;canvas.height=rows*H+224
    const ctx=canvas.getContext('2d')
    ctx.fillStyle='#f1efe6';ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.fillStyle='#15282e';ctx.fillRect(0,0,canvas.width,127)
    ctx.fillStyle='#f1efe6';ctx.font='52px Display'
    ctx.fillText('ELSEWHERE 3D',56,85)
    ctx.fillStyle='#ff6036';ctx.fillText('MOTOR POOL',369,85)
    ctx.fillStyle='#f1efe6';ctx.textAlign='right';ctx.font='27px Mono'
    ctx.fillText('Nº '+String(start+1).padStart(2,'0')+' – '+String(start+list.length).padStart(2,'0'),canvas.width-55,76);ctx.textAlign='left'
    for(const [i,entry] of list.entries()){
      const x=55+i%cols*W,y=151+Math.floor(i/cols)*H
      const s=this.preview,p=s.set(entry.order)
      // Overscan to let the tyre shadows fade beyond the body bounds.
      s.draw(1152,600,p.cycle?1.072:-.954,.211,1.071/1.2)
      ctx.drawImage(s.gl.domElement,x-86,y-50)
      ctx.fillStyle='#142a31';ctx.font='600 41px Condensed'
      ctx.fillText(p.type.name+'   /   '+p.era,x+21,y+H-68)
      ctx.fillStyle='#4a5654';ctx.font='22px Mono'
      ctx.fillText(orderCode(entry.order),x+22,y+H-28,W-47)
      ctx.fillStyle='#bdbdb0';ctx.fillRect(x+19,y+H,W-38,2)
    }
    ctx.font='23px Mono';ctx.fillStyle='#47565a'
    ctx.fillText('EXPLORATION   /   SHIFT + V   /   PASTE CODE   /   APPLY',75,canvas.height-26)
    await savePNG(canvas,'Elsewhere-line-up'+(items.length>12?'-'+(start+1):''))
  }
}
