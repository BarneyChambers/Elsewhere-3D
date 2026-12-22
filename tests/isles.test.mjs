import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {World} from '../Elsewhere/src/world.js'
import {islandsIn} from '../Elsewhere/src/isles.js'
import {structureAt} from '../Elsewhere/src/grade.js'
import {Space} from '../src/space.js'
import {STRIDE} from '../src/mesh.js'
import {seaStack} from '../src/sea-stacks.js'
import {islandSkyline} from '../src/isle-skyline.js'
import {Land} from '../src/tiles.js'
import {Game} from '../src/game.js'
import {switchGun} from '../src/field-kit.js'
import {moveCar} from '../src/car-impact.js'
import {carSpec} from '../src/range.js'
import {roadContact,roadSamples} from '../src/road-grip.js'
import {depthAt} from '../src/swim.js'
import {add,dist,heading,lerp,street,tile} from '../src/geo.js'

const seed='Halcyon',world=new World(seed),land=new Land(world)
const sites=islandsIn(world,world.earth.isles.box)
const get=(s,id)=>s.features.find(f=>f.id===s.id+'/'+id)
const byKey=k=>sites.find(s=>s.id==='isles/'+k)
const near=(a,b,r=.001)=>assert(Math.abs(a-b)<r,a+' vs '+b)
function loadAround(space,p,r=32,game){
  for(let i=tile(p[0]-r);i<=tile(p[0]+r);i++)for(let j=tile(p[1]-r);j<=tile(p[1]+r);j++){
    if(space.sectors.has(i+':'+j))continue
    const d=land.generate(i,j,0)
    assert(d.isles)
    for(const k of ['base','near','glass']){
      const {data,indices}=d[k]
      assert(data.every(Number.isFinite),d.key)
      assert(indices.every(i=>i<data.length/10),d.key)
      delete d[k]
    }
    if(game)game.integrate(d)
    else space.add(d)
  }
}
function checkPath(space,f,direction,drive){
  const ps=direction>0?f.p:[...f.p].reverse()
  let previous=structureAt(f.structure,ps[0])
  for(let i=1;i<ps.length;i++){
    const a=ps[i-1],b=ps[i],n=Math.ceil(dist(a,b)/(drive?.58:.34))
    for(let j=0;j<=n;j++){
      const p=lerp(a,b,j/n)
      loadAround(space,p)
      const h=structureAt(f.structure,p)
      const y=drive?space.height(p,previous):space.ground(p,previous)
      if(Math.abs(y-h)>.46)assert.fail(f.id+' changed level at '+p+' from '+previous+' to '+y+' expected '+h)
      if(direction===1){
        if(space.solid(p,y,drive?1.04:.33))assert.fail(f.id+' blocked at '+p+' height '+y)
        if(f.isle.inundation==null&&space.water(p,y))assert.fail(f.id+' wet at '+p)
      }
      previous=y
    }
  }
}

for(const s of sites)test(s.name+' · every visit, entrance, station, gate and both directions on every surveyed path',()=>{
  const space=new Space()
  for(const f of s.features){
    if(f.kind==='line'&&f.tags.highway){
      for(const direction of [-1,1]){
        checkPath(space,f,direction,false)
        if(street(f.tags))checkPath(space,f,direction,true)
      }
    }
    if(!['station','door','visit','gate'].includes(f.isle.role))continue
    const p=f.p[0]
    loadAround(space,p)
    const y=space.ground(p,f.structure?.start)
    if(f.structure)near(y,f.structure.start,.41)
    assert(!space.solid(p,y,.33),f.id)
    assert(!space.water(p,y),f.id)
    if(f.isle.role==='visit'){
      const card=JSON.parse(readFileSync(new URL('../assets/postcards/'+f.isle.slug+'.json',import.meta.url)))
      assert.deepEqual(card.p,p,f.id)
      assert.equal(card.seed,seed)
      assert.equal(card.town,s.name)
    }
  }
})

test('streamed island detail restores identical shore, surfaces and meshes at a tide gate and a layered street',()=>{
  for(const p of [byKey('windward').at([-28,113]),byKey('meridian').at([0,189])]){
    const [i,j]=p.map(tile),full=land.generate(i,j,256)
    const {near:mesh,...source}=full
    const {near:empty,detailLayout,...coarse}=land.generate(i,j,256,'coarse')
    assert(full.isles&&mesh.indices.length&&full.surfaces.length)
    assert(full.bands.length&&full.mask.length&&full.shore.length===full.bands.length)
    assert(!full.riverDepth&&!empty)
    assert.deepEqual(detailLayout,[mesh.data.length/STRIDE,mesh.indices.length])
    assert.deepEqual(coarse,source)
    const restored=new Land(new World(seed)).generate(i,j,0,'near')
    assert.deepEqual(restored,mesh)
  }
})

