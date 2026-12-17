import assert from 'node:assert/strict'
import test from 'node:test'
import {makeFrame,applyFrame} from '../src/server-frame.js'
import {Ray,Scene,Vector3} from 'three'
import {Batch,STRIDE} from '../src/mesh.js'
import {drawFitting} from '../src/interior-fixtures.js'
import {World} from '../Elsewhere/src/world.js'
import {visitRun,positionVisit} from '../src/benchmark-camera.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {add,basis,dist,dot,normal,sub,tile} from '../src/geo.js'
import {unitAt} from '../src/room-power.js'
import {walkingGrid} from '../src/floor-space.js'
import {garmentAction,garmentPanel} from '../src/garment-care.js'
import {costumes} from '../src/wardrobe/costume-loot.js'
import {aimAt} from './fixture.mjs'

const address='aat-300004239'
const sectors=new Map()
function visit(key=address){
  const run=visitRun(key),{point,seed}=run
  const g=new Game({p:point.slice(),seed,yaw:0},{...run,nonce:47})
  if(!sectors.has(key))sectors.set(key,new Land(new World(seed)).generate(...point.map(tile),0))
  g.integrate(structuredClone(sectors.get(key)))
  g.readyAtSpawn(false)
  positionVisit(g,key)
  return g
}

function atStall(){
  const g=visit(),r=g.room
  const piece=r.fittings.find(f=>f.type==='shower')
  const tap=r.fixtures.find(f=>f.type==='shower')
  assert(tap,'no control on the installed shower')
  const mixer=basis(piece.p,piece.u)(.056,-.397)
  assert(dist(tap.p,mixer)<.001&&Math.abs(tap.y-r.y-1.108)<.001)
  return {g,r,piece,tap}
}

function dressed(){
  const scene=atStall(),{g}=scene
  g.mode='survival'
  g.rules={...g.rules,water:1}
  g.clock=1190
  g.bag={boots:1,coat:1,soap:2}
  g.equip={feet:'boots'}
  g.garments={coat:{dirt:91,wet:42,wear:17},boots:{dirt:70,wet:0,wear:58}}
  g.horde.nearest=Infinity
  g.updateContext()
  return scene
}

test('the shower visit opens on a usable mixer and Explore can run and stop the water',()=>{
  const {g,tap}=atStall()
  const bag={...g.bag}
  g.updateContext()
  assert.equal(g.prompt?.item,tap)
  assert.equal(g.prompt.label,'Run shower')
  g.interact()
  assert.equal(g.shower?.id,tap.id)
  assert(g.shower.until>g.time&&g.shower.until<=g.time+6)
  assert(!Object.hasOwn(g.snapshot(),'shower'))
  g.updateContext()
  assert.equal(g.prompt?.label,'Turn shower off')
  g.interact()
  assert(!g.shower)
  assert.deepEqual(g.bag,bag)
})

test('washing a worn costume keeps its appearance, garment record and dedicated replica in sync',()=>{
  const {g,tap}=dressed(),{g:client}=dressed()
  const {id,name,pieces}=costumes[0]
  g.equip={}
  g.bag[id]=1
  g.garments[id]={dirt:60,wear:10,wet:0}
  assert(g.use(id))
  g.updateContext()
  assert.equal(g.prompt.label,'Wash '+name+' · 1 soap')
  g.interact()
  assert.equal(g.shower?.id,tap.id)
  assert.equal(g.bag.soap,1)
  assert.equal(g.garments.coat.dirt,91)
  assert.deepEqual(g.garments[id],{dirt:0,wear:10,wet:100})
  applyFrame(client,JSON.parse(JSON.stringify(makeFrame(g))))
  assert.equal(client.shower.id,tap.id)
  assert.deepEqual(client.wardrobe,g.wardrobe)
  assert.deepEqual(client.garments[id],g.garments[id])
  for(const key of pieces){
    const {condition}=g.wardrobe.items.find(item=>item.id===key)
    assert.equal(condition.dirty,0)
    assert.equal(condition.wet,1)
    assert.equal(condition.worn,.1)
  }
})

