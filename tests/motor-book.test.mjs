import {test} from 'node:test'
import assert from 'node:assert/strict'
import {input,world} from './fixture.mjs'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {dist,line,tileAt} from '../src/geo.js'
import {bootRecord,carName,drivenCars,nameCar,odometer,registration} from '../src/motor-record.js'
import {adverts,advertAt,hasListings,readClassifieds} from '../src/classifieds.js'
import {lookUpCars} from '../src/classifieds-world.js'
import {range} from '../src/range.js'
import {measureStock} from '../src/handling-run.js'
import {roadRatings} from '../src/road-ratings.js'
import {motorPanel,motorAction} from '../src/motor-panel.js'

test('classifieds respect the same long forks as parked cars in the next sector',()=>{
  const p=[0,0],tags={highway:'tertiary',width:7,lanes:'2',maxspeed:'40'}
  const roads=[line('left',[p,[-5,-120]],tags),line('right',[p,[5,-120]],tags)]
  const w={s:8,query:()=>roads}
  const listed=()=>lookUpCars(w,[0,-128]).some(v=>v.id==='left/1/22/3')
  assert.ok(listed(),'control car beside a street with no junction')
  roads.push(line('main',[[-120,0],[120,0]],{highway:'secondary',width:8,lanes:'2'}))
  assert.equal(listed(),false,'the fork mouth spans the sector seam and covers the parking spot')
})

