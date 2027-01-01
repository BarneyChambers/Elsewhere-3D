import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {structureAt} from '../Elsewhere/src/grade.js'
import {along,bounds,dist,length,pad} from '../Elsewhere/src/math.js'
import {pathfind,roadGraph,route} from '../Elsewhere/src/path.js'
import {currentWorld} from '../Elsewhere/tests/current-world.js'
import archived from '../Elsewhere/src/world-depth/link/examples.json' with {type:'json'}
import {routeAccess} from '../Elsewhere/src/world-depth/link/contract.js'
import {Space} from '../src/space.js'
import {Land} from '../src/tiles.js'
import {tile} from '../src/geo.js'

const saved=currentWorld(archived)
const copy=value=>JSON.parse(JSON.stringify(value))
const level=n=>n.level??0
const nodeKey=n=>'junction/'+n.id
const near=(nodes,p)=>nodes.reduce((a,b)=>dist(a.p,p)<dist(b.p,p)?a:b)
function inspect(seed,links,edge,q,active=[],revision=0){
  const planKey=JSON.stringify([saved.pair.generator,seed,'world',1])
  const state={planKey,revision},graph={...state,links,active}
  const input=copy(links.find(l=>l.reading.edge===edge).reading)
  const query={mode:'drive',heightMm:0,marginMm:0,draftMm:0,maxGradePpm:1000000,...q}
  const context={seed,graph,pair:saved.pair,query,access:'public'}
  const prior=copy({state,input,context})
  const answer=routeAccess(state,input,context)
  assert.equal(answer.next,state)
  assert.deepEqual(answer.events,[])
  assert.deepEqual({state,input,context},prior)
  assert.deepEqual(answer,routeAccess(prior.state,prior.input,prior.context))
  return answer
}

test('the game reads both saved LINK exchanges, including the one millimetre refusal',()=>{
  const {input,query,expected,mutation}=saved
  for(const {state,seedUnits,accepted,refused} of saved.cases){
    const seed=String.fromCharCode(...seedUnits)
    assert.deepEqual(JSON.parse(state.planKey),[saved.pair.generator,seed,'world',1])
    const result=inspect(seed,saved.links,input.edge,query,saved.active,state.revision)
    assert.ok(result.ok)
    assert.deepEqual(result,accepted)
    assert.deepEqual(result.receipt.edges,expected.edges)
    assert.equal(result.receipt.seconds,expected.seconds)
    assert.equal(result.receipt.metres,expected.metres)
    const rejected=inspect(seed,saved.links,input.edge,{...query,heightMm:mutation.after},saved.active,state.revision)
    assert.equal(rejected.ok,false)
    assert.deepEqual(rejected,refused)
    assert.equal(rejected.reason,mutation.reason)
    assert.equal(rejected.receipt.field,mutation.diagnostic)
  }
})

// Use a single existing pair of roads from a fresh drive graph. Each arc
// comes from a real outbound lane. The gate is a test restriction applied to
// the last U1 interval. No height allowance is claimed by this topology test.
function intervals(g,upper,street){
  const chosen=g.edges.filter(e=>e.way===upper.id||e.way===street)
  const byId=new Map(),links=[]
  function include(e,a,b,seconds){
    const from=g.nodes[a],to=g.nodes[b]
    assert.ok(from.next.some(([end,,way])=>end===b&&way===e.way))
    assert.ok(!Object.hasOwn(g.localWays||{},e.way))
    const slope=e.way===upper.id?
      (structureAt(upper.structure,to.p)-structureAt(upper.structure,from.p))/dist(from.p,to.p):0
    const edge=JSON.stringify([e.way,a,b])
    const closures=e.way===upper.id&&!level(to)?['test/exit']:[]
    const reading={edge,from:nodeKey(from),to:nodeKey(to),level:level(from),modes:['drive'],
      metres:Math.round(e.metres),seconds:Math.ceil(seconds),clearanceMm:0,closures}
    links.push({reading,endLevel:level(to),gradePpm:Math.round(slope*1e6),access:['public'],turns:[]})
    byId.set(edge,{e,a,b,seconds})
  }
  for(const e of chosen){
    include(e,e.a,e.b,e.seconds)
    if(!e.oneway)include(e,e.b,e.a,e.reverseSeconds??e.seconds)
  }
  assert.equal(links.length,byId.size)
  for(const link of links){
    const {a,b}=byId.get(link.reading.edge)
    const arrival=g.turns?.arrivals.get(b)?.get(a)
    const blocked=arrival===undefined?[]:g.turns.states[arrival-g.nodes.length].blocked
    link.turns=links.filter(t=>{
      const next=byId.get(t.reading.edge)
      return next.a===b&&!blocked.includes(next.b)
    }).map(t=>t.reading.edge)
  }
  return {byId,links}
}

