import test from 'node:test'
import assert from 'node:assert/strict'
import {BufferAttribute,BufferGeometry} from 'three'
import {outfits} from '../src/professions.js'
import {designs} from '../src/infected-designs.js'
import {costumeRow,costumeTexture,fitCostumes} from '../src/infected-costumes.js'
import {head,trunk} from '../src/injury.js'

// Inspect the actual indexed geometry supplied to the skin shader. Compare
// positions alone, so changes to paint or pattern can never satisfy this.
function columns(lod){
  const g=new BufferGeometry()
  g.setIndex([])
  for(const [name,n] of [['position',3],['normal',3],['rigJoints',4]])
    g.setAttribute(name,new BufferAttribute(new Float32Array(),n))
  const bones=['Head','Hips','Spine','Spine01'].map(name=>({name}))
  fitCostumes(g,bones,lod)
  const {rigJoints:j}=g.attributes
  const faces=g.index.array
  assert(faces.length/3<=[236,140,60][lod])
  assert.equal(g.attributes.normal.count,j.count)
  const unique=new Set(faces)
  assert.equal(unique.size,j.count)
  for(let i=0;i<faces.length;i+=3){
    const [a,b,c]=faces.subarray(i,i+3)
    assert.equal(j.getW(a),j.getW(b))
    assert.equal(j.getW(a),j.getW(c))
  }
  return Array.from(unique,i=>{
    const bone=bones[j.getX(i)].name
    assert.equal(j.getW(i),bone==='Head'?head:trunk)
    assert.equal(bones[j.getY(i)].name,'Spine01')
    return -j.getZ(i)
  })
}

test('all 200 jobs fit all four rigs with distinct non-colour geometry at every distance',()=>{
  const {data,width,height}=costumeTexture().image
  assert(data.every(Number.isFinite))
  assert(data.byteLength<=2*1024*1024)
  assert(width<=2048&&height<=2048)
  assert.equal(designs.length,200)
  assert.equal(Object.keys(outfits).length,200)
  assert.equal(Object.values(outfits).filter(o=>o.rare).length,8)
  assert.equal(costumeRow(undefined,2),0)
  assert.equal(costumeRow('unknown',1),0)
  assert(data.subarray(0,width*4).every(n=>n===0))
  const used=new Set()
  for(const id of Object.keys(outfits))for(let model=0;model<4;model++){
    const row=costumeRow(id,model)
    assert(row>0&&row<height&&!used.has(row))
    used.add(row)
    assert(data.subarray(row*width*4,row*width*4+3).every(n=>Number.isInteger(n)&&n>0&&n<=0xffffff))
  }
  for(const lod of [0,1,2]){
    const cols=columns(lod)
    assert(cols.every(i=>i>0&&i<width))
    for(let model=0;model<4;model++){
      const unique=new Map()
      for(const id of Object.keys(outfits)){
        const row=costumeRow(id,model)*width
        const coordinates=[]
        for(const col of cols){
          const base=4*(row+col)
          if(!data[base+3])continue
          const x=data[base],y=data[base+1],z=data[base+2]
          assert(Math.abs(x)<.55&&Math.abs(z)<.55&&y>.4&&y<2.1,id+' outside bind bounds')
          coordinates.push(Math.round(x*1000),Math.round(y*1000),Math.round(z*1000))
        }
        assert(coordinates.length>0)
        const shape=coordinates.join(',')
        assert(!unique.has(shape),id+' duplicates '+unique.get(shape)+' on rig '+model+' LOD '+lod)
        unique.set(shape,id)
      }
    }
  }
})

test('work hats fit the eye pivot without oversized peaks or crowns',()=>{
  // Millimetres from the shared eye line. Keep protective brims clear of
  // the face and allow the cook and farm worker distinct silhouettes.
  for(const [id,maxWidth,maxTop] of [['KIT-01',280,260],['KIT-03',290,208],
    ['BLD-02',285,202],['BLD-06',312,202],['AGR-01',360,205]]){
    const pieces=[],capture=(x,y,z,w,h,d,c,r=1)=>pieces.push([y-h/2,y+h/2,w*Math.max(1,r)])
    const skip=()=>{}
    designs.find(d=>d.id===id).draw(capture,capture,skip,skip,skip)
    assert.equal(pieces.length,2)
    for(const [bottom,top,width] of pieces){
      assert(bottom>=24&&top<=maxTop&&width<=maxWidth,id+' '+[bottom,top,width])
    }
  }
})
