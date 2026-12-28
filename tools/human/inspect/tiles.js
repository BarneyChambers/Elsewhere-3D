import {profileSeed,thumbnailTiles,tileColumns,tileSize} from '../../../src/human/thumbnails.js'
import {initialView,newPerson,preset} from './catalogue.js'
import {nextFrame} from './sheets.js'

const neutral={hair:'ponytail01',beard:'none',hat:'none',top:'shirt',bottom:'pants',feet:'boots',
  outer:'none',stubble:0,tone:.31,grey:0,scars:0,moles:0,birthmarks:0,freckles:0,wrinkles:0,
  hairColor:0x5c3424,beardColor:0x492819,browColor:0x211918,
  topColor:0xdcb478,bottomColor:0x577394,outerColor:0x8e5044,feetColor:0x995734,hatColor:0xbd925c}
const angles={hair:-37,beard:-24,hat:-20,top:-12,bottom:-15,outer:-12,feet:-38,brows:0,lashes:9}
const crop={top:'Shirt',outer:'Shirt',bottom:'Legs',feet:'Boots',brows:'Eye',lashes:'Eye'}

// Hold the pose and framing constant within each comparison. A front
// view hides the difference between the three trailing hairstyles.
export function thumbnailPlan(){
  const model=newPerson(364,'Lean'),beard=newPerson(405,'Heavy')
  return thumbnailTiles.map(({group,id})=>{
    const view={...initialView,angle:angles[group]??-12,framing:crop[group]??'Face'}
    if(group==='profile'){
      view.zoom=.91
      return {person:newPerson(profileSeed(id),id),view}
    }
    const p=group==='beard'?beard:model
    const style={...p.style,...neutral,[group]:id}
    if(group==='brows'||group==='lashes')style.hair='none'
    if(group==='lashes')style.brows='eyebrow001'
    if(group==='hair'||group==='hat')view.zoom=.91
    if(group==='hair'&&['long01','braid01','ponytail01'].includes(id)){
      Object.assign(view,{framing:'Bust',angle:128,zoom:.94})
    }
    if(group==='beard'){
      view.zoom=1.10
      style.hair='short04'
      style.beardLength=.7
      style.topColor=0x608d87
    }
    if(group==='top'||group==='outer')view.clip='Idle_Loop'
    const crossed=id==='none'&&['top','bottom','feet'].includes(group)
    if(crossed)Object.assign(style,{topColor:0x678182,bottomColor:0x566c72,feetColor:0x608080})
    return {person:preset({...p,style}),view,crossed}
  })
}

export async function renderTiles(stage,source){
  const sheet=document.createElement('canvas'),size=tileSize*2
  sheet.width=sheet.height=tileColumns*size
  const ctx=sheet.getContext('2d')
  ctx.fillStyle='#23434a';ctx.fillRect(0,0,sheet.width,sheet.height)
  for(const [index,tile] of thumbnailPlan().entries()){
    stage.draw(tile.person,tile.view,size,size,.5)
    const x=index%tileColumns*size,y=Math.floor(index/tileColumns)*size
    ctx.save()
    ctx.translate(x,y)
    ctx.globalAlpha=tile.crossed?.35:1
    ctx.drawImage(source,0,0)
    if(tile.crossed){
      ctx.globalAlpha=1
      ctx.strokeStyle='#d3e2d8';ctx.lineWidth=6
      ctx.beginPath()
      ctx.arc(size*.5,size*.5,size*.2,0,2*Math.PI)
      ctx.moveTo(size*.36,size*.64)
      ctx.lineTo(size*.64,size*.36)
      ctx.stroke()
    }
    ctx.restore()
    if((index+1)%tileColumns===0)await nextFrame()
  }
  return sheet.toDataURL('image/png').split(',')[1]
}
