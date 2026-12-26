import {inShape,tile,tileKey} from '../geo.js'
import {roofHeight} from '../roof-height.js'

// A neighbouring lot can meet the cut itself. A gable above its eaves
// can close a third-storey window even when the two street levels differ.
// Watch only the loaded footprint lists within one sector of this floor.
// Never ask Space to generate an adjacent room or its upper floors.
function watch([x,z,r,t]){
  const cols=tile((x+r)*.5),rows=tile((z+t)*.5),list=[]
  const left=Math.max(cols-2,tile(x-1)-1),right=Math.min(cols+2,tile(r+1)+1)
  const near=Math.max(rows-2,tile(z-1)-1),far=Math.min(rows+2,tile(t+1)+1)
  for(let i=left;i<=right;i++)for(let j=near;j<=far;j++)list.push({key:tileKey(i,j)})
  return list
}

function nearby(plan){
  const {room,blocks}=plan,[x,z,r,t]=room.box
  const base=room.stairs?.id||room.id
  const result=[]
  for(const {rooms} of blocks)if(rooms)for(const other of rooms){
    if(other.id===base||!other.box||!other.p?.length||!Number.isFinite(other.top))continue
    const b=other.box
    if(b[0]>r+1||b[2]<x-1||b[1]>t+1||b[3]<z-1)continue
    if(other.top<=room.y&&!other.roof)continue
    result.push(other)
  }
  return result
}

const depth=[.184,.398,.837],weight=[1,.738,.32]
// Sample both reveals and the middle. An attached wall seals the cut.
// A narrow alley can still receive diffuse sky between the two roofs.
function blockedHeight(port,floor,lots){
  const {p,cut,wall:{u,inward}}=port,at=[0,0]
  const sill=floor+(cut.b||0),head=sill+cut.h
  let sum=0
  for(let i=-1;i<=1;i++){
    const a=i*cut.w*.329,x=p[0]+a*u[0],z=p[1]+a*u[1]
    let high=0
    for(let j=0;j<depth.length&&high<cut.h*weight[j];j++){
      at[0]=x-inward[0]*depth[j]
      at[1]=z-inward[1]*depth[j]
      for(const other of lots){
        if(other.y>sill+.061||!inShape(at,other))continue
        const top=other.roof&&other.top<head?roofHeight(other,at):other.top
        high=Math.max(high,weight[j]*Math.min(cut.h,top-sill))
      }
    }
    sum+=high
  }
  return sum/3
}

export function neighbouringShade(plan,space){
  if(!space.sectors)return false
  const blocks=plan.blocks??=watch(plan.room.box)
  let moved=false
  for(let i=0;i<blocks.length;i++){
    const block=blocks[i],rooms=space.sectors.get(block.key)?.rooms
    if(rooms!==block.rooms){block.rooms=rooms;moved=true}
  }
  if(!moved)return false
  const lots=nearby(plan)
  let changed=false
  for(const port of plan.items){
    const covered=lots.length?blockedHeight(port,plan.room.y,lots):0
    if(covered!==(port.covered||0)){port.covered=covered;changed=true}
  }
  return changed
}
