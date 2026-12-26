import assert from 'node:assert/strict'
import test from 'node:test'
import {Euler,Scene,Vector2,Vector3,Vector4} from 'three'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {SIZE,add,normal,tile} from '../src/geo.js'
import {Awnings} from '../src/awning.js'
import {applyWeather,weatherUniforms} from '../src/weather.js'
import {Traces} from '../src/traces.js'
import {coachPlan} from '../src/coach/plan.js'
import {cabinUniforms,roofLimit,writeCabin,writeOutline} from '../src/weather-cover-view.js'
import {coveredWalk,printHeight} from '../src/weather-walks.js'
import {nearbyAwning,weatherGuide} from '../src/weather-guide.js'
import {conditionPanel} from '../src/wellbeing-panel.js'
import {weatherOutfit} from '../src/wardrobe/gameplay.js'
import {dress} from '../src/wardrobe/wardrobe.js'
import {buildOrder,orderVehicle} from '../src/coach/catalogue.js'
import {climateAt,exposureRates} from '../src/climate.js'
import {advanceVitals} from '../src/metabolism.js'
import {project,projection} from '../src/outlook/projection.js'
import {closedRide,rainGain,streetCover,underAwning} from '../src/weather-cover.js'
import {flat,world} from './fixture.mjs'

const near=(a,b)=>assert(Math.abs(a-b)<1e-8,a+' ≠ '+b)
const coach=key=>orderVehicle(buildOrder('Windward',key))
const awning=(p=[0,0],out=[0,1])=>({name:'Tea & linen',p:add(p,out,-1.4),u:normal(out),out,y:0,
  awning:{p,y:3.31,depth:1.4,span:7.6,left:-.18,right:.21}})
function dressed(d=flat()){
  d.env??={biome:'taiga',temperature:.21,moisture:.87}
  const g=world({mode:'survival',testKit:false},d)
  g.p=[0,0];g.y=0;g.warmth=42;g.rain=.94;g.snow=0
  g.bag={boots:1,jacket:1,scarf:1}
  g.equip={feet:'boots',body:'jacket'}
  return g
}

test('the whole sloped hem protects both sides of a sector seam until its owner unloads',()=>{
  const g=dressed(),tile=flat(1,0),x=SIZE*.5-.2
  const f=awning([x,1],[.6,.8]),a=f.awning,p=add(a.p,f.out,-.67)
  tile.doors.push(f);g.integrate(tile)
  for(const t of [-3.79,0,3.79]){
    const q=add(p,f.u,t)
    assert.equal(streetCover(g,q,0),f)
    assert(!underAwning(f,q,a.y+.14))
    assert(!underAwning(f,q,-5))
    assert(!underAwning(f,add(q,f.out,.69),0))
    assert(!underAwning(f,add(q,f.out,-.76),0))
  }
  assert(!streetCover(g,add(p,f.u,-3.81),0))
  g.space.remove(tile.key)
  assert(!streetCover(g,p,0))
  g.integrate(flat(1,0))
  assert(!streetCover(g,p,0))
})

test('an open arcade cuts damp, keeps wind chill and heat, dries gear and distinguishes Here from Outside',()=>{
  const d=flat(),f=awning()
  d.doors.push(f)
  const g=dressed(d)
  g.p=[0,.14]
  const out=exposureRates(g)
  g.p=[0,-.64]
  const under=exposureRates(g)
  near(under.warmth-out.warmth,.104*g.rain)
  near(under.thirst,out.thirst)
  assert(under.warmth<.1)
  assert(!g.room)
  g.garments.jacket={wet:34,wear:2,dirt:3}
  const here=project(g,3),outside=project(g,3,'outside')
  assert(here.last.values.warmth>outside.last.values.warmth)
  assert.equal(g.garments.jacket.wet,34)
  assert(g.advance(3))
  near(g.warmth,here.last.values.warmth)
  near(g.garments.jacket.wet,29.5)
  g.p=[0,.1];g.rain=0;g.snow=1
  const snowy=exposureRates(g)
  g.p=[0,-.51]
  near(exposureRates(g).warmth-snowy.warmth,.056)
})

