import assert from 'node:assert/strict'
import test from 'node:test'
import {Box3,Triangle,Vector3} from 'three'
import {World} from '../Elsewhere/src/world.js'
import {add,centerBox,dir,dist,dot,lerp,normal,rect,sub,tileAt} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {pitchLayout,courtLines} from '../src/pitch-layout.js'
import {siteFeature} from '../src/sites.js'
import {streetFeatures} from '../src/street-lots.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'

const origin=[6903735.66,5680445.14],along=dir(.7396),across=normal(along),sides=[-1,1]
const slope=p=>139.52+.057*dot(sub(p,origin),along)-.075*dot(sub(p,origin),across)
function pitch(sport,length,width,turn=0){
  const ps=rect(origin,along,length,width)
  const p=ps.slice(turn).concat(ps.slice(0,turn))
  return {id:'pitch/'+sport,kind:'area',tags:{leisure:'pitch',sport},p}
}
function build(f,owns=()=>true,lang='en'){
  const draw=Type=>{
    const tile={base:new Type(origin),near:new Type(origin),h:slope,owns,seed:73,district:{lang},solids:[],fixtures:[]}
    siteFeature(tile,f)
    assert.deepEqual(tile.solids,[])
    assert.deepEqual(tile.fixtures,[])
    return tile
  }
  const tile=draw(Batch),layout=draw(BatchLayout),points=[]
  for(const k of ['base','near']){
    const {data,indices}=tile[k].bake()
    assert(data.every(Number.isFinite))
    assert.equal(data.length,layout[k].n*STRIDE)
    assert.equal(indices.length,layout[k].indices.length)
    for(let j=0;j<data.length;j+=STRIDE){
      const p=[data[j],data[j+2]]
      points.push({x:dot(p,along),z:dot(p,across),h:data[j+1],texture:data[j+8],colour:data[j+9]})
    }
  }
  return points
}

test('sideways, reversed and rotated pitches paint across the short axis about their real centre',t=>{
  const old=globalThis.Path2D
  globalThis.Path2D=class{
    rects=[];lines=[];arcs=[]
    rect(...a){this.rects.push(a)}
    moveTo(...p){this.last=p}
    lineTo(...p){this.lines.push([...this.last,...p])}
    arc(...a){this.arcs.push(a)}
  }
  t.after(()=>{if(old)globalThis.Path2D=old;else delete globalThis.Path2D})
  for(const spec of [['soccer',80,50],['soccer',54.9,36.6],['basketball',28,15],['tennis',23.77,10.97],['tennis',28,14]]){
    for(let turn=0;turn<4;turn++){
      const f=pitch(...spec,turn)
      if(turn===2)f.p.reverse()
      const {x,z,u,q,rim}=pitchLayout(f)
      assert(x>z&&Math.abs(dot(u,along))>.99999)
      assert(dist(q(0,0),origin)<.00001)
      for(const o of [origin,add(origin,along,126.3)]){
        let path,angle,offset,depth=0
        const ctx={save(){depth++},restore(){depth--},translate(...p){offset=p},rotate(r){angle=r}}
        courtLines(ctx,f,o,11,(_,p)=>{path=p})
        assert.equal(depth,0)
        assert(dist(offset,sub(origin,o))<.00001)
        assert(dot(dir(angle),u)>.99999)
        assert.deepEqual(path.rects[0],[-x,-z,x*2,z*2])
        if(spec[0]==='tennis'){
          assert.equal(path.arcs.length,0)
          assert(path.lines.some(([a,b,c,d])=>a===-6.4&&b===0&&c===6.4&&d===0))
        }else{
          assert.deepEqual(path.lines[0],[0,-z,0,z])
          for(const sign of sides){
            assert(path.rects.some(([a,b,w,h])=>a===sign*x&&w*sign<0&&b===-h/2))
            if(rim)assert(path.arcs.some(([a,b,r])=>a===sign*rim&&b===0&&r===6.75))
          }
        }
      }
    }
  }
  assert(!pitchLayout({...pitch('soccer',80,50),holes:[rect(origin,along,2,2)]}))
})

test('soccer goals span the end lines and put both posts into a sloping field',()=>{
  for(const spec of [[80,50],[94,55],[54.9,36.6]])for(let turn=0;turn<2;turn++){
    const f=pitch('soccer',...spec,turn),{x,scale}=pitchLayout(f)
    const all=build(f)
    assert(all.length>0&&all.every(p=>Math.abs(Math.abs(p.x)-x)<.063))
    for(const sign of sides){
      const end=all.filter(p=>sign*p.x>0),posts=3.66*scale
      const feet=sides.map(s=>slope(add(add(origin,along,sign*x),across,s*posts)))
      assert(Math.abs(Math.max(...end.map(p=>p.h))-Math.max(...feet)-2.44*scale-.061)<.0001)
      for(const [i,s] of sides.entries())assert(end.some(p=>Math.abs(p.z-s*posts)<.064&&p.h<feet[i]-.084))
    }
    const owners=new Set(sides.map(s=>tileAt(add(origin,along,x*s))))
    const parts=Array.from(owners,k=>build(f,p=>tileAt(p)===k)).flat()
    assert.equal(parts.length,all.length)
  }
})