test('the mixer names one worn garment before spending one soap, with no bottle exchange',()=>{
  const {g,tap}=dressed()
  assert.equal(g.prompt?.item,tap)
  assert.match(g.prompt.label,/Wash walking boots · 1 soap/i)
  assert.match(garmentPanel(g),/garment:shower\/coat/)
  g.interact()
  assert.deepEqual(g.garments.boots,{wet:100,dirt:0,wear:58})
  assert.equal(g.garments.coat.dirt,91)
  assert.deepEqual(g.bag,{boots:1,coat:1,soap:1})
  assert(!garmentAction(g,'shower/boots'))
  assert(!garmentAction(g,'shower/coat/extra'))
  g.time+=6
  assert(garmentAction(g,'shower/coat'))
  assert.deepEqual(g.garments.coat,{wet:100,dirt:0,wear:17})
  assert.deepEqual(g.bag,{boots:1,coat:1})
})

test('a mains cutoff cannot spend a sink reserve, a bottle or soap at the shower',()=>{
  const {g,tap}=dressed()
  g.clock=1440
  g.bag.water=1
  const before={...g.bag},taps={...g.taps}
  g.updateContext()
  assert.match(g.prompt?.label||'',/no water/i)
  g.interact()
  assert(!g.shower&&!garmentAction(g,'shower/boots'))
  assert(!garmentPanel(g).includes('garment:shower/'))
  assert.deepEqual(g.bag,before)
  assert.deepEqual({...g.taps},taps)
  assert(!g.taps[tap.id])
  assert.equal(g.garments.boots.dirt,70)
  assert(garmentAction(g,'wash/boots'))
  assert.equal(g.bag.empty,1)
})

test('a stale wash cannot bypass reach, the rear wall, glass, missing soap or unsafe conditions',()=>{
  const {g,r,tap}=dressed()
  const stand=g.p,feet=g.y,dir=normal(tap.u)
  function rejects(){
    assert(!garmentAction(g,'shower/boots'))
    assert.equal(g.garments.boots.dirt,70)
    assert(!g.shower)
  }
  g.p=add(tap.p,dir,3)
  rejects()
  g.p=add(tap.p,dir,-.88)
  rejects()
  g.p=add(add(tap.p,dir,.527),tap.u,1.01)
  rejects()
  g.p=stand
  g.y=feet+3
  rejects()
  g.y=feet
  g.room=null
  rejects()
  g.room=r
  g.horde.nearest=1
  rejects()
  g.horde.nearest=Infinity
  assert.equal(g.bag.soap,2)
  delete g.bag.soap
  rejects()
  assert.equal(dot(sub(g.p,tap.p),dir)>0,true)
  aimAt(g,tap.p,tap.y)
  assert(!Object.hasOwn(g.bag,'soap'))
})

test('running the shower is a short co-op effect while clothing and soap reconcile together',()=>{
  const {g:host,tap}=dressed(),{g:guest}=dressed(),send={},receive={}
  host.interact()
  const first=makeFrame(host,send)
  assert.equal(first.shower?.id,tap.id)
  assert(!Object.hasOwn(first.shower,'p'),'the client supplies its own installed position')
  assert(applyFrame(guest,first,receive))
  assert.equal(guest.shower.id,tap.id)
  assert.equal(guest.bag.soap,1)
  assert.equal(guest.garments.boots.dirt,0)
  host.time+=6
  const stop=makeFrame(host,send)
  assert(applyFrame(guest,stop,receive))
  assert(!guest.shower)
  assert(!applyFrame(guest,first,receive)&&!guest.shower)
})

