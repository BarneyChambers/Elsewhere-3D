import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {canopy} from '../src/aerial.js'
import {ground} from '../src/renderer.js'
import {soilGrid,soilChart} from '../src/sediment.js'
import {terrainField,wildCover} from '../src/habitat.js'
import {gridHash,polygon,line,segDist2,centerBox,inside} from '../src/geo.js'

const hot={biome:'desert',temperature:.74,moisture:.19,elevation:155}
const sand=polygon('sand',[[-500,-500],[500,-500],[500,500],[-500,500]],{natural:'sand'})
const pad=polygon('court',[[-38,-36],[15,-36],[15,-8],[-38,-8]],{landuse:'industrial','elsewhere:site':'depot'})
pad.fringe={id:pad.id,kind:'depot',part:'yard',centre:[-11.5,-22],w:53,d:28,u:[1,0],name:'Depot'}
const road=line('road',[[-250,0],[250,0]],{highway:'primary',width:8})

test('weathering samples join exactly at negative and rebased sector edges',()=>{
  for(const s of [456,873580,0xffffffff]){
    const left=terrainField(s,[-128,128]),right=terrainField(s,[0,128])
    for(let z=64;z<=192;z+=2)assert.deepEqual(left(-64,z),right(-64,z))
    assert.notDeepEqual(left(-119,91),terrainField(s+1,[-128,128])(-119,91))
  }
})

test('sheltered dry channels concentrate scrub, spiny cacti stay in warm dry habitat and sand retains openings',()=>{
  const count=(env,kind,site)=>{
    const n={}
    for(let i=0;i<8192;i++){
      const h=gridHash(4359,i,1)
      const item=wildCover(env,kind,site,h)
      if(item)n[item.type]=(n[item.type]||0)+1
    }
    return n
  }
  const wet={wash:.91,stone:.04,dune:0,patch:.97}
  const open={wash:0,stone:0,dune:.97,patch:.12}
  const scrub={wash:.37,stone:.31,dune:.14,patch:.81}
  const edge=count(hot,'sand',wet),sand=count(hot,'sand',open)
  assert.ok(edge.shrub>200&&edge.shrub>5*(sand.shrub||0))
  assert.ok(edge.grass>1100&&edge.tree>25)
  assert.ok(Object.values(sand).reduce((n,k)=>n+k,0)<800)
  assert.ok(count(hot,'sand',scrub).cactus>14)
  for(const biome of ['alpine','tundra','taiga','forest','ice','rainforest','wetland','ocean'])
    assert.equal(count({...hot,biome},'sand',scrub).cactus,undefined)
  assert.equal(count({...hot,temperature:.27},'bare_rock',scrub).cactus,undefined)
  for(const cover of ['glacier','beach','residential','military','water','farmyard','pitch'])
    assert.deepEqual(count(hot,cover,wet),{})
})

test('sand vegetation reaches the horizon from the same roots, away from yards and traffic',()=>{
  const fs=[sand,pad,road],world=new World('Arid highway')
  world.terrainAt=()=>hot
  world.query=()=>fs
  const land=new Land(world),far=canopy(land,fs,[0,0],318)
  const farRoots=new Set(far.map(([p])=>p.join()))
  const roots=[]
  for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
    const sector=land.generate(i,j,0,'survival')
    for(const s of sector.solids)if(s.tree)roots.push(s.a)
  }
  assert.ok(roots.length>=8)
  assert.ok(far.length>roots.length)
  for(const p of roots)assert.ok(farRoots.has(p.join()),'absent crown at '+p)
  for(const [p] of far){
    assert.ok(!inside(p,pad.box))
    if(inside(p,centerBox([0,0],190)))assert.ok(segDist2(p,...road.p)>4**2)
  }
  assert.deepEqual(canopy(new Land(world),fs,[0,0],318),far)
})

test('the horizon and cut terrain use the same four sediment weights after a survey shift',()=>{
  const w={s:711,terrainAt:(x)=>x<0?hot:{biome:'upland',temperature:.47,moisture:.68}}
  const land={w}
  const a=soilChart(land,[0,0],384),b=soilChart(land,[256,0],384)
  const sector={origin:[0,0],world:w,seed:w.s,heights:new Float32Array(65**2)}
  sector.soil=soilGrid(sector)
  assert.equal(sector.soil.byteLength,9*9*4)
  const mesh=ground(sector),col=mesh.getAttribute('alluvium')
  assert.ok(col.normalized)
  assert.equal(col.count,mesh.getAttribute('position').count)
  for(let i=-4;i<=4;i++)for(let j=-4;j<=4;j++){
    const k=(24+i+(24+j)*49)*4,t=(32+8*i+(32+8*j)*65)*4
    assert.deepEqual(a.slice(k,k+4),b.slice(k-64,k-60))
    assert.deepEqual(a.slice(k,k+4),col.array.slice(t,t+4))
  }
  const x=4*(24+24*49)
  assert.ok(a[x-32+3]>190&&a[x+32+3]<60)
  assert.deepEqual(a,soilChart({w},[0,0],384))
  mesh.dispose()
})