test('a sealed body warms both seats, a motorcycle, sidecar, bicycle and open top stay exposed',()=>{
  for(const [key,closed] of [['sedan',true],['superbike',false],['sidecar',false],['citybike',false],
    ['targa',false],['convertible',false],['pickup',true]])for(const seat of ['driving','passenger']){
    const g=dressed(),v=coach(key)
    const onFoot=exposureRates(g,false)
    g[seat]=v.id;g.vehicles[v.id]=v
    assert.equal(closedRide(g),closed,key)
    assert.equal(rainGain(g,1),closed?.38:1)
    assert.deepEqual(exposureRates(g,false),closed?{warmth:.068,thirst:0}:onFoot,key)
    const here=project(g,1)
    g.speed=7
    assert.deepEqual(exposureRates(g),closed?{warmth:.068,thirst:0}:onFoot)
    g.advance(1)
    near(g.warmth,here.last.values.warmth)
    assert.equal(!!g.garments.jacket?.wet,!closed)
    assert(!g.garments.boots?.dirt&&!g.garments.boots?.wear)
  }
})

test('paid travel keeps the same portable climate, clothes and needs in heat, deep cold and a wet departure',()=>{
  for(const start of ['hot','cold','station','swimming']){
    const d=flat()
    d.env={temperature:start==='hot'?1:.01,moisture:.48}
    const g=dressed(d)
    if(start==='station')g.room={id:'station'}
    if(start==='swimming')g.swimming=true
    if(start==='hot')assert(climateAt(g).degrees>26&&exposureRates(g).thirst>0)
    g.clock=782;g.illness=24;g.infection=5;g.energy=72;g.food=57;g.water=63
    g.speed=12;g.garments.jacket={wet:61,wear:3,dirt:8};g.garments.scarf={wet:57,wear:1,dirt:4}
    g.wardrobe=dress(1,42,-1)
    weatherOutfit(g,40,1,0,0)
    const wet=g.wardrobe.items[0].condition.wet
    assert(wet>0)
    const {state:s}=projection(g,'travel')
    for(let i=0;i<16;i++)advanceVitals(s,1.25,'travel')
    assert(g.advance(20,'travel'))
    for(const h of [g,s]){
      near(h.clock,802)
      near(h.food,57-.0076*20);near(h.water,63-.0101*20)
      near(h.warmth,42+.068*20);near(h.energy,74)
      near(h.illness,24-.12*20);near(h.infection,5+.031*20)
      near(h.garments.jacket.wet,61-1.5*20);near(h.garments.scarf.wet,57-.975*20)
      assert.equal(h.garments.jacket.dirt,8)
      near(h.wardrobe.items[0].condition.wet,Math.max(0,wet-.015*20))
    }
  }
})

test('wet-weather journal offers a real dry strip and never leads through water or a shutter',()=>{
  const d=flat(),f=awning()
  d.doors.push(f)
  const g=dressed(d)
  g.p=[0,5];g.air=false;g.marker=[17,13]
  const goal=nearbyAwning(g)
  assert.equal(goal.door,f)
  assert(underAwning(f,goal.p,0))
  assert.match(conditionPanel(g),/Dry spot at Tea &amp; linen · 6 m north/)
  assert.deepEqual(g.marker,[17,13])
  assert.equal(rainGain(g,.34),1)
  const water=g.space.water,cast=g.space.cast
  g.space.water=([,z])=>z>1&&z<2.4
  assert(!nearbyAwning(g))
  g.space.water=water
  g.space.cast=()=>.72
  assert(!nearbyAwning(g))
  g.space.cast=cast
  g.p=goal.p
  assert.equal(rainGain(g,.34),.62)
  g.garments.jacket={wet:60,dirt:0,wear:0}
  let html=weatherGuide(g)
  assert.match(html,/Under the awning/)
  assert.match(html,/40 min to dry/)
  assert.match(html,/warmth\/h at rest/)
  assert.doesNotMatch(html,/Dry spot at/)
  g.room={id:'shop'}
  assert.equal(rainGain(g,.34),.34)
  g.mode='explore'
  html=weatherGuide(g)
  assert.doesNotMatch(html,/warmth\/h|to dry/)
  g.rain=0
  assert.equal(weatherGuide(g),'')
})

test('snow and drizzle keep all four masks even when no streams can be borrowed',()=>{
  const awnings=new Awnings(),u=awnings.uniforms
  const x=-5310976,z=6544772
  const all=[0,1,2,3,4].map(i=>awning([x,z+i]))
  const begin=(lines,q,motion=true)=>{
    awnings.begin(lines,q,true,motion)
    for(const f of all)awnings.offer(f,[x,z])
    awnings.write([x+128,z])
    assert.equal(u.canopyCount.value,4)
    return [u.edgeCount.value,u.ripplingEdges.value]
  }
  assert.deepEqual(begin(0,0),[0,0])
  assert.deepEqual(begin(120,2),[0,0])
  assert.deepEqual(begin(953,0),[1,0])
  assert.deepEqual(begin(2185,1),[2,2])
  assert.deepEqual(begin(3240,2,false),[4,0])
  assert.deepEqual(u.eave.value[0].toArray(),[-128,3.31,0,3.8])
  assert.deepEqual(u.hemFrame.value[0].toArray(),[0,1,1.4,-.76])
  awnings.begin(0,2)
  awnings.write([x,z])
  assert(!u.canopyCount.value&&!u.edgeCount.value&&!u.ripplingEdges.value)
})

