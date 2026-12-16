import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {structureAt} from '../Elsewhere/src/grade.js'
import {Land,transferList} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {inspect} from '../src/inspection.js'
import {roadContact} from '../src/road-grip.js'
import {vehicleFit,suspension} from '../src/vehicle-surface.js'
import {coverSize} from '../src/ground-cover.js'
import {GRID,HALF,SIZE,centerBox,add,dist,normal,segDist2,sub,tile,unit} from '../src/geo.js'

test('ordinary road surveys in four seeds agree in the inspector and in streamed ground',()=>{
  for(const [seed,p] of [['Halcyon',[-39116,5590]],['Viridian',[-3004,58728]],['Ember-Field',[4502,-41656]],['Nacre',[-16378,48029]]]){
    const w=new World(seed),land=new Land(w)
    const reference=w.hillsideAt(...p),view=inspect(w,p).hillside
    assert.ok(view,seed)
    assert.deepEqual(view,reference)
    assert.equal(view.elevation,w.groundAt(...p))
    const [i,j]=p.map(tile)
    const d=land.generate(i,j,0)
    const main=structuredClone(d,{transfer:transferList(d)})
    const neighbour=land.generate(i+1,j,0)
    const space=new Space()
    space.add(main)
    const idx=(i,j)=>i+(GRID+1)*j
    let count=0
    for(let y=0;y<=GRID;y++){
      assert.equal(main.heights[idx(GRID,y)],neighbour.heights[idx(0,y)],seed+' edge '+y)
      if(y%8)continue
      for(let x=0;x<GRID;x+=8){
        const q=[main.origin[0]-HALF+x*SIZE/GRID,main.origin[1]-HALF+y*SIZE/GRID]
        const draw=main.heights[idx(x,y)],surface=space.ground(q)
        assert.ok(Number.isFinite(draw))
        if(Math.abs(draw-w.groundAt(...q))<.003&&Math.abs(draw-surface)<.003)count++
      }
    }
    assert.ok(count>=24,seed+' off-road samples '+count)
    space.remove(main.key)
    const replay=new Land(new World(seed,{cacheScale:.15})).generate(i,j,0,'coarse')
    assert.deepEqual(replay.heights,main.heights)
  }
})

test('the N11 cut on Viridian carries both tyres and pedestrians along its atlas grade',()=>{
  const w=new World('Viridian'),land=new Land(w),space=new Space()
  const p=[-39847.911,40058.392],u=unit([.8984756,.4390234]),v=normal(u)
  const ways=w.query(centerBox(p,264),17,{roadsOnly:true}).filter(f=>f.tags.ref==='N11'&&f.pass)
  const load=p=>{
    if(!space.get(p))space.add(land.generate(...p.map(tile),0,'explore'))
    return space.get(p)
  }
  let prev=null,peak=0,work=0
  for(let d=-100;d<=100;d+=2){
    const q=add(p,u,d)
    const f=ways.find(f=>f.p.some((a,i)=>i>0&&segDist2(q,f.p[i-1],a)<.0002))
    assert.ok(f,'missing road at '+d)
    const h=structureAt(f.structure,q)
    const main=load(q)
    const at=space.height(q,h)
    assert.ok(Math.abs(at-h)<.035)
    if(prev!=null)peak=Math.max(peak,Math.abs(prev-at)/2)
    prev=at
    const diff=w.groundAt(...q)-h
    work=Math.max(work,Math.abs(diff))
    for(const s of [-1.22,1.22]){
      const side=add(q,v,s)
      load(side)
      assert.equal(roadContact(space,side,false,false,h).name,'asphalt')
      assert.ok(!space.solid(side,h,.75,1.85))
      assert.ok(!space.water(side,h))
    }
    if(main.cover)assert.ok(main.cover.length===coverSize||main.cover.length===3*coverSize)
    const car={p:q,u,y:h,model:0}
    for(const s of [-3,3])load(add(q,u,s))
    suspension(space,car,vehicleFit[0])
    assert.ok(Math.abs(car.pitch)<.1&&Math.abs(car.bank)<.065)
  }
  assert.ok(peak>.035&&peak<.0801,'drive grade '+peak)
  assert.ok(work>.3,'there is a real cut or fill')
})

