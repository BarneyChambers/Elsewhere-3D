import {Mesh,OrthographicCamera,Scene,WebGLRenderer} from 'three'
import {looseGeometry} from '../../src/drop-models.js'
import {frameItem,orbit,ruler,startingAngle} from '../../src/item-preview.js'
import {skeleton} from '../../src/wardrobe/mesh-packet.js'
import {textiles} from '../../src/wardrobe/textiles.js'
import {garments} from '../../src/wardrobe/catalogue.js'
import {dyes,transfers} from '../../src/wardrobe/dyestuff.js'
import {packStamp,stamp} from '../../src/inventory-art.js'
import {finishes} from './materials.js'

export function sample(id,ink,sheet){
  const textile=textiles[id]
  if(!textile?.printable)return
  const cut=garments[textile.cut]
  return {color:dyes[ink]?.[1]??cut.color,pattern:transfers[sheet]?.[1]??cut.pattern}
}

export function connect(modal){
  const el=id=>modal.querySelector('#model-'+id)
  const canvas=el('view'),bar=el('scale'),dye=el('dye'),print=el('print')
  const files=JSON.parse(document.getElementById('model-files').textContent)
  const rig=skeleton(files.bind),scene=new Scene(),camera=new OrthographicCamera()
  const material=finishes(files,queue)
  for(const [select,choices] of [[dye,dyes],[print,transfers]]){
    for(const [key,[name]] of Object.entries(choices))select.add(new Option(name,key))
  }
  el('credits').append(document.getElementById('model-notices').content.cloneNode(true))
  let gl,item,pose,rows,index,id,frame=0,drag,deepLink
  const field=el('field'),result=el('result')
  el('copy').textContent=location.protocol==='file:'?'Copy 3D code':'Copy 3D link'
  function clearCode(){
    field.value=result.textContent=''
    field.hidden=true
  }
  function release(){
    if(!item)return
    item.removeFromParent()
    item.geometry.dispose()
    item=null
  }
  function unavailable(){
    el('error').hidden=false
    canvas.hidden=bar.hidden=el('turn').hidden=true
  }
  function render(){
    frame=0
    if(!modal.open||!item||canvas.hidden)return
    const w=canvas.clientWidth,h=canvas.clientHeight
    if(!w||!h)return
    const scale=Math.min(devicePixelRatio||1,2,1536/w,1160/h)
    const width=Math.round(w*scale),height=Math.round(h*scale)
    if(canvas.width!==width||canvas.height!==height)gl.setSize(width,height,false)
    const range=frameItem(camera,item,pose,w/h)
    const tick=ruler(w,range)
    bar.style.width=tick.length+'px'
    bar.textContent=tick.label
    gl.render(scene,camera)
  }
  function queue(){
    if(!frame&&modal.open)frame=requestAnimationFrame(render)
  }
  function reset(){
    if(item)pose=startingAngle(item.geometry.boundingBox,id)
    queue()
  }
  function dress(resetPose=false){
    clearCode()
    const cloth=sample(id,dye.value,print.value)
    el('drawing').innerHTML=cloth?packStamp({},id,null,null,cloth):stamp(id)
    release()
    if(el('error').hidden){
      try{
        if(!gl){
          const context=canvas.getContext('webgl2',{alpha:true,antialias:true})
          if(!context)throw Error('WebGL 2 unavailable')
          gl=new WebGLRenderer({canvas,context,alpha:true,antialias:true})
          gl.debug.onShaderError=unavailable
        }
        const geometry=looseGeometry(id,rig,cloth)
        item=new Mesh(geometry,material(geometry))
        scene.add(item)
        if(resetPose)reset()
        else queue()
      }catch{unavailable()}
    }
  }
  function choose(i,preview){
    drag=null
    index=(i+rows.length)%rows.length
    const article=rows[index]
    id=article.id.slice(5)
    el('title').textContent=article.title
    el('count').textContent=(index+1)+' / '+rows.length
    el('article').href='#'+article.id
    el('fabric').hidden=!textiles[id]?.printable
    const printable=!el('fabric').hidden
    dye.value=printable&&Object.hasOwn(dyes,preview?.ink)?preview.ink:''
    print.value=printable&&Object.hasOwn(transfers,preview?.sheet)?preview.sheet:''
    dress(true)
  }
  function move(dx,dy,factor){
    if(!item)return
    orbit(pose,dx,dy,factor)
    queue()
  }
  const keys={ArrowLeft:()=>move(-.26,0),ArrowRight:()=>move(.26,0),
    ArrowDown:()=>move(0,-.26),ArrowUp:()=>move(0,.26),'+':()=>move(0,0,1.2),
    '-':()=>move(0,0,1/1.2),Home:reset,PageDown:()=>choose(index+1),PageUp:()=>choose(index-1)}
  for(const b of modal.querySelectorAll('[data-view]'))b.onclick=()=>keys[b.dataset.view]()
  modal.onkeydown=e=>{
    if(e.ctrlKey||e.altKey||e.metaKey||e.isComposing||e.target.tagName==='SELECT'||e.target===field)return
    const key=e.key==='='?'+':e.key
    if(Object.hasOwn(keys,key)){
      e.preventDefault()
      keys[key]()
    }
  }
  canvas.onpointerdown=e=>{
    if(e.button||!e.isPrimary||!item)return
    canvas.setPointerCapture(e.pointerId)
    drag={id:e.pointerId,x:e.clientX,y:e.clientY}
  }
  canvas.onpointermove=e=>{
    if(drag?.id!==e.pointerId)return
    move((e.clientX-drag.x)*.012,(e.clientY-drag.y)*.012)
    drag.x=e.clientX
    drag.y=e.clientY
  }
  canvas.onlostpointercapture=()=>{drag=null}
  canvas.onwheel=e=>{
    if(e.ctrlKey||e.metaKey||document.activeElement!==canvas)return
    e.preventDefault()
    move(0,0,Math.exp(-Math.sign(e.deltaY)*.12))
  }
  canvas.addEventListener('webglcontextrestored',queue)
  dye.onchange=print.onchange=()=>dress()
  el('article').onclick=()=>modal.close()
  new ResizeObserver(queue).observe(canvas)
  modal.onclose=()=>{
    if(modal.open)return
    clearCode()
    cancelAnimationFrame(frame)
    frame=0
    drag=null
    release()
    if(deepLink&&location.hash===deepLink)history.replaceState(null,'',deepLink.split('/')[0])
  }
  return selection=>{
    rows=selection.rows
    deepLink=selection.preview?location.hash:null
    el('copy').onclick=()=>{
      const finish=dye.value||print.value?'/'+(dye.value||'-')+'/'+(print.value||'-'):''
      selection.copyArticle('item-'+id+'/3d'+finish,true)
    }
    el('prev').disabled=el('next').disabled=rows.length<2
    modal.showModal()
    choose(rows.findIndex(r=>r.id===selection.id),selection.preview)
    modal.scrollTop=0
  }
}
