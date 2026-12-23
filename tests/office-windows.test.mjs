import test from 'node:test'
import assert from 'node:assert/strict'
import {polygon} from '../src/geo.js'
import {applyWindows} from '../src/horizon-windows.js'
import {facingBlock,officeFace,officeTone,officeUV} from '../src/office-windows.js'

test('a street facing glass wall sees the opposite block, ignoring its back and narrow returns',()=>{
  const wall=polygon('front',[[0,0],[14,0],[14,-13],[0,-13]],{building:'office'})
  const rect=(x,z,w,h,levels)=>polygon('row'+x+z,[[x,z],[x+w,z],[x+w,z+h],[x,z+h]],{building:'apartments','building:levels':levels})
  const other=[wall,rect(14.23,1,10,8,20),rect(2,-20,9,12,20),
    rect(-4,5,4.35,4,20),rect(3,41,13,12,34),rect(2,.05,7,14,4)]
  const view=fs=>facingBlock(wall,[0,0],[1,0],[0,1],14,fs)
  assert.equal(view(other),0)
  const front=rect(-6,16,26,10,8),rear=rect(0,33,14,12,6)
  const scene=[front,...other,rear]
  assert.equal(view(scene),4*8+3)
  assert.equal(view(scene.reverse()),4*8+3)
  assert.equal(facingBlock(wall,[14,0],[-1,0],[0,1],14,scene),view(scene))
  assert.equal(view([rect(0,36,14,9,34)]),127)
})

test('both horizon passes can recover the district coating and measured street from signed bytes',()=>{
  const bytes=new Int8Array(8)
  for(let i=0;i<256;i++){
    const b=(i*113+5)&255,g=255-i,tint=(i<<16)|(g<<8)|b
    const code=officeTone(tint,i>>1)
    applyWindows(bytes,[1,code])
    assert.equal(bytes[7],i>>1)
    for(const [k,c] of [i,g,b].entries())assert(Math.abs(c/255-bytes[4+k]/127)<=1/255+1e-12)
    assert.deepEqual([...bytes.slice(0,4)],[0,0,0,0])
  }
})

test('both wall windings preserve the pane address and local splinter coordinates',()=>{
  for(const flip of [-1,1])for(const i of [0,1,2,3])for(let seed=0;seed<128;seed++){
    const level=seed%56+1,column=(17*seed)%28,opposite=(seed*13)%128
    const face=officeFace(seed,i,flip)
    assert.equal(face>=128,flip<0)
    const [ox,oy]=officeUV(column,level,face,opposite)
    for(const [u,v] of [[0,0],[.037,.977],[.83,.153],[1,1]]){
      const x=Math.fround(ox+u),y=Math.fround(oy+v)
      const tx=Math.floor(-x*.5-.25),ty=Math.floor(-y*.5-.25)
      assert.equal(tx%32,column)
      assert.equal(ty%64,level)
      assert.equal((tx>>5&15)+16*(ty>>6&15),face)
      assert.equal((tx>>9)+16*(ty>>10),opposite)
      // The existing damaged sash decodes local coordinates from st.
      assert(Math.abs(x+2*(tx+1)-u)<.001)
      assert(Math.abs(y+2*(ty+1)-v)<.001)
    }
  }
})
