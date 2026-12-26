import {dist2,turn,clamp,TAU} from './geo.js'
import {infected} from './horde.js'
import {observeCondition,restoreMetro} from './population.js'
import {outfits} from './professions.js'
import {isWearable} from './infected-gear.js'
import {validAttire} from './wardrobe/encounters.js'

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
  // Zero alone means the actor died, even for a fraction of a hit point.
  view.setUint16(i+10,Math.round(clamp(a.hp*100,a.hp>0?1:0,65535)))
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
        // The layer belongs to this identity. Keep the 24-byte poses and
        // the first five entry fields readable by existing clients.
        const row=[item.h,a.id,a.outfit,a.gear??null,a.attire??null]
        if(a.metro)row.push(true)
        enter.push(row)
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

// Validate all handles and packed rows before changing any actor. A handle
// can be retired and reassigned in the same message. New identities must
// arrive with their first absolute pose.
export function readHorde(f,context){
  const check=ok=>{if(!ok)throw Error('Malformed infected update')}
  check(f.hordeDelta&&typeof f.hordeDelta==='object')
  const {enter,remove,rows,count}=f.hordeDelta
  const handle=n=>Number.isSafeInteger(n)&&n>=0&&n<=65535
  check(Array.isArray(enter)&&enter.length<=maxRows&&Array.isArray(remove)&&typeof rows==='string'&&rows.length<=maxRows*stride*4/3)
  const known=context.members,leaving=new Set(),joining=new Set()
  for(const n of remove){
    check(handle(n)&&known?.has(n)&&!leaving.has(n))
    leaving.add(n)
  }
  const identities=enter.length?new Set():null
  if(identities&&known)for(const [n,a] of known)if(!leaving.has(n))identities.add(a.id)
  for(const row of enter){
    check(Array.isArray(row)&&handle(row[0])&&typeof row[1]==='string'&&row[1].trim().length>0&&
      !Object.hasOwn(Object.prototype,row[1])&&row[1]!=='prototype')
    check((row[2]==null||typeof row[2]==='string'&&Object.hasOwn(outfits,row[2]))&&
      (row[3]==null||isWearable(row[3]))&&(row[4]==null||validAttire(row[4])))
    check(row.length<=5||row.length===6&&row[5]===true)
    const n=row[0]
    check(!joining.has(n)&&(!known?.has(n)||leaving.has(n))&&!identities.has(row[1]))
    identities.add(row[1])
    joining.add(n)
  }
  check(count===undefined||count===(known?.size??0)+joining.size-leaving.size)
  // Each pose is 24 bytes, so every complete row uses exactly 32
  // base64 symbols without padding.
  check(rows.length%32===0&&!/[^A-Za-z0-9+/]/.test(rows))
  const raw=atob(rows),bytes=context.decoded??=new Uint8Array(stride*maxRows)
  check(raw.length%stride===0&&raw.length<=bytes.length)
  for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i)
  const view=new DataView(bytes.buffer,0,raw.length),seen=new Set()
  for(let i=0;i<raw.length;i+=stride){
    const n=view.getUint16(i)
    check((joining.has(n)||known?.has(n)&&!leaving.has(n))&&!seen.has(n)&&Number.isFinite(view.getFloat32(i+12)))
    check(view.getUint8(i+20)<=(view.getUint16(i+10)?15:31)&&view.getUint8(i+22)<=200)
    seen.add(n)
  }
  for(const n of joining)check(seen.has(n))
  return view
}

export function decodeHorde(g,f,context,v=readHorde(f,context)){
  const {enter,remove}=f.hordeDelta
  const known=context.members??=new Map()
  for(const h of remove)known.delete(h)
  for(const [h,id,outfit,gear,attire,metro] of enter){
    const a=infected(id,f.p,g.seedInt,false,outfit)
    a.gear=gear??undefined;a.attire=attire??undefined
    if(metro)a.metro=true
    known.set(h,a)
  }
  const now=performance.now()
  for(let i=0;i<v.byteLength;i+=stride){
    const h=v.getUint16(i),a=known.get(h)
    const p=[f.p[0]+v.getInt16(i+2)/100,f.p[1]+v.getInt16(i+4)/100]
    const y=v.getInt16(i+6),yaw=v.getInt16(i+8)/10000
    const floor=y===-32768?undefined:f.y+y/100
    const hp=v.getUint16(i+10)/100,phase=v.getFloat32(i+12)
    // Apply consequential state at receipt. Only the rendered transform
    // trails the server, and never after a warp, death or a long outage.
    if(a.netAt&&hp>0&&dist2(p,a.p)<3**2&&now-a.netAt<500&&g.serverReplica){
      // Stride rolls through the wrap on the same clock as the root. If
      // another packet interrupts, start at the foot the observer saw.
      // Distance only advances, including a gap longer than half a step.
      const from=a.blendPose?.stride??a.phase,step=(phase-from+TAU)%TAU
      // Keep the torso over the same stair as the displayed feet.
      // Changing decks or leaving the stairs still snaps to the new floor.
      const prior=a.blendPose?.height??a.floorY
      const height=Math.abs(floor-prior)<.81?prior:undefined
      a.blendPose={p:a.p,yaw:a.yaw,to:p,end:yaw,from,stride:from,
        step:step>TAU-.00001?0:step,height,fromY:height,span:clamp(now-a.netAt,25,110)}
    }else{a.p=p;a.yaw=yaw;a.blendPose=null}
    a.floorY=floor
    observeCondition(g,a,hp,v.getUint8(i+20))
    if(!a.netAt){
      // The frame origin belongs to the observer. Anchor solo exports at
      // the first observed actor position so a guard keeps its base kit.
      a.home=p.slice()
      restoreMetro(g,a,p)
    }
    a.netAt=now
    a.phase=phase;a.speed=v.getUint8(i+16)/32
    a.attack=v.getUint8(i+17)/100;a.fall=v.getUint8(i+18)/255
    a.stagger=v.getUint8(i+19)/100;a.alert=v.getUint8(i+21)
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
    s.stride=(s.from+s.step*t)%TAU
    if(s.fromY!==undefined)s.height=s.fromY+(a.floorY-s.fromY)*t
    if(t===1)a.blendPose=null
  }
}
