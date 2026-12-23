import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene} from 'three'
import {World} from '../Elsewhere/src/world.js'
import {roomBatch} from '../src/interior.js'
import {lettering} from '../src/interior-art.js'
import {maxRows,signHeight,signWidth} from '../src/label-atlas.js'
import {Batch,STRIDE,T} from '../src/mesh.js'
import {View} from '../src/renderer.js'
import {TicketSheet} from '../src/ticket-captions.js'
import {Land} from '../src/tiles.js'
import {world} from './fixture.mjs'

const station={marketRegion:'ru',workplace:{kind:'transit'}}

test('indoor words load each script once and keep every earlier caption in place',()=>{
  const sheets=[]
  let disposed=0
  const sheet=new TicketSheet(cells=>{
    sheets.push(structuredClone(cells))
    return {dispose(){disposed++}}
  })
  for(const marketRegion of [undefined,'en','fr'])assert.equal(sheet.lettering({marketRegion}),undefined)
  const sector={roomLanguages:{mill:'ru'}}
  const {words}=sheet.lettering({id:'mill/level/1',stairs:{id:'mill'}},sector)
  for(const key of ['01','A','BAY13','UNKNOWN'])assert.equal(words(key),undefined)
  assert.equal(sheet.lettering(station,undefined,true).captions,undefined)
  assert.equal(sheets.length,0)
  const pair=sheet.forRoom(station)
  assert.equal(sheets[0].length,6)
  for(const [i,[lang,tools,bed,loam]] of [
    ['ru','ИНСТРУМЕНТЫ','КОЙКА 12','ГРУНТ'],
    ['zh','工具','12号床','园土'],
    ['ar','أدوات','سرير ١٢','تربة']
  ].entries()){
    const print=sheet.lettering({id:'mill',marketRegion:lang},sector).words
    assert.equal(print('TOOLS').text,tools)
    assert.equal(print('BAY12').text,bed)
    assert.equal(print('LOAM').text,loam)
    for(const key of ['ORBITS','LEVEL','UP','EMERGENCY','NURSES','MENU','GIG','WATER','7PM']){
      assert.equal(print(key).style.rtl,lang==='ar')
      assert.doesNotMatch(print(key).text,/[A-Za-z]/)
    }
    assert.equal(sheets.length,i+2)
    assert.deepEqual(sheets[i+1].slice(0,sheets[i].length),sheets[i])
    assert.equal(sheet.forRoom(station),pair)
  }
  assert.equal(sheet.atlas.omitted,0)
  assert(sheet.atlas.used.length<maxRows)
  const seen=new Map()
  for(const {x,y,span} of sheets.at(-1)){
    assert(x>=(seen.get(y)??0)&&x+span<=signWidth)
    seen.set(y,x+span)
  }
  assert.equal(disposed,3)
  sheet.reset()
  sheet.reset()
  assert.equal(disposed,4)
  assert.equal(sheet.atlas.entries.length,6)
})

test('an unavailable larger canvas retains active rooms and falls back to the original strokes',()=>{
  let calls=0,disposed=0
  const sheet=new TicketSheet(()=>{
    if(++calls===2)throw new Error('context lost')
    return {dispose(){disposed++}}
  })
  const {words}=sheet.lettering({marketRegion:'ru'})
  const cell=words('TOOLS'),previous=sheet.signs.value
  const arabic=sheet.lettering({marketRegion:'ar'}).words
  const mesh=lookup=>{
    const m=new Batch([0,0])
    m.words=lookup
    lettering(m,[0,0],[1,0],1,.71,.16,'CARE')
    return m.bake()
  }
  assert.deepEqual(mesh(arabic),mesh())
  assert.equal(arabic('LEVEL'),undefined)
  assert.equal(words('TOOLS'),cell)
  assert.equal(sheet.signs.value,previous)
  assert.equal(calls,2)
  assert.equal(disposed,0)
  sheet.restore()
  assert(previous.needsUpdate)
  const live=mesh(arabic)
  assert.equal(live.data.length,4*STRIDE)
  assert.equal(live.data[8],T.sign)
  assert.equal(calls,3)
  assert.equal(disposed,1)
  sheet.reset()
})

test('translated shop cards stay inside their frames at an isolated mill and a weather station',()=>{
  const land=new Land(new World('Salt-1XQQGTC',{cacheScale:.045}))
  const sheet=new TicketSheet(()=>({dispose(){}}))
  for(const [x,z,venue] of [[-196200,-94861,'weather-station'],[-160735,27037,'sawmill']]){
    const sector=land.generate(x,z,0,'explore')
    const room=sector.rooms.find(r=>r.venue===venue)
    assert.equal(room.workplace.kind,'hardware')
    assert.equal(room.marketRegion,undefined)
    assert.equal(sector.roomLanguages[room.id],'ru')
    const before=JSON.stringify(room),local=sheet.lettering(room,sector)
    const mesh=power=>roomBatch(room,false,undefined,0,undefined,power)
    const {data}=mesh(local),cell=local.words('TOOLS')
    assert(data.length<mesh().data.length)
    const card=vertices=>{
      const corners=[]
      for(let i=0;i<vertices.length;i+=STRIDE){
        if(vertices[i+8]!==T.sign)continue
        const s=vertices[i+6]*signWidth,t=(1-vertices[i+7])*signWidth
        if(s<cell.x||s>cell.x+cell.span||t<cell.y||t>cell.y+signHeight)continue
        const j=corners.length
        assert(Math.abs(s-cell.x-(j===0||j===3?.5:cell.span-.5))<.001)
        assert(Math.abs(t-cell.y-(j<2?signHeight-.5:.5))<.001)
        corners.push([vertices[i],vertices[i+1],vertices[i+2]])
      }
      return corners
    }
    const corners=card(data)
    assert.equal(corners.length,4)
    const [a,b,c]=corners,width=Math.hypot(a[0]-b[0],a[2]-b[2]),height=c[1]-a[1]
    assert(width>.82&&width<.88&&height>.14&&height<.16)
    assert(Math.abs(width-height*cell.aspect)<.001)
    assert.equal(JSON.stringify(room),before)
    const street=sheet.lettering(room,sector,true)
    assert.deepEqual(card(mesh({...street,coarse:true}).data),corners)

    const g=world({mode:'explore'},sector)
    g.p=room.center;g.room=room
    const draw=ticketSheet=>{
      const view=Object.assign(Object.create(View.prototype),{
        ticketSheet,origin:sector.origin,quality:2,count:1,scene:new Scene(),interiors:new Map(),
        tiles:new Map([[sector.key,{d:sector,group:{visible:true}}]])
      })
      view.roomDetails(g,[])
      return view.interiors.get(room).mesh.geometry.index.count
    }
    assert(draw(sheet)<draw())
  }
  sheet.reset()
})
