import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {SIZE,GRID,add,gridHash,line,polygon,rect,surface,tile} from '../src/geo.js'
import {groundCover,softGround,coverSize,plantCover} from '../src/ground-cover.js'
import {Land,transferList} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {roadContact,roadSamples} from '../src/road-grip.js'

function sector(origin,biome,fs=[],seed=91){
  const world={terrainAt:(x,z)=>({biome:biome(x,z)})}
  const d={world,seed,origin,fs,env:world.terrainAt(...origin)}
  d.cover=groundCover(d)
  return d
}
const area=(id,p,w,h,t)=>polygon(id,rect(p,[1,0],w,h),t)
const flats=()=>'dunes'
const sample=(d,x,z)=>surface(d.cover,d.origin,x,z)

test('uniform climates use no extra field and hard features never become a natural blend',()=>{
  const tags=[{landuse:'residential','elsewhere:site':'cottage'},{aeroway:'apron'},{aeroway:'runway'},{amenity:'parking'},{natural:'water'},
    {building:'house'},{highway:'footway'},{leisure:'pitch'},{landuse:'farmland'},{landuse:'industrial'}]
  const fs=tags.map((t,i)=>area('hard-'+i,[0,0],56,56,t))
  for(const t of tags)assert.equal(softGround(t),undefined)
  fs.push(area('dry',[0,0],300,300,{natural:'sand'}))
  assert.equal(sector([0,0],flats,fs).cover,null)
  assert.equal(sector([0,0],()=>'forest').cover,null)
})

test('neighbouring sectors agree vertex for vertex on climate and parcel transitions',()=>{
  const x=-16284416,z=-11106560
  const climate=(a,b)=>a<x+64?b<z+64?'dunes':'alpine':b<z+64?'grass':'ice'
  const field=area('field',[x+64,z+64],108,88,{landuse:'meadow'})
  const scrub=area('scrub',[x+30,z+42],110,76,{natural:'scrub'})
  const grove=area('grove',[x+104,z+28],66,125,{landuse:'forest'})
  const fs=[field,scrub,grove]
  const a=sector([x,z],climate,fs)
  const b=sector([x+SIZE,z],climate,[...fs].reverse())
  const c=sector([x,z+SIZE],climate,fs)
  assert.equal(a.cover.length,coverSize*3)
  assert.deepEqual(a.cover,sector([x,z],climate,[...fs].reverse()).cover)
  assert.notDeepEqual(a.cover,sector([x,z],climate,fs,92).cover)
  for(let channel=0;channel<3;channel++)for(let n=0;n<=GRID;n++){
    const offset=channel*coverSize
    const row=offset+n*(GRID+1)
    assert.equal(a.cover[row+GRID],b.cover[row])
    assert.equal(a.cover[offset+GRID*(GRID+1)+n],c.cover[offset+n])
  }
  for(let n=0;n<coverSize;n++)assert.ok(a.cover[n+coverSize]+a.cover[n+coverSize*2]<=255)
})

test('dry holes remain dry, richer ground grows a graduated mix and protected placements are preserved',()=>{
  const yard=area('yard',[0,0],220,220,{landuse:'residential'})
  yard.holes=[rect([0,0],[1,0],88,88)]
  const d=sector([0,0],flats,[yard]),pick=plantCover(d)
  assert.equal(sample(d,0,0),0)
  assert.ok(sample(d,62,0)>115)
  const mid=Array.from({length:64},(_,x)=>x).find(x=>sample(d,x,0)>22&&sample(d,x,0)<46)
  assert.ok(mid>10)
  const plants=new Set()
  for(let i=0;i<100;i++){
    const h=gridHash(d.seed,i,0)
    plants.add(pick([mid,0],h,'dunes'))
    assert.equal(pick([0,0],h,'dunes'),'dunes')
    assert.equal(pick([mid,0],h,'industrial',{tags:{landuse:'industrial'}}),'industrial')
  }
  assert.deepEqual(plants,new Set(['dunes','steppe']))
})