// Measure the one-metre-radius footprint under the deck. This is a local
// point check. It cannot establish clearance for the rest of the street.
function underneath(w,mid,street){
  const s=new Space(),land=new Land(w)
  const d=land.generate(...mid.map(tile),0,'explore','coarse',0)
  s.add(d)
  const base=s.height(mid),ceiling=s.ceiling(mid,base,1)
  const clearanceMm=Math.floor((ceiling-base)*1000)
  assert.ok(clearanceMm>5000&&clearanceMm<6100)
  const reading={edge:street+'/test/footprint',from:'test/entry',to:'test/exit',modes:['bus'],
    level:0,metres:0,seconds:0,clearanceMm,closures:[]}
  const sample=[{reading,endLevel:0,gradePpm:0,access:['public'],turns:[]}]
  const at=(heightMm,marginMm=0)=>inspect(w.seed,sample,reading.edge,
    {mode:'bus',to:reading.to,level:0,heightMm,marginMm})
  assert.ok(at(clearanceMm).ok)
  assert.equal(at(clearanceMm+1).reason,'clearance')
  assert.equal(at(clearanceMm,1).reason,'clearance')
  return clearanceMm
}

for(const seed of ['0','00']){
  test('both ends of the one-way U1 road join the street at ground level in '+JSON.stringify(seed),()=>{
    const w=new World(seed,{cacheScale:.07})
    assert.equal(w.generatorId,saved.pair.generator)
    const deck=w.cityLevels().find(f=>f.transit.kind==='viaduct')
    const n=length(deck.p)/2,mid=along(deck.p,n)
    const run=route(w,mid,along(deck.p,n-32),{mode:'drive',startLevel:1,roadbook:true,buffer:500,maxSnap:160})
    assert.equal(run.ways.length,2)
    assert.equal(run.ways[0],deck.id)
    const street=run.ways[1]
    const g=roadGraph(w.query(pad(bounds(deck.p),125),13,{roadsOnly:true}))
    const {links,byId}=intervals(g,deck,street)
    const upper=g.edges.filter(e=>e.way===deck.id),ground=g.edges.filter(e=>e.way===street)
    assert.ok(upper.length>60&&upper.every(e=>e.oneway))
    assert.ok(ground.length&&ground.every(e=>!e.oneway))
    const first=g.nodes[upper[0].a],last=g.nodes[upper.at(-1).b]
    assert.equal(level(first),0)
    assert.equal(level(last),0)
    assert.ok(upper.slice(1).every(e=>level(g.nodes[e.a])===1))
    const top=near(upper.map(e=>g.nodes[e.a]),mid),bottom=near(ground.map(e=>g.nodes[e.a]),mid)
    assert.equal(level(top),1)
    assert.equal(level(bottom),0)
    assert.ok(dist(top.p,bottom.p)<80)
    const find=(start,end,active=[],revision=0)=>{
      const edge=links.find(l=>l.reading.from===nodeKey(start)).reading.edge
      const q={to:nodeKey(end),level:level(end)}
      return inspect(seed,links,edge,q,active,revision)
    }
    function compare(start,end,transition){
      const match=pathfind(g,start.p,end.p,{startLevel:level(start),endLevel:level(end),maxSnap:.02})
      const result=find(start,end)
      assert.ok(result.ok)
      const rows=result.receipt.edges.map(id=>byId.get(id))
      assert.ok(rows.length>1)
      assert.equal(rows[0].a,start.id)
      assert.equal(rows.at(-1).b,end.id)
      const ways=rows.map(r=>r.e.way).filter((way,i)=>!i||rows[i-1].e.way!==way)
      assert.deepEqual(ways,match.ways)
      const metres=rows.reduce((sum,r)=>sum+r.e.metres,0)
      assert.ok(Math.abs(metres-match.metres)<.01)
      assert.ok(metres>550)
      assert.equal(result.receipt.metres,rows.reduce((sum,r)=>sum+Math.round(r.e.metres),0))
      assert.equal(result.receipt.seconds,rows.reduce((sum,r)=>sum+Math.ceil(r.seconds),0))
      const cross=rows.filter(r=>level(g.nodes[r.a])!==level(g.nodes[r.b]))
      assert.equal(cross.length,1)
      assert.ok(cross[0].a===transition.id||cross[0].b===transition.id)
      return {metres,ways}
    }
    const down=compare(top,bottom,last),up=compare(bottom,top,first)
    assert.equal(find(top,bottom,['test/exit'],1).reason,'temporarily_unavailable')
    assert.ok(find(bottom,top,['test/exit'],1).ok)
    assert.deepEqual(find(top,bottom,[],2).receipt.edges,find(top,bottom).receipt.edges)
    const clearanceMm=underneath(w,mid,street)
    console.log('LINK_SURVEY '+JSON.stringify({seed,down,up,clearanceMm,edges:upper.length}))
  })
}
