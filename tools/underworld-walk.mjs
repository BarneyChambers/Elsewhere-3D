// node tools/underworld-walk.mjs [--json] [seed east south]
// node tools/underworld-walk.mjs --city [seed] [--shard=1/6] [--json]
// Survey the default 22 stops, one centre / entrance in atlas metres, or
// every stop in the home city. Shard 1/6 takes city indices 0, 6, 12, …
// Each stop uses a separate survival session. Enemy AI does not advance
// during the walk, so the test measures static access and initial occupancy.
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {add,centerBox,dist,lerp,mix,sub,tile} from '../src/geo.js'
import {stationPath,stationExitPath,stationTrainPath} from '../src/underworld-station.js'
import {withinReach} from '../src/vicinity.js'

// Keep the coordinates independent of names, platform counts and histories.
// The last four Halcyon stops cover a mountain city, a tram and a small metro.
const sample=[
  ['Halcyon',[[0,0],[-2341.611,3907.802],[-2046.795,3339.508],[10533.933,-10005.756],
    [3818.063,-3525.985],[-4479.841,-10350.465],[11802899.819,1723604.16],
    [11804536.067,1725174.069],[-18774.63,199071.443],[17582.529,1824369.349]]],
  ['Survey-5e84131d',[[5278.354,303.413],[-11355.26,-3521.938],[-1718.27,773.32],[-3141.585,-12854.683]]],
  ['tidal-5',[[22875.121,348129.528],[15029.264,339320.673],[27865.224,334682.897],[11016.858,350243.491]]],
  ['Granite',[[-5894.673,-14756.878],[3736.429,-2285.716],[0,0],[-12069.749,-8981.732]]]
]
const round=n=>Math.round(n*1000)/1000

// Detours always return to their own landing. Cross each open portal by
// two metres to test the joint between surveyed track and station ramp.
function itinerary(s,walk){
  const stairs=stationPath(s)
  const street=[walk.roadAnchor,...walk.p.slice(1).reverse()].map(p=>[p])
  const legs=[]
  let previous=0
  for(const [i,deck] of s.platforms.entries()){
    const train=stationTrainPath(s,i)
    const exits=[-1,1].filter(side=>deck.open[side<0?0:1])
    assert.ok(exits.length,'No open portal on deck '+i)
    const paths=exits.map(side=>{
      const path=stationExitPath(s,i,side)
      const [p,y]=path.at(-1)
      return [...path,[add(p,deck.u,2*side),y]]
    })
    const [landing,y]=paths[0][0]
    const end=stairs.findIndex(([p,h])=>dist(p,landing)<1e-5&&Math.abs(y-h)<1e-5)
    assert.ok(end>previous,'Missing landing on deck '+i)
    const steps=stairs.slice(previous,end+1)
    if(!i)steps.unshift(...street)
    legs.push({kind:'stairs',steps})
    previous=end
    if(train.length)legs.push({kind:'train',steps:train.concat(train.slice(0,-1).reverse())})
    for(const path of paths)legs.push({kind:'portal',steps:path.concat(path.slice(0,-1).reverse())})
  }
  legs.push({kind:'ascent',steps:stairs.reverse().concat(street.reverse())})
  return legs
}

