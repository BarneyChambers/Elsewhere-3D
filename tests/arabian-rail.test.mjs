import test from 'node:test'
import assert from 'node:assert/strict'
import {assertNearReplay} from './mesh-replay.mjs'
import {Ray,Vector3} from 'three'
import {World} from '../Elsewhere/src/world.js'
import {add,at,basis,dir,dist,dot,normal} from '../src/geo.js'
import {Batch,BatchLayout,T,STRIDE} from '../src/mesh.js'
import {railPlatform} from '../src/rail-platform.js'
import {stationStyle} from '../src/station-styles.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'

const y=571.406
const platforms=[['halt',6],['through',10],['terminus',10,'port'],['interchange',14,'humid'],
  ['interchange',14],['interchange',24,'metro'],['interchange',6,'frozen']]

function site([layout,size,climate],u,block,Mesh=Batch,lang='ar'){
  const p=[0,0],q=basis(p,u),v=normal(u)
  const calls=['برج الورد','تل الخير'].map((direction,i)=>({direction,ref:'S'+i,line:'line'+i}))
  const f={id:'station/platform',tags:{name:'سهل السلام'},railStop:{calls,layout,size,number:'1'}}
  const paths=[]
  if(block)paths.push({boarding:true,p:[q(-10,.97),q(10,.97)],tags:{width:.25}})
  const tile={base:new Mesh(),near:new Mesh(),district:{lang,[climate]:true},paths,
    h:a=>y+.034*dot(a,u),solids:[],lights:[],labels:[],
    solid(...args){this.solids.push(args)},label(...args){this.labels.push(args)}}
  const style=stationStyle(tile,f.id,p),pieces=[]
  let shelter
  function inspect(draw){
    if(!draw)return
    return g=>{
      shelter=g
      const a=g.m.n,b=g.n.n
      draw(g)
      pieces.push(['base',a,g.m.n],['near',b,g.n.n])
    }
  }
  railPlatform(tile,f,p,u,y,{...style,rail:inspect(style.rail),board:inspect(style.board)})
  return {tile,shelter,pieces,v}
}

test('roof trims stay inside the boarding footprint and post collars use only the reserved shafts',()=>{
  const shapes=new Set()
  for(const spec of platforms)for(const block of [true,false])for(const u of [dir(.62),dir(-2.74)]){
    const {tile,shelter,pieces,v}=site(spec,u,block)
    const old=site(spec,u,block,Batch,'en'),planned=site(spec,u,block,BatchLayout)
    assert.deepEqual(tile.lights,old.tile.lights)
    assert.deepEqual(tile.solids,old.tile.solids)
    assert.deepEqual(pieces,planned.pieces)
    const {supports,span,depth,centre}=shelter
    assert(supports.length>=2)
    assert(supports.every(o=>o.z===(block?-.78:.97)))
    const meshes={}
    for(const key of ['base','near']){
      const {data,indices}=meshes[key]=tile[key].bake()
      assert.equal(indices.length,planned.tile[key].indices.length)
      assert(data.every(Number.isFinite)&&indices.every(i=>i<tile[key].n))
    }
    let collars=0,clocks=0,peak=0
    for(const [key,start,end] of pieces){
      const {data}=meshes[key]
      for(let i=start*STRIDE;i<end*STRIDE;i+=STRIDE){
        const p=[data[i],data[i+2]],z=dot(p,v),x=dot(p,u),h=data[i+1]-y
        const post=supports.some(s=>dist(p,s.foot)<.1151)
        if(h<2.17){assert(post);collars++}
        assert(post||Math.abs(x)<=span*.5+.036&&Math.abs(z-centre)<depth*.5+.026)
        assert(h<4.72)
        if(data[i+8]===T.clock)clocks++
        peak=Math.max(peak,h)
      }
    }
    assert(collars>0)
    assert.equal(clocks,span>=7.69?8:0)
    shapes.add(peak.toFixed(2))
  }
  assert(shapes.size>=6)
})

test('both faces carry the actual Arabic route and name with clear sightlines across the sign',()=>{
  for(const spec of platforms){
    const {tile}=site(spec,dir(.46),true)
    const fascia=tile.labels.filter(l=>l[8]?.rtl)
    assert.equal(fascia.length,4)
    assert.equal(fascia.filter(l=>l[9]&&l[5].includes('S0')).length,2)
    assert.equal(fascia.filter(l=>l[5].includes('سهل السلام')).length,2)
    const rays=fascia.flatMap(([p,u,b,w,h,,,s])=>[-.47,0,.47].map(k=>{
      const tip=at(add(p,u,k*w),b+h*.5),d=new Vector3(...at(normal(u),0)).multiplyScalar(s)
      return new Ray(new Vector3(...tip).addScaledVector(d,1.36),d.negate())
    }))
    const a=new Vector3(),b=new Vector3(),c=new Vector3(),hit=new Vector3()
    for(const mesh of [tile.base,tile.near]){
      const {indices,data}=mesh.bake()
      for(let i=0;i<indices.length;i+=3){
        a.fromArray(data,indices[i]*STRIDE)
        b.fromArray(data,indices[i+1]*STRIDE)
        c.fromArray(data,indices[i+2]*STRIDE)
        for(const r of rays)if(r.intersectTriangle(a,b,c,false,hit))
          assert(r.origin.distanceTo(hit)>1.36,spec[0]+' sign is obscured')
      }
    }
  }
})

test('five lines and their locker stay available on the mixed support interchange in مروج الأمان',()=>{
  const land=new Land(new World('Elsewhere',{cacheScale:.064})),space=new Space()
  const block=land.generate(154073,-77746,0,'explore')
  const id='p0/369/-186/station/platform'
  const stop=block.fixtures.find(f=>f.id===id)
  assert.equal(stop.service,'Rail')
  assert(block.containers.some(c=>c.id===id+'/cache'))
  assert(block.labels.some(l=>l.text==='مروج الأمان'&&l.style?.rtl))
  assert(block.labels.some(l=>l.text.includes('عدد الخطوط 5')&&l.style?.rtl))
  assert(!block.omittedDirections)
  space.add(block)
  assert(!space.solid(stop.p,stop.y-1.21,.27))
  assert.equal(block.solids.filter(s=>s.r===.115&&dist(s.a,stop.p)<6.6&&s.h===3.08).length,4)
  assertNearReplay(land,154073,-77746,block.near)
})
