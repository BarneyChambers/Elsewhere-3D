import test from 'node:test'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {World} from '../Elsewhere/src/world.js'
import {Game} from '../src/game.js'
import {dist} from '../src/geo.js'
import {Land} from '../src/tiles.js'
import {chooseSpawn} from '../src/spawn.js'
import {startingSectors} from '../src/travel-load.js'
import {advance} from './fixture.mjs'
import {summary,runId} from '../src/saves.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {visitRun,positionVisit} from '../src/benchmark-camera.js'
import {districtVisits} from '../src/district-visits.js'
import {districtKey} from '../src/district-cards.js'
import {districtCards} from '../tools/district-cards.mjs'
import {openAlbum,browseAlbum,galleryHTML,savedTrip} from '../src/postcards.js'

const cards=districtCards()
test('each district has six distinct night and day pairs with a real visit and offline photographs',async()=>{
  assert.deepEqual([...new Set(cards.map(c=>c.lang))],['zh','ru','ar','en'])
  for(const lang of ['zh','ru','ar','en'])assert.equal(cards.filter(c=>c.lang===lang).length,6)
  const frames=new Set(),keys=new Set(),points=new Set()
  for(const card of cards){
    const {lang,id,street,town,region,title,text}=card
    assert(id.endsWith('-'+lang)&&street&&town&&region&&title&&text)
    const day=districtVisits.get(id)
    points.add(day.seed+' '+day.point)
    for(const night of [false,true]){
      const key=districtKey(card,night),ref=districtVisits.get(key)
      keys.add(key)
      assert.deepEqual(ref,{...day,night,street,town})
      const src=night?card.night:card.picture
      assert.match(src,/^data:image\/webp;base64,/)
      const {width,height,format}=await sharp(Buffer.from(src.split(',')[1],'base64')).metadata()
      assert.deepEqual([width,height,format],[864,544,'webp'])
      frames.add(src)
      assert.equal(savedTrip({postcard:key},[],cards),card)
      assert.deepEqual(openAlbum({postcard:key},[],cards),{card:'club',survival:false,district:id,midnight:night})
    }
  }
  assert.equal(points.size,24)
  assert.equal(frames.size,48)
  assert.deepEqual(keys,new Set(districtVisits.keys()))
  assert.equal(visitRun('market-ru-night-night'),undefined)
  assert.equal(savedTrip({postcard:'metro-ar?seed=x'},[],cards),undefined)
})

test('browsing remembers a walk in each region and keeps indoor and time controls separate',()=>{
  const buildings=[{id:'friday',group:'Worship'}],forms=[{model:'yardang',family:'Desert'}]
  const stops=cards.map(c=>({...c,picture:'day-'+c.id,night:'night-'+c.id}))
  const data=openAlbum(null,buildings,stops)
  const go=(cmd,key)=>browseAlbum(data,cmd,key,forms,buildings,stops)
  const html=()=>galleryHTML(data,{},forms,buildings,stops)
  go('districtCard')
  assert.equal(data.district,'district-zh')
  go('districtCard','pavilion-zh')
  go('districtGroup','district-ar')
  go('districtCard','metro-ar')
  assert.match(html(),/lang="ar" dir="auto"/)
  assert.match(html(),/src="day-metro-ar"/)
  assert.equal(html().match(/class="tripThumb"/g).length,6)
  go('districtTime')
  assert.match(html(),/data-do="districtVisit:metro-ar-night"/)
  assert.match(html(),/src="night-metro-ar"/)
  go('districtCard','not-a-place')
  assert.equal(data.district,'metro-ar')
  go('buildingCard')
  go('buildingView')
  assert.equal(data.district,undefined)
  go('districtCard')
  assert.equal(data.building,undefined)
  assert.equal(data.inside,true)
  assert.equal(data.district,'metro-ar')
  go('districtGroup','district-zh')
  assert.equal(data.district,'pavilion-zh')
  assert.match(html(),/data-do="districtVisit:pavilion-zh-night"/)
  go('surveyCard')
  assert.equal(data.district,undefined)
  go('volume','0')
  go('districtCard')
  assert.equal(data.district,'pavilion-zh')
  go('districtGroup','district-ar')
  assert.equal(data.district,'metro-ar')
  go('districtGroup','village-en')
  go('districtCard','bridge-en')
  assert.match(html(),/English villages/)
  assert.match(html(),/lang="en" dir="auto">Church Lane · Goldley/)
  assert.match(html(),/data-do="districtVisit:bridge-en-night"/)
  go('districtTime')
  assert.match(html(),/src="day-bridge-en"/)
  go('districtGroup','district-ar')
  assert.equal(data.district,'metro-ar')
  go('districtGroup','village-en')
  assert.equal(data.district,'bridge-en')
  assert.equal(openAlbum(null,buildings,stops).district,undefined)
})

test('district walks begin outdoors on foot, with a clear frozen clock and a separate save',()=>{
  const seen=new Set()
  for(const card of cards){
    const {id}=card,{seed,point}=districtVisits.get(id),world=new World(seed)
    const land=new Land(world),start=chooseSpawn(world,51,point)
    assert.equal(start.town,card.town,id)
    const tiles=startingSectors(point).map(([x,z])=>land.generate(x,z,0,'explore'))
    for(const night of [false,true]){
      const key=districtKey(card,night),options=visitRun(key)
      assert.equal(options.mode,'explore')
      assert(Number.isInteger(options.nonce))
      const g=new Game({seed,...start,p:point.slice()},{...options,nonce:51+seen.size})
      for(const tile of tiles)g.integrate(tile)
      g.readyAtSpawn()
      g.rain=1
      positionVisit(g,key)
      assert.deepEqual(g.p,point,key)
      assert.notEqual(g.p,point)
      assert.equal(g.street,card.street,key)
      assert.equal(g.rain,0,key)
      assert.equal(g.room,null,key)
      assert(!g.space.solid(point,g.y,.46)&&!g.space.water(point),key)
      assert(g.walkView&&!g.flight,key)
      const state=validateSurvivor(g.snapshot(),seed)
      assert.equal(state.postcard,key)
      assert(!seen.has(runId(state)))
      seen.add(runId(state))
      const resumed=new Game(state,{mode:state.mode,nonce:state.nonce,saved:state})
      assert.equal(savedTrip(summary(resumed.snapshot()),[],cards).id,id)
      advance(g,1.25,{w:true},30)
      assert.equal(g.clock,night?0:720,key)
      assert(!g.room&&!g.space.solid(g.p,g.y,.35)&&!g.space.water(g.p),key)
      assert(dist(point,g.p)>3.25,key+' travelled '+dist(point,g.p))
    }
  }
})
