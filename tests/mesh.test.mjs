import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import test from 'node:test'
import {Batch,BatchLayout,STRIDE,T,batchSphere} from '../src/mesh.js'
import {geometry} from '../src/actors.js'

const hash=data=>createHash('sha256').update(data).digest('hex')

// Include signed zeros, degenerate walls, tapered beams with both cap
// styles, reversed UVs, holes and an origin millions of metres from zero.
function streets(){
  const o=[-16284494.625,-11106489.9375],m=new Batch(o)
  const p=(x,z)=>[o[0]+x,o[1]+z]
  const axis=[[1,0],[0,1],[-1,0],[.6,-.8]]
  for(let i=0;i<127;i++){
    const y=94.33+i*.071,x=i*.33-17,z=11-i*.43,a=p(x,z),u=axis[i%4]
    const b=p(x+u[0]*1.77,z+u[1]*1.77)
    m.box(a,y,1.34,2.03,.19,0xf7a616,T.brick,u,i%2===0)
    m.wall(a,b,y,3.03,0xabcdef,T.siding,undefined,undefined,.23,.31)
    m.wall(a,a,y,0,0xffffff)
    m.panel(b,u,y,-1.02,1.73,0x123456,T.pane,-.4,.8,.77,.11)
    m.flat(a,u,y,2.11,1.65,0x775533,T.tarmac,.42,1.9,-1,.5)
    m.beam([a[0],y,a[1]],[b[0],y+3.7,b[1]],.31,0xfedcba,T.bark,3+i%13,.089,[false,true,'base'][i%3])
    m.pole(b,y,3.1,.1,0x20446f,T.metal,8)
    m.tri([a[0],y,a[1]],[b[0],y,b[1]],[a[0],y+2,a[1]],0xcdef09,T.roof,2.34,1.2)
  }
  m.poly([p(-12,-9),p(12,-9),p(12,9),p(-12,9)],104,0,T.slab,
    [[p(-3,-2),p(3,-2),p(3,2),p(-3,2)]],3.1,axis[3])
  return m
}

test('mesh positions, normals, UVs, materials, colours and indices match the original bytes',()=>{
  const m=streets(),{data,indices}=m.bake()
  assert.equal(data.length,10013*STRIDE)
  assert.equal(indices.length,28698)
  // SHA-256 of the same fixtures generated with f4da3bc.
  assert.equal(hash(data),'f3319d1e059c3900b3b78260dd195a404bd4f272384ca6a31ea5ca7b1a8c989f')
  assert.equal(hash(indices),'966d0489a0c269021a877ec1b95cbc8597307799e1564ac65ba6c13072657de9')
})

test('hand-authored triangles keep their offsets across the 16-bit boundary and transfer once',()=>{
  const m=new Batch([3,7])
  const put=i=>m.vertex([i+3,6,11],[0,1,0],1,.25,T.solid,0x123456)
  for(let i=0;i<65534;i++){
    assert.equal(put(i),i)
    if(i>=2)m.indices.push(0,i-1,i)
  }
  const small=m.bake()
  assert.ok(small.indices instanceof Uint16Array)
  const start=m.indices.length
  assert.equal(put(65534),65534)
  m.indices.push(0,65533,65534)
  const big=m.bake()
  assert.ok(big.indices instanceof Uint32Array)
  assert.equal(big.data.length,65535*STRIDE)
  assert.deepEqual(Array.from(big.indices.subarray(start)),[0,65533,65534])
  for(const {data,indices} of [small,big]){
    assert.equal(data.byteLength,data.buffer.byteLength)
    assert.equal(indices.byteLength,indices.buffer.byteLength)
    const copy=structuredClone({data,indices},{transfer:[data.buffer,indices.buffer]})
    for(let i=0;i<copy.data.length/STRIDE;i++)assert.equal(copy.data[i*STRIDE],i)
    for(let i=0;i<copy.indices.length;i++)assert.equal(copy.indices[i],i%3===0?0:Math.floor(i/3)+i%3)
  }
  assert.equal(m.bake().indices.at(-1),65534)
})

