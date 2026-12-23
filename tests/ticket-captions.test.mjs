import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {add,dot,normal,sub} from '../src/geo.js'
import {roomBatch} from '../src/interior.js'
import {signHeight,signWidth} from '../src/label-atlas.js'
import {STRIDE,T} from '../src/mesh.js'
import {TicketSheet} from '../src/ticket-captions.js'
import {Land} from '../src/tiles.js'
import {undergroundSigns} from '../src/underworld-signs.js'

const station={workplace:{kind:'transit'},marketRegion:'ru'}

test('six station captions occupy one row and keep the ticket language of the concourse',()=>{
  let calls=0,labels,disposed=0
  const sheet=new TicketSheet(entries=>{
    labels=entries
    calls++
    return {dispose(){disposed++}}
  })
  const uniform=sheet.signs
  for(const room of [{},{...station,marketRegion:'en'},{...station,marketRegion:'fr'},
    {...station,workplace:{kind:'bank'}},{...station,workplace:{kind:'post'}}])
    assert.equal(sheet.forRoom(room),undefined)
  assert.equal(calls,0)
  for(const [lang,title] of [['ru','ОТПРАВЛЕНИЕ'],['ar','المغادرة'],['zh','出发时刻表']]){
    const {times,booth}=sheet.forRoom({...station,marketRegion:lang})
    assert.equal(booth.text,undergroundSigns[lang].tickets)
    assert.equal(times.text,title)
    for(const cell of [times,booth])assert.equal(cell.style.rtl,lang==='ar')
  }
  assert.equal(calls,1)
  assert.equal(labels.length,6)
  let edge=0
  for(const cell of labels){
    assert.equal(cell.y,0)
    assert(cell.x>=edge)
    edge=cell.x+cell.span
    assert(edge<=signWidth)
  }
  sheet.restore()
  assert(uniform.value.needsUpdate)
  sheet.forRoom(station)
  assert.equal(calls,1)
  sheet.reset()
  sheet.reset()
  assert.equal(disposed,1)
  assert.equal(uniform.value,null)
  assert(sheet.forRoom(station))
  assert.equal(calls,2)
})

test('a failed canvas preserves the lettered mesh and can recover after a context restore',()=>{
  let calls=0
  const sheet=new TicketSheet(()=>{
    if(!calls++)throw new Error('no drawing context')
    return {dispose(){}}
  })
  assert.equal(sheet.forRoom(station),undefined)
  assert.equal(sheet.forRoom(station),undefined)
  assert.equal(calls,1)
  sheet.restore()
  assert.equal(sheet.forRoom(station).booth.text,'БИЛЕТЫ')
})

function check(data,room,captions){
  const counter=room.fittings.find(f=>f.teller),board=room.fittings.find(f=>f.departures)
  const seen=[]
  for(let i=0;i<data.length;i+=STRIDE){
    if(data[i+8]!==T.sign)continue
    const s=data[i+6]*signWidth,t=(1-data[i+7])*signWidth
    const booth=s<captions.times.x,cell=booth?captions.booth:captions.times
    const f=booth?counter:board
    const d=sub(add(room.center,[data[i],data[i+2]]),f.p),y=data[i+1]-room.y
    const z=dot(normal(f.u),d),x=dot(f.u,d)*Math.sign(z)
    assert(Math.abs(x)<f.w*.5)
    assert(Math.abs(s-cell.x-(x<0?.5:cell.span-.5))<.001)
    assert(Math.abs(t-(y<(booth?f.h+1.065:1.934)?signHeight-.5:.5))<.001)
    if(booth)assert(z>.211&&z<.22&&y>f.h+.981&&y<f.h+1.149)
    else assert(Math.abs(z)>.073&&Math.abs(z)<.08&&y>1.77&&y<2.076)
    seen.push(booth?'booth':z<0?'back':'front')
  }
  for(const key of ['booth','front','back'])assert.equal(seen.filter(k=>k===key).length,4)
}

test('real ticket counters and both departure faces keep readable UV orientation inside the trim',()=>{
  const salt='Salt-1XQQGTC',sheet=new TicketSheet(()=>({dispose(){}}))
  for(const [region,seed,x,z] of [['ru',salt,-66282,-95161],['zh',salt,-57539,-153818],['ar','Elsewhere',154073,-77746]]){
    const tile=new Land(new World(seed,{cacheScale:.045})).generate(x,z,0,'explore')
    const room=tile.rooms.find(r=>r.id.endsWith('/station/buildings/tickets'))
    assert.equal(room.marketRegion,region)
    const before=JSON.stringify(room),captions=sheet.forRoom(room)
    const mesh=power=>roomBatch(room,false,undefined,0,[],power)
    const live=mesh({captions})
    assert(live.data.length<mesh({}).data.length)
    check(live.data,room,captions)
    assert.deepEqual(mesh({coarse:true,captions}),mesh({coarse:true}))
    assert.equal(JSON.stringify(room),before)
  }
})
