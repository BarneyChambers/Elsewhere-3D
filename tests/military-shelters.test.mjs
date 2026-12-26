import assert from 'node:assert/strict'
import test from 'node:test'
import {basis,contains,dir,dot,facing,normal,rect,segDist2} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE} from '../src/mesh.js'
import {fieldShelters,landingPad} from '../src/military-shelters.js'

const origin=[2890316,-7819211],u=dir(2.6556),v=normal(u),q=basis(origin,u),floor=328
function build(kind,Mesh){
  const tile={seed:909,base:new Mesh(origin),near:new Mesh(origin),lights:[],walls:[],blocks:[],labels:[],
    label(...args){this.labels.push(args)},
    solid(a,b,y,h,door,r){if(y<floor+1.95)this.walls.push({a,b,r})},
    obstacle(p,u,w,d){this.blocks.push(rect(p,u,w+1,d+1))}}
  if(kind==='landing')landingPad(tile,origin,floor,u,'02')
  else fieldShelters(tile,origin,floor,u,'01',kind==='triage')
  return tile
}

for(const kind of ['barracks','triage','landing'])test(kind+' · far-origin geometry, replay and clear approaches',()=>{
  const tile=build(kind,Batch),layout=build(kind,BatchLayout)
  for(const layer of ['base','near']){
    const {data,indices}=tile[layer].bake()
    assert.equal(data.length,layout[layer].n*STRIDE)
    assert.equal(indices.length,layout[layer].indices.length)
    assert(indices.length/3<(layer==='base'?4100:7500))
    assert(data.every(Number.isFinite))
    for(let i=0;i<data.length;i+=STRIDE){
      const p=[data[i],data[i+2]],z=dot(p,v)
      assert(Math.abs(dot(p,u))<=15.5&&z>=-15&&z<=10)
      assert(Math.abs(Math.hypot(data[i+3],data[i+4],data[i+5])-1)<1e-5)
    }
  }
  for(const key of ['walls','blocks','labels','lights','socks','planes'])assert.deepEqual(tile[key],layout[key])
  const clear=p=>!tile.walls.some(w=>segDist2(p,w.a,w.b)<(.5+w.r)**2)&&!tile.blocks.some(ps=>contains(p,ps))
  assert(clear(q(0,10.5)))
  if(kind==='landing'){
    assert.equal(tile.socks.length,1)
    assert(clear(origin),'a departed helicopter must leave a clear pad')
    assert.equal(tile.planes.length,1)
    const [heli]=tile.planes
    assert.equal(heli.type,'kestrel')
    assert.equal(heli.paint,1)
    assert(dot(heli.u,facing(heli.yaw))>.9999)
    assert.deepEqual(heli.p,q(.5,-.94))
    assert(clear(q(-13.64,8.37))&&clear(q(-13.64,9.37)))
  }else{
    assert.equal(tile.labels.length,3)
    for(const x of [-10,0,10]){
      for(let j=-120;j<=100;j++)assert(clear(q(x,j/10)))
      for(const offset of [-.67,.67])assert(clear(q(x+offset,-7.5)))
    }
  }
})