test('streamed and local geometry match Three.js culling bounds including empty and single-point batches',()=>{
  const pin=new Batch([34551,22014])
  pin.vertex([34551.01,91.31,22013.71],[0,1,0],0,0,T.solid,0xffffff)
  for(const m of [new Batch(),pin,streets()]){
    const batch=m.bake(),local=geometry(batch)
    batch.sphere=batchSphere(batch.data)
    const packed=structuredClone(batch,{transfer:[batch.data.buffer,batch.indices.buffer]})
    const streamed=geometry(packed),computed=streamed.boundingSphere.clone()
    streamed.computeBoundingSphere()
    assert.deepEqual(computed,streamed.boundingSphere)
    assert.deepEqual(local.boundingSphere,streamed.boundingSphere)
  }
})

test('live edits and batch reuse leave previous snapshots intact',()=>{
  const m=streets(),a=m.bake()
  const count=m.n
  m.data[0]=29
  m.data[(count-1)*STRIDE+9]=12345
  m.box(m.origin,22,1,1,1,0xff0000)
  const b=m.bake()
  assert.notEqual(a.data[0],29)
  assert.equal(b.data[0],29)
  assert.equal(b.data[(count-1)*STRIDE+9],12345)
  assert.equal(b.indices[a.indices.length],count)
  const reused=streets()
  reused.n=0
  reused.indices.length=0
  const fresh=new Batch(reused.origin)
  for(const mesh of [reused,fresh])mesh.pole(mesh.origin,11,4,.11,0x484848)
  assert.deepEqual(reused.bake(),fresh.bake())
})

test('a port slab joint continues through the same point across clipped sector edges',()=>{
  const p=[-16284494.625,-11106489.9375],axis=[.6,-.8],point=(x,z)=>[p[0]+x,p[1]+z]
  function joint(a,b){
    const m=new Batch(point(a,0))
    m.poly([point(a,0),point(b,0),point(b,16),point(a,16)],4,0,T.quay,[],4,axis,p)
    const i=(a===0?0:STRIDE)+6
    return Array.from(m.bake().data.slice(i,i+2))
  }
  assert.deepEqual(joint(-16,0),joint(0,16))
})
test('a closed interior tube keeps both caps without drawing its UV seam as two triangles',()=>{
  for(const sides of [3,4,5,7,12,16]){
    const m=new Batch()
    m.beam([0,0,0],[0,1,0],.061,0x735633,T.banister,sides,.039,'ends')
    const {data,indices}=m.bake()
    assert.equal(data.length,2*(sides+1)*STRIDE)
    const caps=[0,0]
    for(let i=0;i<indices.length;i+=3){
      const [a,b,c]=Array.from(indices.subarray(i,i+3),k=>k*STRIDE)
      if(data[a+1]!==data[b+1]||data[a+1]!==data[c+1])continue
      const x=data[b]-data[a],z=data[b+2]-data[a+2]
      assert(Math.abs(x*(data[c+2]-data[a+2])-z*(data[c]-data[a]))>1e-9)
      caps[data[a+1]]++
    }
    assert.deepEqual(caps,[sides-2,sides-2])
    assert.equal(indices.length/3,4*sides-4)
  }
})

test('the layout keeps subsequent fixture offsets exact for every beam cap mode',()=>{
  const live=new Batch(),layout=new BatchLayout()
  for(const cap of ['both','ends','base',true,false,undefined]){
    for(const n of [4,8,3,7,16]){
      for(const m of [live,layout])m.pole([0,0],1,.25,.044,0x448072,T.ceramic,n,.034,cap)
      assert.equal(layout.n,live.n)
      assert.equal(layout.indices.length,live.indices.length,'cap '+cap+' with '+n+' sides')
    }
    for(const m of [live,layout])m.beam([2,3,4],[3,2,7],.06,0x223344,T.metal)
    assert.equal(layout.indices.length,live.indices.length)
  }
})