test('the shower sprays from the fitted head into its own tray and reuses a single buffer across rebases',async()=>{
  const {g,tap}=atStall()
  const {syncShower,clearShower}=await import('../src/shower-water.js')
  const view={scene:new Scene(),origin:[0,0],quality:2}
  syncShower(view,g)
  assert.equal(view.scene.children.length,0)
  g.interact()
  const sample=t=>{
    g.time=t
    syncShower(view,g)
    assert.equal(view.scene.children.length,1)
    const mesh=view.scene.children[0]
    assert(mesh.isLineSegments&&mesh.material.transparent&&!mesh.material.depthWrite)
    assert(Math.abs(mesh.position.y-tap.floor)<.001)
    assert(Math.abs(mesh.position.x+view.origin[0]-tap.head[0])<.001)
    assert(Math.abs(mesh.position.z+view.origin[1]-tap.head[1])<.001)
    assert(!mesh.layers.isEnabled(1),'droplets should not cast a second set of shadows')
    const buffer=mesh.geometry.attributes.position,count=mesh.geometry.drawRange.count
    assert(count<=buffer.count&&count%2===0)
    const points=buffer.array.slice(0,count*3)
    let low=Infinity,high=0
    for(let i=0;i<points.length;i+=3){
      const x=points[i],y=points[i+1],z=points[i+2]
      assert(Math.abs(x)<.315&&z>-.31&&z<.504)
      low=Math.min(low,y);high=Math.max(high,y)
    }
    assert(low>=tap.drain-.001&&high<=tap.height+.001)
    return {mesh,points,low,high,count}
  }
  const first=sample(.92)
  assert(first.count>250&&first.high>tap.height-.06&&first.low<tap.drain+.03)
  for(let j=0;j<164;j++){
    const frame=sample(1.14+j*.019)
    assert.equal(frame.mesh,first.mesh)
    assert.notDeepEqual(frame.points,first.points)
  }
  view.origin=[9216,-4192]
  assert.deepEqual(sample(.92).points,first.points)
  g.time=7
  syncShower(view,g)
  assert(!first.mesh.visible)
  clearShower(view)
  assert.equal(view.scene.children.length,0)
})

test('each private flat has a separately targeted level shower inside its own wet room',()=>{
  const g=visit('flat'),r=g.room,grid=walkingGrid(r,r.door)
  assert(grid.walk(r.fittings,r.pockets))
  const taps=r.fixtures.filter(t=>t.type==='shower'&&t.levelEntry)
  assert.equal(taps.length,r.units.length)
  for(const z of r.units){
    const piece=r.fittings.find(f=>f.type==='bath'&&f.wing===z.unit)
    const tap=taps.find(t=>t.wing===z.unit)
    assert(tap&&piece?.shower?.levelEntry)
    assert(tap.id.startsWith(z.unit+'/bath/'))
    assert(tap.height>2.08&&tap.height<2.3&&tap.drain<.04)
    g.p=grid.approach(piece.shower)
    assert(g.p&&!g.space.solid(g.p,r.y,.335))
    assert(unitAt(r,g.p)===z)
    aimAt(g,tap.p,tap.y)
    assert(g.prompt?.item===tap)
    g.interact()
    assert.equal(g.shower?.id,tap.id)
    g.interact()
    assert(!g.shower)
  }
})

test('the ground-floor oak stair home sends a fully usable mixer through its sector payload',()=>{
  const g=visit('stair-timber'),r=g.room
  const f=r.fittings.find(f=>f.type==='shower')
  const tap=g.space.get(r.center).fixtures.find(t=>t.type==='shower'&&t.room===r.id)
  assert(tap)
  assert(tap.height-tap.drain>=2)
  assert(tap.y-tap.floor-tap.drain>.94)
  g.p=add(f.p,normal(f.u),1.075)
  assert(!g.space.solid(g.p,r.y,.336))
  aimAt(g,tap.p,tap.y)
  assert(g.prompt?.item===tap)
  g.interact()
  assert.equal(g.shower?.id,tap.id)
})

test('installed showers build a connected mixer and head at exactly the spray coordinates',()=>{
  const g=visit('flat'),r=g.room
  const cases=r.fittings.filter(f=>f.type==='shower'||f.shower)
  assert(cases.length>=3)
  for(const f of cases){
    const shape=f.shower||f
    const tap=r.fixtures.find(i=>i.type==='shower'&&dist(i.p,shape.p)<.45)
    const m=new Batch(shape.p)
    const pieces={}
    m.observe=(n,k)=>{pieces[k]=n}
    assert(drawFitting(m,f,0,{ink:0x743735,trim:0x896562,spot:0xc7b344},0x734729))
    assert.equal(Number.isInteger(pieces.shower),shape.fit.kind==='stall')
    assert.equal(Number.isInteger(pieces.showerBath),shape.fit.kind==='bath')
    const start=pieces.drainCover
    assert(Number.isInteger(start)&&pieces.showerHead>start)
    const {data}=m.bake()
    const at=(p,y,e,r)=>{
      const [x,z]=sub(p,shape.p)
      let count=0
      for(let i=start*STRIDE;i<data.length;i+=STRIDE)if(Math.abs(data[i+1]-y)<e&&
        Math.hypot(data[i]-x,data[i+2]-z)<r)count++
      return count
    }
    assert(at(tap.head,tap.height,.002,.16)>=8,'underside of the spray plate')
    assert(at(tap.p,tap.y-tap.floor,.039,.185)>=20,'mixer body and controls')
    assert(at(tap.head,tap.drain,.012,.5)>=8,'water collection area')
    assert.equal([...data].some(v=>!Number.isFinite(v)),false)
  }
})

