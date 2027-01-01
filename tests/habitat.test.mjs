import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {STRIDE,T} from '../src/mesh.js'
import {Land} from '../src/tiles.js'
import {canopy} from '../src/aerial.js'
import {ground} from '../src/renderer.js'
import {soilGrid,soilChart,sandWave} from '../src/sediment.js'
import {standProfile} from '../src/understory.js'
import {terrainField,wildCover} from '../src/habitat.js'
import {prevailingWind,gridHash,polygon,line,segDist2,centerBox,inside} from '../src/geo.js'

const hot={biome:'desert',temperature:.74,moisture:.19,elevation:155}
const sand=polygon('sand',[[-500,-500],[500,-500],[500,500],[-500,500]],{natural:'sand'})
const pad=polygon('court',[[-38,-36],[15,-36],[15,-8],[-38,-8]],{landuse:'industrial','elsewhere:site':'depot'})
pad.fringe={id:pad.id,kind:'depot',part:'yard',centre:[-11.5,-22],w:53,d:28,u:[1,0],name:'Depot'}
const road=line('road',[[-250,0],[250,0]],{highway:'primary',width:8})

test('dune ripples face the prevailing wind and close over the floating origin in both directions',()=>{
  const directions=new Set()
  for(const seed of [31,379931,721889,0xffffffff]){
    const [x,z]=sandWave(seed),a=prevailingWind(seed)
    assert.ok(Math.abs(x*Math.sin(a)-z*Math.cos(a))<.0001)
    assert.ok(x*Math.cos(a)+z*Math.sin(a)>3)
    assert.ok(Number.isInteger(x*8192)&&Number.isInteger(z*8192))
    assert.deepEqual(sandWave(seed),[x,z])
    directions.add(x)
  }
  assert.equal(directions.size,4)
})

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

