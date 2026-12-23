import assert from 'node:assert/strict'
import test from 'node:test'
import {dir,dot,normal,rect,sub} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {pitchLayout} from '../src/pitch-layout.js'
import {pitchEquipment} from '../src/pitch-equipment.js'
import {chineseSports} from '../src/chinese-sports.js'

const p=[6097093.241,4927875.054],u=dir(.6938),v=normal(u)
const sets=[
  ['p0/129/106/b1vin2ci~aab/main',1095747835],
  ['p0/-134/-32/b1caeik5~babbbab/main',729839135],
  ['p1/388/314/b19ua9ic~aaa/main',3533987777]
]
const height=(a,b)=>81.983+a*.056+b*.094
function survey(sport,length,width,zone,lang='zh'){
  const [id,key]=zone,district={lang,key}
  const f={id,tags:{leisure:'pitch',sport},p:rect(p,u,length,width)}
  const layout=pitchLayout(f)
  const draw=Type=>{
    const tile={base:new Type(p),near:new Type(p),district,owns:()=>true,
      h:a=>height(dot(sub(a,p),u),dot(sub(a,p),v)),solids:[]}
    pitchEquipment(tile,f)
    assert.deepEqual(tile.solids,[])
    return tile
  }
  const full=draw(Batch),coarse=draw(BatchLayout),points=[]
  for(const k of ['base','near']){
    const {data,indices}=full[k].bake()
    assert.equal(data.length,coarse[k].n*STRIDE)
    assert.equal(indices.length,coarse[k].indices.length)
    assert(data.every(Number.isFinite))
    for(let j=0;j<data.length;j+=STRIDE){
      const a=[data[j],data[j+2]]
      points.push({x:dot(a,u),z:dot(a,v),y:data[j+1],t:data[j+8],c:data[j+9]})
    }
  }
  return {layout,style:chineseSports(f,district),points}
}

test('three local basketball supports stay behind the shooting lane and keep each basket at playing height',()=>{
  const kinds=new Set()
  for(const zone of sets){
    const {style,layout,points}=survey('basketball',28,15,zone)
    kinds.add(style.kind)
    for(const s of [-1,1]){
      const stand=points.filter(a=>a.x*s>0),foot=height(s*(layout.x-.139),0)
      assert(stand.every(a=>Math.abs(a.x)<=14&&Math.abs(a.z)<.918))
      assert(stand.filter(a=>a.y-foot<1.84).every(a=>Math.abs(a.x)>13.59&&Math.abs(a.z)<.22))
      assert(stand.some(a=>a.y<foot-.09))
      assert(stand.some(a=>a.t===T.cloth&&a.c===style.cover))
      assert(stand.some(a=>a.t===T.enamel&&a.c===style.paint&&a.y-foot>2.8))
      const rim=height(s*layout.rim,0)+3.05
      assert(stand.some(a=>Math.abs(a.x-s*layout.rim)<.02&&a.z>.21&&Math.abs(a.y-rim)<.018))
    }
  }
  assert.equal(kinds.size,3)
})

test('sleeves stay on existing tennis and football posts, with the net and painted goal mouth unchanged',()=>{
  for(const spec of [['tennis',23.77,10.97],['soccer',100,60]]){
    const {layout,points}=survey(...spec,sets[0])
    const stock=survey(...spec,sets[0],'en').points
    assert.deepEqual(points.filter(a=>a.t!==T.enamel&&a.c!==0x66777b),stock)
    const sleeves=points.filter(a=>a.t===T.enamel)
    assert(sleeves.length)
    for(const {x,z} of sleeves){
      const a=layout.net?0:layout.x,b=layout.net||layout.scale*3.66
      assert(Math.hypot(Math.abs(x)-a,Math.abs(z)-b)<.08)
    }
  }
})