test('the Sentinels keep distinct outlines at sea level and across the skyline handoff',()=>{
  const s=byKey('windward')
  const stacks=s.features.filter(f=>f.isle?.role==='stack')
  const span=list=>Math.max(...list)-Math.min(...list)
  const profiles=stacks.map(f=>{
    const {rings,summit}=seaStack(f,world.s)
    const {radius,height}=f.isle
    const vertices=[],indices=[]
    islandSkyline([{features:[f]}],s.o,(x,y,z)=>vertices.push([x+s.o[0],y,z+s.o[1]])-1,indices,world.s)
    assert(indices.every(i=>i>=0&&i<vertices.length))
    assert.deepEqual(vertices.slice(-f.p.length),rings.at(-1))
    assert.deepEqual(vertices[0],summit)
    for(let i=0;i<f.p.length;i++){
      assert(dist(f.p[i],[rings[1][i][0],rings[1][i][2]])<.2)
      for(let j=1;j<rings.length;j++)assert(rings[j][i][1]>rings[j-1][i][1])
    }
    return {width:span(rings.at(-1).map(p=>p[2]))/radius,
      fall:span(rings.at(-1).map(p=>p[1]))/height,centre:summit[1]/height}
  })
  const [shelf,needle,split]=profiles
  assert(shelf.width>1&&shelf.fall>.18&&shelf.centre>.87)
  assert(needle.width<.7&&needle.centre>.95)
  assert(split.width>.95&&split.fall>.18&&split.centre<.76)
})

test('the rock face by Needle Bridge shares its pigment across the wet and dry survey cells',()=>{
  const s=byKey('windward'),p=s.at([63,-216])
  const landform=land.generate(tile(p[0]),tile(p[1]),256,'explore')
  const {mask}=landform
  let high=0,low=0
  for(let i=0;i<mask.length;i+=4){
    if(mask[i+2]!==129)continue
    if(mask[i]>>3===6&&mask[i+3]===255)high++
    if(mask[i]>>3===5&&mask[i+3]>=211&&mask[i+3]<255)low++
  }
  assert(high>0&&low>0)
})

test('the tidal road closes and reopens, with a dry detour and water under the high crossings',()=>{
  const s=byKey('windward'),space=new Space()
  const p=s.at([-28,113]),by=s.at([-68,113])
  for(const q of [p,by])loadAround(space,q)
  assert(!space.water(p,.22))
  assert(space.setWaterClock(372))
  near(depthAt(space,p,.22),.31)
  assert(!space.water(by,3.5))
  assert(space.setWaterClock(744))
  assert.equal(depthAt(space,p,.22),0)
  for(const [id,x,z] of [['arch',27,-202],['span',45,224],['pier/-56',32,-56],['cross',90,-24]]){
    const q=s.at([x,z]),f=get(s,id),deck=structureAt(f.structure,q)
    loadAround(space,q)
    near(space.ground(q,0),0)
    near(space.ground(q,deck),deck)
    assert(space.water(q,0)&&!space.water(q,deck),id)
    assert(!space.solid(q,0,.32),id)
    assert(!space.solid(q,deck,.32),id)
  }
})
test('contact patches follow the tunnel, ramp and street without projecting the bore onto the upper level',()=>{
  const s=byKey('meridian'),space=new Space()
  const fit={z:.84,axle:[-1.39,1.32]}
  for(const [x,z,y] of [[-415,189,12-44*7/73],[-337,189,5],[0,189,5],[0,189,12],[0,213,5]]){
    const p=s.at([x,z])
    loadAround(space,p)
    const road=roadSamples({space},{p,u:[1,0],y},fit)
    assert(road.patch.every(c=>c.name==='asphalt'),[x,z,y].join('/'))
  }
  const p=byKey('rime').at([-11,-242])
  loadAround(space,p)
  for(const y of [207.27,251,207.27]){
    assert.equal(roadContact(space,p,false,false,y).name,y===251?'grass':'asphalt')
  }
})
test('the upper park, mountain spur, underground shops and lower streets each support the correct height',()=>{
  for(const [s,x,z,low,high] of [[byKey('meridian'),0,189,5,12],[byKey('meridian'),50,68,5,12],
    [byKey('meridian'),-152,89,12,17],[byKey('vine'),-285,120,29,41],[byKey('rime'),-11,-242,207.27,251]]){
    const space=new Space(),p=s.at([x,z])
    loadAround(space,p)
    for(const y of [low,high]){
      near(space.ground(p,y),y,.02)
      assert(!space.solid(p,y,.33))
    }
  }
})
function parked(s,bay){
  const p=bay.p[0],g=new Game({seed,town:s.name,centre:s.o,p:add(p,bay.isle.u,-3),yaw:heading(bay.isle.u)},{mode:'explore'})
  loadAround(g.space,p,15,g)
  const v=g.vehicles[bay.id+'/car']
  assert(v&&v.parked&&v.fuel>0&&v.hp>0,bay.id)
  near(v.y,bay.structure.start,.15)
  assert(!g.space.water(p,v.y)&&!g.space.solid(p,v.y,1.04,1.78,v.id),bay.id)
  return {g,v}
}
function drive(g,v,q){
  const ok=moveCar(g,v,v.u,q.slice(),carSpec(v))
  if(!ok||dist(v.p,q)>.02)return false
  g.space.reposition(v)
  return true
}
test('The high table starts on open snow with a reachable pickup and a visible wild reindeer herd',()=>{
  const card=JSON.parse(readFileSync(new URL('../assets/postcards/tabletop.json',import.meta.url)))
  const g=new Game(card,{mode:'explore',nonce:card.nonce,saved:card})
  loadAround(g.space,g.p,109,g)
  g.y=g.space.ground(g.p)
  g.wildlife.stream(g)
  const herd=g.wildlife.animals.filter(a=>a.kind==='reindeer'&&dist(a.p,g.p)<32)
  assert(herd.length>=2&&g.packSnow>0)
  const [v]=Object.values(g.vehicles)
  assert(v.fuel&&v.parked&&v.hp>0&&dist(g.p,v.p)<5)
  const a=herd[0],y=g.y+1.37
  const x=a.p[0]-g.p[0],h=a.y+.85*a.size-y,z=a.p[1]-g.p[1]
  const length=Math.hypot(x,h,z)
  assert(Math.abs(heading([x,z])-g.camYaw)<.27)
  switchGun(g,'Digit7')
  g.aim={p:g.p,y,axis:[x/length,h/length,z/length]}
  g.horde.shoot()
  assert(g.shotFX.hit&&herd.some(a=>a.down))
  const origin=v.p.slice()
  for(let i=1;i<=40;i++)assert(drive(g,v,add(origin,v.u,i*.25)),'pickup step '+i)
})

