import {airframes,liveries} from './airframes.js'
import {nearestFacilities} from '../Elsewhere/src/facilities.js'
import {add,bounds,dist,hash,heading,lerp,normal,pad,roll,segDist2,sub,unit} from './geo.js'

const cache=new WeakMap()
const nodeKey=p=>Math.round(p[0]*100)+','+Math.round(p[1]*100)

// Run a single multi-source shortest path search over the mapped taxiway
// junctions. All stands at this airport share the tree. Each route stops on
// the runway facing the longer clear stretch, even at a mid-strip turnoff.
function departures(strips,taxis){
  const nodes=new Map(),queue=new Set()
  function vertex(p){
    const key=nodeKey(p)
    if(!nodes.has(key))nodes.set(key,{p,edges:[],cost:Infinity})
    return nodes.get(key)
  }
  for(const f of taxis)for(let i=1;i<f.p.length;i++){
    const a=vertex(f.p[i-1]),b=vertex(f.p[i])
    if(a!==b){a.edges.push(b);b.edges.push(a)}
  }
  for(const f of strips){
    const a=f.p[0],b=f.p.at(-1)
    for(const p of f.p){
      const n=vertex(p)
      if(!n.edges.length)continue
      const end=dist(a,p)>dist(b,p)?0:1
      n.target={end:end?b:a,ref:f.tags.ref?.split('/')[1-end]}
      n.cost=0;queue.add(n)
    }
  }
  while(queue.size){
    let next
    for(const n of queue)if(!next||n.cost<next.cost)next=n
    queue.delete(next)
    for(const n of next.edges){
      const d=next.cost+dist(n.p,next.p)
      if(d>=n.cost)continue
      n.cost=d;n.next=next;queue.add(n)
    }
  }
  return (stand,p)=>{
    let n=nodes.get(nodeKey(stand.p[0]))
    if(!n||!Number.isFinite(n.cost))return
    const points=[]
    function via(q){
      if(dist(points.at(-1)||p,q)>.15)points.push(q)
    }
    for(let i=stand.p.length-2;i>0;i--)via(stand.p[i])
    for(;n.next;n=n.next)via(n.p)
    via(n.p)
    return {...n.target,points}
  }
}

// The lead-in on large airports stops well short of the actual gate.
// Bring the aircraft forward to meet the bridge, keeping clear of any
// projecting concourse beside that gate and of the neighbouring wings.
function clearance(p,buildings){
  let d=Infinity
  for(const f of buildings){
    for(let i=0,j=f.p.length-1;i<f.p.length;j=i++)d=Math.min(d,segDist2(p,f.p[i],f.p[j]))
  }
  return Math.sqrt(d)
}

