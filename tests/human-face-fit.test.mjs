import {after,test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Texture} from 'three'
import {generateAppearance} from '../Elsewhere/characters/appearance.js'
import {createLibrary,HumanAvatar} from '../src/human/avatar.js'
import {motionReference} from '../tools/human/benchmark.mjs'
import {closureAudit,measureFace} from '../tools/human/face-audit.mjs'

const read=id=>gunzipSync(readFileSync(new URL('../assets/human/'+id+'.bin',import.meta.url)))
const pack=await createLibrary(read,async()=>new Texture())
const {skeleton}=await motionReference()
after(()=>pack.dispose())

function create(lod=0){
  const p=generateAppearance(2230721493)
  Object.assign(p.style,{brows:'eyebrow001',lashes:'eyelashes01',hair:'short01',beard:'full',hat:'none'})
  return new HumanAvatar(pack,skeleton,lod).fit(p)
}
const part=(avatar,name)=>avatar.outfit.group.getObjectByName('HM08 '+name)
const still={neutral:true,reducedMotion:true,blink:0}

test('a wink covers one iris and follows the authored lash cage without moving the other side',()=>{
  const a=create()
  try{
    const rest=measureFace(a,still)
    const {position,hmFibre}=part(a,'hair').geometry.attributes
    const start=position.array.slice()
    position.clearUpdateRanges()
    const wink=measureFace(a,{...still,tracking:{eyeBlinkLeft:1,eyeBlinkRight:0}})
    const {exposure}=part(a,'eyes').material.userData
    assert.ok(rest.left>80&&rest.right>80)
    assert.equal(wink.left,0)
    assert.equal(wink.right,rest.right)
    assert.equal(exposure.y,1)
    assert.equal(exposure.z,0)
    let left=0,right=0
    for(let i=0;i<position.count;i++)if(hmFibre.getX(i)===2){
      const d=Math.abs(position.getY(i)-start[i*3+1])
      if(start[i*3]>0)left=Math.max(left,d)
      else right=Math.max(right,d)
    }
    assert.ok(left>.005)
    assert.ok(right<1e-7)
    assert.ok(position.updateRanges.every(r=>r.count<position.array.length/4))
    const version=position.version
    a.update(1,{...still,tracking:{eyeBlinkLeft:1,eyeBlinkRight:0}})
    assert.equal(position.version,version)
    a.update(1,still)
    assert.deepEqual(position.array,start)
  }finally{a.dispose()}
})

test('closed lids hide both fitted eyes across sculpted and asymmetric eye sizes',()=>{
  const a=create()
  try{
    const samples=closureAudit(a)
    assert.equal(samples.length,43)
    for(const {seed,open,residual} of samples){
      assert.ok(open>40,String(seed))
      assert.equal(residual,0,String(seed))
    }
  }finally{a.dispose()}
})

test('vowels open by different amounts, F reveals upper teeth and M makes contact',()=>{
  const a=create()
  try{
    const p=a.morph.positions.slice(),mouth=part(a,'mouth')
    const sample=viseme=>measureFace(a,{...still,viseme})
    const A=sample('A'),E=sample('E'),I=sample('I'),O=sample('O'),U=sample('U')
    assert.ok(A.opening<22&&A.opening>O.opening&&O.opening>E.opening&&E.opening>U.opening&&U.opening>I.opening)
    assert.ok(A.upper>60&&A.lower>50&&A.lower<A.upper*1.65)
    const F=sample('F')
    assert.ok(F.upper>F.lower*5)
    const L=sample('L')
    assert.ok(L.tongue>70)
    const M=sample('M')
    assert.ok(M.opening<=0)
    assert.equal(M.upper+M.lower+M.tongue,0)
    assert.equal(mouth.visible,false)
    const extreme=measureFace(a,{...still,mood:'Pain',jaw:1,
      tracking:{jawOpen:1,mouthFunnel:1,mouthLowerDownRight:1,mouthLowerDownLeft:1,mouthPucker:1}})
    assert.ok(extreme.opening>20&&extreme.opening<34)
    assert.equal(mouth.visible,true)
    assert.deepEqual(a.morph.positions,p)
  }finally{a.dispose()}
})

test('mandible motion preserves tooth spacing, the tongue lifts independently and beard cards follow',()=>{
  const a=create()
  try{
    const {position,normal}=part(a,'mouth').geometry.attributes
    const {teeth}=pack.outfit.items
    const lower=teeth.zone.findIndex(v=>v===1),last=teeth.zone.lastIndexOf(1)
    const upper=teeth.zone.findIndex(v=>v===0)
    const xyz=i=>Array.from(position.array.subarray(3*i,3*i+3))
    const d=()=>Math.hypot(...xyz(lower).map((x,k)=>x-xyz(last)[k]))
    const distance=d(),fixed=xyz(upper),rest=position.array.slice(),normals=normal.array.slice()
    const hair=part(a,'hair').geometry.attributes
    const beard=hair.position.array.slice()
    a.update(1,{...still,viseme:'A'})
    assert.ok(Math.abs(distance-d())<1e-6)
    assert.deepEqual(xyz(upper),fixed)
    assert.notDeepEqual(normal.array,normals)
    let moved=0
    for(let i=0;i<hair.position.count;i++)if(hair.hmFibre.getX(i)===3)
      moved=Math.max(moved,Math.abs(hair.position.getY(i)-beard[i*3+1]))
    assert.ok(moved>.003)
    const version=hair.position.version
    const before=position.array.slice()
    a.update(1,{...still,viseme:'A',tracking:{tongueOut:1}})
    assert.equal(hair.position.version,version)
    const split=3*teeth.vertices
    assert.deepEqual(before.subarray(0,split),position.array.subarray(0,split))
    assert.notDeepEqual(before.subarray(split),position.array.subarray(split))
    a.update(1,still)
    assert.deepEqual(position.array,rest)
    assert.deepEqual(normal.array,normals)
    assert.deepEqual(hair.position.array,beard)
  }finally{a.dispose()}
})

test('brows lift independently of dental detail, including the reduced crowd model',()=>{
  for(const lod of [0,1]){
    const a=create(lod)
    try{
      const {position,hmFibre}=part(a,'hair').geometry.attributes
      const before=position.array.slice()
      a.update(1,{...still,mood:'Surprise'})
      let inside=0,outer=0
      for(let i=0;i<position.count;i++)if(hmFibre.getX(i)===1){
        const y=position.getY(i)-before[3*i+1]
        if(Math.abs(position.getX(i))<.024)inside=Math.max(inside,y)
        else outer=Math.max(outer,y)
      }
      assert.ok(inside>.001&&outer>.001)
      assert.equal(!!part(a,'mouth'),lod===0)
      a.update(1,{...still,mood:'Smile'})
      const k=3*7163+1,corner=a.surface.points[k]-a.morph.positions[k]
      assert.ok(corner>.002&&corner<.007)
    }finally{a.dispose()}
  }
})