test('each of the nineteen surveyed lay-bys has a usable vehicle with space to leave',()=>{
  let count=0
  for(const s of sites)for(const f of s.features.filter(f=>f.isle.role==='parking')){
    const {g,v}=parked(s,f)
    for(let i=1;i<=19;i++)assert(drive(g,v,add(f.p[0],v.u,i*.22)),f.id+' step '+i)
    count++
  }
  assert.equal(count,19)
})
test('a car can cross the open tidal race on the causeway without dropping to the sea',()=>{
  const s=byKey('windward'),{g,v}=parked(s,get(s,'parking/freight'))
  const u=[-1,0]
  v.p=s.at([97,224]);v.u=u;v.y=3.5
  g.space.reposition(v)
  for(let x=97;x>=-23;x-=.5){
    const p=s.at([x,224])
    loadAround(g.space,p,12,g)
    assert(drive(g,v,p),'causeway at '+x)
    if(x===46)near(v.y,5.3)
  }
  near(v.y,3.5)
})

test('the Acorn Mini crosses Meridian in sixth on the tunnel floor from the actual Postcard',()=>{
  const card=JSON.parse(readFileSync(new URL('../assets/postcards/underway.json',import.meta.url)))
  const g=new Game(card,{mode:'explore',nonce:card.nonce,saved:card})
  const town=byKey('meridian'),v=g.vehicles[g.driving]
  assert.equal(carSpec(v).name,'Acorn Mini')
  const origin=v.p.slice()
  loadAround(g.space,v.p,20,g)
  const grades=new Set()
  let at107,atCrossing
  for(let i=0;i<32*60&&v.p[0]-town.o[0]<445;i++){
    if(i%10===0)loadAround(g.space,v.p,18,g)
    g.time+=1/60
    g.tick++
    g.motor({w:true},1/60)
    if(v.hp<100||v.surface!=='asphalt'||v.airborne)assert.fail('Lost road contact at '+v.p)
    const x=Math.abs(v.p[0]-town.o[0])
    if(x<380)near(v.y,5,.06)
    if(x<2)atCrossing=g.speed*3.6
    if(g.speed*3.6>=107)at107??=v.gear
    grades.add(v.gear)
  }
  assert.deepEqual([...grades],[1,2,3,4,5,6])
  assert(at107>2&&at107<6)
  assert(atCrossing>135&&v.peakSpeed*3.6>=170)
  assert(v.p[0]-origin[0]>900)
  near(v.p[1],origin[1],.05)
})
