import {walkingGrid} from '../src/floor-space.js'
import {visiblePixels} from './inspection-projection.js'
import {livingSpace} from '../src/garage-space.js'
import {basis,hash,random,dist2,add} from '../src/geo.js'
import {STRIDE} from '../src/mesh.js'
import {studyRoom,trades,inspection} from './occupied-study.js'

export const businesses=Object.keys(trades)
const upstairs=['hospital','doctors','dentist','laboratory','hotel','library','school','townhall','office','bank']
export function sample(business,i,observe=false){
  const seed=10000+i*businesses.length+businesses.indexOf(business)
  const r=random(hash('workplace section',seed)),angle=r(-Math.PI,Math.PI)
  const height=r.int(1,5)
  const options={business,use:i%3?'commercial':'retail',levels:height,width:r(9,19),depth:r(10,22),
    u:[Math.cos(angle),Math.sin(angle)],origin:[r(-2e6,2e6),r(-1.3e6,1.3e6)]}
  const level=i%2&&upstairs.includes(business)?height-1:0
  return studyRoom(seed,options,level,observe)
}

export const homeCount=2048

// A rotated, geographically varied set of small houses, large apartments
// and conversions. The generators still have to accept the requested plan.
export function residence(i,observe=false,ground=false){
  const seed=30000+i,r=random(hash('occupied house',seed))
  const a=r(-Math.PI,Math.PI),u=[Math.cos(a),Math.sin(a)],origin=[r(-5e6,5e6),r(-2e6,2e6)]
  const size=i%8,apt=size>=4,levels=apt?r.int(3,6):size<2?1:2
  const options={use:apt?'apartments':'house',u,origin,levels}
  if(size===0){options.width=r(4.5,7.9);options.depth=r(5.7,10.9)}
  if(size===2||apt&&size!==6){
    options.width=r(11.3,19.5);options.depth=r(12.4,21.3)
  }
  if(size===7)options.context={year:r(1944,2024),wealth:r(.34,.9),rural:false,density:r(.56,.97)}
  const level=apt?size===4?1:size===5?levels-2:levels-1:size===3?1:0
  return studyRoom(seed,options,ground?0:level,observe)
}

export function replay({business,i,ground},observe=false){
  return business?sample(business,i,observe):residence(i,observe,ground)
}

// Focus the camera on a single occurrence, and show all the pieces made
// for this selector on the same floor. The marks reuse the final mesh
// indices so a room with a rejected intent can never be highlighted.
export function installationStudy(ref,key){
  return focusInstallation(replay(ref,true),key)
}