test('Sable town edge fades from grass through soil to sand, including tyre response',()=>{
  const land=new Land(new World('Sable-KBECPX')),sp=new Space()
  const point=[-16284494.63285,-11106489.93236],ahead=[-.17799885,-.984030695]
  const cover=[],grips=[]
  for(let i=-44;i<=44;i++){
    const p=add(point,ahead,i)
    if(!sp.get(p)){
      const d=land.generate(...p.map(tile),0)
      assert.equal(d.cover.length,coverSize)
      assert.ok(transferList(d).includes(d.cover.buffer))
      sp.add(d)
    }
    cover.push(sample(sp.get(p),...p))
    grips.push(roadContact(sp,p,false,false).grip)
  }
  assert.equal(cover[0],128)
  assert.equal(cover.at(-1),0)
  assert.ok(new Set(cover).size>40)
  assert.ok(new Set(grips).size>10)
  for(let i=1;i<cover.length;i++){
    assert.ok(Math.abs(cover[i]-cover[i-1])<12)
    assert.ok(Math.abs(grips[i]-grips[i-1])<.013)
  }
})

test('wet trails can straddle a transition, tarmac and runways retain hard edges',()=>{
  const yard=area('yard',[-60,0],120,180,{landuse:'residential'})
  const d=sector([0,0],flats,[yard])
  d.roads=[line('road',[[-55,24],[55,24]],{highway:'primary',width:8}),line('strip',[[-55,-30],[55,-30]],{aeroway:'runway',width:26})]
  d.features=[yard]
  const space={get:()=>d,height:()=>0}
  for(const x of [-32,-3,0,5,32])for(const z of [-30,24])assert.equal(roadContact(space,[x,z],false,true).name,'asphalt')
  const fit={z:1,axle:[-1.1,1.1]}
  for(const wet of [0,1])for(let x=-16;x<=24;x++){
    const g={space,wet},v={p:[x,0],u:[1,0],trail:true,y:0}
    const s=roadSamples(g,v,fit,1.2)
    assert.ok(Number.isFinite(s.drag)&&s.grip>0&&s.grip<1.1)
  }
})

test('customer footfall wears the turf on both sides of the same entrance, even across a sector seam',()=>{
  const lawn=()=>'grass',yard=area('plot',[64,0],140,140,{landuse:'residential'})
  const gate=line('plot/lot2/access',[[64,-10],[64,8]],{highway:'footway',access:'customers',surface:'paving_stones'})
  assert.equal(sector([-SIZE,0],lawn,[gate]).cover,null)
  const step=line('plot/lot3/access',[[0,0],[0,3]],gate.tags)
  assert.equal(sector([0,0],lawn,[step]).cover,null)
  const l=sector([0,0],lawn,[yard,gate]),r=sector([SIZE,0],lawn,[gate,yard])
  assert.ok(l.cover&&r.cover)
  assert.ok(sample(l,60,0)<88&&sample(l,60,0)>=64)
  assert.ok(sample(r,68,0)<88&&sample(r,68,0)>=64)
  assert.equal(sample(l,50,0),128)
  assert.equal(sample(l,64,16),128)
  assert.equal(sample(l,64,-14),128)
  for(let j=0;j<=GRID;j++)assert.equal(l.cover[j*(GRID+1)+GRID],r.cover[j*(GRID+1)])
  const road=line('road',[[0,-10],[100,-10]],{highway:'tertiary',width:7})
  l.roads=[road];l.features=[yard,gate]
  const space={get:()=>l,height:()=>0}
  assert.equal(roadContact(space,[61,-10],false,true).name,'asphalt')
  assert.equal(roadContact(space,[60,0],false,false).name,'grass')
  for(const alt of [{access:'private'},{highway:'steps'},{bridge:'yes'},{tunnel:'yes'}]){
    const g={...gate,tags:{...gate.tags,...alt}}
    assert.equal(sector([0,0],lawn,[yard,g]).cover,null)
  }
})
