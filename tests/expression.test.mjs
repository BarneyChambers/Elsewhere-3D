import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import sharp from 'sharp'
import {FittingRoom,survivorMaterial} from '../src/wardrobe/live.js'
import {Expression,blink} from '../src/expression.js'
import {landmarks} from '../src/portraits.js'

test('blinks close, reopen and allow a short double blink',()=>{
  let count=0,start=0,held=false
  for(let i=0;i<2439;i++){
    const t=i/100,w=blink(t)
    assert(w>=0&&w<=1)
    if(w>.99&&!held){count++;start=t;held=true}
    else if(held&&w<.01){assert(t-start<.19);held=false}
  }
  assert.equal(count,7)
})

for(const [name,{eyes,lips}] of Object.entries(landmarks)){
  test(name+' has a continuous projected texture beneath both eyes and the mouth',async()=>{
    const source=readFileSync('assets/face-'+name+'.webp')
    const {data,info}=await sharp(source).removeAlpha().raw().toBuffer({resolveWithObject:true})
    assert.equal(info.width,288);assert.equal(info.height,288)
    for(const [x,y,w,h] of [[0,0,lips[3]+6,19],...[-1,1].map(side=>[eyes[0]-lips[0]+side*eyes[3],eyes[1]-lips[1],18,12])]){
      for(let py=-h;py<=h;py+=.5)for(let px=-w;px<w;px+=.5){
        const i=(Math.floor((112-y-py)*2)*info.width+Math.floor((72+x+px)*2))*3
        assert(data[i]||data[i+1]||data[i+2],'hole in mapped portrait')
      }
    }
  })
}
test('talking uses short phrases, then returns to a neutral jaw without moving on a frozen frame',()=>{
  const actor=new Expression('fisherman')
  let opens=0,peak=0
  for(let i=0;i<600;i++){
    actor.animate(i/60,1/60,{talking:true})
    const [lid,x,y,w]=actor.state.toArray()
    assert(lid>=0&&lid<=1&&Math.abs(x)<2.4&&Math.abs(y)<1&&w>=0&&w<=1)
    if(w>.52)opens++
    peak=Math.max(peak,w)
  }
  assert(opens>130&&opens<390&&peak>.8)
  const pose=actor.state.clone()
  actor.animate(599/60,0,{talking:true})
  assert(actor.state.equals(pose))
  for(let i=0;i<30;i++)actor.animate(10+i/60,1/60)
  assert(actor.state.w<.001)
  actor.animate(11,1/60,{time:10,deathTime:8,dead:true})
  assert.equal(actor.state.x,1)
})


test('the fitted face follows the active expression without sharing player motion with crowds',()=>{
  const view={material:uniforms=>({defines:{},uniforms})}
  const actor={face:new Expression('hiker'),view}
  const skin=survivorMaterial(actor),pose=skin.uniforms.speechPose.value
  assert.equal(skin.defines.SURVIVOR_FACE,1)
  assert.equal(pose,actor.face.state)
  for(let i=0;i<30;i++)actor.face.animate(i/60,1/60,{talking:true})
  assert.notEqual(pose.y,0)
  assert.notEqual(pose.z,0)
  assert(pose.w>.1)
  assert.equal(survivorMaterial(actor),skin)
  actor.face.reset()
  assert.deepEqual(pose.toArray(),[0,0,0,0])

  for(const infected of [false,true]){
    const room=new FittingRoom(view,[{}],infected,null)
    for(let lod=0;lod<3;lod++){
      const material=room.material(0,lod,{material:{uniforms:{}}})
      assert(!material.defines.SURVIVOR_FACE)
      assert(!material.uniforms.speechPose)
    }
  }
})
