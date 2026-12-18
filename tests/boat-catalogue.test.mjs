import test from 'node:test'
import assert from 'node:assert/strict'
import {boatTypes,boatIndex,boatTiers,boatOrder,validBoatOrder,boatCode,readBoatCode} from '../src/boats/catalogue.js'
import {boatPlan,hullSection} from '../src/boats/plan.js'
import {boatRider} from '../src/boats/rig.js'

test('saved designs have stable order codes with no truncation or coercion',()=>{
  const sample={key:'skiff',stamp:12345,scheme:0}
  assert.equal(boatCode(sample),'EW1-skiff-00003039-00')
  assert.deepEqual(readBoatCode('ew1-SKIFF-00003039-00'),sample)
  const max={key:'rescue',stamp:0xffffffff,scheme:31}
  assert.deepEqual(readBoatCode(boatCode(max)),max)
  for(const v of [null,[],{},Object.create(sample),{key:'unknown'},{key:'toString'},{stamp:'123'},{stamp:NaN},
    {stamp:0x100000000},{stamp:-1},{stamp:null},{scheme:32},{scheme:1.2},{scheme:Infinity}]){
    const order=v&&Object.hasOwn(v,'key')||v&&Object.hasOwn(v,'stamp')||v&&Object.hasOwn(v,'scheme')?{...sample,...v}:v
    assert(!validBoatOrder(order))
    assert.equal(boatPlan(order),undefined)
    assert.equal(boatCode(order),undefined)
  }
  for(const code of ['EW1-rescue-00003039-20','EW1-unknown-00003039-00','EW1-skiff-00003039-0',
    'EW1-skiff-00003039-01x','EW1-skiff-100000001-00',null,[boatCode(sample)]])
    assert.equal(readBoatCode(code),undefined)
})

test('boats filter by exact berth dimensions, site, water and rarity',()=>{
  assert.equal(boatTypes.length,boatIndex.size)
  assert(boatTypes.length>=50)
  for(const [i,tier] of boatTiers.entries()){
    const a=boatOrder('yard'+i,{tier})
    assert.equal(boatPlan(a).tier,tier)
    assert.deepEqual(boatOrder('yard'+i,{tier}),a)
  }
  const dock={site:'mooring',water:'sea',offshore:true,maxBeam:3.9,maxLength:12,maxDraft:.85}
  for(let i=0;i<128;i++){
    const p=boatPlan(boatOrder(i,dock))
    assert(p.offshore&&p.waters.includes('sea')&&p.sites.includes('mooring'))
    assert(p.beam<=3.9&&p.length<=12&&p.draft<=.85)
  }
  assert.equal(boatOrder(0,{maxBeam:1}),undefined)
  assert.equal(boatOrder(0,{key:'skiff',offshore:true}),undefined)
  assert.equal(boatOrder(0,{key:'skiff',maxLength:3.82,maxBeam:1.56,maxDraft:.31}).key,'skiff')
  assert.equal(boatOrder(0,{key:'skiff',maxLength:3.819}),undefined)
})

test('paint can be changed without moving a passenger, refitting the deck or moving the hull',()=>{
  for(const {key} of boatTypes){
    const a=boatPlan({key,stamp:4438,scheme:0}),b=boatPlan({key,stamp:4438,scheme:31})
    assert.deepEqual(a.equipment,b.equipment)
    assert.deepEqual(a.seats,b.seats)
    assert.deepEqual(a.footprint,b.footprint)
    assert.notDeepEqual(a.sections,boatPlan({key,stamp:4439,scheme:0}).sections)
  }
})

test('every hull has a convex footprint, accessible pilot and seated passengers',()=>{
  for(const type of boatTypes)for(const stamp of [0,7,42,6201,0xffffffff]){
    const order={key:type.key,stamp,scheme:stamp%32}
    const p=boatPlan(order),name=boatCode(order)
    assert.deepEqual(boatPlan(readBoatCode(name)),p,name)
    assert(p.accel>0&&p.speed>p.reverse&&p.reverse>0&&p.kw>0&&p.kg>0&&p.fuel>0,name)
    assert.equal(!!p.kWh,p.drive==='electric')
    assert.equal(p.helm,p.seats[0])
    assert.equal(p.seats.length,type.seats)
    assert.equal(p.boarding.length,2)
    assert.equal(p.ladder.length,3)
    assert(p.ladder[0]<0&&p.ladder[1]>0)
    const poly=p.footprint
    assert(poly.length>=4)
    for(let i=0;i<poly.length;i++){
      const [x,z]=poly[i],[u,v]=poly.at(i-1),[a,b]=poly.at(i-2)
      assert((u-a)*(z-b)>(v-b)*(x-a),name)
      assert(Math.abs(z)<=p.length*.5+1e-7&&Math.abs(x)<=p.beam*.5+1e-7,name)
    }
    for(const [i,s] of p.seats.entries()){
      const [x,y,z]=s.p
      assert(z+.22<p.stern&&Math.abs(x)+.245<hullSection(p,z).x,name)
      assert(s.feet[2]-.135>p.bow&&Math.abs(x)+.192<hullSection(p,s.feet[2]).x,name)
      assert(y>s.feet[1]&&s.eye[1]>y,name)
      for(const other of p.seats.slice(i+1))assert(Math.hypot(other.p[0]-x,other.p[2]-z)>.5,name)
      const pose=boatRider(p,i,-.73)
      for(const target of ['p','eye','leftFoot','rightFoot','leftHand','rightHand'])assert(pose[target].every(Number.isFinite))
    }
    assert.equal(boatRider(p,p.seats.length),undefined)
    assert.notDeepEqual(boatRider(p,0,-1).leftHand,boatRider(p,0,1).leftHand)
  }
})