test('basket rings face into the lane, and sit at 3.05 metres above their own end of the apron',()=>{
  for(const lang of ['zh','ru','ar','en'])for(const turn of [0,1]){
    const f=pitch('basketball',28,15,turn),{rim}=pitchLayout(f)
    const all=build(f,()=>true,lang)
    assert(all.every(p=>Math.abs(p.x)>12&&Math.abs(p.x)<=14&&Math.abs(p.z)<1))
    for(const s of sides){
      const y=slope(add(origin,along,s*rim))+3.05
      const ring=all.filter(p=>p.colour===0xd34120&&s*p.x<rim&&s*p.x>0)
      assert(ring.length>48)
      assert(ring.every(p=>Math.abs(p.h-y)<.018&&Math.abs(Math.hypot(p.x-s*rim,p.z)-.231)<.018))
      assert(all.some(p=>p.texture===T.cloth&&p.h<y-.387&&Math.abs(p.x-s*rim)<.135))
    }
  }
})

test('tennis has one crosswise net with a low centre and separately grounded posts',()=>{
  for(const turn of [0,1]){
    const f=pitch('tennis',23.77,10.97,turn),{net}=pitchLayout(f)
    const all=build(f),mesh=all.filter(p=>p.texture===T.fence)
    assert(all.every(p=>Math.abs(p.x)<.05))
    assert.equal(mesh.length,8*Math.ceil(net/.91))
    assert(mesh.some(p=>Math.abs(p.z)<.0001&&Math.abs(p.h-slope(origin)-.914)<.0001))
    for(const s of sides){
      const y=slope(add(origin,across,s*net))
      assert(mesh.some(p=>Math.abs(p.z-s*net)<.0001&&Math.abs(p.h-y-1.07)<.0001))
      assert(all.some(p=>Math.abs(p.z-s*net)<.05&&p.h<y-.086))
    }
  }
})

test('a real football pitch streams both ends while the mapped footpath stays open',()=>{
  const world=new World('Stone Jetty 382',{cacheScale:.08}),land=new Land(world),space=new Space()
  const key='p0/129/106/b1smrl1d~bbbbba',fs=streetFeatures(world,centerBox(origin,96),19)
  const f=fs.find(f=>f.id===key+'/main'),walk=fs.find(f=>f.id===key+'/walk0')
  const {p,q,x}=pitchLayout(f)
  const ends=sides.map(s=>q(s*x,0))
  assert.notEqual(tileAt(ends[0]),tileAt(ends[1]))
  for(const j of [44378,44379]){
    const d=land.generate(53935,j,0,'explore')
    space.add(d)
    const {data}=d.base,goal=ends.find(p=>tileAt(p)===d.key)
    let found=false
    for(let k=0;k<data.length;k+=STRIDE){
      if(data[k+8]!==T.metal||data[k+9]!==0xe9e8dc)continue
      const v=[data[k]+d.origin[0],data[k+2]+d.origin[1]]
      if(dist(v,goal)<3.75){found=true;break}
    }
    assert(found)
  }
  const a=walk.p.at(-1),b=lerp(a,p,.3)
  let h=space.ground(a,world.groundAt(...a))
  const n=Math.ceil(dist(a,b)/.113)
  for(let j=0;j<=n;j++){
    const point=lerp(a,b,j/n)
    assert(space.get(point))
    h=space.ground(point,h)
    assert(!space.solid(point,h,.34,1.74))
  }
})

test('grass end lines leave the existing tree at Lingang clear of the crossbar',()=>{
  const world=new World('Morning Hills 819',{cacheScale:.08}),land=new Land(world)
  const d=land.generate(47638,38504,0,'explore'),c=[6097651,4928619]
  const f=streetFeatures(world,centerBox(c,108),19).find(f=>f.id==='p0/114/92/b145svkj~aba/main')
  const {p,q,x,u,v}=pitchLayout(f)
  const tree=d.solids.find(a=>a.tree&&dist(a.a,q(x,0))<1.4)
  assert(tree)
  const {data,indices}=d.base,bar=[]
  const point=i=>{
    const k=i*STRIDE,a=[data[k]+d.origin[0]-p[0],data[k+2]+d.origin[1]-p[1]]
    return new Vector3(dot(a,u),data[k+1],dot(a,v))
  }
  for(let k=0;k<data.length;k+=STRIDE){
    if(data[k+8]!==T.metal||data[k+9]!==0xe9e8dc)continue
    const a=point(k/STRIDE)
    if(Math.abs(a.x-x)<.07&&Math.abs(a.z)<3.74)bar.push(a)
  }
  const box=new Box3().setFromPoints(bar)
  assert(Math.abs(box.getCenter(new Vector3()).x-x)<.002)
  box.min.y=box.max.y-.124
  box.expandByScalar(.025)
  let trunk=0
  for(let i=0;i<indices.length;i+=3){
    const k=indices[i]
    if(k<tree.tree.base||k>=tree.tree.base+tree.tree.n||data[k*STRIDE+8]!==T.bark)continue
    const face=new Triangle(point(k),point(indices[i+1]),point(indices[i+2]))
    assert(!box.intersectsTriangle(face))
    trunk++
  }
  assert(trunk>0)
})
