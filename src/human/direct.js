import {Vector3} from 'three'
import {modifiers} from '../../Elsewhere/characters/appearance.js'
import {sculpt} from './editor-model.js'

// Landmarks refer to the stable HM08 source order. The render surface
// duplicates UV seams, so resolve the draw vertex just once per library.
const controls=new Map(modifiers.map(m=>[m.id,m]))
const pair=(name,vertex,other,x,y,face=false)=>[
  {name:'Left '+name,face,vertex,x:'l-'+x,y:'l-'+y,sign:1},
  {name:'Right '+name,face,vertex:other,x:'r-'+x,y:'r-'+y,sign:-1}
]
const one=(name,vertex,x,y,face=false)=>({name,vertex,x,y,face,sign:1})
export const sculptHandles=[
  one('Crown',5243,'head-scale-horiz-decr-incr','head-scale-vert-decr-incr',true),
  one('Brows',7002,'eyebrows-angle-down-up','eyebrows-trans-down-up',true),
  ...pair('eye',6790,6,'eye-scale-decr-incr','eye-trans-down-up',true),
  ...pair('ear',12109,5510,'ear-scale-decr-incr','ear-trans-down-up',true),
  ...pair('cheek',11787,5175,'cheek-volume-decr-incr','cheek-trans-down-up',true),
  one('Nose',291,'nose-scale-horiz-decr-incr','nose-trans-down-up',true),
  one('Mouth',455,'mouth-scale-horiz-decr-incr','mouth-trans-down-up',true),
  one('Chin',5162,'chin-width-decr-incr','chin-height-decr-incr',true),
  one('Height',5243,'head-scale-horiz-decr-incr','height'),
  one('Shoulders',8068,'measure-shoulder-dist-decr-incr','torso-scale-vert-decr-incr'),
  one('Torso',1890,'torso-scale-horiz-decr-incr','muscle'),
  one('Waist',10780,'measure-waist-circ-decr-incr','hip-waist-down-up'),
  one('Hips',10962,'hip-scale-horiz-decr-incr','hip-trans-down-up'),
  ...pair('arm',8384,1712,'upperarm-muscle-decr-incr','upperarm-scale-vert-decr-incr'),
  ...pair('hand',10320,3652,'hand-scale-decr-incr','hand-fingers-length-decr-incr'),
  ...pair('thigh',11109,4491,'upperleg-scale-horiz-decr-incr','upperleg-scale-vert-decr-incr'),
  ...pair('calf',11326,4708,'lowerleg-scale-horiz-decr-incr','lowerleg-scale-vert-decr-incr'),
  ...pair('foot',12816,6219,'foot-scale-horiz-decr-incr','foot-scale-decr-incr')
]
export function dragHandle(person,handle,dx,dy,linked){
  let next=person
  for(const [id,delta] of [[handle.x,dx*handle.sign],[handle.y,dy]]){
    if(!delta)continue
    const m=controls.get(id),from=person.morphs[id]??m.default
    const v=from+delta*(m.max-m.min)
    next=sculpt(next,id,Math.min(m.max,Math.max(m.min,v)),linked)
  }
  return next
}
const describe=h=>h.name+'   ↔ '+controls.get(h.x).label+'   ↕ '+controls.get(h.y).label
export function attachSculpt(stand,fitting,api){
  const layer=document.createElement('div'),message=document.createElement('div')
  layer.className='sculptPoints'
  layer.hidden=true
  message.className='sculptTip'
  message.setAttribute('role','status')
  stand.append(layer)
  layer.append(message)
  const hint='Drag a point to shape it  ·  Drag elsewhere to rotate'
  const point=new Vector3()
  let grab,enabled=false
  const points=sculptHandles.map(handle=>{
    const b=document.createElement('button'),label=describe(handle)
    b.setAttribute('type','button')
    b.setAttribute('aria-label',label)
    b.dataset.handle=handle.name
    b.onfocus=b.onpointerenter=()=>{if(!grab)message.textContent=label}
    b.onblur=b.onpointerleave=()=>{if(!grab)message.textContent=hint}
    b.onpointerdown=e=>{
      if(grab||!enabled||e.button!==0)return
      e.preventDefault()
      b.setPointerCapture(e.pointerId)
      grab={id:e.pointerId,person:api.read(),x:e.clientX,y:e.clientY,handle,scale:Math.min(310,Math.max(180,stand.clientHeight*.43))}
      layer.classList.add('dragging')
      b.classList.add('picked')
      message.textContent=label
    }
    b.onpointermove=e=>{
      if(!grab||grab.id!==e.pointerId||grab.handle!==handle)return
      const dx=(e.clientX-grab.x)/grab.scale,dy=(grab.y-e.clientY)/grab.scale
      api.edit(grab.person,handle,dx,dy)
    }
    b.onlostpointercapture=b.onpointerup=b.onpointercancel=e=>{
      if(grab?.id!==e.pointerId)return
      grab=null
      message.textContent=hint
      layer.classList.remove('dragging')
      b.classList.remove('picked')
      api.finish()
    }
    b.onkeydown=e=>{
      const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowDown:[0,-1],ArrowUp:[0,1]}[e.key]
      if(!delta||!enabled)return
      e.preventDefault()
      e.stopPropagation()
      const step=e.shiftKey?.05:.01
      api.edit(api.read(),handle,delta[0]*step,delta[1]*step)
      api.finish()
    }
    layer.append(b)
    return {handle,b}
  })
  function project(avatar,cam,close,w,h){
    layer.hidden=!enabled||!avatar
    if(layer.hidden)return
    const {vertex}=avatar.library.core
    for(const item of points){
      const {handle,b}=item
      if(handle.face!==close){
        if(!b.hidden)b.hidden=true
        continue
      }
      item.index??=vertex.indexOf(handle.vertex)
      avatar.body.getVertexPosition(item.index,point).applyMatrix4(avatar.body.matrixWorld).project(cam)
      const hidden=point.z>1||point.z< -1||Math.abs(point.x)>.98||Math.abs(point.y)>.99
      if(hidden!==b.hidden)b.hidden=hidden
      if(hidden)continue
      const left=Math.round(w*(1+point.x)*.5),top=Math.round(h*(1-point.y)*.5)
      if(left!==item.left||top!==item.top){
        item.left=left;item.top=top
        b.style.transform='translate3d('+left+'px,'+top+'px,0)'
      }
    }
  }
  return active=>{
    enabled=active
    layer.hidden=!enabled
    fitting.projectPoints=enabled?project:null
    if(!grab)message.textContent=hint
    fitting.force=true
  }
}