test('the tapered cabin follows pitch, roll, slide, a peer pose and a rebase without covering the load bed',()=>{
  const u=cabinUniforms()
  const p=[-5310976,6544772],v={...coach('pickup'),p,y:21,u:[.6,.8],pitch:.17,bank:.61,ride:.13,tumble:{offset:.236}}
  const plan=coachPlan(v)
  for(const origin of [p,[p[0]-128,p[1]+128]]){
    const peer={...v,source:v.id,id:'peer/'+v.id}
    writeCabin(u,peer,origin)
    const lower=u.cabBase.value,upper=u.cabCrown.value
    assert(lower.x>plan.R+.65&&lower.y>upper.y&&lower.z>upper.z)
    assert(upper.w>plan.top)
    const q=new Vector3(...plan.hip)
    const foot=q.clone().applyEuler(new Euler(v.bank,-Math.atan2(.8,.6),v.pitch,'YZX'))
    foot.add(new Vector3(p[0]-origin[0]-.8*.236,v.y+v.ride,p[1]-origin[1]+.6*.236))
    assert(foot.applyMatrix4(u.cabLocal.value).distanceTo(q)<1e-9)
  }
  writeCabin(u,{...v,...coach('superbike')},p)
  assert.equal(u.cabCrown.value.w,0)
  writeCabin(u,v,p)
  writeCabin(u,null,p)
  assert.equal(u.cabCrown.value.w,0)
})

function field(){
  const u=weatherUniforms()
  for(const key of ['day','rain','snow','wet','time','powder','fog'])u[key]={value:0}
  for(const key of ['sun','tintSun','horizon','zenith'])u[key]={value:new Vector3()}
  return u
}
function insideMask(u,x,z){
  let filled=false
  for(const a of u.roofEdges.value.slice(0,u.roofCount.value)){
    if((a.y>z)!==(a.w>z)&&x<a.x+(a.z-a.x)*(z-a.y)/(a.w-a.y))filled=!filled
  }
  return filled
}
test('rain reaches the courtyard through the open roof on approach, on foot and across a camera rebase',()=>{
  const d=flat(24000,-50000),u=field(),[x,z]=d.origin
  const ring=r=>[[-r,-r],[r,-r],[r,r],[-r,r]].map(([a,b])=>[x+a,z+b])
  const house={p:ring(9),box:[x-9,z-9,x+9,z+9],holes:[ring(3)],y:0,top:7}
  d.rooms=[house]
  const g=dressed(d)
  try{
    for(const step of [11,8,1]){
      g.p=[x+step,z];g.room=g.space.room(g.p,g.y)
      applyWeather(u,g,[x+128,z],{})
      assert.equal(u.roofCount.value,8)
      assert(!insideMask(u,-128,0))
      assert(insideMask(u,-122,0))
      assert(!insideMask(u,-115,0))
      assert.equal(!!g.room,step===8)
    }
    g.p=[x+7,z]
    g.space.remove(d.key)
    g.integrate(flat(24000,-50000))
    applyWeather(u,g,[x,z],{})
    assert.equal(u.roofCount.value,0)
    const p=Array.from({length:112},(_,i)=>[x+9*Math.sin(Math.PI*i/56),z+9*Math.cos(Math.PI*i/56)])
    writeOutline(u,{...house,p},[x,z])
    assert(u.roofCount.value<=roofLimit)
    assert(!insideMask(u,0,0)&&insideMask(u,6,0)&&!insideMask(u,8,8))
    assert.equal(p.length,112)
  }finally{u.weatherField.value.dispose()}
})