const saloon=()=>({id:'longroad/saloon',model:0,y:0,p:[2,0],u:[0,-1],v:0,yaw:0,hp:100,fuel:80})
test('log and instruments keep the same identity, trip and speed through a save',()=>{
  const g=world({mode:'explore'}),v=saloon()
  g.vehicles[v.id]=v
  g.reindex()
  assert.equal(registration(v),'JR 20 W9H')
  assert.equal(drivenCars(g).length,0)
  assert.match(motorPanel({},g),/Vesper S/)
  g.drive(v)
  assert.equal(g.driving,v.id)
  const start=odometer(v)
  for(let i=0;i<100;i++)g.motor({...input,w:true},1/60)
  assert.ok(v.peakSpeed>5&&v.metres>3)
  v.metres+=1000
  nameCar(v,'  Red  &   <Co.> ')
  assert.equal(carName(v),'Red & <Co.>')
  assert.equal(odometer(v),start+1)
  for(let i=0;i<150;i++)g.motor({...input,jump:true},1/60)
  g.drive(v)
  assert.equal(g.driving,null)
  const h=world({mode:'explore',saved:structuredClone(g.snapshot())}),[saved]=drivenCars(h)
  assert.equal(carName(saved),carName(v))
  assert.equal(registration(saved),registration(v))
  assert.equal(odometer(saved),odometer(v))
  assert.equal(saved.peakSpeed,v.peakSpeed)
  const app={game:h,panelId:'journal',group:'Cars'}
  const html=motorPanel(app,h)
  assert.match(html,/Red &amp; &lt;Co\.&gt;/)
  assert.ok(!html.includes('<Co.>'))
  app.show=(id,data)=>{assert.equal(id,'map');assert.equal(data.motor,saved)}
  motorAction(app,'pin')
  assert.deepEqual(h.marker,saved.p)
  nameCar(saved,'')
  assert.notEqual(carName(saved),carName(v))
})
test('boot records stay private until opened and damaged parked cars are recoverable from the log',()=>{
  const g=world(),v=saloon(),key='boot/'+v.id
  assert.equal(bootRecord(g,v),null)
  assert.ok(!Object.hasOwn(g.cache,key))
  v.sealed=true
  g.cache[key]={roadbook:1}
  g.vehicles[v.id]=v
  g.driving=v.id
  assert.equal(bootRecord(g,v),null)
  assert.equal(hasListings(g),false)
  v.sealed=false
  assert.ok(hasListings(g))
  assert.equal(bootRecord(g,v).roadbook,1)
  g.vehicles.b={...saloon(),hp:0,id:'b',favourite:true,parked:true}
  g.vehicles.c={...saloon(),id:'c',tripTime:90}
  g.vehicles.d={...saloon(),id:'d',modified:true}
  assert.deepEqual(drivenCars(g).map(a=>a.id),[v.id,'b','c'])
})
test('classifieds close out moved, disabled, known, distant and duplicate cars and remember separate pages',()=>{
  const g=world({mode:'explore'})
  const all=['moved','disabled','known','changed','far','first','last','fast'].map((id,i)=>({...saloon(),id,p:[i*12,0]}))
  all[4].p[1]=1550
  all[7].model=5
  Object.assign(g.vehicles,{moved:{...all[0],p:[0,3]},disabled:{...all[1],hp:0},
    known:{...all[2],tripTime:0},changed:{...all[3],model:6}})
  const book={model:0,catalog:true,ads:adverts(g,[...all,...all].reverse())}
  assert.deepEqual(book.ads.flat().map(a=>a.id),['first','last','fast'])
  assert.equal(advertAt(book,-1).id,'last')
  book.model=5
  assert.equal(advertAt(book).id,'fast')
  book.model=0
  assert.equal(advertAt(book).id,'last')
  const app={game:g,panelId:'journal',group:'Cars',motors:book,
    show(id,data){assert.equal(id,'map');assert.equal(data.ad.id,'last');assert.equal(data.motors,book)}}
  motorAction(app,'mark')
  assert.deepEqual(g.marker,all[6].p)
  assert.equal(advertAt(book,1).id,'first')
})
test('late replies never overwrite a different game or an already closed book',async()=>{
  const app={game:world({mode:'explore'}),group:'Cars',panelId:'journal',motors:{},world:{ask:async()=>[saloon()]}}
  let draws=0
  const redraw=()=>draws++
  const pending=readClassifieds(app,redraw)
  await readClassifieds({...app,motors:{status:'loading'}},redraw)
  await pending
  assert.equal(draws,2)
  assert.equal(app.motors.ads[0].length,1)
  app.motors={}
  const old=readClassifieds(app,redraw)
  app.motors={}
  await old
  assert.equal(draws,3)
  assert.ok(!app.motors.ads)
})
test('the nearest ad of every model matches the streamed car and its plate in Monkhaven',()=>{
  const p=[-3730258.88,8773729.56],w=new World('Hollow-18PWFT0'),land=new Land(w)
  const groups=adverts({p,vehicles:{}},lookUpCars(w,p))
  assert.equal(groups.length,10)
  for(const [a] of groups){
    assert.ok(a)
    const [i,j]=tileAt(a.p).split(':').map(Number)
    const v=land.generate(i,j,0).vehicles.find(x=>x.id===a.id)
    assert.ok(v&&dist(v.p,a.p)<.001)
    assert.equal(v.model,a.model)
    assert.equal(registration(v),registration(a))
  }
})

test('the Motor Book uses measured speed and acceleration for all trims, including economy hatches',()=>{
  const g=world({mode:'explore'})
  assert.equal(roadRatings.length,range.length)
  for(const {number,model,name} of range){
    const [peak,seconds]=roadRatings[number]
    assert(Number.isInteger(peak)&&peak>0,name)
    assert(seconds===null?peak<=100:seconds>0&&seconds<90,name)
    const html=motorPanel({motors:{catalog:true,model:number}},g)
    assert(html.includes('<small>Dry road</small>'+peak+' km/h'),name)
    if(seconds)assert(html.includes('0–100 km/h in '+seconds.toFixed(1)+' s'),name)
    else assert(!html.includes('0–100 km/h in '),name)
    if(number<10||model===9&&number>=59&&number<=99||number===299){
      assert.deepEqual(measureStock(range[number]),roadRatings[number],name)
    }
  }
})
