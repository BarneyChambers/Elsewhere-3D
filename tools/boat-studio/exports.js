import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js'
import {buildBoat,disposeBoat,poseBoat} from '../../src/boats/build.js'
import {boatCode,boatIndex} from '../../src/boats/catalogue.js'
import {boatPlan} from '../../src/boats/plan.js'
import {knots,metres} from './library.js'

export function download(blob,name){
  const a=document.createElement('a')
  const url=URL.createObjectURL(blob)
  a.href=url;a.download=name
  a.click()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
}
export function png(canvas){
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>{
    if(blob)resolve(blob)
    else reject(Error('This device could not render the PNG.'))
  },'image/png'))
}

export async function glb(order){
  const root=buildBoat(boatPlan(order))
  try{
    // A neutral pose and named moving groups make the model reusable.
    poseBoat(root,{lights:true})
    root.updateMatrixWorld(true)
    const bytes=await new GLTFExporter().parseAsync(root,{binary:true,trs:true})
    return new Blob([bytes],{type:'model/gltf-binary'})
  }finally{disposeBoat(root)}
}

export async function poster(orders,label,picture,progress){
  await document.fonts.ready
  const cols=Math.ceil(Math.sqrt(orders.length*.79)),rows=Math.ceil(orders.length/cols)
  const width=416,height=294,header=128
  const page=document.createElement('canvas'),ctx=page.getContext('2d')
  page.width=width*cols+36;page.height=height*rows+header+28
  ctx.fillStyle='#f2f0e8';ctx.fillRect(0,0,page.width,page.height)
  ctx.fillStyle='#142a31';ctx.fillRect(0,0,page.width,header-14)
  ctx.textAlign='left';ctx.fillStyle='#ff7653';ctx.font='500 18px Mono'
  ctx.fillText('ELSEWHERE 3D   /   BOAT YARD',30,35,page.width-60)
  ctx.fillStyle='#fffef8';ctx.font='44px Display'
  ctx.fillText(label+'   /   '+orders.length,30,91,page.width-60)
  for(let i=0;i<orders.length;i++){
    const o=orders[i],t=boatIndex.get(o.key)
    const x=i%cols*width+24,y=Math.floor(i/cols)*height+header+8
    const gradient=ctx.createLinearGradient(0,y,0,y+213)
    gradient.addColorStop(0,'#f5f9f7');gradient.addColorStop(1,'#ccdddf')
    ctx.fillStyle=gradient;ctx.fillRect(x,y,width-12,height-12)
    ctx.drawImage(picture(o),x,y,width-12,219)
    ctx.fillStyle='#142a31';ctx.fillRect(x,y+219,width-12,63)
    ctx.fillStyle='#fff';ctx.font='22px Display';ctx.fillText(t.name,x+12,y+245,191)
    ctx.textAlign='right';ctx.font='500 14px Mono'
    ctx.fillText(metres(t.length)+'   /   '+knots(t.speed),x+width-25,y+245,166)
    ctx.textAlign='left';ctx.fillStyle='#b8cdc9';ctx.font='500 13px Mono'
    ctx.fillText(boatCode(o)+'  /  '+t.tier.toUpperCase(),x+12,y+269)
    progress(i+1,orders.length)
    // Yield during a full catalogue run, even on software WebGL.
    await new Promise(resolve=>setTimeout(resolve,0))
  }
  return png(page)
}
