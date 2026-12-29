import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {coastalPlaces} from '../Elsewhere/src/coast.js'
import {centerBox,dist} from '../Elsewhere/src/math.js'
import {findSites} from '../Elsewhere/src/network.js'
import {route} from '../Elsewhere/src/path.js'
import {inspect} from '../src/inspection.js'
import {markSurvey} from '../src/map-return.js'

// Atlas tests/aviation.test.js identifies both an ordinary pier and a pier
// split by a bridge. The public walking point comes from each current site.
test('a seaplane inspection marks the public pier, including a split landing',t=>{
  for(const seed of ['Halcyon','Confluence-7c88ccf6a0']){
    const world=new World(seed,{cacheScale:.1})
    const split=seed==='Confluence-7c88ccf6a0'
    const box=split?centerBox([-202847,325258],120):centerBox(world.earth.head.p,20000)
    const [base]=world.airportsIn(box,{type:'seaplane',access:'public'})
    assert(base,seed)
    const item=inspect(world,base.p).features.find(f=>f.id===base.id)
    const {arrival}=base.aviation
    assert(item?.arrival,seed+' '+base.id)
    assert.equal(item.arrival.label,'Public pier')
    assert.deepEqual(item.arrival.p,arrival.walk)
    assert.notEqual(item.arrival.p,arrival.walk)
    assert.notDeepEqual(item.arrival.p,base.p)
    assert.equal(item.arrival.distance,dist(base.p,arrival.walk))
    const towns=split?findSites(world,centerBox(base.p,4500),1):coastalPlaces(world)
    const town=towns.find(t=>base.road.startsWith(t.id+'/'))
    const g={mode:'explore',seed,p:town.p.slice(),town:town.name}
    assert.equal(markSurvey(g,item.arrival.p,item.name),true)
    assert.equal(markSurvey(g,item.arrival.p,item.name),false)
    assert.deepEqual(g.marker,arrival.walk)
    const exact={maxSnap:.05,buffer:180}
    const walk=route(world,town.p,g.marker,{...exact,mode:'walk'})
    assert(walk?.ways.includes(base.road))
    if(split)assert(walk.ways.some(id=>id.startsWith(base.road.replace('/pier','/landing')+'/bridge/')))
    assert.equal(route(world,town.p,g.marker,exact),null)
    t.diagnostic(JSON.stringify({seed,id:base.id,point:base.p,pier:g.marker,road:base.road,
      access:base.aviation.access,status:base.aviation.status,steps:walk.ways.length}))
  }
})

test('only a complete public walking approach supplies a pier marker',()=>{
  const world=new World('Halcyon',{cacheScale:.1})
  const [base]=world.airportsIn(centerBox(world.earth.head.p,20000),{type:'seaplane',access:'public'})
  const air=base.aviation,walk=air.arrival.walk
  const before=Object.getOwnPropertyDescriptor(world,'query')
  const query=world.query.bind(world)
  function read(change,feature={}){
    world.query=(...args)=>query(...args).map(f=>f.id===base.id?
      {...f,...feature,aviation:{...air,...change}}:f)
    const item=inspect(world,base.p).features.find(f=>f.id===base.id)
    assert(item)
    return item.arrival
  }
  try{
    const inherited=new Array(2)
    inherited[0]=walk[0]
    Object.setPrototypeOf(inherited,{1:walk[1]})
    const accessor=walk.slice()
    Object.defineProperty(accessor,0,{get(){throw Error('Unexpected coordinate read')}})
    for(const bad of [null,{},'00',[],[0],[0,1,2],['0',0],[0,NaN],[Infinity,0],
      [2**39+1,0],[0,-(2**39)-1],new Array(2),inherited,accessor]){
      assert.equal(read({arrival:{walk:bad}}),undefined)
    }
    for(const change of [{arrival:undefined},{status:undefined},{status:'retired'},{status:'disused'},
      {access:'private'},{access:undefined},{type:'heliport'}]){
      assert.equal(read(change),undefined)
    }
    const platform={number:3,p:base.p}
    const prior={railStop:{platforms:[platform]}}
    const seasonal=read({status:'seasonal'},{railStop:{platforms:[{number:3}]}})
    assert.equal(seasonal.label,'Public pier')
    assert.deepEqual(seasonal.p,walk)
    assert.equal(read({},prior).label,'Platform 3')
    assert.deepEqual(read({},prior).p,base.p)
    const front=read({},{...prior,arrival:base.gate})
    assert.equal(front.label,'Public frontage')
    assert.deepEqual(front.p,base.gate)
    const street=read({arrival:{walk:{}}},{underworld:{kind:'station',id:base.id,entry:base.gate}})
    assert.equal(street.label,'Street entrance')
    assert.deepEqual(street.p,base.gate)
    assert.deepEqual(read({arrival:{walk:[2**39,-(2**39)]}}).p,[2**39,-(2**39)])
  }finally{
    if(before)Object.defineProperty(world,'query',before)
    else delete world.query
  }
})
