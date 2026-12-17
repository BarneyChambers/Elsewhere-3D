// Discover visits offline from normal streaming sectors. Only reviewed
// references ship. Entering a game never searches or overrides a parcel.
import {readFileSync,writeFileSync} from 'node:fs'
import {World} from '../Elsewhere/src/world.js'
import {installationCatalog} from '../Elsewhere/src/installation.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {roomBatch} from '../src/interior.js'
import {add,clamp,dist,dist2,facing,heading,sub,tile} from '../src/geo.js'
import {livingSpace} from '../src/garage-space.js'
import {unitAt,unitName} from '../src/room-power.js'
import {doorTarget,interactionView} from '../src/targeting.js'
import {walkingGrid} from '../src/floor-space.js'
import {focusInstallation} from './interior-samples.js'
import {visiblePixels} from './inspection-projection.js'

const read=id=>JSON.parse(readFileSync(new URL('../assets/postcards/'+id+'.json',import.meta.url)))
const campus=new World('Halcyon').university()
const sites=[read('arcades'),read('bluehour'),read('lanterns'),{seed:'Architecture-55',p:[-278.623,278.542]},
  ...campus.buildings.filter(b=>['pavilion','arts'].includes(b.campus.role))
    .map(b=>({seed:'Halcyon',p:b.campus.centre}))]
