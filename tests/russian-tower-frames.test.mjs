import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {site} from '../Elsewhere/src/network.js'
import {districtFor} from '../Elsewhere/src/districts.js'
import {architecture,massing} from '../src/regions.js'
import {cityRoof,distantRoof,raisedRoof} from '../src/city-roofs.js'
import {exchangeCrown} from '../src/russian-crowns.js'
import {Batch,BatchLayout,STRIDE,T,cross3,minus} from '../src/mesh.js'
import {add,centerBox,centroid,inShape} from '../src/geo.js'

const forms=['twist','vault','spire','observatory']
const finish={ink:0x2f3445,c:0x647a99,trim:0xe7e5dd}
const p=[-16573089.72,-24580942.33],u=[.6,.8]
const high={span:36,depth:18,u}
const key=(...x)=>x.map(Math.fround).join()
const frame=(variant,levels,plan=high,seed=0)=>{
  const tier=((levels>=30?0:2)+4-variant)%4
  return exchangeCrown({...finish,variant,seed,pattern:{tier}},p,plan,levels)
}
function reservation({sides,bands,aspect,width}){
  const r=Math.cos(Math.PI/sides)*Math.max(...bands.map(b=>b[1]+Math.abs(b[5]||0)))
  return [r*aspect,r*width]
}

test('matching offices share the same exclusion on the roof and alternate the taller frame',()=>{
  for(let tier=0;tier<4;tier++)for(let variant=0;variant<4;variant++){
    const a={...finish,variant,seed:2048}
    const primary=exchangeCrown(a,p,high,34)
    const group=[22,27,34].map(n=>exchangeCrown({...a,pattern:{tier}},p,high,n))
    assert.equal(group[0].form,undefined)
    assert.deepEqual(group.map(f=>f.form).filter(Boolean),[forms[variant]])
    for(const roof of group)assert.deepEqual(reservation(roof),reservation(primary))
  }
})

test('both hands of each crown stay below the beacon limit and match rebased street vertices',()=>{
  const base=124.47,origin=add(p,u,-84)
  for(const variant of [0,1,2,3])for(const seed of [0,2048])for(const levels of [24,34,40,56]){
    const plan=seed?{u,span:14,depth:41}:high,roof=frame(variant,levels,plan,seed)
    const tile={base:new Batch(origin),near:new Batch(origin)},layout={base:new BatchLayout(),near:new BatchLayout()}
    raisedRoof(tile,roof,base)
    raisedRoof(layout,roof,base)
    const points=new Set()
    for(const part of ['base','near']){
      const {data,indices}=tile[part].bake()
      assert.equal(data.length,layout[part].n*STRIDE)
      assert.equal(indices.length,layout[part].indices.length)
      assert(data.every(Number.isFinite))
      if(part==='base')for(let i=0;i<data.length;i+=STRIDE)points.add(key(data[i],data[i+1],data[i+2]))
    }
    const vertices=[],indices=[]
    distantRoof(roof,base,origin,(...v)=>vertices.push(v)-1,indices)
    assert(vertices.length<300&&indices.length<960)
    assert(indices.every(i=>i>=0&&i<vertices.length)&&vertices.some(v=>v[4]===79))
    for(const [x,y,z,,kind] of vertices){
      const dx=x+origin[0]-p[0],dz=z+origin[1]-p[1]
      assert(Math.abs(dx*u[0]+dz*u[1])<plan.span/2)
      assert(Math.abs(dz*u[0]-dx*u[1])<plan.depth/2)
      assert(y>=base&&y<base+60)
      if(kind===78)assert(points.has(key(x,y,z)))
    }
  }
})

test('curved end walls, twisted glazing and corner pinnacles close every seam above the deck',()=>{
  for(const variant of [0,1,2])for(const plan of [high,{u,span:15,depth:31}]){
    const cap=frame(variant,34,plan),edges=new Set()
    const base=variant===2?.25*cap.h:cap.bands.at(-1)[0]
    const point=p=>p.map(v=>v.toFixed(5)).join()
    function triangle(a,b,c){
      assert(Math.hypot(...cross3(minus(b,a),minus(c,a)))>.0001)
      for(const [l,r] of [[a,b],[b,c],[c,a]]){
        if(Math.max(l[1],r[1])<base+.00001)continue
        const edge=point(l)+'→'+point(r)
        if(edges.delete(point(r)+'→'+point(l)))continue
        assert(!edges.has(edge))
        edges.add(edge)
      }
    }
    cap.frame(cap,0,(a,b,c,d)=>{
      triangle(a,b,c)
      if(d)triangle(a,c,d)
    },false)
    assert.equal(edges.size,0)
  }
})

test('both orientations of the vault keep the glazing rails level across the arch',()=>{
  for(const plan of [high,{u,span:14,depth:41}]){
    const cap=frame(1,31,plan)
    let glazing=0
    cap.frame(cap,74,(a,b,c,d,colour,mat)=>{
      if(mat!==T.curtain)return
      assert.equal(a[1],b[1])
      if(d)assert.equal(c[1],d[1])
      glazing++
    },true)
    assert(glazing>10)
  }
})

test('Малинка has eight distinct crown profiles and no repeat within one office group',()=>{
  const w=new World('Salt-1XQQGTC'),city=site(w,0,74,-25),groups=new Set(),profiles=new Set()
  for(const f of w.query(centerBox(city.p,400),19)){
    if(!f.id.startsWith(city.id+'/')||districtFor(f.tags)?.form!=='tower')continue
    const a=architecture(w,f),centre=centroid(f.p),{levels,height}=massing(f)
    const {accent}=cityRoof(f,centre,a,levels)
    const profile=accent.form??a.variant,group=a.block+'/'+profile
    assert(!groups.has(group),f.id)
    groups.add(group)
    profiles.add(profile)
    const points=[]
    distantRoof(accent,height,centre,(...v)=>points.push(v)-1,[])
    assert(points.every(([x,,z])=>inShape([centre[0]+x,centre[1]+z],f)))
  }
  assert.equal(profiles.size,8)
})
