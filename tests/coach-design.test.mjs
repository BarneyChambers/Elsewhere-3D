import {test} from 'node:test'
import assert from 'node:assert/strict'
import {range,series,carBounds} from '../src/range.js'
import {schemes} from '../src/paint-range.js'
import {bodies,bodyIndex,buildOrder,orderCode,readOrder,orderVehicle,adjustments,factoryOrder} from '../src/coach/catalogue.js'
import {cycles} from '../src/cycles/catalogue.js'
import {histories} from '../src/coach/history.js'
import {signature} from '../src/coach/selection.js'
import {profiles} from '../src/coach/design.js'
import {coachPlan,draft,footprint,upperProfile} from '../src/coach/plan.js'
import {colours} from '../src/coach/finish.js'
import {fittings} from '../src/coach/fittings.js'
import {shutterHeight} from '../src/garage-space.js'
import {lineUp,catalogueBuild,reroll,make,ownerChoices} from '../tools/motor-pool/gallery.js'

test('a seed is stable, portable and independent of catalogue traversal',()=>{
  const expected='EM1-supercar-799d12d92cb21955-255-20'
  assert.equal(orderCode(buildOrder('1069','supercar')),expected)
  assert.deepEqual(readOrder(expected),readOrder('  '+expected.toUpperCase()+' '))
  const plans=bodies.map(({key})=>buildOrder('港 / Field 🌙',key))
  assert.equal(bodyIndex.size,bodies.length)
  assert.equal(new Set(plans.map(p=>orderCode(p))).size,plans.length)
  for(const [i,b] of bodies.entries()){
    assert.equal(profiles(b).length,4,b.key)
    assert.equal(new Set(profiles(b)).size,4,b.key)
    assert.ok(b.palette.every(n=>schemes[n]),b.key)
    const order=buildOrder('港 / Field 🌙',b.key)
    assert.ok(b.styles.includes(range[order.variant].style),b.key)
    assert.deepEqual(order,plans[i])
    assert.deepEqual(readOrder(orderCode(order)),order)
    assert.deepEqual(factoryOrder(orderVehicle(order)),order)
    assert.equal(draft(order).type,b)
  }
  const made=new Set()
  for(let i=0;i<4000;i++)made.add(buildOrder(i).key)
  assert.equal(made.size,bodies.length)
})
test('controls, true colour and six independent dimensions survive compact build codes',()=>{
  const base=buildOrder('Salt marsh','sightseeing')
  assert.equal(orderCode({...base,spec:{rim:0,stance:0,length:0,tyre:0}}),orderCode(base))
  const spec={profile:4,rim:11,stance:3,lamp:11,grille:7,wing:4,paint:0,accent:0xffffff,mask:9,
    length:100,width:-100,roof:5,rake:-72,base:91,tyre:-9}
  const order={...base,spec},code=orderCode(order)
  assert.ok(code.length<=80)
  assert.deepEqual(readOrder(code),order)
  const v=orderVehicle(readOrder(code),'example')
  assert.deepEqual(colours(coachPlan(v),v),{paint:0,accent:0xffffff,mask:9})
  assert.equal(draft(order).design.index,3)
  assert.equal(draft(order).kit.wheel,'wire')
  for(const k of adjustments){
    const changed={...base,spec:{[k]:-76}}
    assert.deepEqual(readOrder(orderCode(changed)),changed)
  }
  assert.equal(readOrder(orderCode({...base,spec:{base:101}})),undefined)
  for(const text of [null,{},[],1,'',code+'-',code+'1',code.replace(/-4b3b/,'-4c3b'),
    code.replace('sightseeing','prototype'),code.replace('sightseeing','sedan'),code.replace('sightseeing','constructor'),
    code.replace(base.stamp,'0'),code.replace(/-.{12}$/,'-ff0000000000'),'a'.repeat(20000)])assert.equal(readOrder(text),undefined)
})
test('every fitting fits a full-size build code alongside paint, chassis and shape controls',()=>{
  const spec=Object.fromEntries(fittings.map(([k,,names])=>[k,names.length-1]))
  Object.assign(spec,{history:8,profile:4,rim:11,stance:3,lamp:11,grille:7,wing:4,
    paint:0x123456,accent:0xabcdef,mask:9,length:-100,width:100,roof:-100,base:100,rake:-100,tyre:100})
  let longest=0
  for(const b of bodies){
    const order={...buildOrder('Winter',b.key,38),spec}
    const code=orderCode(order)
    longest=Math.max(code.length,longest)
    assert.deepEqual(readOrder(code),order,b.key)
    assert.equal(readOrder(code.slice(0,-6)+'ffffff'),undefined)
    assert.equal(readOrder(code+'0'),undefined)
  }
  assert.equal(longest,80)
  for(const [k,,values] of fittings)for(let i=1;i<values.length;i++){
    const order={...buildOrder('Tea','pickup'),spec:{[k]:i}}
    assert.deepEqual(readOrder(orderCode(order)),order,k)
  }
})
test('owner histories survive seed, paint and shape changes without enlarging legacy orders',()=>{
  for(const {key} of [...bodies,...cycles]){
    const order=buildOrder('Peak District',key,38)
    const base=orderCode(order)
    assert.equal(orderCode({...order,spec:{history:0}}),base)
    assert.equal(draft(order).owner.kind,draft(readOrder(base)).owner.kind)
    for(let history=1;history<histories.length;history++){
      const edited={...order,spec:{history,length:-100,tyre:100,paint:0x180322,accent:0xec8888,mask:3}}
      const code=orderCode(edited)
      assert(code.length<=80)
      const next=readOrder(code.toUpperCase())
      assert.deepEqual(next,edited)
      const p=draft(next)
      assert.equal(p.owner.name,histories[history])
      assert.equal(coachPlan(orderVehicle(next)).owner.kind,p.owner.kind)
      assert.equal(orderCode(next),code)
    }
  }
  const car=orderCode({...buildOrder('1','sedan'),spec:{history:8}})
  assert(!readOrder(car.replace(/-w/,'-z')))
  const bike=orderCode({...buildOrder('1','cargo'),spec:{history:8}})
  assert(!readOrder(bike.slice(0,-13)+'9'+bike.slice(-12)))
})