test('the exposed verge follows excavation, fill and the shared sector boundary',async()=>{
  const {cutRoadbeds}=await import('../src/roadbed.js')
  const {earthworkCover}=await import('../src/ground-cover.js')
  const road={kind:'line',tags:{highway:'primary',lanes:'2',surface:'asphalt'},pass:{limit:.08},p:[[-300,0],[300,0]]}
  road.structure={path:road.p,heights:[115,115]}
  road.box=[-300,0,300,0]
  function sector(x,h){
    const t={origin:[x,0],env:{biome:'grass'},seed:6}
    const heights=new Float32Array(coverSize).fill(h)
    cutRoadbeds({},t.origin,heights,[road],[],t)
    return earthworkCover(t,null)
  }
  assert.equal(sector(0,115),null)
  const cut=sector(0,119),fill=sector(0,111),near=sector(128,119)
  const strip=(k,j)=>k+(GRID+1)*j
  assert.equal(cut.length,3*coverSize)
  assert.ok(cut.subarray(coverSize,2*coverSize).some(v=>v>64))
  assert.equal(fill.length,coverSize)
  assert.ok(fill.some(v=>v<112))
  assert.equal(cut[0],128)
  for(let channel=0;channel<3;channel++)for(let j=0;j<=GRID;j++){
    assert.equal(cut[strip(GRID,j)+channel*coverSize],near[strip(0,j)+channel*coverSize])
  }
})

test('a graded trunk road meets both river approaches without a step or a submerged lane',()=>{
  const w=new World('Ember-Field'),land=new Land(w),space=new Space()
  const id='p0/1/-1~p0/1/0:85',p=[49414.955,-37259.512]
  const pieces=w.query(centerBox(p,565),19,{roadsOnly:true})
    .filter(f=>f.id.startsWith(id)&&f.tags.highway==='trunk')
  const span=pieces.find(f=>f.id===id+'/bridge/1540413')
  const sides=pieces.filter(f=>f.id.includes('/approach/'))
  assert.ok(span&&!span.pass&&sides.length===2)
  const before=pieces.find(f=>f.id===id+'/part/0')
  const after=pieces.find(f=>f.id===id+'/part/1650462')
  assert.ok(before.pass&&after.pass)
  const load=q=>{
    if(!space.get(q))space.add(land.generate(...q.map(tile),0,'explore'))
    return space.get(q)
  }
  const path=[...before.p.slice(-3,-1),...sides[0].p.slice(0,-1),...span.p.slice(0,-1),
    ...sides[1].p.slice(0,-1),...after.p.slice(0,3)]
  let last=null,wet=0
  for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i],n=Math.ceil(dist(a,b)*2),u=unit(sub(b,a))
    for(let j=0;j<n;j++){
      const q=add(a,u,j*dist(a,b)/n)
      load(q)
      const h=space.height(q,last??undefined)
      if(last!=null)assert.ok(Math.abs(h-last)<.16,'lane step '+(h-last)+' at '+q)
      assert.ok(!space.water(q,h),'wet tyres at '+q)
      if(space.water(q,h-4))wet++
      last=h
    }
  }
  assert.ok(wet>5,'the river remains beneath the deck')
})

test('a 14 metre cut or embankment meets its hillside gradually across sectors',async()=>{
  const {cutRoadbeds}=await import('../src/roadbed.js')
  const road={id:'grade',kind:'line',tags:{highway:'primary',lanes:'2',surface:'asphalt'},pass:{limit:.08},p:[[-300,45],[300,45]]}
  road.structure={path:road.p,heights:[115,115]}
  road.box=[-300,45,300,45]
  for(const ground of [129,101]){
    const sectors=[0,128].map(z=>{
      const t={origin:[0,z],env:{biome:'grass'},seed:6}
      t.heights=new Float32Array(coverSize).fill(ground)
      cutRoadbeds({},t.origin,t.heights,[road],[],t)
      return t
    })
    const h=z=>sectors[tile(z)].heights[GRID/2+(GRID+1)*Math.round((z-128*tile(z)+HALF)*GRID/SIZE)]
    for(let x=0;x<=GRID;x++){
      const k=x+GRID*(GRID+1)
      assert.equal(sectors[0].heights[k],sectors[1].heights[x])
      assert.equal(sectors[0].earthwork[k],sectors[1].earthwork[x])
    }
    assert.ok(Math.abs(h(66)-ground)>4,'continues to grade beyond the narrow verge')
    assert.equal(h(90),ground)
    for(let z=46;z<88;z+=2)assert.ok(Math.abs(h(z+2)-h(z))<1.9,'incline at '+z)
    const {earthworkSampler}=await import('../Elsewhere/src/road-verge.js')
    const cross=earthworkSampler(6,[road],[-64,-64,64,192])
    for(let z=46;z<90;z+=2)assert.ok(Math.abs((cross(0,z,ground)?.height??ground)-h(z))<.0001,'section at '+z)
  }
})

test('a real cutting is the same underfoot, in the atlas and in the driving horizon',async()=>{
  const {panorama,panoramaOrigin}=await import('../src/panorama.js')
  const w=new World('Halcyon'),land=new Land(w),space=new Space()
  const p=[-34638.46819,-41544.71926],o=panoramaOrigin(p)
  const report=inspect(w,p)
  assert.equal(report.earthwork?.part,'carriageway')
  assert.ok(report.earthwork.depth>5)
  assert.deepEqual(report.earthwork,w.earthworkAt(...p))
  const sky=panorama(land,o),vertices=sky.position
  let checked=0
  for(let i=0;i<vertices.length;i+=3){
    const v=[o[0]+vertices[i],o[1]+vertices[i+2]]
    if(dist(p,v)>54)continue
    const cut=w.earthworkAt(...v)
    if(!cut||cut.part!=='carriageway')continue
    if(!space.get(v))space.add(land.generate(...v.map(tile),0,'explore'))
    assert.ok(Math.abs(space.ground(v)-cut.height)<.01,'ground at '+v)
    assert.ok(Math.abs(vertices[i+1]+.65-cut.height)<.01,'distant at '+v)
    checked++
  }
  assert.ok(checked>=8,'graded horizon knots '+checked)
})

