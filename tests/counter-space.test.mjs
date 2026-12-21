import assert from 'node:assert/strict'
import test from 'node:test'
import {fitKitchen} from '../src/interior-services.js'
import {kitchen} from '../src/kitchen.js'
import {fittingFrame} from '../src/fitting-tools.js'
import {Batch,STRIDE} from '../src/mesh.js'
import {random} from '../src/geo.js'

const tools=['cuttingBoard','dishRack','coffeeMaker','kettle']
function mesh(f,seed){
  const m=new Batch(),bounds=new Map()
  m.observe=(first,...keys)=>{
    for(const key of keys)if(tools.includes(key)||key==='saucepan'||key==='dishTowel'){
      assert(!bounds.has(key),key)
      bounds.set(key,{first,last:m.n})
    }
  }
  const g=fittingFrame(m,{p:[0,0],u:[1,0]},0)
  kitchen(g,f,{modern:true,age:.2,scheme:1,ink:0x836b54,cabinets:0x434140},random(seed),2.93)
  const {data}=m.bake()
  for(const [key,item] of bounds){
    let left=Infinity,right=-Infinity,back=Infinity,front=-Infinity
    for(let i=item.first*STRIDE;i<item.last*STRIDE;i+=STRIDE){
      left=Math.min(left,data[i])
      right=Math.max(right,data[i])
      back=Math.min(back,data[i+2])
      front=Math.max(front,data[i+2])
    }
    assert(left<right&&back<front&&left>=-f.w/2&&right<=f.w/2,key+' '+seed)
    if(key!=='dishTowel')assert(back>=-f.d/2&&front<=f.d/2,key+' overhang '+seed)
    if(!tools.includes(key))continue
    const slot=f.worktopKit.find(a=>a.kind===key)
    assert(slot&&left>=slot.x-slot.w/2&&right<=slot.x+slot.w/2,key+' outside slot '+seed)
  }
  return bounds
}

test('different fitted runs reserve the bowl, hob, windows and individual appliance footprints',()=>{
  const observed=new Set()
  let occupied=0
  for(let seed=0;seed<512;seed++){
    const r=random(seed),w=r(2.36,4.6),x=r(-w*.4,w*.4)
    const f={type:'kitchen',w,h:.913,d:r(.608,.726),windows:seed%3?[[x-.55,x+.55]]:[]}
    const b={activity:seed%2?'cooking':'records',seed,fittingsYear:r.int(1920,2025),wealth:r()}
    fitKitchen(f,b)
    assert(Array.isArray(f.worktopKit),'missing worktop allocation')
    const repeat=structuredClone(f)
    delete repeat.worktopKit
    fitKitchen(repeat,b)
    assert.deepEqual(repeat,f)
    const masked=[...f.windows,[f.sink-.314,f.sink+.314],[f.hob-.31,f.hob+.31]]
    const made=mesh(f,seed)
    for(const {x,w,kind} of f.worktopKit){
      if(kind==='coffeeMaker')assert(b.fittingsYear>=1996)
      const a=x-w/2,c=x+w/2
      assert(!masked.some(([l,h])=>a<h&&c>l),kind+' overlap '+seed)
      masked.push([a,c])
      assert(made.has(kind),kind+' missing mesh '+seed)
    }
    for(const key of made.keys())observed.add(key)
    if(f.worktopKit.length)occupied++
  }
  assert(occupied>=368,'few runs are usable '+occupied)
  for(const key of [...tools,'dishTowel','saucepan'])assert(observed.has(key),key)
})

test('small and mobile kitchen units leave the preparation area open',()=>{
  for(const type of ['sinkUnit','kitchenette','kitchen']){
    const f={type,w:type==='kitchen'?2.54:1.36,mobile:true}
    fitKitchen(f,{seed:981,fittingsYear:2019})
    assert.deepEqual(f.worktopKit,[])
  }
})

test('neighbouring households can use opposite burners without moving the hob or its appliances',()=>{
  const f={type:'kitchen',w:3.4,h:.914,d:.65,windows:[]}
  fitKitchen(f,{activity:'cooking',seed:43,fittingsYear:2016,wealth:.55})
  const pan=salt=>{
    const m=new Batch(),frame=fittingFrame(m,{p:[0,0],u:[1,0]},0)
    let start
    m.observe=(first,key)=>{if(key==='saucepan')start=first}
    kitchen(frame,f,{modern:false,age:.2,ink:0x873b25,cabinets:0x434140},random(42),2.93,salt)
    assert(start!==undefined)
    const {data}=m.bake()
    return data[start*STRIDE]
  }
  const a=pan(130923050),b=pan(250593635)
  assert.equal(a,pan(130923050))
  assert(Math.abs(b-a-.309)<.001)
})