test('comparing both sides of the eight histories preserves the build, including hand-picked parts',()=>{
  for(const {key} of [...bodies,...cycles]){
    const item=make('Light and shade',key,16)
    item.order.spec={length:-21,rim:1,history:5,paint:0x407277,accent:0x327501,mask:2}
    const before=structuredClone(item)
    const [original,...choices]=ownerChoices(item)
    assert.deepEqual(item,before)
    assert.equal(original.order.spec.history,undefined)
    assert.equal(original.code,orderCode({...item.order,spec:{...item.order.spec,history:0}}))
    assert.deepEqual(choices.map(c=>c.p.owner.name),histories.slice(1))
    for(const entry of choices){
      assert.equal(entry.seed,item.seed)
      assert.equal(entry.p.owner.side,original.p.owner.side)
      assert.deepEqual({...entry.order,spec:{...entry.order.spec,history:5}},item.order)
    }
  }
})

test('bike rerolls score the fitted frame and respect locked parts and owner history',()=>{
  for(const {key} of cycles){
    const start=buildOrder('Ride-1',key)
    const next=reroll(start,i=>make('Rest-1-'+(i+1),key))
    const from=signature(start),to=signature(next.order)
    assert.notEqual(from.frame,to.frame,key)
    assert.notEqual(from.profile,to.profile,key)
    assert.notEqual(from.scheme,to.scheme,key)
    assert.deepEqual(buildOrder(next.seed,key),next.order)
    const spec={bodywork:1,bars:1,history:3,profile:3,paint:0x627126,accent:0x791c28,mask:2}
    const locked={...start,spec}
    const custom=reroll(locked,i=>({order:{...buildOrder('Rest-2-'+i,key),spec}})).order
    const before=draft(locked),after=draft(custom)
    for(const k of ['bodywork','bars'])assert.equal(before.kit[k],after.kit[k],key)
    assert.equal(before.design.index,after.design.index)
    assert.equal(after.owner.kind,'repair')
    assert.equal(signature(custom).paint,spec.paint)
    assert.deepEqual(readOrder(orderCode(custom)),custom)
  }
})