test('a recessed shower, a stall and a single-ended bath report only their own fitted parts',async()=>{
  const {showerFixture}=await import('../src/shower.js')
  const {syncShower,clearShower}=await import('../src/shower-water.js')
  const {showerFitting}=await import('../src/shower-fitting.js')
  for(const kind of ['stall','level','bath']){
    const area={type:'shower',p:[3,-6],u:[.6,-.8],w:.878,d:kind==='stall'?1.19:1.2,h:2.25,
      levelEntry:kind==='level',stack:87,fit:{kind,metal:'nickel',handset:true,linear:kind!=='bath'}}
    const batch=new Batch(area.p),parts={}
    batch.observe=(first,...keys)=>{for(const k of keys)parts[k]=[first,batch.n]}
    showerFitting(batch,area,0,{spot:0x859497,ink:0x494341})
    const tap=showerFixture(area,0,'home','home/1')
    const {data,indices}=batch.bake()
    assert.equal(!!parts.bathtub,kind==='bath')
    assert.equal(!!parts.showerBath,kind==='bath')
    assert.equal(!!parts.shower,kind==='stall')
    assert.equal(!!parts.showerCurtain,kind!=='level')
    assert.equal(!!parts.curtainRing,kind!=='level')
    assert(!parts.showerRoom)
    for(const k of ['drainCover','showerHead'])assert(parts[k],k)
    const [first,end]=parts.showerHead
    for(let i=first;i<end;i++){
      const x=data[i*STRIDE],y=data[i*STRIDE+1],z=data[i*STRIDE+2]
      assert(dist(add(area.p,[x,z]),tap.head)<.143)
      assert(Math.abs(y-tap.height)<.061)
    }
    if(kind!=='bath')continue
    const [a,b]=parts.bathtub
    // A raised support plate can otherwise hide the low point of the
    // vessel and drain even though its outside dimensions are correct.
    const point=i=>new Vector3().fromArray(data,i*STRIDE)
    const ray=new Ray(new Vector3(0,.5,0),new Vector3(0,-1,0))
    const hit=new Vector3()
    let support=0
    for(let i=0;i<indices.length&&indices[i]<a;i+=3){
      const tri=[point(indices[i]),point(indices[i+1]),point(indices[i+2])]
      if(ray.intersectTriangle(...tri,false,hit))support=Math.max(support,hit.y)
    }
    assert(support>.09&&support<tap.drain,'plinth intrudes through the bath')
    const values=[[],[],[]]
    for(let i=a;i<b;i++){
      const v=[data[i*STRIDE],data[i*STRIDE+2]]
      values[0].push(dot(v,area.u));values[1].push(dot(v,normal(area.u)));values[2].push(data[i*STRIDE+1])
    }
    const spans=values.map(group=>Math.max(...group)-Math.min(...group))
    assert(Math.abs(spans[0]-.7)<.001&&Math.abs(spans[1]-1.2)<.001)
    assert(Math.abs(spans[2]-.415)<.003)
    const {g}=atStall(),view={scene:new Scene(),origin:[0,0],quality:2}
    tap.room=g.room.id
    g.space.nearby=()=>[tap]
    g.shower={room:tap.room,id:tap.id,until:4.8}
    for(let frame=0;frame<72;frame++){
      g.time=.71+frame*.048
      syncShower(view,g)
      const {array}=view.spray.points
      for(let i=0;i<view.spray.mesh.geometry.drawRange.count*3;i+=3){
        assert(Math.abs(array[i])<.258)
        assert(array[i+1]>=tap.drain&&array[i+1]<=tap.height+.001)
      }
    }
    clearShower(view)
  }
})

