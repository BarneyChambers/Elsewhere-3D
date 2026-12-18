// Read-only discovery using the same generator, worker packet and contacts
// as play. Example: node tools/boat-survey.mjs --seed Halcyon --tier epic
import assert from 'node:assert/strict'
import {parseArgs} from 'node:util'
import {pathToFileURL} from 'node:url'
import {World,boatSites} from '../Elsewhere/src/index.js'
import {coastalPlaces} from '../Elsewhere/src/coast.js'
import {boatCode,boatTiers} from '../src/boats/catalogue.js'
import {boatPlan} from '../src/boats/plan.js'
import {boatSpawns,boatSwimStart,berthOrder} from '../src/boat-sites.js'
import {Land,transferList} from '../src/tiles.js'
import {Game} from '../src/game.js'
import {choiceIntent,cycleChoice} from '../src/interaction-choice.js'
import {validFleet} from '../src/boats/records.js'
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

// With --board, replay a first arrival independently of the static
// survey. Include live parked collisions, real input and the actual menu
// priority. Loading an address must never create a second copy of a hull.
function depart(land,seed,row){
  const {id,start}=row,[x,z]=row.p
  const g=new Game({seed,p:start.point.slice(),centre:start.point.slice(),yaw:start.headingIn,
    town:'Survey'},{mode:'explore',testKit:false,nonce:1})
  for(let i=tile(x-23);i<=tile(x+23);i++)for(let j=tile(z-23);j<=tile(z+23);j++){
    const data=land.generate(i,j,0,'coarse')
    g.integrate(structuredClone(data,{transfer:transferList(data)}))
  }
  g.readyAtSpawn(true)
  const b=g.boats.get(id)
  assert.ok(b&&boatCode(b.order)===row.code,id+' · changed or missing vessel')
  const controls={w:false,a:false,d:false,s:false,hit:false,looking:false,slow:false,jump:false,run:false}
  g.update(1/60,controls)
  if(start.from==='bank'){
    const to=start.ladderApproach
    for(let i=0;i<720&&dist(g.p,to)>.11;i++){
      g.camYaw=heading(sub(to,g.p))
      g.update(1/60,{...controls,w:true})
    }
    assert.ok(g.swimming&&dist(g.p,to)<.24,id+' · ladder out of reach from bank')
  }
  g.camYaw=heading(sub(b.p,g.p))
  g.pitch=Math.atan2(g.y+1.23-b.waterY-.44,dist(b.p,g.p))
  g.updateContext()
  const offered=()=>g.prompt?.action==='helm'&&g.prompt.item===b
  for(let n=0;n<g.interactionChoices.length&&!offered();n++)cycleChoice(g)
  assert.ok(offered(),id+' · missing prompt from '+start.from+' at '+g.p+' near '+b.p)
  const helm=g.prompt.label.split('  ·  ')[0]
  g.interact(false,choiceIntent(g))
  assert.equal(g.helm?.id,id,id+' · boarding')
  const from=b.p.slice()
  for(let i=0;i<240&&dist(b.p,from)<.95;i++)g.update(1/60,{...controls,w:true,slow:true})
  const metres=dist(b.p,from)
  assert.ok(metres>.78&&!b.grounded&&b.v>0&&validFleet(g.snapshot()),id+' · departure')
  for(let i=0;i<120&&b.v>0;i++)g.update(1/60,{...controls,jump:true})
  assert.equal(b.v,0,id+' · braking')
  return {boat:id,helm,metres,underKeel:b.depth-b.plan.draft}
}

export function surveyBoats({seed='Halcyon',near,radius=260,limit=12,tier,site,water,board=false}={}){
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
    if(result){
      if(board)result.departure=depart(land,seed,result)
      boats.push(result)
    }
    if(boats.length>=limit)break
  }
  return {seed,origin,radius,tier,site,water,charted:options.length,checked,boats}
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const string={type:'string'}
    const {values:v}=parseArgs({options:{seed:string,near:string,radius:string,limit:string,tier:string,site:string,water:string,board:{type:'boolean'}}})
    if(v.near!==undefined)v.near=v.near.split(',').map(s=>s.trim()?Number(s):NaN)
    for(const k of ['radius','limit'])if(v[k]!==undefined)v[k]=Number(v[k])
    console.log(JSON.stringify(surveyBoats(v),null,2))
  }catch(error){
    console.error(error.message)
    process.exitCode=1
  }
}
