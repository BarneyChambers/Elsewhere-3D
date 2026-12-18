import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {dist2,segDist2,tile,HALF} from './geo.js'

// A frozen local scene, never a save. Regenerate static geometry by address.
// Keep exact doubles, including the rebased, post-collision render camera.
export const sceneFormat='elsewhere3d.scene/1'
export const sceneRadius=40
export const sceneLimit=192*1024
export const actorLimit=40
export const wallLimit=128
const point=p=>[p[0],p[1]]
const near=(p,q)=>Math.max(Math.abs(p[0]-q[0]),Math.abs(p[1]-q[1]))<=sceneRadius
const localWall=(w,p)=>segDist2(p,w.a,w.b)<=2*sceneRadius**2
const revision=id=>/^[a-f0-9]{40,64}(?:-modified)?$/.test(id)?id:'development'

function actor(z,space){
  const row={
    id:z.id,p:point(z.p),y:z.floorY??z.y??space.height(z.p),yaw:z.yaw,hp:z.hp,speed:z.speed,
    alert:z.alert,attack:z.attack,sight:!!z.see,forced:!!z.force,dormant:!!z.dormant
  }
  for(const key of ['memory','rally','search','home'])if(z[key])row[key]=point(z[key])
  for(const key of ['memoryY','rallyY','searchUntil','wait','stagger'])if(Number.isFinite(z[key]))row[key]=z[key]
  return row
}

export function sceneProbe(space,p,reference){
  if(!space.get(p))return null
  const surface=space.height(p,reference),floor=space.ground(p,reference)
  return {p:point(p),surface,floor,wet:space.water(p,reference),blocked:space.solid(p,floor)}
}

function probes(g){
  const readings=[]
  for(const x of [-3,0,3])for(const z of [-3,0,3]){
    const row=sceneProbe(g.space,[g.p[0]+x,g.p[1]+z],g.y)
    if(row)readings.push(row)
  }
  return readings
}

export function captureScene(g,view,release={}){
  if(!g?.ready||g.serverReplica||!view?.cam)throw Error('Pause an active solo game to capture a scene.')
  const {cam,origin}=view
  const tiles=[],doors=new Map(),space=g.space
  for(const d of space.sectors.values()){
    const distance=Math.max(Math.abs(g.p[0]-d.origin[0]),Math.abs(g.p[1]-d.origin[1]))
    if(distance>sceneRadius+HALF&&!d.solids.some(w=>localWall(w,g.p)))continue
    const x=tile(d.origin[0]),z=tile(d.origin[1])
    if(Math.abs(x-tile(g.p[0]))>1||Math.abs(z-tile(g.p[1]))>1)continue
    tiles.push([x,z])
    for(const s of d.solids){
      if(!s.door||!localWall(s,g.p))continue
      const open=space.open.has(s.door)&&!space.blocked.has(s.door)
      const phase=s.pocket&&space.panelPhase?space.panelPhase(s.door,open):Number(open)
      if(open||phase)doors.set(s.door,{id:s.door,open,phase})
    }
  }
  const actors=g.enemies.filter(z=>near(g.p,z.p)).sort((a,b)=>dist2(g.p,a.p)-dist2(g.p,b.p))
  const walls=space.dynamic.filter(w=>localWall(w,g.p))
  const data={
    format:sceneFormat,generator:GENERATOR_ID,source:revision(release.source),atlas:revision(release.atlas),
    seed:g.seed,nonce:g.nonce,mode:g.mode,clock:g.clock,time:g.time,
    player:{p:point(g.p),y:g.y,yaw:g.yaw,camYaw:g.camYaw,pitch:g.pitch},
    camera:{origin:point(origin),position:cam.position.toArray(),rotation:cam.quaternion.toArray(),
      fov:cam.fov,aspect:cam.aspect,near:cam.near,far:cam.far,zoom:cam.zoom},
    tiles,doors:[...doors.values()],probes:probes(g),
    actors:actors.slice(0,actorLimit).map(z=>actor(z,space)),actorCount:actors.length,
    moving:walls.slice(0,wallLimit).map(w=>({a:point(w.a),b:point(w.b),y:w.y,h:w.h,r:w.r})),wallCount:walls.length
  }
  const json=JSON.stringify(data)
  if(new TextEncoder().encode(json).length>sceneLimit)throw Error('Scene exceeds 192 KiB. Move to a clearer position.')
  return json
}
