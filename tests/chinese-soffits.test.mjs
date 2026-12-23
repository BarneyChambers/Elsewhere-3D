import assert from 'node:assert/strict'
import test from 'node:test'
import {sweptEave} from '../src/chinese-roofs.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {basis,dir} from '../src/geo.js'

function triangles(batch,skin){
  const {data,indices}=batch.bake(),list=[]
  function point(i){
    const k=indices[i]*STRIDE
    return [data[k],data[k+2],data[k+1]]
  }
  for(let i=0;i<indices.length;i+=3){
    if(data[indices[i]*STRIDE+8]===skin)list.push([point(i),point(i+1),point(i+2)])
  }
  return list
}

function height([x,z],[a,b,c]){
  const ux=b[0]-a[0],uz=b[1]-a[1],vx=c[0]-a[0],vz=c[1]-a[1]
  const det=ux*vz-uz*vx
  if(Math.abs(det)<1e-8)return
  const u=((x-a[0])*vz-(z-a[1])*vx)/det,v=((z-a[1])*ux-(x-a[0])*uz)/det
  if(u>=-.0001&&v>=-.0001&&u+v<=1.0001)return a[2]+u*(b[2]-a[2])+v*(c[2]-a[2])
}

test('the pergola soffit and timber braces stay under both pitches of a lifted tile corner',()=>{
  const u=dir(.412),q=basis([0,0],u)
  for(const [depth,lift,front,flare,corners] of [
    [1.923,.391,false,.315],[1.841,.188,true,.315],[.86,.183,true,0],
    [1.98,.511,true,0,[.8,1.1]],[2.961,.355,true,.66],[1.417,.27,true,.31,[-.57,.98]]
  ]){
    const build=Mesh=>{
      const tile={base:new Mesh(),near:new Mesh()}
      sweptEave(tile,{u,q,front,flare,cover:T.greyTile},0,4.462,4,depth,lift,0x454845,0x894926,corners)
      return tile
    }
    const tile=build(Batch),layout=build(BatchLayout),slate=triangles(tile.base,T.greyTile)
    assert.ok(slate.length)
    for(const name of ['base','near']){
      assert.equal(tile[name].n,layout[name].n)
      assert.equal(tile[name].indices.length,layout[name].indices.length)
      let samples=0
      // A flat soffit can clear all three corners of its own triangle yet
      // cut through the sloping slate along the tile's middle seam.
      for(const [a,b,c] of triangles(tile[name],T.wood)){
        for(let i=0;i<=4;i++)for(let j=0;j<=4-i;j++){
          const p=a.map((v,k)=>v+((b[k]-v)*i+(c[k]-v)*j)/4)
          const tops=slate.map(t=>height(p,t)).filter(Number.isFinite)
          if(!tops.length)continue
          assert.ok(p[2]<=Math.max(...tops)+.0002,'exposed timber at '+p+' on depth '+depth)
          samples++
        }
      }
      if(name==='base'||front)assert.ok(samples>8)
    }
  }
})
