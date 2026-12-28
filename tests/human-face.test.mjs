import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createMorph,createSurface,decodeCore} from '../src/human/core.js'
import {FacialPose,emotions,visemes} from '../src/human/face.js'

const core=decodeCore(gunzipSync(readFileSync(new URL('../assets/human/core.bin',import.meta.url))))
test('expressions and speech move real vertices without writing into a sculpt',()=>{
  const face=new FacialPose(),m=createMorph(core),s=createSurface(core)
  for(const values of [{age:18,gender:0},{age:85,gender:1,'chin-width-decr-incr':.6}]){
    const rest=m.set(values).slice()
    const neutral=s.update(m).position.slice()
    for(const name of [...Object.keys(emotions),...Object.keys(visemes)]){
      const w=face.sample(1,{mood:name,viseme:name})
      for(const [id,value] of Object.entries(w)){
        assert.ok(core.expressions.includes(id),id)
        assert.ok(value>=0&&value<=1,id)
      }
      assert.notDeepEqual(s.update(m,w).position,neutral,name)
      assert.deepEqual(m.positions,rest)
      assert.deepEqual(s.update(m).position,neutral)
    }
  }
})
test('blinks win over wide eyes and speech can be directed independently of gaze',()=>{
  const face=new FacialPose()
  const w=face.sample(2,{mood:'Surprise',blink:1,gazeX:-1,viseme:'A'})
  assert.equal(w['eye-left-closure'],1)
  assert.equal(w['eye-left-opened-up'],0)
  assert.equal(face.x,-1)
  assert.ok(w['mouth-open']>.3)
  face.sample(3,{infection:5,blink:0})
  assert.notEqual(w['eye-left-slit'],w['eye-right-slit'])
})
