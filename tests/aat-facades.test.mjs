import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {Batch,BatchLayout,STRIDE} from '../src/mesh.js'
import {articulateFacade} from '../src/aat-facades.js'
import {bounds} from '../src/geo.js'

const variants={
  window:['sash','casement','louver','jali','lattice','hood','shutter','brise','plain'],
  portal:['segmental','pointed','lintel','fanlight','canopy','plain'],
  balcony:['gallery','cantilever','screened','juliet','none'],
  structure:['timber','braced','masonry','concrete','steel','earth','bamboo','log'],
  ornament:['dentil','chevron','tile','corbel','fret','band','none'],
  wear:[0,.35,.85],renovated:[true,false]
}
const basic={window:'plain',portal:'plain',balcony:'none',structure:'timber',ornament:'none',wear:0,renovated:false}

function render(changes={},options={},Mesh=Batch){
  const {len=9,cols=3,dy=3.22,levels=3,seed=13,blocks=[],side=false,store=false,bay=null}=options
  const mid=len/2,dw=1.42,y=51,top=y+levels*dy,dx=len/cols
  const q=(x,z=0)=>side?[z,x]:[x,z]
  const wall={q,u:q(1),out:q(0,1),index:0,y,top,len,cols,levels,dy,mid,dw,store,bay,front:true,windows:[]}
  const holes=[{x:mid,w:dw,b:0,h:2.37,door:true}]
  if(bay)holes.push({x:mid+bay.offset,w:bay.w,b:0,h:2.47,door:true})
  for(let level=0;level<levels;level++)for(let k=0;k<cols;k++){
    const x=dx*(k+.5),w=Math.min(dx-.5,1.46),h=1.7,base=y+dy*level+.81
    if(!level&&holes.some(c=>c.door&&Math.abs(x-c.x)<(c.w+w)/2+.24))continue
    if(!level)holes.push({x,w,b:.81,h})
    wall.windows.push({x,w,h,base,level,k,retail:store&&!level})
  }
  const tile={base:new Mesh(),near:new Mesh(),blocks,seed}
  const f={id:'house',p:[q(0),q(len),q(len,-7),q(0,-7)]}
  const style={trim:0xe1b782,c:0xaa693c}
  const snapshot=JSON.stringify([wall,holes])
  articulateFacade(tile,f,{...basic,...changes},style,wall,holes)
  assert.equal(JSON.stringify([wall,holes]),snapshot,'must not alter window or door cuts')
  const hash=createHash('sha256')
  let depth=0
  const counts=[tile.base,tile.near].map(m=>{
    if(Mesh===Batch){
      const {data,indices}=m.bake()
      assert.ok(data.every(Number.isFinite)&&indices.every(i=>i<m.n))
      const positions=new Int32Array(3*m.n)
      for(let i=0,j=0;i<data.length;i+=STRIDE){
        const x=data[i+(side?2:0)],b=data[i+1]-y,z=data[i+(side?0:2)]
        assert.ok(x>=-.01&&x<=len+.01&&z>=-.01&&z<=1.4&&b>=-.01&&b<=top-y+.01,`outside envelope ${[x,b,z]}`)
        if(b<2.36)assert.ok(holes.every(h=>!h.door||Math.abs(x-h.x)>=h.w*.5-.005),'blocked entry')
        depth=Math.max(depth,z)
        for(let axis=0;axis<3;axis++)positions[j++]=Math.round(1000*data[i+axis])
      }
      hash.update(positions)
    }
    return [m.n,m.indices.length]
  })
  return {shape:hash.digest('hex'),counts,depth}
}

test('every facade selector changes actual vertex positions or topology at a fixed address',()=>{
  for(const [field,values] of Object.entries(variants)){
    const outputs=new Set(values.map(value=>render({[field]:value}).shape))
    assert.equal(outputs.size,values.length,field)
  }
  const vertical=render({window:'brise'},{side:true}),horizontal=render({window:'brise'})
  assert.notDeepEqual(vertical.counts,horizontal.counts,'sun shading responds to orientation')
})

test('balconies require a free upper frontage and clear the entire projection',()=>{
  const p=[[.31,.41],[.47,.41],[.47,1.35],[.31,1.35]]
  const blocks=[{id:'neighbour',tags:{building:'house'},p,box:bounds(p)}]
  for(const balcony of variants.balcony.slice(0,-1)){
    const design={balcony}
    assert.equal(render(design,{levels:1}).shape,render({},{levels:1}).shape)
    assert.equal(render(design,{blocks}).shape,render({},{blocks}).shape)
  }
  assert.ok(render({balcony:'screened'}).depth>.55)
})

test('streaming and close meshes agree across varying spans, garages, levels and frontage directions',()=>{
  const signatures=new Set()
  for(let i=0;i<256;i++){
    const opts={seed:i,cols:1+i%6,dy:3.12+i%8*.074,levels:1+i%7,side:i%2===0}
    opts.len=opts.cols*(2.7+i%9*.151)
    if(i%7===0&&opts.len>8)opts.bay={offset:2.6,w:2.4}
    const design=Object.fromEntries(Object.entries(variants).map(([field,v],k)=>[field,v[(i+k)%v.length]]))
    const full=render(design,opts)
    assert.deepEqual(render(design,opts,BatchLayout).counts,full.counts)
    assert.equal(render(design,opts).shape,full.shape)
    signatures.add(full.shape)
  }
  assert.ok(signatures.size>250)
})