export function airportPlan(site){
  const zone=site.zone
  if(cache.has(zone))return cache.get(zone)
  const fs=site.features,byId=new Map(fs.map(f=>[f.id,f]))
  const collect=kind=>fs.filter(f=>f.tags.aeroway===kind)
  const runways=collect('runway'),taxis=collect('taxiway'),stands=collect('parking_position')
  const gates=collect('gate'),hangars=collect('hangar'),terminals=collect('terminal')
  const buildings=fs.filter(f=>f.tags.building)
  const planes=[],bays=[],stands3d=new Map(),route=departures(runways,taxis)
  const y=Number(zone.tags.ele)||0,water=zone.aviation.surface==='water'
  const length=Math.max(...runways.map(f=>dist(f.p[0],f.p.at(-1))))
  function park(stand,p,u,space,gate,hangar){
    const id=stand.id+'/plane',seed=hash(id+zone.aviation.code)
    const type=space>41&&length>1460&&roll(seed,1)>.36?'solstice':
      space>29&&length>1120?'prism':space>22&&length>788?'tern':'lark'
    const model=airframes[type]
    if(gate){
      for(let setback=model.length*.53+10;setback<dist(gate.p[0],p);setback+=6){
        const q=add(gate.p[0],u,setback)
        if(clearance(q,buildings)<Math.max(model.length,model.span)*.51+2)continue
        p=q;break
      }
    }
    const plane={id,p,u,y,type,paint:seed%liveries.length,yaw:heading(u),stand:gate?.tags.ref||stand.tags.ref,
      field:zone.tags.ref,route:route(stand,p)}
    if(water)plane.floats=true
    // A mixed apron has nose-in gates and drive-through stands. Use a
    // nose-in gate only where the lead-in has room for two pushback arcs.
    if(gate&&plane.route&&!model.prop&&space>29&&dist(gate.p[0],p)<model.length*.53+14&&
        dist(p,plane.route.points[0])>model.length*2.4+12&&roll(seed,6)<.71){
      const radius=15.6,start=add(p,u,model.length+9),corner=add(start,u,radius)
      const turn=add(corner,normal(u),roll(seed,7)<.5?-radius:radius),exit=add(corner,u,radius)
      // A projecting concourse beside a recessed gate can occupy the turn.
      // Leave that bay nose-out when the turn's swept disc is obstructed.
      if(clearance(corner,buildings)>radius+Math.max(model.length,model.span)*.5+2){
        plane.route.pushback={start,corner,turn,exit}
        plane.u=[-u[0],-u[1]];plane.yaw=heading(plane.u)
      }
    }
    const boarding=gate?.boardingId&&byId.get(gate.boardingId)
    planes.push(plane);bays.push({plane,gate,hangar,outward:u,boarding})
    if(gate){
      const stop=add(p,u,model.length*-.465)
      const path=stand.p.slice(0,-1).concat([stop])
      const apron={from:gate.p[0],to:stand.p.at(-1),width:Math.min(94,Math.max(28,space*1.19)),model}
      stands3d.set(stand.id,{...stand,p:path,apron,box:pad(bounds([...path,apron.from]),apron.width*.56)})
    }
  }
  for(const f of stands){
    const end=f.p.at(-1),u=unit(sub(f.p.at(-2),end))
    const gate=gates.find(g=>g.standId===f.id)
    const lead=dist(f.p[0],end)
    let span=gate?lead*.85:lead*.9
    // Use the lateral separation of lead-ins, not the distance between
    // their ends. Adjacent gates can be staggered by an entire concourse.
    for(const other of stands)if(other!==f){
      const d=sub(other.p.at(-1),end)
      span=Math.min(span,Math.abs(d[0]*u[1]-d[1]*u[0])*.9)
    }
    const p=gate?end:lerp(f.p[0],end,water?.62:.94)
    park(f,p,u,water?0:span,gate)
  }
  for(const f of hangars){
    const stand=byId.get(zone.id+'/taxi/'+f.id.split('/').at(-1))
    if(!stand)continue
    const [,a,,,b]=f.p,w=dist(f.p[0],f.p[2]),depth=dist(a,b)
    const u=unit(sub(a,b))
    const position=depth<42&&f===hangars.at(-1)?add(a,u,Math.min(4,dist(stand.p[0],a)*.17)):lerp(a,b,.4)
    park(stand,position,u,Math.min(.797*w,.789*depth),null,f)
  }
  const plan={zone,fs,byId,runways,taxis,terminals,hangars,gates,planes,bays,y,stands3d}
  cache.set(zone,plan)
  return plan
}

export function fieldPlan(world,zone){
  if(cache.has(zone))return cache.get(zone)
  const site=world.facilitiesIn(zone.box).find(s=>s.id===zone.id)
  return site&&airportPlan(site)
}

// This query is invoked by the map's explicit find-airport action in a
// worker. Placing the pin at the first stand leads directly to a flyable
// plane instead of the geometric centre of a multi-kilometre runway.
export function findAirfield(world,p,terminal=false,departed=[]){
  const empty=new Set(departed)
  let found,distance=Infinity
  // Use the atlas' distance-ordered host index so remote airstrips can
  // still find a passenger field without generating every town in range.
  for(const radius of [48000,220000,650000,1400000]){
    for(const site of nearestFacilities(world,p,radius,()=>Math.min(distance,radius))){
      if(!site.aviation?.runways||site.aviation.status==='disused'||site.aviation.surface==='water'||terminal&&!site.terminal)continue
      const plan=airportPlan(site)
      const plane=terminal&&plan.planes.find(v=>!empty.has(v.id)&&!airframes[v.type].prop)||plan.planes.find(v=>!empty.has(v.id))
      if(!plane)continue
      const d=dist(plane.p,p)
      if(d>=distance)continue
      distance=d
      const frame=airframes[plane.type],side=normal(plane.u)
      const approach=add(add(plane.p,plane.u,frame.length*.261),side,-frame.body*.5-2.55)
      found={id:plane.id,terminal:!!site.terminal,p:plane.p,y:plane.y,approach,yaw:heading(side),name:plan.zone.tags.name,code:plane.field,stand:plane.stand,plane:frame.name}
    }
    if(distance<radius)break
  }
  return found
}
