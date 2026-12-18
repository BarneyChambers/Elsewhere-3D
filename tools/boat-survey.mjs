// Read-only discovery using the same generator, worker packet and contacts
// as play. Example: node tools/boat-survey.mjs --seed Halcyon --tier epic
import {parseArgs} from 'node:util'
import {pathToFileURL} from 'node:url'
import {World,boatSites} from '../Elsewhere/src/index.js'
import {coastalPlaces} from '../Elsewhere/src/coast.js'
import {boatCode,boatTiers} from '../src/boats/catalogue.js'
import {boatPlan} from '../src/boats/plan.js'
import {boatSpawns,boatSwimStart,berthOrder} from '../src/boat-sites.js'
import {Land,transferList} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {centerBox,dist,dist2,heading,sub,tile,tileKey} from '../src/geo.js'

function activate(space,land,[x,z]){
  // Leave one metre for the final beam fit either side of the chart point.
  const needed=new Set()
  for(let i=tile(x-18);i<=tile(x+18);i++)for(let j=tile(z-18);j<=tile(z+18);j++){
    const id=tileKey(i,j)
    needed.add(id)
    if(space.sectors.has(id))continue
    const packet=land.generate(i,j,0,'coarse')
    space.add(structuredClone(packet,{transfer:transferList(packet)}))
  }
  for(const id of space.sectors.keys())if(!needed.has(id))space.remove(id)
}

function verify(space,source){
  const owner=[...space.sectors.values()].find(d=>d.boatSites?.some(s=>s.id===source.id))
  if(!owner)return
  const b=boatSpawns(space,owner).find(b=>b.id===source.id)
  if(!b)return
  const plan=boatPlan(b.order),landing=b.boarding
  const start=landing?
    {point:landing.p,y:landing.y,headingIn:heading(sub(b.p,landing.p)),from:'land'}:
    swimStart(space,source,plan)
  if(!start)return
  return {id:b.id,owner:owner.key,site:b.site,water:b.water,name:plan.name,tier:plan.tier,
    order:b.order,code:boatCode(b.order),p:b.p,y:b.y,yaw:b.yaw,depth:b.depth,draft:plan.draft,start}
}

function swimStart(space,source,plan){
  const q=boatSwimStart(space,source,plan)
  if(!q)return
  return {point:q.p,y:q.y,headingIn:q.yaw,from:source.offshore?'water':'bank',
    ladderApproach:q.swimmer,metres:dist(q.p,q.swimmer)}
}

export function surveyBoats({seed='Halcyon',near,radius=260,limit=12,tier,site,water}={}){
  if(typeof seed!=='string'||!seed||seed.length>80)throw Error('Expected a world seed of 1–80 characters')
  if(near&&(!Array.isArray(near)||near.length!==2||!near.every(Number.isFinite)))throw Error('Expected --near=EAST,SOUTH in metres')
  if(!(Number.isFinite(radius)&&radius>0&&radius<=16852))throw Error('Expected a positive radius up to 16852 metres')
  if(!Number.isSafeInteger(limit)||limit<1)throw Error('Expected a positive integer limit')
  if(tier&&!boatTiers.includes(tier))throw Error('Unknown tier')
  if(site&&!['marina','harbour','pier','fishing','mooring'].includes(site))throw Error('Unknown site')
  if(water&&!['sea','river','lake'].includes(water))throw Error('Unknown water type')
  const world=new World(seed),land=new Land(world),space=new Space()
  const origin=near??coastalPlaces(world).find(t=>t.port)?.coast.shore
  if(!origin)throw Error('No coastal port found. Supply --near=EAST,SOUTH')
  const options=boatSites(world,centerBox(origin,radius))
    .filter(s=>dist2(s.p,origin)<=radius*radius&&(!site||s.site===site)&&(!water||s.water===water)&&
      (!tier||boatPlan(berthOrder(s))?.tier===tier))
    .sort((a,b)=>dist2(a.p,origin)-dist2(b.p,origin))
  const boats=[]
  let checked=0
  for(const s of options){
    activate(space,land,s.p)
    const result=verify(space,s)
    checked++
    if(result)boats.push(result)
    if(boats.length>=limit)break
  }
  return {seed,origin,radius,tier,site,water,charted:options.length,checked,boats}
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const string={type:'string'}
    const {values:v}=parseArgs({options:{seed:string,near:string,radius:string,limit:string,tier:string,site:string,water:string}})
    if(v.near!==undefined)v.near=v.near.split(',').map(s=>s.trim()?Number(s):NaN)
    for(const k of ['radius','limit'])if(v[k]!==undefined)v[k]=Number(v[k])
    console.log(JSON.stringify(surveyBoats(v),null,2))
  }catch(error){
    console.error(error.message)
    process.exitCode=1
  }
}