// Keep the reviewed framing for these rooms. The four bathing visits
// also need to start within reach of the mixer, even at the widest angle.
const reviewed={
  bed:[0,'p0/0/0/ward/2t~bbaaaba/lot3-1',1,53.825676,76.119148,-1.227203,.478552],
  recordSleeve:[0,'p0/0/0/ward/2t~bbaaaba/lot3-1',5,63.185676,64.159148,.436962,.559701],
  speaker:[0,'p0/0/0/ward/2t~bbaaaba/lot5-0',1,64.039262,129.054266,-.351793,.263217],
  throwPillow:[0,'p0/0/0/ward/2t~bbaaaba/lot5-0',1,64.559262,127.494266,-2.746288,.336779],
  shower:[0,'p0/0/0/ward/2t~bbaaaba/lot5-0',1,55.979262,135.814266,-2.967608,-.023],
  showerBath:[0,'p0/0/0/ward/2t~bbaaaba/lot5-0',4,50.120579,135.331538,-1.360689,.022],
  bathtub:[0,'p0/0/0/ward/2t~bbaaabb/lot6-0',1,2.427808,145.029514,-1.414596,.383],
  showerHead:[0,'p0/0/0/ward/2t~bbaaaba/lot3-1',1,57.800694,79.339659,-.896723,.003]
}
const best=new Map(),tries=new Map(),round=n=>Number(n.toFixed(6))
for(const [site,start] of sites.entries()){
  const land=new Land(new World(start.seed)),g=new Game({...start,yaw:0},{mode:'explore',nonce:47})
  const data=land.generate(...start.p.map(tile),0)
  g.integrate(data)
  g.readyAtSpawn(false)
  for(const base of data.rooms)for(let level=0;level<(base.stairs?.levels||1);level++){
    const r=g.space.level(base,level)
    if(!r?.fittings?.length)continue
    const door=data.doors.find(d=>d.id===base.id)
    const installed=[],mesh=roomBatch(r,false,null,0,null,{installed})
    const keys=new Set(installed.map(row=>row.selector.split('.')[1]))
    const study={room:r,batches:[mesh],door,installed}
    let grid
    for(const key of keys){
      const fixed=reviewed[key]
      if(fixed&&(site!==fixed[0]||base.id!==fixed[1]||level!==fixed[2]))continue
      const score=best.get(key)?.pixels||0,n=tries.get(key)||0
      if(score>1650||score>185&&n>=4||score>=36&&n>=10)continue
      if(!grid){
        const entry=level?r.door:add(r.door,door.out,-.87)
        grid=walkingGrid(livingSpace(r,r.garage),entry)
        if(!grid.walk(r.fittings))break
      }
      tries.set(key,n+1)
      const {selected:v}=focusInstallation(study,key)
      if(fixed){
        const [,,,x,z,yaw,pitch]=fixed,eye=[x,z]
        const target=add(eye,facing(yaw),1)
        const selected={...v,eye,target,height:1.569,focus:1.569-Math.tan(pitch),fov:57}
        const pixels=visiblePixels({...study,selected},224,126)
        const flat=unitAt(r,eye)
        best.set(key,{pixels,row:[...fixed,base.name+(flat?' · '+unitName(flat):'')]})
        continue
      }
      // Show two different uses of the mechanism. Approach from the
      // public side and leave the leaf directly under the centre ray.
      if(key==='pocketDoor'||key==='slidingDoor'){
        const role=key==='pocketDoor'?'studioApartment':'treatment'
        const f=r.pockets?.find(d=>d.role===role)
        if(!f)continue
        v.eye=add(add(f.p,f.out,2.174),f.u,.735)
        v.target=add(f.p,f.u,-.074)
        v.focus=1.372
      }
      const {target,focus}=v
      const steps=key==='pocketDoor'||key==='slidingDoor'?[[0,0],[0,.232],[-.314,.318]]:
        [[0,0],[0,.43],[.52,.21],[-.52,.21],[0,.84],[.83,-.12],[-.83,-.12]]
      for(const [side,step] of steps){
        if(side||step){
          if((best.get(key)?.pixels||0)>196)break
        }
        const [x,z]=sub(target,v.eye),length=Math.hypot(x,z)
        if(length<.1)continue
        const q=[v.eye[0]+(x*step-z*side)/length,v.eye[1]+(z*step+x*side)/length]
        const point=grid.approach({p:q,entrance:q,u:r.u,w:.56,d:.56})
        if(!point||dist2(point,q)>.41**2)continue
        const p=point.map(round)
        if(g.space.room(p,r.y)!==r||g.space.solid(p,r.y,.36)||dist(p,target)<.47)continue
        const yaw=round(heading(sub(target,p)))
        const pitch=round(clamp(Math.atan2(1.569-focus,dist(p,target)),-1,1.1))
        if(key==='pocketDoor'||key==='slidingDoor'||key==='recessedPull'){
          const actor={space:g.space,doorTimers:{},p,y:r.y,camYaw:yaw,pitch}
          const view={...interactionView(actor),y:r.y+1.569}
          if(!r.pockets.some(f=>doorTarget(actor,view,f)&&doorTarget(actor,interactionView(actor),f)))continue
        }
        const selected={...v,eye:p,height:1.569,focus:1.569-dist(p,target)*Math.tan(pitch),fov:57}
        const pixels=visiblePixels({...study,selected},224,126)
        if(pixels>(best.get(key)?.pixels||0)){
          const flat=unitAt(r,p)
          const address=base.name+(flat?' · '+unitName(flat):'')
          best.set(key,{pixels,row:[site,base.id,level,...p,yaw,pitch,address]})
        }
      }
    }
  }
  console.log(start.seed,site,best.size,'views')
}

const matches=Object.keys(installationCatalog).sort().map(k=>[k,best.get(k)?.pixels||0])
const weakest=matches.filter(([,n])=>n<65)
console.log('Small details',weakest)
if(process.argv[2]!=='--record'||weakest.some(([,n])=>n<18))throw Error('Review views before recording with --record')
const lines=matches.map(([key])=>'  '+key+':'+JSON.stringify(best.get(key).row))
const anchors=sites.map(({seed,p})=>[seed,...p])
const code='// Generated from live rooms by node tools/field-visits.mjs --record.\n'+
  'export const neighbourhoods=[\n  '+anchors.map(a=>JSON.stringify(a)).join(',\n  ')+'\n]\n\n'+
  '// Neighbourhood, parcel, level, player x and z, yaw, pitch, address.\n'+
  'export const destinations={\n'+lines.join(',\n')+'\n}\n'
writeFileSync(new URL('../src/field-addresses.js',import.meta.url),code)
