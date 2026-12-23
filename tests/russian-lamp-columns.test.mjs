import assert from 'node:assert/strict'
import test from 'node:test'
import {add,dir,dot,polygon,rect} from '../src/geo.js'
import {socket} from '../src/lamp-impact.js'
import {Batch,BatchLayout,cross3,minus,STRIDE,T} from '../src/mesh.js'
import {russianColumn} from '../src/russian-lamp-columns.js'
import {russianMast} from '../src/russian-masts.js'
import {russianLamp,streetQuarter} from '../src/russian-streets.js'

const p=[18579022.06947722,8961292.001421327],y=82.143,u=dir(.893)
const types=['estate','perimeter','timber','exchange','foundry']
const pins=[-.72,-.4,.4,.72]
function verge(kind,Type=Batch){
  const blocks=kind?[polygon(kind,rect(add(p,u,10),u,8,12),{'elsewhere:district':'ru/'+kind+'/block'})]:[]
  return {base:new Type(p),near:new Type(p),blocks,h:()=>y}
}

function faces({data,indices}){
  const vertex=i=>data.slice(i*STRIDE,i*STRIDE+3)
  for(let i=0;i<indices.length;i+=3){
    const a=vertex(indices[i]),b=vertex(indices[i+1]),c=vertex(indices[i+2])
    const [x,y,z]=cross3(minus(b,a),minus(c,a))
    for(let j=i;j<i+3;j++){
      const k=indices[j]*STRIDE+3
      assert.ok(x*data[k]+y*data[k+1]+z*data[k+2]>0,'nondegenerate face with outward winding')
    }
  }
}

test('cast, timber, steel and precast columns meet the existing lamp head and break socket',()=>{
  const forms=new Set()
  for(const kind of types)for(const height of [5.4,6.35]){
    const tile=verge(kind),layout=verge(kind,BatchLayout)
    for(const t of [tile,layout])russianColumn(t,p,u,y,height,{lang:'ru',large:false})
    const materials=new Set(),profile=new Set()
    let low=Infinity,high=-Infinity
    assert.ok(tile.base.n<=96&&tile.near.n<=60)
    assert.ok(tile.base.indices.length+tile.near.indices.length<=3*120)
    for(const key of ['base','near']){
      const mesh=tile[key].bake(),{data,indices}=mesh
      assert.equal(layout[key].n,tile[key].n)
      assert.equal(layout[key].indices.length,indices.length)
      assert.ok(data.every(Number.isFinite)&&indices.every(i=>i<tile[key].n))
      faces(mesh)
      for(let k=0;k<data.length;k+=STRIDE){
        const z=data[k+1]-y,r=Math.hypot(data[k],data[k+2]),t=data[k+8]
        assert.ok(r<=.12&&z>=socket-.00001&&z<=height+.00001)
        assert.ok([T.metal,T.enamel,T.wood,T.concrete,T.slab,T.brass,T.rust].includes(t))
        materials.add(t)
        if(key==='base'){
          low=Math.min(low,z);high=Math.max(high,z)
          assert.ok(data[k]*data[k+3]+data[k+2]*data[k+5]>=-1e-6)
          profile.add([Math.round(1000*z),Math.round(1000*r)].join('/'))
        }
      }
    }
    assert.ok(Math.abs(low-socket)<.00001&&Math.abs(high-height)<.00001)
    if(height===5.4)forms.add([...profile].join(','))
    assert.equal(materials.has(T.wood),kind==='timber')
    assert.equal(materials.has(T.brass),kind==='perimeter')
    assert.equal(materials.has(T.concrete),!['perimeter','exchange'].includes(kind))
  }
  assert.equal(forms.size,types.length)
})

test('a road owner can supply an empty verge without changing the nearest mapped frontage',()=>{
  for(const large of [true,false]){
    const city={lang:'ru',large},kind=large?'estate':'timber'
    const empty=verge(),addressed=verge(kind)
    addressed.district=city
    assert.equal(streetQuarter(empty,p,city),kind)
    assert.equal(streetQuarter(verge('perimeter'),p,city),'perimeter')
    for(const [tile,district] of [[empty,city],[addressed,undefined]]){
      russianColumn(tile,p,u,y,5.86,district)
      const tip=russianLamp(tile,p,u,y+5.86,0x373e3b,true,district)
      assert.deepEqual(tip,add(p,u,1.21))
      russianMast(tile,p,u,y,pins,district)
    }
    assert.equal(empty.district,undefined)
    for(const key of ['base','near'])assert.deepEqual(empty[key].bake(),addressed[key].bake())
  }
})

test('concrete utility masts present the exterior of each tapered face and an upward cap',()=>{
  for(const kind of ['estate','foundry']){
    const tile=verge(kind)
    russianMast(tile,p,u,y,pins,{large:true})
    const {data}=tile.base.bake()
    let sides=0,cap=0
    for(let k=0;k<data.length;k+=STRIDE){
      if(![T.slab,T.enamel,T.concrete].includes(data[k+8]))continue
      if(Math.abs(data[k+4])>.99){
        assert.ok(data[k+4]>.99)
        cap++
      }else{
        assert.ok(dot([data[k],data[k+2]],[data[k+3],data[k+5]])>0)
        sides++
      }
    }
    assert.ok(sides>=16&&cap===4)
  }
})