test('cultivation and woody roots stop at fresh road banks without erasing road paint or water',async()=>{
  const {plantingSpace}=await import('../src/flora.js')
  const {trimCrops,groundInk,mats}=await import('../src/ground.js')
  const f={id:'test',kind:'line',tags:{highway:'primary'},pass:{},p:[[-300,0],[300,0]],box:[-300,0,300,0]}
  f.structure={path:f.p,heights:[90,90]}
  const t={box:[-64,-64,64,64],origin:[0,0],fs:[f],blocks:[],world:{groundAt:()=>103},seed:427}
  assert.equal(plantingSpace(t,[0,11]),false)
  assert.equal(plantingSpace(t,[0,55]),true)
  const res=128,data=new Uint8Array(4*res*res)
  for(let k=0;k<data.length;k+=4)data[k]=groundInk(mats.field)
  data[0]=groundInk(mats.asphalt)
  data[4]=groundInk(mats.water)
  t.cover=new Uint8Array(coverSize)
  t.batter=new Uint8Array(coverSize)
  t.batter.fill(255,0,coverSize/2)
  trimCrops(data,res,t)
  assert.equal(data[0],groundInk(mats.asphalt))
  assert.equal(data[4],groundInk(mats.water))
  assert.equal(data[8],groundInk(mats.blend))
  assert.equal(data.at(-4),groundInk(mats.field))
})

test('roadside litter spans the streamed sector edge on the finished bank',async()=>{
  const {STRIDE,T}=await import('../src/mesh.js')
  const w=new World('Halcyon'),land=new Land(w),space=new Space()
  const d=land.generate(-271,-325,0)
  space.add(d)
  space.add(land.generate(-270,-325,0))
  const a=d.near.data
  let count=0,outer=0
  for(let i=0;i<a.length;i+=STRIDE){
    if(a[i+8]!==T.litter)continue
    const p=[d.origin[0]+a[i],d.origin[1]+a[i+2]]
    if(dist(p,[-34624,-41564])>5)continue
    const offset=a[i+1]-space.ground(p)
    assert.ok(Math.abs(offset)<.11,'leaf at '+p+' is '+offset.toFixed(2)+' m off the cut')
    count++
    if(a[i]>HALF)outer++
  }
  assert.ok(count>=4&&outer>0,'measured a leaf patch owned by the western sector')
})

test('regrowth interrupts the exposed band in the same places on either side of a tile join',async()=>{
  const {earthworkCover}=await import('../src/ground-cover.js')
  const field=(x,n=57)=>earthworkCover({seed:n,env:{biome:'grass'},origin:[x,-128],
    earthwork:new Int8Array(coverSize).fill(113)},null)
  const a=field(-128),b=field(0),c=field(0,1123)
  assert.notDeepEqual(b,c)
  const grass=a.subarray(0,coverSize),rock=a.subarray(coverSize,coverSize*2)
  assert.ok(Math.max(...grass)-Math.min(...grass)>26)
  assert.ok(Math.max(...rock)-Math.min(...rock)>65)
  for(let i=0;i<=GRID;i++)for(let j=0;j<3;j++){
    const k=i*(GRID+1)+j*coverSize
    assert.equal(a[k+GRID],b[k])
  }
})

test('road-edge plants rooted along the Halcyon cut clear the traffic lanes',async()=>{
  const {STRIDE,T}=await import('../src/mesh.js')
  const {width}=await import('../src/geo.js')
  const w=new World('Halcyon'),land=new Land(w)
  const p=[-34638.46819,-41544.71926]
  const roads=w.query(centerBox(p,82),17,{roadsOnly:true}).filter(f=>f.kind==='line'&&f.pass)
  let examined=0
  for(const i of [-271,-270]){
    const d=land.generate(i,-325,0),a=d.near.data
    for(let k=0;k<a.length;k+=STRIDE){
      if(a[k+8]!==T.weeds)continue
      const v=[d.origin[0]+a[k],d.origin[1]+a[k+2]]
      if(dist(p,v)>48)continue
      for(const f of roads){
        const gap=width(f.tags)/2
        for(let j=1;j<f.p.length;j++)assert.ok(segDist2(v,f.p[j-1],f.p[j])>=(gap-.001)**2,'weeds in lane at '+v)
      }
      examined++
    }
  }
  assert.ok(roads.length&&examined>12)
})
