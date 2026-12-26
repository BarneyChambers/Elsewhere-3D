import test from 'node:test'
import assert from 'node:assert/strict'
import {basis,centerBox,contains,rect,segDist2} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {militaryPlan} from '../src/military-plan.js'
import {garrisonGroup} from '../src/military-roster.js'
import {coverFootprints,militaryCover} from '../src/military-cover.js'

const centre=[-21760,-11520]
const {camps}=militaryPlan({box:centerBox(centre,896),p:rect(centre,[1,0],1792,1792)})
function sector(camp,Mesh){
  const tile={
    seed:562,key:camp.key,garrison:camp,origin:camp.p,
    base:new Mesh(camp.p),near:new Mesh(camp.p),boxes:[],
    // The four pads need not be at the same elevation.
    h:p=>213.5+(p[0]-camp.p[0])/10-(p[1]-camp.p[1])/20,
    obstacle(p,u,w,d,y,h){this.boxes.push({corners:rect(p,u,w,d),y,h})}
  }
  militaryCover(tile,camp)
  return tile
}

test('Field defences share their apron footprints and keep guards, tent doors and road aisles clear',()=>{
  const shapes=new Set()
  assert.equal(camps.length,9)
  for(const camp of camps){
    const tile=sector(camp,BatchLayout),expected=[]
    const clear=p=>tile.boxes.every(({corners:a})=>!contains(p,a)&&
      a.every((b,i)=>segDist2(p,b,a[(i+1)%4])>.8**2))
    for(const {p} of garrisonGroup(tile).spots)assert(clear(p),camp.kind)
    for(const lot of camp.lots){
      const q=basis(lot.p,lot.u)
      coverFootprints(lot,camp.kind,(x,z,w,d,shape)=>{
        shapes.add(shape)
        expected.push({corners:rect(q(x,z),lot.u,w,d),y:tile.h(lot.p)})
      })
      const tents=lot.type==='triage'||lot.type==='shelter'
      for(const x of tents?[-10,0,10]:[-4,0,4])
        for(let z=7;z<=17;z+=.5)assert(clear(q(x,z)),camp.kind+' / '+lot.type)
    }
    assert.deepEqual(tile.boxes.map(({corners,y})=>({corners,y})),expected)
    assert(tile.boxes.every(b=>b.h>.8&&b.h<2.5))
  }
  assert.deepEqual(shapes,new Set(['basket','fuel','water','bags']))
})

test('Wire, sacks and service tanks replay with the same physics and bounded detail',()=>{
  for(const camp of camps){
    const tile=sector(camp,Batch),replay=sector(camp,BatchLayout)
    assert.deepEqual(tile.boxes,replay.boxes)
    let triangles=0
    for(const band of ['base','near']){
      const {data,indices}=tile[band].bake()
      assert.equal(data.length,replay[band].n*STRIDE)
      assert.equal(indices.length,replay[band].indices.length)
      assert(data.every(Number.isFinite))
      assert(indices.every(i=>i*STRIDE<data.length))
      triangles+=indices.length/3
      const materials=new Set()
      for(let i=0;i<data.length;i+=STRIDE){
        const x=Math.abs(data[i]),z=Math.abs(data[i+2])
        assert(x>9&&z>9&&x<41&&z<41,camp.kind)
        materials.add(data[i+8])
      }
      assert.equal(materials.has(T.screen),band==='near')
      if(band==='base')assert(materials.has(T.gravel))
    }
    assert(triangles>0&&triangles<2000,camp.kind)
  }
})
