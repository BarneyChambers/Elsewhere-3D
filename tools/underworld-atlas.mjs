// Offline field atlas. This runs the complete clearance solve once. The game
// and multiplayer servers only need a local window, never this export.
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {World} from '../Elsewhere/src/world.js'
import {coastalPlaces} from '../Elsewhere/src/coast.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {stockAt} from '../src/underworld-train.js'
import {works,branchFrame,buildBranch} from '../src/underworld-branch.js'
import {BatchLayout} from '../src/mesh.js'
import {addStock} from '../src/local-stock.js'
import {items} from '../src/items.js'
import {bounds,dist,dot,hash,sub} from '../src/geo.js'

const args=process.argv.slice(2)
const seed=args.find(x=>!x.startsWith('--'))||'Halcyon'
const w=new World(seed)
const city=args.includes('--bay')?coastalPlaces(w).find(t=>t.metro):w.home
const net=w.underworld(city)
if(!net)throw Error('No underground railway in '+city.name)
const ids=new Map(net.stations.map((s,i)=>[s.id,i]))
const ref=new Map(net.lines.map((l,i)=>[l.id,i]))
const round=p=>p.map(Math.round)
const stations=net.stations.map(s=>{
  const ground=w.groundAt(...s.centre)
  const decks=s.platforms.map(l=>({
    line:ref.get(l.line.id),depth:Math.round(ground-l.y-.3),cars:stockAt(s,l)?.cars.length??0
  }))
  return {name:s.name,p:round(s.centre),style:s.style,history:s.history,year:s.year,capacity:s.capacity,decks}
})
const lines=net.lines.map(l=>({ref:l.ref,name:l.name,type:l.type,year:l.year,colour:l.colour,loop:l.loop,stops:l.stops.map(id=>ids.get(id))}))

// Trace the game's own walk surfaces on both levels. The layout pass
// emits no vertex buffers. Co-located stair flights share a single mark.
function sitePlan(f){
  const {branch,mid,u,v}=branchFrame(f)
  const point=p=>{
    const d=sub(p,branch.portals[0].p)
    return [dot(d,u),dot(d,v)].map(n=>Math.round(n*10)/10)
  }
  const layers=[0,1].map(()=>({rooms:[],stairs:[],cases:[],plant:[]}))
  const layer=y=>layers[+(y<mid-.5)]
  const rewards=[]
  const tile={box:f.box,base:new BatchLayout(),near:new BatchLayout(),underground:[],
    lights:[],spawns:[],owns:()=>true,label(){},solid(){},
    obstacle(p,axis,w,d,y){if(w>=3)layer(y).plant.push([...point(p),w,d])},
    loot(id,p,y,kind,name,room,meta){
      layer(y).cases.push(point(p))
      const stock=addStock({id,...meta},{},hash(seed))
      for(const k of Object.keys(stock))if(items[k].exclusive||items[k].slot==='gun')rewards.push(items[k].name)
    }
  }
  buildBranch(tile,f)
  for(const {p,structure:{start,end}} of tile.underground){
    const deck=layer(end??start),rect=bounds(p.map(point))
    if(end===undefined)deck.rooms.push(rect)
    else if(!deck.stairs.some(r=>r[0]===rect[0]))deck.stairs.push(rect)
  }
  return {layers,door:point(tile.metroDoors[0].p),guards:tile.spawns.length,rewards}
}
const edges=net.tunnels.map(f=>{
  const {underworld:m,p}=f
  const a=ids.get(m.from),b=ids.get(m.to),line=ref.get(m.line.id)
  // Measure the graded track before rounding the displayed coordinates.
  // Each centre lies another 32 metres beyond its end of the bore.
  const along=[32]
  for(let i=1;i<p.length;i++)along.push(along[i-1]+Math.hypot(dist(p[i],p[i-1]),m.heights[i]-m.heights[i-1]))
  const total=along.at(-1)+32
  const edge={a,b,line,length:Math.round(total),path:p.map(round),lining:m.lining}
  if(m.branch){
    const {i,side,depth,type,code,portals}=m.branch
    edge.branch={code,type,side,depth,...sitePlan(f),portals:portals.map(({p,t})=>{
      const from=along[i-1]+t*(along[i]-along[i-1])
      return {p:p.map(n=>Math.round(n*100)/100),from:Math.round(from),to:Math.round(total-from)}
    })}
    if(seed==='Halcyon'&&city===w.home){
      if(code==='B-07'&&m.line.ref==='U9')edge.branch.visit='metro-bunker'
      if(code==='L-25'&&m.line.ref==='U12')edge.branch.visit='metro-lab'
    }
  }
  return edge
})
const services=Object.fromEntries(Object.entries(works).map(([key,[name,section,store,colour]])=>
  [key,{name,section,store,colour:'#'+colour.toString(16).padStart(6,'0')}]))
// Optional, spoiler-gated layer from a complete Survival sweep. A stale
// report or even a single unvisited station would bias the rankings.
const input=args.find(a=>a.startsWith('--walk='))?.slice(7)
if(input){
  const {generator,results}=JSON.parse(await readFile(input,'utf8'))
  if(generator!==GENERATOR_ID||results.length!==stations.length)
    throw Error('Expected a complete walk for this generator and city')
  for(const r of results){
    const s=stations[ids.get(r.id)]
    if(!s||s.loot||r.seed!==seed||r.error||r.name!==s.name||!r.cases||!r.items)
      throw Error('Mismatched or failed station walk at '+r.id)
    const guns=Object.entries(r.items).filter(([k])=>items[k]?.slot==='gun')
    s.loot={infected:r.slots,cases:r.containers,arms:r.cases.vaultArms??0,
      ammo:r.items.ammo??0,kits:r.items.kit??0,guns:guns.reduce((n,[,v])=>n+v,0),
      names:guns.map(([id,n])=>items[id].name+(n>1?' × '+n:'')),entry:round(r.entry)}
  }
}
const data=JSON.stringify({seed,city:city.name,stations,lines,edges,services,surveyVersion:2,version:net.version,generator:GENERATOR_ID.slice(0,8)})
const template=await readFile(new URL('./underworld.html',import.meta.url),'utf8')
await mkdir('dist',{recursive:true})
await writeFile('dist/Underworld.html',template.replace('/*SURVEY*/',()=>data.replaceAll('<','\\u003c')))
console.log('dist/Underworld.html · '+city.name+' · '+stations.length+' stations · '+edges.length+' bores · '+edges.filter(e=>e.branch).length+' branches')