test('laundry hangs from its fixings and dry mats stay out of the level shower',()=>{
  for(const wet of [false,true])for(const w of [1.73,2.154]){
    const p=[1.77,1.15],u=[.8,-.6],y=5.83
    const f={type:'bath',p,u,w,d:.74,h:1.99,stack:217}
    if(wet)f.shower={type:'shower',p:basis(p,u)(-1.1,1),u,w:.85,d:.105,h:2.25,
      levelEntry:true,fit:{kind:'level',metal:'black',handset:true},stack:217}
    const m=new Batch(p),range={}
    m.observe=(first,key)=>{range[key]=[first,m.n]}
    assert(drawFitting(m,f,y,{spot:0x6da37a,ink:0x334963,trim:0x997456},0x855439))
    const {data}=m.bake()
    const box=key=>{
      assert(range[key],'missing '+key)
      const [a,b]=range[key],X=[],Z=[],H=[]
      for(let i=a*STRIDE;i<b*STRIDE;i+=STRIDE){
        const v=[data[i],data[i+2]]
        X.push(dot(v,u));Z.push(dot(v,normal(u)));H.push(data[i+1]-y)
      }
      return [X,Z,H].map(values=>[Math.min(...values),Math.max(...values)])
    }
    const span=([a,b])=>b-a
    const touch=(A,B)=>A.every(([a,b],i)=>a<=B[i][1]+.002&&b>=B[i][0]-.002)
    const hook=box('bathroomHook'),bar=box('towelBar')
    assert(touch(bar,box('handTowel'))&&touch(hook,box('bathTowel')))
    assert(hook[1][0]<=-.29&&bar[1][0]<=-.29,'supports against tiles')
    assert(!touch(box('bathTowel'),box('medicineCabinet')))
    assert(!touch(box('handTowel'),box('bathTowel')))
    assert(box('bathroomSink')[2][1]<box('medicineCabinet')[2][0])
    assert.equal(!!range.bathMat,!wet)
    if(wet)continue
    const [x,z,h]=box('bathMat')
    assert(Math.abs(span(x)-.8)<.005&&Math.abs(span(z)-.5)<.005)
    assert(h[0]>.003&&h[1]<.03&&z[0]>.37)
    assert(x[0]>-w/2&&x[1]<w/2)
  }
})

test('the folded shower curtain hangs from six light metal loops with clearance around the rail',async()=>{
  const {showerFitting}=await import('../src/shower-fitting.js')
  for(const kind of ['stall','bath']){
    const f={type:'shower',p:[7,-5],u:[.6,-.8],w:.878,d:1.19,h:2.25,stack:87,fit:{kind}}
    const m=new Batch(f.p)
    let rings
    m.observe=(first,key)=>{if(key==='curtainRing')rings=[first,m.n]}
    showerFitting(m,f,0,{spot:0x859497,ink:0x494341})
    const {indices,data}=m.bake(),[start,end]=rings
    const triangles=[]
    const point=i=>new Vector3().fromArray(data,i*STRIDE)
    for(let i=0;i<indices.length;i+=3){
      if(indices[i]>=start&&indices[i]<end)triangles.push([point(indices[i]),point(indices[i+1]),point(indices[i+2])])
    }
    // Probe through each fold from inside the 26 mm diameter pole.
    // Both crossings must be outside the pole. A solid plate fails too.
    const left=kind==='bath'?-.275:-.428
    for(let i=0;i<6;i++){
      const centre=left+(-.177-left)*(i+.5)/6
      const [x,z]=basis([0,0],f.u)(centre,.459)
      for(const sign of [-1,1]){
        const origin=new Vector3(x,2.092,z),hit=new Vector3()
        const ray=new Ray(origin,new Vector3(0,sign,0))
        let nearest=Infinity
        for(const tri of triangles)if(ray.intersectTriangle(...tri,false,hit))nearest=Math.min(nearest,hit.distanceTo(origin))
        assert(nearest>.013&&nearest<.06,kind+' ring '+i+' clearance '+nearest)
      }
    }
    assert(triangles.length<=120,kind+' ring budget exceeded by '+(triangles.length-120))
  }
})
