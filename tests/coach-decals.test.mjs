import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Fleet} from '../src/vehicles.js'
import {companies} from '../src/companies.js'
import {localTenant} from '../src/regional-signs.js'
import {buildOrder,orderVehicle} from '../src/coach/catalogue.js'
import {coachPlan} from '../src/coach/plan.js'
import {plates} from '../src/motor-record.js'
import {columns,coachSheet,coachSheets,writeState} from '../src/coach/finish.js'

test('city buses, emergency vehicles and commercial fleets use the script of their district',()=>{
  assert.equal(coachSheets.length,4)
  for(const [lang,script] of [['zh',/\p{Script=Han}/u],['ru',/\p{Script=Cyrillic}/u],['ar',/\p{Script=Arabic}/u]]){
    const rows=coachSheets[coachSheet(lang)]
    assert.equal(rows.length,64)
    for(const [i,text] of rows.entries()){
      if(i>=40&&i<48)assert.equal(text,coachSheets[0][i])
      else assert.match(text,script,String(i)+' '+text)
    }
    for(const index of companies.keys())assert.equal(rows[48+index],localTenant({city:{lang}},{index}))
    assert.equal(new Set(rows.slice(16,24)).size,8)
  }
  assert.equal(coachSheet(),0)
  assert.equal(coachSheet('fr'),0)
  assert.deepEqual(coachSheets[0].slice(48,56),companies.map(c=>c.name))
})

test('a delivery van keeps its lettering when crossing loaded sectors or appearing as a peer',()=>{
  const fleet=new Fleet(),van={id:'bay',p:[1,0]},car={id:'next',p:[3,0]}
  const peer={id:'peer/bay',source:'bay',p:[4,0]}
  const towns=[undefined,'ru','zh','ar','en'].map(language=>language&&{census:{language}})
  const game={vehicles:{bay:van},space:{get:([x])=>towns[x]}}
  assert.equal(fleet.sheet(game,peer),coachSheet('ru'))
  van.p[0]=2
  assert.equal(fleet.sheet(game,van),coachSheet('ru'))
  assert.equal(fleet.sheet(game,peer),coachSheet('ru'))
  peer.id='peer/next';peer.source='next';peer.p=car.p
  assert.equal(fleet.sheet(game,peer),coachSheet('ar'))
  peer.id='peer/late';peer.source='late';peer.p=[0,1]
  assert.equal(fleet.sheet(game,peer),0)
  towns[0]=towns[2]
  assert.equal(fleet.sheet(game,peer),coachSheet('zh'))
  assert.equal(fleet.sheet(game,{id:'bay',p:[2,0]}),coachSheet('zh'))
  assert.deepEqual(Object.keys(van),['id','p'])
})

test('all plate numbers fit beside the four lettering choices without altering any other car state',()=>{
  const v={id:'freight',model:2,operator:5},plan=coachPlan(v)
  const base=new Float32Array(columns*4),active=new Float32Array(columns*4)
  assert.equal(plates.length,128)
  for(const plate of plates.keys()){
    writeState(base,0,plan,v,{},plate)
    for(const sheet of coachSheets.keys()){
      writeState(active,0,plan,v,{sheet},plate)
      assert.equal(Math.floor(active[38]/128),sheet)
      active[38]%=128
      assert.deepEqual(active,base)
    }
  }
})

test('trade vans leave their service panel clear when the operator also has a nameplate',()=>{
  for(const key of ['post','plumber','panel','minibus'])for(let i=0;i<28;i++){
    const v=orderVehicle(buildOrder('trade/'+i,key))
    v.operator=6
    const p=coachPlan(v),data=new Float32Array(columns*4)
    assert.equal(p.key,key)
    writeState(data,0,p,v,{sheet:3})
    const x=data[52],y=data[53],w=data[54]
    assert.ok(w>0)
    if(key==='panel'){
      assert.ok(y>p.sill&&x<p.doorB)
    }else{
      assert.ok(y<p.sill)
      assert.ok(x-w*.5>p.doorB&&x+w*.5<p.doorA)
    }
  }
})
