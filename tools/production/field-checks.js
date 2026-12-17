import {World} from '../../Elsewhere/src/world.js'
import {installationCatalog} from '../../Elsewhere/src/installation.js'
import {Game} from '../../src/game.js'
import {Land} from '../../src/tiles.js'
import {roomBatch} from '../../src/interior.js'
import {add,dist2,facing,tile} from '../../src/geo.js'
import {walkingGrid} from '../../src/floor-space.js'
import {livingSpace} from '../../src/garage-space.js'
import {fieldAddress,interiorRun,visitRun,positionVisit} from '../../src/benchmark-camera.js'
import {stairVisits} from '../../src/stair-visits.js'
import {stairCatalog} from '../../Elsewhere/src/stair-concepts.js'
import {stairInspection,stairOutline} from '../stair-selection.js'
import {visiblePixels} from '../inspection-projection.js'
import {showerReach} from '../../src/shower.js'
import {interactionView,doorTarget,objectTarget} from '../../src/targeting.js'

function requireView(ok,why){
  if(!ok)throw Error(why)
}

// The same module runs under Node and in the browser bundle. Include the
// actual placed furniture so an unobstructed view of a different example
// on the same floor cannot hide disagreement between the two engines.
export function fieldChecks(progress){
  const sites=new Map(),floors={},views={},errors=[]
  const details=Object.entries(stairCatalog).map(([key,id])=>['stair.'+key,id])
  const entries=[...Object.entries(installationCatalog),...stairVisits,...details]
  for(const [key,id] of entries){
    try{
      progress?.(key)
      const stair=stairVisits.has(key),detail=key.startsWith('stair.')&&key.slice(6)
      const visit=stair?key:(detail?'stair-aat-':'aat-')+id,run=visitRun(visit)
      requireView(run&&run.mode==='explore'&&!run.benchmark&&!!interiorRun(visit)===stair,'unexpected game mode')
      const code=JSON.stringify([run.seed,run.point])
      if(!sites.has(code)){
        const start={seed:run.seed,p:run.point,yaw:0},g=new Game(start,run)
        // Browser workers also rasterise the ground mask. A zero-sized
        // canvas fails before the first room is returned.
        const data=new Land(new World(run.seed)).generate(...run.point.map(tile),128)
        g.integrate(data)
        g.readyAtSpawn(false)
        sites.set(code,{g,data})
      }
      const {g,data}=sites.get(code)
      positionVisit(g,visit)
      const r=g.room,place=g.seed+'/'+r.id
      const base=data.rooms.find(b=>b.id===(r.stairs?.id||r.id))
      requireView(base?.name&&fieldAddress(visit)?.startsWith(base.name+' · '),'address mismatch')
      requireView(g.walkView&&!g.space.solid(g.p,r.y,.36),'standing room')
      if(['shower','showerBath','bathtub','showerHead'].includes(key)){
        const tap=g.prompt?.item
        requireView(tap?.type==='shower'&&g.prompt.label==='Run shower','mixer out of reach')
        const eye={...interactionView(g),y:r.y+1.569}
        requireView(objectTarget(g,eye,tap,'fixture',showerReach),'mixer missed by the first-person camera')
        requireView(tap.bath===(key==='bathtub'||key==='showerBath')&&tap.levelEntry===(key==='showerHead'),
          'wrong washing fixture')
      }
      if(key==='pocketDoor'||key==='slidingDoor'||key==='recessedPull'){
        const view={...interactionView(g),y:r.y+1.569}
        const f=r.pockets?.find(f=>doorTarget(g,view,f))
        requireView(f&&g.prompt?.item===f,'door out of reach')
        if(key==='pocketDoor')requireView(f.role==='studioApartment','missing studio entrance')
        if(key==='slidingDoor')requireView(f.role==='treatment','missing consulting room')
      }
      floors[place]??=r.fittings.map(f=>[f.type,...f.p,...f.u,f.w,f.d,f.h])
      const entry=r.level?r.door:add(r.door,data.doors.find(d=>d.id===r.id).out,-.87)
      const grid=walkingGrid(livingSpace(r,r.garage),entry)
      requireView(grid.walk(r.fittings),'blocked route')
      const at=grid.approach({p:g.p,u:r.u,entrance:g.p,w:.56,d:.56})
      requireView(at&&dist2(at,g.p)<.41**2,'player cut off')
      const installed=[],trace=detail?stairInspection():stair?{stairOutline:[]}:{installed}
      const batch=roomBatch(r,false,null,0,null,trace)
      const outline=detail?stairOutline(trace,detail):stair?trace.stairOutline:[]
      for(const f of installed)if(f.id===String(id))for(let i=0;i<f.count;i++)outline.push(f.first+i)
      requireView(outline.length,'missing geometry')
      const selected={eye:g.p,target:add(g.p,facing(g.yaw),1),height:1.569,focus:1.569-Math.tan(g.pitch),outline,fov:57}
      const pixels=visiblePixels({room:r,selected,batches:[batch]},224,126)
      views[key]={place,pixels}
      requireView(pixels>=(stair?120:18),'only '+pixels+' visible pixels')
    }catch(error){
      errors.push(key+' · '+error.message)
    }
  }
  return {neighbourhoods:sites.size,floors,views,errors}
}

export function differences(reference,actual){
  const errors=actual.errors.slice()
  for(const [name,rows] of Object.entries(reference.floors)){
    const list=actual.floors[name]
    if(!list||list.length!==rows.length){
      errors.push(name+' · expected '+rows.length+' fittings, found '+(list?.length??0))
      continue
    }
    for(const [i,row] of rows.entries()){
      if(row[0]!==list[i][0]||row.some((v,j)=>j&&!(Math.abs(v-list[i][j])<.0001))){
        errors.push(name+' · '+row[0]+' at '+i+' differs')
        break
      }
    }
  }
  for(const [key,view] of Object.entries(reference.views)){
    const match=actual.views[key]
    if(!match||view.place!==match.place||Math.abs(view.pixels-match.pixels)>Math.max(3,view.pixels*.015))
      errors.push(key+' · view differs at '+view.place)
  }
  return errors
}
