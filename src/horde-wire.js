import {dist2,turn,clamp} from './geo.js'
import {infected} from './horde.js'

// One ordered WebSocket stream. Handles are local to this receiver and are
// recycled only after a leave. Positions are centimetres from this frame's
// double precision origin, never float32 absolute world coordinates.
const stride=24
const maxRows=256
const quant=n=>Math.round(clamp(n,0,255))
const target=role=>!role?0:role==='host'?1:role==='guest'?2:1+Number(role.slice(5))
const role=n=>!n?null:n===1?'host':n===2?'guest':'guest'+(n-1)
function put(view,i,h,a,f){
  view.setUint16(i,h)
  view.setInt16(i+2,Math.round((a.p[0]-f.p[0])*100))
  view.setInt16(i+4,Math.round((a.p[1]-f.p[1])*100))
  view.setInt16(i+6,a.floorY==null?-32768:Math.round(clamp((a.floorY-f.y)*100,-32767,32767)))
  view.setInt16(i+8,Math.round(turn(0,a.yaw)*10000))
  view.setUint16(i+10,Math.round(clamp(a.hp*100,0,65535)))
  view.setFloat32(i+12,a.phase)
  view.setUint8(i+16,quant(a.speed*32))
  view.setUint8(i+17,quant(a.attack*100))
  view.setUint8(i+18,quant(a.fall*255))
  view.setUint8(i+19,quant(a.stagger*100))
  view.setUint8(i+20,a.missing||0)
  view.setUint8(i+21,quant(a.alert))
  view.setUint8(i+22,target(a.targetSeat))
  view.setUint8(i+23,a.hp<=0?quant((f.time-a.deadTime)*40):0)
}
export function encodeHorde(g,f,context){
  const state=context.crowd??={known:new Map(),free:[],next:0,view:new DataView(new ArrayBuffer(maxRows*stride))}
  const {known,view,free}=state
  const enter=[],remove=[],urgent=[],near=[],distant=[]
  const seq=f.seq
  for(const a of g.enemies){
    const item=known.get(a.id),d=dist2(a.p,g.p)
    if(d>(item?105:93)**2||a.hp<=0&&g.time-a.deadTime>=5)continue
    if(item)item.seen=seq
    if(!item||item.hp!==a.hp||item.missing!==a.missing||a.attack>0||a.stagger>0)urgent.push(a)
    else if(d<24**2||a.hp<=0)near.push(a)
    else if((seq+item.h)%(d<52**2?2:4)===0)distant.push(a)
  }
  for(const [id,item] of known)if(item.seen!==seq){
    remove.push(item.h);free.push(item.h);known.delete(id)
  }
  let count=0
  for(const list of [urgent,near,distant]){
    // Rotate normal updates under saturation. Every sent row is absolute.
    const offset=list===urgent?0:(seq*113)%Math.max(1,list.length)
    for(let j=0;j<list.length&&count<maxRows;j++){
      const a=list[(j+offset)%list.length]
      let item=known.get(a.id)
      if(!item){
        if(enter.length>=96)continue
        item={h:free.pop()??state.next++,seen:seq}
        known.set(a.id,item)
        enter.push([item.h,a.id,a.outfit,a.gear??null,a.attire??null])
      }
      item.hp=a.hp;item.missing=a.missing
      put(view,count++*stride,item.h,a,f)
    }
  }
  if(!count&&!remove.length&&seq>1)return
  const bytes=new Uint8Array(view.buffer,0,count*stride)
  // The same routine is exercised by browser-side test fixtures.
  const rows=typeof Buffer==='function'?Buffer.from(bytes.buffer,0,bytes.length).toString('base64'):
    btoa(String.fromCharCode(...bytes))
  f.hordeDelta={enter,remove,rows,count:known.size}
}

export function decodeHorde(g,f,context){
  const {enter,remove,rows}=f.hordeDelta
  const known=context.members??=new Map()
  for(const h of remove)known.delete(h)
  for(const [h,id,outfit,gear,attire] of enter){
    const a=infected(id,f.p,g.seedInt,false,outfit)
    a.gear=gear??undefined;a.attire=attire??undefined
    known.set(h,a)
  }
  const raw=atob(rows),bytes=context.decoded??=new Uint8Array(stride*maxRows)
  if(raw.length%stride||raw.length>bytes.length)throw Error('Malformed infected rows')
  for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i)
  const v=new DataView(bytes.buffer)
  const now=performance.now()
  for(let i=0;i<raw.length;i+=stride){
    const h=v.getUint16(i),a=known.get(h)
    if(!a)throw Error('Missing infected baseline')
    const p=[f.p[0]+v.getInt16(i+2)/100,f.p[1]+v.getInt16(i+4)/100]
    const y=v.getInt16(i+6),yaw=v.getInt16(i+8)/10000
    const hp=v.getUint16(i+10)/100
    // Apply consequential state at receipt. Only the rendered transform
    // trails the server, and never after a warp, death or a long outage.
    if(a.netAt&&hp>0&&dist2(p,a.p)<3**2&&now-a.netAt<500&&g.serverReplica)
      a.blendPose={p:a.p,yaw:a.yaw,to:p,end:yaw,span:clamp(now-a.netAt,25,110)}
    else{a.p=p;a.yaw=yaw;a.blendPose=null}
    a.netAt=now
    a.floorY=y===-32768?undefined:f.y+y/100
    a.hp=hp;a.phase=v.getFloat32(i+12);a.speed=v.getUint8(i+16)/32
    a.attack=v.getUint8(i+17)/100;a.fall=v.getUint8(i+18)/255
    a.stagger=v.getUint8(i+19)/100;a.missing=v.getUint8(i+20);a.alert=v.getUint8(i+21)
    a.targetSeat=role(v.getUint8(i+22))
    a.deadTime=hp<=0?f.time-v.getUint8(i+23)/40:undefined
  }
  if(enter.length||remove.length||f.seq===1)g.enemies=Array.from(known.values())
  context.crowdAt=now
}

export function advanceCrowd(g,context,now){
  if(!context?.members)return
  if(g.shots&&context.last>1)g.shots.view=context.last-1+clamp((now-context.crowdAt)/90)
  for(const a of g.enemies){
    const s=a.blendPose
    if(!s)continue
    const t=clamp((now-a.netAt)/s.span)
    a.p=[s.p[0]+(s.to[0]-s.p[0])*t,s.p[1]+(s.to[1]-s.p[1])*t]
    a.yaw=s.yaw+turn(s.yaw,s.end)*t
    if(t===1)a.blendPose=null
  }
}