test('wet soles cross the threshold with four fading dry impressions and no indoor splash particles',()=>{
  for(const snow of [false,true]){
    const d=flat(),f=awning()
    d.doors.push(f)
    const g=dressed(d)
    g.space.road=()=>({d:1});g.wet=snow?.1:.95;g.packSnow=snow?.88:0
    g.footfall([0,.25],-1)
    assert.equal(g.tracks[0].type,snow?'snow':'splash')
    for(let i=0;i<7;i++){
      g.time+=.21
      g.footfall([i*.33,-.53],i%2?-1:1)
    }
    const marks=g.tracks.slice(1)
    assert.deepEqual(marks.map(f=>f.trail),[1,2,3,4])
    assert(marks.every(f=>f.type==='damp'))
    const view={player:{root:{visible:false}},quality:2,origin:[0,0],scene:new Scene(),
      uniforms:{snow:{value:0},windVelocity:{value:new Vector2()},wakes:{value:Array.from({length:9},()=>new Vector4())}}}
    const trace=new Traces(view)
    trace.draw(view,g)
    assert(!trace.wake.visible)
    const geometry=trace.marks.geometry,ink=geometry.attributes.stamp
    assert.equal(geometry.drawRange.count,30)
    assert(ink.getZ(6)>ink.getZ(12)&&ink.getZ(12)>ink.getZ(18)&&ink.getZ(24)>4)
    const alpha=ink.getZ(12)
    trace.draw(view,g)
    assert.equal(ink.getZ(12),alpha)
    g.time+=6
    trace.draw(view,g)
    assert.equal(geometry.drawRange.count,snow?6:0)
    g.footfall([0,.2])
    g.clock+=15
    g.footfall([0,-.4])
    assert.notEqual(g.tracks.at(-1).type,'damp')
    for(const m of [trace.marks,trace.wake,trace.flakes]){m.material.dispose();m.geometry.dispose()}
  }
})

test('Halcyon’s covered walk, gatehouse, projecting storey and glazed crossing follow the surveyed decks',()=>{
  const land=new Land(new World('Halcyon')),u=field()
  const cases=[
    ['arcade',[-1978948,-814864],12,16.52],
    ['hall',[-1978998,-814734],12,25.8],
    ['hall',[-1978940,-814730],12,22.5],
    ['glass',[-1978899,-814743],12,20.77],
    ['glass',[-1978899,-814743],17,20.77]
  ]
  try{
    for(const [kind,p,y,top] of cases){
      const d=land.generate(...p.map(tile),0,'coarse'),g=dressed(d)
      g.p=p;g.y=y
      const r=streetCover(g)
      assert.equal(r.walk,kind)
      near(r.top,top)
      assert(!g.room)
      assert(!coveredWalk(d,p,r.top+.01))
      applyWeather(u,g,d.origin,{})
      assert.equal(u.roofCount.value,4)
      assert.equal(u.walkOrigin.value.w,1)
      assert(u.walkAxis.value.w>1)
      near(u.roofHeight.value,top)
      assert.match(weatherGuide(g),/roof keeps you dry/)
      if(kind==='arcade'){
        near(u.walkAxis.value.w,4.42)
        near(printHeight(g,p),12.084)
        g.p=add(p,[0,1],4.48);g.aim={p,y:14}
        assert(!streetCover(g))
        applyWeather(u,g,d.origin,{})
        assert.equal(u.roofCount.value,4)
        assert.equal(rainGain(g,1),1)
      }
      if(kind==='glass')near(printHeight(g,p),y+.084)
    }
  }finally{u.weatherField.value.dispose()}
})

test('the cloister has an open garden, the crossing bores form a union and Rime’s roof follows its incline',()=>{
  const land=new Land(new World('Halcyon')),u=field()
  function load(p,y){
    const d=land.generate(...p.map(tile),0,'coarse'),g=dressed(d)
    g.p=p;g.y=y
    applyWeather(u,g,p,{})
    return {d,g}
  }
  try{
    const {g}=load([-1978807,-815130],12)
    assert.equal(streetCover(g).walk,'arcade')
    assert.equal(u.roofCount.value,8)
    assert.equal(u.walkOrigin.value.w,2)
    assert(insideMask(u,0,0)&&insideMask(u,28,-24))
    assert(!insideMask(u,0,-12))
    g.p=add(g.p,[0,-1],10)
    assert(!streetCover(g))
    assert.match(weatherGuide(g),/Dry spot at Cloister · 8 m south/)
    const {d}=load([-1978747,-814643],5)
    assert.equal(u.roofCount.value,12)
    assert.equal(u.walkOrigin.value.w,3)
    assert(insideMask(u,0,0)&&insideMask(u,20,0)&&insideMask(u,0,15))
    assert(!insideMask(u,9,9))
    assert(!coveredWalk(d,[-1978747,-814643],12))
    const rime=load([-1976563,-817600],206.12)
    assert.equal(streetCover(rime.g).walk,'tunnel')
    near(u.roofGrade.value.y,3/99)
    near(u.roofHeight.value,206+5.92)
    assert(!streetCover(rime.g,rime.g.p,212.2))
    assert(!u.walkBranch.value.toArray().some(Number.isNaN))
  }finally{u.weatherField.value.dispose()}
})
