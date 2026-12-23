import { findSites } from '../Elsewhere/src/network.js'
import { land } from '../Elsewhere/src/terrain.js'
import { random, hash, centerBox, dist2, lane, inside, inShape, add, sub, heading, normal, segments, water, unit, dist, dot, segDist2, lerp } from './geo.js'

export function randomSeed() {
  const [a,b]=crypto.getRandomValues(new Uint32Array(2))
  const stems=['Kestrel','Bracken','Meridian','Rook','Ash','Hollow','Salt','Cinder','Sable','Lichen','Hearth','Sorrel','Ember','Silt','Briar','Cairn']
  return stems[a%stems.length]+'-'+b.toString(36).padStart(6,'0').toUpperCase()
}
export function randomTown(world,r){
  // Pick a location, not a name or a list of prebuilt levels. Avoid forcing every
  // expedition to begin at the origin, which Elsewhere reserves for its home city.
  for(let n=0;n<52;n++){
    const p=[r(-15500000,15500000),r(-14000000,14000000)]
    if(land(world,...p)<.01) continue
    const towns=findSites(world,centerBox(p,36000),1).filter(t=>t.id!=='p0/0/0')
    towns.sort((a,b)=>dist2(p,a.p)-dist2(p,b.p))
    if(towns.length) return towns[0]
  }
  const alternatives=findSites(world,[-66000,-66000,66000,66000],1).filter(t=>t.id!=='p0/0/0')
  return alternatives.length?r.pick(alternatives):world.home
}
export function validLand(p,fs){
  return !fs.some(f=>f.kind==='area' && (f.tags.building || water(f.tags) || f.tags.landuse==='military') && inShape(p,f))
}
function townSpawn(w,town,r,needDoors=false){
  const centre=town.p,box=centerBox(centre,230)
  const fs=w.query(centerBox(centre,310),19)
  const streets=fs.filter(f=>f.kind==='line'&&lane(f.tags)&&!f.tags.bridge&&!f.tags.tunnel)
  const shops=fs.filter(f=>f.tags.shop||f.tags.amenity&&f.tags.name)
  const fronts=fs.filter(f=>f.tags.entrance)
  // A named street can run across an entirely empty town centre. Give
  // ordinary starts another draw before accepting a road with no loot.
  if(needDoors&&!fronts.length)return
  const choices=[]
  for(const f of streets) segments(f,box,(a,b,u,v,start,end,len)=>{
    if(end-start<30)return
    for(const sign of [-1,1]){
      const d=r(5,Math.min(36,(end-start)*.38))
      const p=add(add(a,u,sign===1?start+d:end-d),v,r(-.4,.4))
      if(!validLand(p,fs))continue
      const ahead=add(p,u,sign*35)
      // Prefer a legible, inhabited street with a long, unobstructed sight line.
      const near=fs=>fs.reduce((s,g)=>s+(dist2(g.p[0],ahead)<45**2?1:0),0)
      const score=Math.min(end-start,105)*.05+Math.min(5,near(shops))*.83+Math.min(14,near(fronts))*.4+
        (f.tags.name?1:0)+r(0,9)
      choices.push({p,yaw:heading([u[0]*sign,u[1]*sign]),street:f.tags.name,score})
    }
  })
  choices.sort((a,b)=>b.score-a.score)
  for(const c of choices) {
    const info=w.terrainAt(...c.p)
    if(!info.water&&!info.ocean)return c
  }
  for(let i=0;i<250;i++){
    const p=add(centre,[r(-160,160),r(-160,160)])
    if(!validLand(p,fs))continue
    const info=w.terrainAt(...p)
    if(!info.water&&!info.ocean)return {p,yaw:r(-Math.PI,Math.PI)}
  }
}
// nonce is independent of the map seed. A new survivor in the same seed can have a different start.
export function chooseSpawn(world,nonce,point) {
  const r=random(hash(String(nonce),world.s))
  if(point){
    const towns=findSites(world,centerBox(point,7100),2).concat(findSites(world,centerBox(point,43500),0))
      .sort((a,b)=>dist2(point,a.p)-dist2(point,b.p))
    const terrain=world.terrainAt(...point)
    const town=towns.find(t=>dist(point,t.p)<Math.max(t.extent||t.r,850))
    return {p:point.slice(),yaw:0,town:town?.name||terrain.name,centre:town?.p||point,terrain}
  }
  for(let tries=0;tries<8;tries++) {
    const town=randomTown(world,r),spawn=townSpawn(world,town,r,tries<7)
    if(spawn)return {...spawn,town:town.name,centre:town.p,terrain:world.terrainAt(...spawn.p)}
  }
  throw Error('Could not find a dry starting street. Try another seed.')
}

// Only used when a loaded Horde arena cannot admit even one pursuer.
// The seed and atlas are unchanged. Normal pins, bridges, swim starts
// and explicit camera links are not subject to the dry-land fallback.
export function rallyPoint(world,nonce,point,attempt=0){
  const r=random(hash('rally/'+nonce+'/'+attempt,world.s))
  if(!attempt){
    const towns=findSites(world,centerBox(point,52000),1)
      .sort((a,b)=>dist2(point,a.p)-dist2(point,b.p))
    for(const town of towns.slice(0,4)){
      const spawn=townSpawn(world,town,r)
      if(!spawn||dist2(spawn.p,point)<125**2)continue
      const terrain=world.terrainAt(...spawn.p)
      if(!terrain.water&&!terrain.ocean)return {...spawn,town:town.name,centre:town.p,terrain}
    }
  }
  return chooseSpawn(world,r.int(0,2147483646))
}
