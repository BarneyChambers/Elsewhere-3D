// Offline field atlas. This runs the complete clearance solve once. The game
// and multiplayer servers only need a local window, never this export.
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {World} from '../Elsewhere/src/world.js'
import {coastalPlaces} from '../Elsewhere/src/coast.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {stockAt} from '../src/underworld-train.js'
import {items} from '../src/items.js'
import {dist} from '../src/geo.js'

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
const edges=net.tunnels.map(({underworld:m,p})=>{
  const a=ids.get(m.from),b=ids.get(m.to),line=ref.get(m.line.id)
  const length=Math.round(64+p.reduce((d,q,i)=>i?d+Math.hypot(dist(q,p[i-1]),m.heights[i]-m.heights[i-1]):0,0))
  return {a,b,line,length,path:p.map(round),lining:m.lining}
})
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
const data=JSON.stringify({seed,city:city.name,stations,lines,edges,version:net.version,generator:GENERATOR_ID.slice(0,8)})
const template=await readFile(new URL('./underworld.html',import.meta.url),'utf8')
await mkdir('dist',{recursive:true})
await writeFile('dist/Underworld.html',template.replace('/*SURVEY*/',()=>data.replaceAll('<','\\u003c')))
console.log('dist/Underworld.html · '+city.name+' · '+stations.length+' stations · '+edges.length+' bores')
