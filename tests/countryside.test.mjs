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