test('four neighbouring variations cover four profiles, and shared catalogue seeds reproduce in the game',()=>{
  for(const b of bodies){
    for(const page of [-1,0,1]){
      const entries=lineUp(page,'seed'.repeat(24),b.key,4)
      const profiles=new Set()
      for(const {seed,order} of entries){
        assert.ok(seed.length<=96)
        assert.deepEqual(buildOrder(seed,b.key),order)
        profiles.add(draft(order).design.index)
      }
      assert.equal(profiles.size,4,b.key)
    }
    assert.deepEqual(catalogueBuild('Windmill',b.key).order,buildOrder('Windmill',b.key))
  }
})
test('studio suggestions use real seeds with contrasting silhouettes, equipment and paint',()=>{
  for(const key of ['supercar','pickup','kei','sedan','tuner','brass']){
    const seed='1069',current=buildOrder(seed,key)
    const row=lineUp(0,seed,key,6)
    assert.deepEqual(lineUp(0,seed,key,2),row.slice(0,2))
    assert.equal(new Set(row.slice(0,4).map(({order})=>order.scheme)).size,4,key)
    const next=reroll(current,i=>make('variation '+i,key))
    assert.notEqual(draft(next.order).design.index,draft(current).design.index)
    assert.notEqual(next.order.scheme,current.scheme)
    assert.deepEqual(next.order,buildOrder(next.seed,key))
  }
})
test('household cars can clear the original shutter even when the road fleet includes tall equipment',()=>{
  for(const line of range){
    if(line.model===2||line.tune.roof+.21>shutterHeight||!['city','tour','trail','trade','lux','sport','muscle','flare','race'].includes(line.style))continue
    for(let i=0;i<16;i++){
      const v={id:'house/'+i+'/garage-car',model:line.model,variant:line.number}
      const p=coachPlan(v)
      assert.ok(p.payload.top<shutterHeight-.091,p.key)
    }
  }
})
test('each street donor fits its original bay and keeps its original running gear across repaints',()=>{
  const types=new Set()
  for(const line of range)for(let i=0;i<19;i++){
    const v={id:'kerb'+i,model:line.model,variant:line.number,scheme:i%52}
    const p=coachPlan(v),bounds=carBounds(v)
    assert.equal(line.model,p.model)
    assert.equal(p.order.variant,line.number)
    assert.ok(p.L<=bounds.w&&p.w*2<=bounds.d,p.key)
    assert.deepEqual(footprint(v),bounds)
    assert.equal(series(v),line)
    v.scheme=(v.scheme+3)%52
    assert.equal(coachPlan(v),p)
    assert.equal(coachPlan({...v}).key,p.key)
    const peer={...v,id:'peer/'+v.id,source:v.id}
    assert.deepEqual(factoryOrder(peer),factoryOrder(v))
    types.add(p.key)
  }
  assert.ok(types.size>=65,types.size+' different street bodies')
  for(const key of ['kei','pickup','box','sedan','military','police','brass','supercar','ambulance','trike'])assert.ok(types.has(key),key)
})
test('every profile keeps glass, axles, hip, access and walkable surfaces in order at extreme dimensions',()=>{
  for(const {key} of bodies)for(let index=0;index<32;index++){
    const order=buildOrder(index,key)
    const spec=order.spec={profile:index%4+1,stance:(index>>2)%4}
    adjustments.forEach((k,j)=>{spec[k]=(index*(13+j)%7<3?100:-100)})
    const p=draft(order)
    const {R,rear,cabEnd,doorB,doorA,hip,crown,front,F,top,roof,sill,hub,radius,arch,axles}=p
    const label=key+' #'+index
    assert.ok(R<rear&&rear<cabEnd&&cabEnd<doorB&&doorB<hip[0]&&hip[0]<crown&&crown<front&&front<F,label)
    assert.ok(hip[0]<doorA&&doorA<front&&sill<top&&top<roof,label)
    assert.ok(sill>hub+radius&&axles[0]-arch>R&&axles.at(-1)+arch<F,label)
    assert.ok(axles[0]+arch<axles.at(-1)-arch,label)
    const curve=upperProfile(p)
    for(let i=0;i<curve.length;i+=2){
      assert.ok(Number.isFinite(curve[i])&&Number.isFinite(curve[i+1]),label)
      if(i)assert.ok(curve[i]>curve[i-2],label)
    }
  }
})
test('repeated rolls change the silhouette and equipment, not just the finish',()=>{
  for(const {key} of bodies){
    const seen=new Set(),profiles=new Set()
    for(let i=0;i<128;i++){
      const p=draft(buildOrder('garage-'+i,key,1))
      profiles.add(p.design.index)
      seen.add([p.L,p.w,p.sill,p.roof,p.crown,...p.axles].map(n=>n.toFixed(2)).join(','))
    }
    assert.equal(profiles.size,4,key)
    assert.ok(seen.size>124,key)
  }
})