test('fractional panorama origins interpolate every channel across sector seams and both chart edges',()=>{
  const w={s:711,terrainAt:x=>x<0?hot:{biome:'upland',temperature:.47,moisture:.68}}
  for(const origin of [[0,0],[-7646016,4282624]]){
    const land={w},grid=soilChart(land,origin,144)
    for(const [u,v] of [[.25,.75],[.5,0],[0,.125],[.984375,.03125]]){
      const p=[origin[0]+16*u,origin[1]+16*v]
      const chart=soilChart(land,p,128)
      assert.equal(chart.length,17*17*4)
      for(let j=0;j<17;j++)for(let i=0;i<17;i++)for(let c=0;c<4;c++){
        const a=4*((j+1)*19+i+1)+c,b=a+4*19
        const top=grid[a]*(1-u)+grid[a+4]*u,bottom=grid[b]*(1-u)+grid[b+4]*u
        assert.equal(chart[4*(j*17+i)+c],Math.round(top*(1-v)+bottom*v))
      }
    }
  }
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

test('native stands sort themselves by wind, moisture and exposure without altering managed plots',()=>{
  const deep={wash:.52,stone:.12,dune:0,patch:.92}
  const scarp={wash:0,stone:.93,dune:.1,patch:.095}
  const kinds={tundra:'heath',taiga:'taiga',forest:'wood',grass:'grassland',rainforest:'wood',upland:'heath',
    wetland:'wetland',scrub:'scrub',savanna:'grassland',steppe:'steppe'}
  const tones=new Set()
  for(const [biome,kind] of Object.entries(kinds)){
    const env={biome,moisture:.43,temperature:.47}
    assert.equal(standProfile({biome},kind,deep,803),null)
    const band=standProfile(env,kind,deep,803),rim=standProfile(env,kind,scarp,803)
    assert.ok(band.density>rim.density&&band.density<=1)
    assert.ok(band.height>rim.height)
    assert.ok(rim.height>=.42)
    tones.add(band.tuft)
    assert.equal(standProfile(env,'residential',deep,803),null)
    assert.equal(standProfile(env,'park',deep,803),null)
    assert.equal(standProfile(env,'orchard',deep,803),null)
  }
  assert.ok(tones.size>=7)
  assert.ok(standProfile({...hot,biome:'tundra'},'heath',scarp,1).height<standProfile({...hot,biome:'taiga'},'taiga',scarp,1).height)
})

test('rock and sand contact bands catch short tufts, windward crests stay open',()=>{
  const counts={}
  const band={wash:0,stone:.38,dune:.31,patch:.23}
  const crest={...band,stone:.01,dune:.93}
  for(const [name,site] of Object.entries({band,crest})){
    for(let i=0;i<4096;i++){
      const h=gridHash(991,i,81),sample=wildCover(hot,'sand',site,h)
      if(sample?.type==='tuft')counts[name]=(counts[name]||0)+1
    }
  }
  assert.ok(counts.band>550&&counts.band<1800)
  assert.ok((counts.crest||0)<counts.band*.05)
})

test('a paved desert approach carries broken stone patches without blocking lanes or changing streamed physics',()=>{
  const land=new Land(new World('Halcyon'))
  const generate=pass=>land.generate(14254,55755,0,'explore',pass)
  const full=generate('full'),mesh=full.near.data
  const occupied=new Set()
  const highways=full.features.filter(f=>f.tags.highway==='unclassified')
  assert.ok(highways.length)
  for(let k=0;k<mesh.length;k+=STRIDE){
    if(mesh[k+8]!==T.stone)continue
    const x=mesh[k],z=mesh[k+2],p=[x+full.origin[0],z+full.origin[1]]
    occupied.add(Math.floor(x/4)+','+Math.floor(z/4))
    for(const f of highways)for(let j=1;j<f.p.length;j++)
      assert.ok(segDist2(p,f.p[j-1],f.p[j])>=3.3**2,'stone in traffic lane')
  }
  assert.ok(occupied.size>=90&&occupied.size<550,'stone coverage in 4 m cells: '+occupied.size)
  const coarse=generate('coarse')
  assert.equal(full.solids.length,25,'preserve the original collision set')
  assert.deepEqual(coarse.solids,full.solids)
  assert.deepEqual(coarse.heights,full.heights)
  assert.deepEqual(coarse.detailLayout,[mesh.length/STRIDE,full.near.indices.length])
  assert.deepEqual(generate('near'),full.near)
})

test('open verges collect chips at the lane and taller clumps behind them across both sector owners',()=>{
  const fs=[sand,road,line('track',[[32,-50],[32,50]],{highway:'service',service:'driveway',width:4,surface:'gravel'})]
  const world=new World('Arid highway')
  world.query=()=>fs
  world.terrainAt=()=>hot
  const land=new Land(world)
  for(const i of [0,1]){
    // Explore omits Survival debris, which deliberately grows through cracks in the lane.
    const sector=land.generate(i,0,0,'explore')
    const a=sector.near.data
    const chip=new Set(),tuft=new Set()
    for(let k=0;k<a.length;k+=STRIDE){
      const x=i*128+a[k],z=a[k+2],m=a[k+8]
      if(Math.abs(z)>6.9||Math.abs(x-32)<6||m!==T.stone&&m!==T.weeds)continue
      assert.ok(Math.abs(z)>=4,'roadside cover crossed the lane at '+[x,z])
      const cell=Math.floor(x)+(z<0?1000:0)
      if(m===T.stone&&Math.abs(z)<5.2)chip.add(cell)
      if(m===T.weeds&&Math.abs(z)>4.8)tuft.add(cell)
    }
    assert.ok(chip.size>=50&&chip.size<245,'chipped metres: '+chip.size)
    assert.ok(tuft.size>=26&&tuft.size<180,'tussock metres: '+tuft.size)
    assert.ok([...chip].some(x=>Math.abs(x%1000-64)<4),'no gap at 64 m')
    assert.ok(a.length/STRIDE<48000,'bounded near mesh')
  }
})