function inspect(world,land,point,stationId){
  const s=world.query(centerBox(point,8),19).map(f=>f.underworld)
    .find(s=>s?.kind==='station'&&(stationId?s.id===stationId:dist(s.centre,point)<8||s.entry&&dist(s.entry,point)<8))
  assert.ok(s,'No station centre or entrance within eight metres')
  const {id,town,name,centre,entry,style,history,platforms}=s
  assert.ok(entry,'No street access at '+id)
  const walk=world.query(centerBox(entry,1),19).find(f=>f.id===id+'/approach')
  assert.ok(walk?.roadAnchor,'Detached entrance at '+id)
  const legs=itinerary(s,walk),start=legs[0].steps[0][0]
  const g=new Game({seed:world.seed,town,p:start,centre,yaw:0},{mode:'survival',nonce:2})
  function load(p){
    if(g.space.get(p))return
    const d=land.generate(...p.map(tile),0,'survival')
    assert.ok(d.base.data.every(Number.isFinite)&&d.near.data.every(Number.isFinite),'Invalid mesh in '+d.key)
    g.integrate(d)
  }
  load(centre)
  for(const {steps} of legs)for(let i=1;i<steps.length;i++){
    const [a]=steps[i-1],[b]=steps[i],n=Math.ceil(dist(a,b)/2)
    for(let j=0;j<=n;j++)load(lerp(a,b,j/(n||1)))
  }
  const owner=g.space.get(centre)
  const spawns=owner.spawns.filter(f=>f.metro===id)
  const bags=owner.containers.filter(f=>f.metro&&f.id.startsWith(id+'/'))
  for(const f of spawns.concat(bags))load(f.p)
  for(const f of spawns)assert.ok(g.space.metro(f.p,f.y)&&!g.space.solid(f.p,f.y,.315,1.8),
    'Invalid spawn '+f.id)

  let samples=0,metres=0,actors=0
  g.p=start.slice()
  g.y=g.space.ground(g.p)
  for(const [index,{kind,steps}] of legs.entries()){
    const [first,height]=steps[0]
    assert.ok(dist(g.p,first)<.024&&Math.abs(g.y-(height??g.space.ground(first)))<.65,'Disconnected '+kind+' at leg '+index)
    for(let i=1;i<steps.length;i++){
      const [a,y]=steps[i-1],[b,h]=steps[i],n=Math.ceil(dist(a,b)/.18)
      for(let j=1;j<=n;j++){
        const q=lerp(a,b,j/n),before=g.p
        load(q)
        const target=y==null||h==null?g.space.ground(q):mix(y,h,j/n)
        g.p=g.space.move(g.p,sub(q,g.p),g.y,.33,1.74)
        g.y=g.footing(.033)
        if(!(dist(g.p,q)<.024&&Math.abs(g.y-target)<.65&&!g.swimming))
          throw Error(kind+' leg '+index+' blocked at '+q.map(round)+' expected y '+round(target)+' reached '+g.p.map(round)+' y '+round(g.y))
        samples++
        metres+=dist(before,g.p)
      }
    }
    if(!index){
      g.horde.seedArea(owner)
      actors=g.enemies.filter(z=>z.metro===id).length
    }
  }
  // Probe standing space, interaction reach and stock at each container
  // separately. These positions do not form part of the continuous walk.
  let stock=0
  const cases={},items={}
  for(const bag of bags){
    g.p=bag.p.slice()
    g.y=g.space.ground(g.p,bag.y)
    const contents=g.peekLoot(bag),key=bag.stock??bag.name
    const count=Object.values(contents).reduce((n,q)=>n+q,0)
    assert.ok(count>0&&withinReach(g,bag)&&g.space.metro(g.p,g.y)&&!g.space.solid(g.p,g.y,.33,1.74),
      'Empty or blocked container '+bag.id)
    stock+=count
    cases[key]=(cases[key]??0)+1
    for(const [id,q] of Object.entries(contents))items[id]=(items[id]??0)+q
  }
  return {id,town,name,centre,entry,street:start,style,history,decks:platforms.length,depth:round(s.ground-platforms.at(-1).y),
    sectors:g.space.sectors.size,trains:legs.filter(l=>l.kind==='train').length,
    portals:legs.filter(l=>l.kind==='portal').length,samples,metres:round(metres),
    slots:spawns.length,dormant:spawns.filter(f=>f.dormant).length,actors,containers:bags.length,stock,cases,items}
}

const args=process.argv.slice(2),json=args.includes('--json'),city=args.includes('--city')
const options=args.filter(a=>a.startsWith('--')&&a!=='--json'&&a!=='--city')
const inputs=args.filter(a=>!a.startsWith('--')),[customSeed,...xy]=inputs,point=xy.map(Number)
const usage='Expected [--json] [seed east south | --city [seed] [--shard=1/6]]'
assert.ok(city?inputs.length<=1:!inputs.length||point.length===2&&point.every(Number.isFinite),usage)
const shard=options[0]?.match(/^--shard=([1-9]\d*)\/([1-9]\d*)$/)
const part=Number(shard?.[1]??1),parts=Number(shard?.[2]??1)
assert.ok(!options.length||city&&options.length===1&&shard&&part<=parts&&Number.isSafeInteger(parts),usage)
const groups=city?[[customSeed??'Halcyon']]:inputs.length?[[customSeed,[point]]]:sample
const results=[]
for(const [seed,points] of groups){
  const world=new World(seed),land=new Land(world)
  const stops=city?world.underworld(world.home)?.stations:points.map(centre=>({centre}))
  assert.ok(stops?.length,'No underground railway in '+world.home.name)
  for(const [idx,{centre:point,id}] of stops.entries()){
    if(idx%parts!==part-1)continue
    const ref=city?{seed,idx,id}:{seed}
    try{
      results.push({...ref,...inspect(world,land,point,id)})
    }catch(e){
      results.push({...ref,point,error:e.message})
      process.exitCode=1
    }
    global.gc?.()
  }
}
const passed=results.filter(row=>!row.error)
const totals={passed:passed.length,failed:results.length-passed.length,
  settlements:new Set(passed.map(row=>row.seed+'/'+row.town)).size,
  styles:new Set(passed.map(r=>r.style)).size,histories:new Set(passed.map(r=>r.history)).size}
for(const key of ['decks','trains','portals','samples','metres','slots','dormant','actors','containers'])
  totals[key]=round(passed.reduce((sum,r)=>sum+r[key],0))
totals.items=passed.reduce((sum,row)=>sum+row.stock,0)
if(json)console.log(JSON.stringify({generator:GENERATOR_ID,totals,results},null,2))
else{
  console.table(passed,['seed','name','history','decks','trains','portals','metres','slots','actors','containers'])
  for(const r of results)if(r.error)console.error(r.seed,r.point,r.error)
  console.log(totals)
}
