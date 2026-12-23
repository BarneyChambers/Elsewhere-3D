import test from 'node:test'
import assert from 'node:assert/strict'
import {assertNearReplay} from './mesh-replay.mjs'
import {Box3,Ray,Triangle,Vector3} from 'three'
import {World} from '../Elsewhere/src/world.js'
import {at,basis,centerBox,dir,dot,normal,sub} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {Space} from '../src/space.js'
import {Land} from '../src/tiles.js'
import {buildEntrance} from '../src/underworld-entrance.js'

const eras=['brick','tile','palace','deco','cavern','concrete','steel','glass']
const y=826.39,origin=[21.246,-31.82]
function entrance(style,u,lang='ar',Mesh=Batch){
  const q=basis(origin,u),entry=q(0,0)
  const lines=[{ref:'L1',name:'السوق',colour:'#2880bb'},{ref:'7',name:'الساحل',colour:'#cc433b'}]
  const s={id:'stop',entry,style,year:1931,ground:y,name:'رأس السرو',lines,
    platforms:lines.map(line=>({line,next:['مدينة الأمل','برج الورد']}))}
  const tile={district:{lang},box:centerBox(entry,64),owns:()=>true,cutouts:[],lights:[],solids:[],
    labels:[],base:new Mesh(),near:new Mesh(),glass:new Mesh(),
    label(...args){this.labels.push(args)},solid(...args){this.solids.push(args)}}
  buildEntrance({tile,s,m:tile.base,n:tile.near,style:{colour:0x2880bb},light(...args){tile.lights.push(args)}},q,u)
  return tile
}

test('eight stations retain the surveyed guards, every lamp and subsequent window slots',()=>{
  const signatures=new Set()
  for(const style of eras){
    const u=dir(.764),old=entrance(style,u,'en'),tile=entrance(style,u),planned=entrance(style,u,'ar',BatchLayout)
    for(const key of ['solids','lights','cutouts'])assert.deepEqual(tile[key],old[key])
    assert.equal(tile.glass.n,old.glass.n,style)
    assert.deepEqual(planned.labels,tile.labels)
    for(const key of ['base','near','glass']){
      const mesh=tile[key]
      assert.equal(mesh.n,planned[key].n,style)
      assert.equal(mesh.indices.length,planned[key].indices.length,style)
    }
    const name=tile.labels.find(l=>l[8]?.metro==='name')
    assert.equal(name[5],'رأس السرو')
    assert.deepEqual(name[8].routes,[['L1','#2880bb'],['7','#cc433b']])
    for(const text of ['مترو','خريطة الخطوط','برج الورد','مدينة الأمل'])
      assert(tile.labels.some(l=>l[5]===text))
    const mesh=tile.base.bake()
    signatures.add(mesh.data.filter((_,i)=>i%STRIDE===1).join())
  }
  assert.equal(signatures.size,8)
})

test('the open lane and illuminated station names remain visible through rotated portals',()=>{
  const lane=new Box3(new Vector3(-.68,.12,-.674),new Vector3(5.985,2.09,.674))
  for(const style of eras)for(const u of [dir(0),dir(2.19)]){
    const tile=entrance(style,u),v=normal(u)
    const signs=tile.labels.filter(l=>['name','badge'].includes(l[8]?.metro))
    const rays=signs.map(([p,axis,b,,height,,,side])=>{
      const a=new Vector3(...at(p,b+height*.5))
      const d=new Vector3(...at(normal(axis),0)).multiplyScalar(side)
      return new Ray(a.addScaledVector(d,1.59),d.negate())
    })
    const tri=new Triangle(),point=new Vector3()
    for(const mesh of [tile.base,tile.near,tile.glass]){
      const {data,indices}=mesh.bake()
      assert(data.every(Number.isFinite)&&indices.every(i=>i<mesh.n))
      const local=[]
      for(let i=0;i<data.length;i+=STRIDE){
        const p=sub([data[i],data[i+2]],origin)
        const x=dot(p,u),z=dot(p,v),h=data[i+1]-y
        assert(x>=-1.251&&x<=8.26&&z>=-1.273&&z<=3.273&&h<4.913,style)
        local.push(new Vector3(x,h,z))
      }
      for(let i=0;i<indices.length;i+=3){
        const a=indices[i],b=indices[i+1],c=indices[i+2]
        tri.set(local[a],local[b],local[c])
        assert(!lane.intersectsTriangle(tri),style)
        tri.a.fromArray(data,a*STRIDE)
        tri.b.fromArray(data,b*STRIDE)
        tri.c.fromArray(data,c*STRIDE)
        if(tri.getArea()<1e-7)continue
        for(const ray of rays)if(ray.intersectTriangle(tri.a,tri.b,tri.c,false,point))
          assert(point.distanceTo(ray.origin)>1.59,style+' blocks a name or badge')
      }
    }
  }
})

test('historic portals fit whole ceramic tiles and rise clear of the arch shoulders',()=>{
  for(const style of ['brick','tile','deco','palace']){
    const u=dir(-1.385),v=normal(u),tile=entrance(style,u)
    let count=0
    for(const batch of [tile.base,tile.near]){
      const {data}=batch.bake()
      for(let i=0;i<data.length;i+=STRIDE){
        if(data[i+8]===T.azulejo){
          assert(Number.isInteger(data[i+6])&&Number.isInteger(data[i+7]),style)
          count++
        }
        if(style!=='brick'&&style!=='tile')continue
        const p=sub([data[i],data[i+2]],origin)
        if(dot(p,u)<.1&&data[i+1]>y+4.03)assert(Math.abs(dot(p,v)-1)<1.231,style)
      }
    }
    assert(count>=16,style)
  }
})

test('the double-line station in رأس الورد keeps its street map and stair approach',()=>{
  const land=new Land(new World('Elsewhere',{cacheScale:.078})),space=new Space()
  const data=land.generate(146449,-87306,0,'explore')
  const id='p0/351/-209/metro/transit1.0/stop26/entrance'
  const fixture=data.fixtures.find(f=>f.id===id)
  assert.equal(fixture.service,'Metro')
  const sign=data.labels.find(l=>l.style?.metro==='name'&&l.text==='رأس السرو')
  assert.equal(sign.style.routes.length,2)
  assert(data.labels.some(l=>l.text==='مترو'))
  assert(!data.omittedDirections)
  space.add(data)
  const q=basis(fixture.p,data.cutouts[0].u)
  assert(!space.solid(q(.11,0),fixture.y-1.28,.24))
  assert(space.solid(q(.11,1),fixture.y-1.28,.24))
  assertNearReplay(land,146449,-87306,data.near)
})