export function focusInstallation(study,key){
  const {room,installed,batches:[{data,indices}]}=study
  const matches=installed.filter(i=>i.selector==='installed.'+key)
  if(!matches.length)throw Error('Missing geometry for '+key+' at '+study.parcel?.seed)
  const mask=new Uint8Array(data.length/STRIDE)
  for(const {first,count} of matches)mask.fill(1,first,first+count)
  const outline=indices.filter(j=>mask[j])
  const {first,count,id}=matches[0],lo=[Infinity,Infinity,Infinity],hi=lo.map(n=>-n)
  for(let i=first;i<first+count;i++)for(let j=0;j<3;j++){
    const v=data[i*STRIDE+j]
    lo[j]=Math.min(lo[j],v)
    hi[j]=Math.max(hi[j],v)
  }
  const mid=lo.map((v,i)=>(hi[i]+v)/2)
  const target=[mid[0]+room.center[0],mid[2]+room.center[1]]
  const focus=mid[1]-room.y
  const dist=f=>dist2(f.p,target)
  const printed=key==='poster'||key==='pictureFrame'
  const prints=printed&&room.fittings.filter(f=>f.gallery)
  const furniture=prints?.length?prints:room.fittings
  const fit=furniture.reduce((a,b)=>dist(a)<dist(b)?a:b)
  const isolated=dist(fit)>Math.max(.64,fit.w*fit.w/3)
  const aim=isolated?{p:target,u:room.u,w:Math.max(.72,hi[0]-lo[0]),h:focus}:fit
  const extent=Math.max(hi[0]-lo[0],hi[1]-lo[1],hi[2]-lo[2])
  const small=['sink','faucet','console','controller','deskLamp','stool','barstool','toilet'].includes(key)
  const table=['mug','mouse','phone','printer','keyboard','paperTray','typewriter','pencil',
    'binder','deskFan','microphone','headphones','amplifier'].includes(key)
  const counter=['cuttingBoard','coffeeMaker','kettle','saucepan','dishRack'].includes(key)
  const record=['recordPlayer','record','recordSleeve'].includes(key)
  const detail=table||counter||record
  const {eye,height}=inspection(study,aim,{target,focus,goal:detail?1.58:small?1.8:undefined,
    height:table?1.685:printed?1.63:record?1.556:counter||key==='sink'?1.78:key==='faucet'?1.53:undefined})
  study.selected={id,key,outline,target,focus,eye,height,extent,minimumAngle:detail?14:25}
  if(key==='bunkBed'){
    const bunk=room.fittings.filter(f=>f.berth).reduce((a,b)=>dist(a)<dist(b)?a:b)
    const q=basis(bunk.p,bunk.u)
    Object.assign(study.selected,{eye:q(bunk.w/2+.782,.762),height:1.44,focus:1.024,fov:77})
    return study
  }
  // The room centre may be across several closed doors. Inspect small
  // hardware from its own landing and the exposed pipe above the tiling
  // from inside the washroom. The stack continues behind the wall panel.
  if(key==='peephole'){
    const entry=room.pockets.filter(p=>p.role==='apartment'||p.role==='studioApartment')
      .reduce((a,b)=>dist(a)<dist(b)?a:b)
    Object.assign(study.selected,{eye:basis(entry.p,entry.u)(.083,.79),height:1.561,fov:19})
    return study
  }
  if(key==='plumbingPipe'||key==='pipeFitting'){
    const flat=room.units.reduce((a,b)=>dist2(a.shaft,target)<dist2(b.shaft,target)?a:b)
    const top=room.stairs.ceiling
    Object.assign(study.selected,{eye:basis(flat.shaft,flat.u)(1.36,-.58),target:flat.shaft,
      height:1.684,focus:top-.327,fov:key==='plumbingPipe'?39:21})
    return study
  }
  // The centroid of a fitted room is often above a table or behind
  // the bathroom return. Its entrance already has a clear aisle.
  const role=key==='suite'||key==='apartment'?'studioApartment':key
  const wing=room.zones.find(z=>z.wing&&z.role===role)
  if(wing){
    const q=basis(wing.p,wing.u)
    Object.assign(study.selected,{eye:q(wing.w/2-.973,wing.d/2-.683),
      target:q(wing.w*.025,-wing.d*.268),height:1.573,focus:1.04,fullRoom:true})
    return study
  }
  const bay=room.gallery
  if(bay?.deck&&['gallery','opening','guard','balustrade','handrail','baluster','fan'].includes(key)){
    const grid=walkingGrid(room,room.door)
    grid.walk(room.fittings)
    const q=basis(bay.p,bay.u)
    for(const t of [.26,-.26,0,.39,-.39]){
      for(const side of [1,-1]){
        const entrance=q(bay.w*t,(bay.d/2+.87)*side)
        const at=grid.approach({p:entrance,entrance,u:bay.u,w:.61,d:.61})
        if(!at)continue
        Object.assign(study.selected,{eye:at,height:1.64,target:bay.p,
          focus:key==='fan'?room.stairs.ceiling-.943:key==='baluster'?.69:-1.04,extent:bay.w})
        return study
      }
    }
  }
  return clearInspection(study,aim)
}

// A grid ray to the middle of a partition can pass through a tread,
// landing or sloping string. Test the actual visible triangles before
// keeping that pose. Limit the fallback to reachable cells on this floor.
function clearInspection(study,aim){
  const {room,door,selected:ref}=study
  let best=visiblePixels(study)
  if(best>=48)return study
  const entry=room.level?room.door:add(room.door,door.out,-.87)
  const grid=walkingGrid(livingSpace(room,room.garage),entry)
  if(!grid.walk(room.fittings))return study
  const q=basis(ref.target,aim.u),r=Math.min(3.8,Math.max(1.45,1.35*ref.extent))
  for(const d of [r,r*.71,1.137]){
    for(const a of [.19,2.97,-.48,-2.68,.953,-.953,2.28,-2.28]){
      const pt=q(Math.sin(a)*d,Math.cos(a)*d)
      const eye=grid.approach({p:pt,entrance:pt,w:.4,d:.4,u:aim.u})
      if(!eye||dist2(eye,ref.target)<.58)continue
      const count=visiblePixels({...study,selected:{...ref,eye}})
      if(count>best){best=count;ref.eye=eye}
      if(count>=132)return study
    }
  }
  return study
}
