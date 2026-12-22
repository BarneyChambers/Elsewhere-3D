import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {stairExample,stairExamples,stairPixels,sampleCount} from '../tools/stair-study.mjs'
import {stairConcepts,stairCatalog} from '../Elsewhere/src/stair-concepts.js'
import {recordDwelling} from '../Elsewhere/src/dwellings.js'
import {stairInspection,stairOutline} from '../tools/stair-selection.js'
import {stairTrace} from '../src/stair-sections.js'
import {spiral} from '../src/stair-wind.js'
import {serviceFront} from '../src/stair-storage.js'
import {stairLight} from '../src/stair-landing.js'
import {guardLevel} from '../src/stair-rails.js'
import {stairFinish} from '../src/aat-stairs.js'
import {add,area,unit,lerp,basis,dir,dist,heading,inShape,normal,polygon,segDist2,sub,dot} from '../src/geo.js'
import {stairGait} from '../src/treads.js'
import {Space} from '../src/space.js'
import {Batch,STRIDE,T} from '../src/mesh.js'
import {local,fitStairs,onStair,stairHeight,stairMesh,stairBarriers,reserved,wellOpening} from '../src/stairs.js'
import {arc,flightList,route,shaftEntry,spiralPoint} from '../src/stair-frame.js'

function building(seed,building='house',levels=2,rise=3.24){
  const p=[-703126.927,5086321.769],u=dir(seed*.1367),q=basis(p,u)
  const tags={building,'building:material':['wood','stone','concrete','bamboo','brick','plaster'][seed%6]}
  recordDwelling({lang:seed%5?'en':'ja',density:seed%3*.41,heat:seed%7*.16,wet:seed%8*.14,
    wealth:.3+seed%7*.115,year:1740+seed%30*9},seed,tags)
  const f=polygon('stairs/'+seed,[q(-9,0),q(9,0),q(9,18),q(-9,18)],tags)
  const e={p,u,out:normal(u).map(x=>-x),wall:0,w:18}
  const s=fitStairs(f,e,13.19,levels,rise,seed)
  return {s,f}
}

test('a fitted route connects the correct portals and stays clear in both directions',()=>{
  const shapes=new Set()
  for(let i=0;i<560;i++){
    const {s,f}=building(i,i%5?'house':'retail',i%7?2:4)
    assert(s?.design,f.id)
    shapes.add(s.kind)
    const opening=wellOpening(s)
    assert(opening.length>=4&&opening.every(p=>inShape(p,f)),f.id)
    for(const level of [0,1]){
      const e=shaftEntry(s,level)
      assert(inShape(e.p,f)&&reserved(s,e.p,e.u,.2,.2),f.id+' entry')
    }
    const solids=[]
    stairBarriers({solid:(a,b,y,h,_,r)=>solids.push({a,b,y,h,r})},s)
    for(const direction of [1,-1])for(const side of s.kind==='fork'?[-1,1]:[-1]){
      const path=route(s,direction,side),name=f.id+' '+s.kind+' '+direction
      let y=s.y+(direction<0?s.rise:0)
      for(let j=1;j<path.length;j++){
        const a=path[j-1],b=path[j],count=Math.ceil(dist(a,b)/.07)
        for(let k=0;k<=count;k++){
          const p=a.map((x,d)=>x+(b[d]-x)*k/count)
          const h=stairHeight(s,p,y)
          assert((h-y)*direction>-.00001&&Math.abs(h-y)<.11,name+' discontinuity '+j+' '+(h-y))
          assert(!solids.some(o=>o.y<h+1.68&&o.y+o.h>h+.02&&segDist2(p,o.a,o.b)<(.33+o.r)**2),name+' barrier '+j)
          y=h
        }
      }
      assert(Math.abs(y-s.y-(direction>0?s.rise:0))<1e-6,name+' exit')
    }
  }
  assert.deepEqual(shapes,new Set(['straight','elbow','fork','wind','well','dogleg']))
})

// Check the contact surface using baked interleaved triangles, independent
// of the mathematical floor sampler. A high overhang is never a tread.
function deck({data,indices}){
  const triangles=[]
  for(let i=0;i<indices.length;i+=3){
    const a=indices[i]*STRIDE,b=indices[i+1]*STRIDE,c=indices[i+2]*STRIDE
    if(data[a+4]<.999||data[b+1]!==data[a+1]||data[c+1]!==data[a+1])continue
    const x=data[a],z=data[a+2]
    const u=data[b]-x,v=data[b+2]-z,p=data[c]-x,q=data[c+2]-z,det=u*q-v*p
    if(Math.abs(det)>1e-8)triangles.push({x,z,u,v,p,q,det,y:data[a+1]})
  }
  return ([X,Z],height)=>triangles.some(({x,z,u,v,p,q,det,y})=>{
    if(y<height-.001||y>height+.009)return false
    const a=((X-x)*q-(Z-z)*p)/det,b=((Z-z)*u-(X-x)*v)/det
    return a>=-1e-5&&b>=-1e-5&&a+b<=1.00001
  })
}
function checkTreads(s,batch){
  const covered=deck(batch)
  function contact(p,h,j){
    const id=s.id+' '+s.kind+' '+s.design.frame+' step '+j
    const target=s.y+h
    assert(Math.abs(stairHeight(s,p,target,true)-target)<.0001,id+' feet')
    assert(covered(sub(p,s.p),target),id+' mesh')
  }
  for(const f of flightList(s))for(let i=0;i<f.steps;i++){
    for(const side of [-.25,.25])contact(onStair(f,(i+.462)*f.run/f.steps,side*f.half),f.base+f.rise*(i+1)/f.steps,i)
  }
  if(s.kind==='wind')for(let i=0;i<s.steps;i++){
    const a=arc*(1-2*(i+.476)/s.steps)
    for(const t of [.32,.68])contact(spiralPoint(s,a,s.core+(s.half-s.core)*t),s.rise*(i+1)/s.steps,i)
  }
}
test('every tread is under both feet at its exact walk height in close and street meshes',()=>{
  const seen=new Set(),frames=new Set()
  for(let i=0;i<228;i++){
    const {s}=building(i,i%5?'house':'retail')
    assert(s)
    frames.add(s.design.frame)
    for(const id of stairConcepts(s))seen.add(id)
    for(const coarse of [false,true]){
      const m=new Batch(s.p)
      m.coarse=coarse
      stairMesh(m,{stairs:s,y:s.y})
      const batch=m.bake()
      assert(batch.data.every(Number.isFinite),s.id)
      assert(batch.indices.every(k=>k*STRIDE<batch.data.length),s.id)
      checkTreads(s,batch)
      if(coarse)continue
      const textures=new Set()
      for(let k=8;k<batch.data.length;k+=STRIDE)textures.add(batch.data[k])
      if(s.design.runner)assert(textures.has(T.stairCarpet)&&textures.has(T.brass),s.id)
      if(s.design.glazed)assert(textures.has(T.riserTile),s.id)
      if(s.design.frame==='steel')assert(textures.has(T.treadPlate),s.id)
    }
  }
  assert(frames.has('cane'))
  assert(seen.has(String(stairCatalog.spiral)))
})

// Trace the clearance envelope through both landings using the actual
// interleaved mesh, including the next flight in a tall stairwell.
function overhead(s){
  const grid=new Map(),step=.204
  const key=(x,z)=>x*2048+z
  const q=basis(s.p,s.u),m=new Batch(s.p)
  const p=[q(-6,-7),q(12,-7),q(12,7),q(-6,7)]
  const floor=level=>stairMesh(m,{stairs:s,level,y:s.y+level*s.rise,p,u:s.u,finish:{tex:T.boards,color:0x92784f}})
  floor(0)
  floor(1)
  const {data,indices}=m.bake()
  const probe=(a,h)=>{
    const [x,z]=sub(a,s.p),k=key(Math.floor(x/step),Math.floor(z/step))
    if(!grid.has(k))grid.set(k,[])
    grid.get(k).push({x,z,h})
  }
  for(const side of s.kind==='fork'?[-1,1]:[-1]){
    const path=route(s,1,side)
    let h=s.y
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i],n=Math.ceil(dist(a,b)/.113)
      for(let j=1;j<=n;j++){
        const t=j/n,p=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]
        h=stairHeight(s,p,h,true)
        probe(p,h)
        for(let d=0;d<8;d++)probe(add(p,dir(d*Math.PI/4),.214),h)
      }
    }
  }
  let min=Infinity,hit
  for(let i=0;i<indices.length;i+=3){
    const a=indices[i]*STRIDE,b=indices[i+1]*STRIDE,c=indices[i+2]*STRIDE
    const x=data[a],z=data[a+2],y=data[a+1]
    const u=data[b]-x,v=data[b+2]-z,p=data[c]-x,q=data[c+2]-z,det=u*q-v*p
    if(Math.abs(det)<1e-9)continue
    const x1=Math.floor((x+Math.max(0,u,p))/step),z1=Math.floor((z+Math.max(0,v,q))/step)
    for(let X=Math.floor((x+Math.min(0,u,p))/step);X<=x1;X++){
      for(let Z=Math.floor((z+Math.min(0,v,q))/step);Z<=z1;Z++){
        const bucket=grid.get(key(X,Z))
        if(!bucket)continue
        for(const point of bucket){
          const dx=point.x-x,dz=point.z-z
          const l=(dx*q-dz*p)/det,r=(dz*u-dx*v)/det
          if(l<0||r<0||l+r>1)continue
          const height=y+l*(data[b+1]-y)+r*(data[c+1]-y)-point.h
          if(height<.448||height>=min)continue
          min=height
          hit={at:[point.x*s.u[0]+point.z*s.u[1],point.x*s.v[0]+point.z*s.v[1],point.h-s.y],material:data[a+8]}
        }
      }
    }
  }
  return {min,hit}
}
test('the walking line has overhead clearance beneath real slabs, rails and upper flights',()=>{
  const shapes=new Set(),frames=new Set()
  for(let i=0;i<192;i++){
    const {s}=building(i,i%5?'house':'retail',i%4===1?4:2,[2.98,3.24,3.51,3.83,4.18][i%5])
    assert(s)
    const {min,hit}=overhead(s)
    assert(min>2.01,s.id+' '+s.kind+' '+s.design.frame+' '+min+' m '+JSON.stringify(hit))
    frames.add(s.design.frame)
    shapes.add(s.kind)
  }
  assert.equal(shapes.size,6)
  assert(frames.size>=6)
})

// Measure the luminous surface in the mesh, not the mathematical mount.
// Sample a head on the uphill side too. The next tread on a spiral can
// be substantially higher than the one directly below the pendant.
test('landing lights clear the head on the adjacent treads and illuminate their own lenses',()=>{
  const seen=new Set(),failures={}
  for(let i=0;i<188;i++){
    const {s}=building(i,i%5?'house':'retail',2,[2.98,3.24,3.52,3.87][i%4])
    if(seen.has(s.kind+'/'+s.rise))continue
    seen.add(s.kind+'/'+s.rise)
    const m=new Batch(s.p),lamp=stairLight(s,0)
    stairMesh(m,{stairs:s,y:s.y})
    const {data}=m.bake()
    let clearance=Infinity
    const low=[Infinity,Infinity,Infinity],high=low.map(x=>-x)
    for(let k=0;k<data.length;k+=STRIDE){
      if(data[k+8]!==T.light)continue
      const p=add(s.p,[data[k],data[k+2]]),y=data[k+1]
      if(dist(p,lamp.p)>.34||Math.abs(y-lamp.y)>.38)continue
      for(let j=0;j<3;j++){
        low[j]=Math.min(low[j],data[k+j])
        high[j]=Math.max(high[j],data[k+j])
      }
      for(let j=0;j<=16;j++){
        const sample=j?add(p,dir(j*Math.PI/8),.22):p
        if(dot(sub(sample,s.p),s.u)>s.length-.02)continue
        clearance=Math.min(clearance,y-stairHeight(s,sample,s.y+s.rise*.5,true))
      }
    }
    const [x,z]=sub(lamp.p,s.p)
    assert(low.every((v,j)=>Math.abs((v+high[j])/2-[x,lamp.y,z][j])<.085),s.kind+' missing lens')
    if(clearance<2.1)failures[s.kind]=Math.min(failures[s.kind]??Infinity,clearance)
  }
  assert.equal(new Set([...seen].map(k=>k.split('/')[0])).size,6)
  assert.deepEqual(failures,{})
})

test('each Getty stair selector replays a fitted, rendered example from a building',()=>{
  const refs=stairExamples()
  assert.deepEqual(new Set(Object.keys(refs)),new Set(Object.keys(stairCatalog)))
  for(const [key,id] of Object.entries(stairCatalog)){
    const ref=refs[key],{s,batch}=stairExample(ref.seed)
    assert.equal(ref.id,String(id),key)
    assert(stairConcepts(s).includes(ref.id),key)
    assert.equal(s.kind,ref.shape,key)
    assert.equal(s.design.frame,ref.frame,key)
    assert.equal(s.design.rail,ref.rail,key)
    checkTreads(s,batch)
  }
})

test('2,048 staircase renders match their pixel baselines across all six routes',t=>{
  const gold=JSON.parse(readFileSync(new URL('./stair-pixels.json',import.meta.url)))
  const counts={},changes=[],images=new Set(),frames=new Set()
  assert.equal(gold.length,sampleCount)
  let max=0
  for(let i=0;i<sampleCount;i++){
    const {s,batch,digest}=stairPixels(i)
    frames.add(s.design.frame)
    counts[s.kind]=(counts[s.kind]||0)+1
    images.add(digest)
    if(i%113===0)assert.equal(stairPixels(i).digest,digest)
    if(gold[i]!==digest)changes.push(i)
    max=Math.max(max,batch.indices.length/3)
  }
  assert.equal(changes.length,0,'changed stairs '+changes.slice(0,20).join(', '))
  assert.deepEqual(Object.keys(counts).sort(),['dogleg','elbow','fork','straight','well','wind'])
  assert.deepEqual([...frames].sort(),['cane','folded','masonry','precast','steel','stone','timber'])
  assert(images.size>sampleCount*.99)
  t.diagnostic(JSON.stringify({counts,max,unique:images.size}))
})

test('a domestic return resolves wall junctions and has a complete handrail at the pitch line',()=>{
  let abutted=0
  for(let seed=0;seed<160;seed++){
    const {s,f}=building(seed,'house',3)
    if(s.design.frame!=='timber'||s.kind==='wind'||s.design.open)continue
    assert(!s.design.chest)
    assert(s.abut)
    assert.equal(s.steps,Math.round(s.steps))
    const flight=flightList(s)[0]
    const batch=new Batch(s.p)
    stairMesh(batch,{stairs:s,y:s.y})
    const {data}=batch.bake()
    const top=[],r=flight.rise/s.steps,a=flight.run/s.steps
    const post=s.design.section.post
    for(let i=0;i<data.length;i+=STRIDE){
      const x=data[i]*s.u[0]+data[i+2]*s.u[1],z=data[i]*s.v[0]+data[i+2]*s.v[1]
      if(data[i+8]===T.banister&&Math.abs(z-(s.gap||0))<=post&&x>-.113&&x<=flight.run)
        top.push([x,data[i+1]-s.y-r-x*r/a])
    }
    assert(top.some(([x,h])=>x<a&&h>=.876&&h<=1.005),s.id+' rail start')
    assert(top.some(([x,h])=>x>s.run-1.35*a&&h>=.876&&h<=1.005),s.id+' rail end')
    for(const [name,depth] of Object.entries(s.abut)){
      if(!depth)continue
      abutted++
      const z=name==='left'?-s.half-depth:s.half+depth
      const q=name==='rear'?onStair(s,s.length+depth,0):onStair(s,s.length*.5,z)
      assert(f.p.some((p,i)=>segDist2(q,p,f.p[(i+1)%f.p.length])<.00001))
    }
  }
  assert(abutted>5)
})

test('the projecting starter wraps the post and only the flight with a wall receives a wall string',()=>{
  let rounded=0,walled=0
  for(let i=0;i<250;i++){
    const {s}=building(i)
    const ids=stairConcepts(s)
    if(s.roundStart){
      assert.equal(s.design.frame,'timber')
      assert(!s.design.open&&!s.design.chest&&!s.wallLow)
      assert(ids.includes(String(stairCatalog.bullnose)))
      const mesh=new Batch(s.p),f=flightList(s)[0]
      stairMesh(mesh,{stairs:s,y:s.y})
      const {data}=mesh.bake()
      const dx=sub(f.p,s.p),widths=new Set()
      for(let k=0;k<data.length;k+=STRIDE){
        if(Math.abs(data[k+1]-s.y-f.rise/f.steps)>.001||data[k+4]<.999)continue
        const p=[data[k]-dx[0],data[k+2]-dx[1]],x=dot(p,f.u),z=dot(p,f.v)
        if(x<=f.run/f.steps+.012&&z>f.half+.041)widths.add(z.toFixed(3))
      }
      assert(widths.size>=4,s.id+' exposed curved starter')
      rounded++
    }
    if(s.kind!=='wind'&&s.design.frame==='timber'){
      assert.equal(ids.includes(String(stairCatalog.wallString)),!!(s.wallLow||s.wallHigh))
      if(s.wallHigh)walled++
    }
  }
  assert(rounded>6&&walled>12)
})

function collisionWorld(s,f){
  const space=new Space(),tile={key:s.id,cells:new Set(),solids:[],
    solid(a,b,y,h,id,r){this.solids.push({a,b,y,h,id,r})}}
  stairBarriers(tile,s)
  space.index(tile,tile.solids)
  space.room=p=>inShape(p,f)?{...f,stairs:s}:undefined
  return space
}
test('there is usable ground below a high flight but no passage through the treads',()=>{
  const shapes=new Set()
  for(let seed=0;seed<180;seed++){
    const {s,f}=building(seed,seed%5?'house':'retail')
    if(!s.bay)continue
    shapes.add(s.kind)
    const space=collisionWorld(s,f)
    for(const flight of flightList(s).filter(j=>j.base+j.rise===s.rise)){
      const inside=onStair(flight,flight.run-s.bay*.48,0)
      const outside=onStair(flight,flight.run+.583,0)
      const wall=onStair(flight,flight.run-s.bay,0)
      const ground=s.y,top=s.y+s.rise
      assert.equal(stairHeight(s,inside,ground),ground)
      assert(stairHeight(s,inside,top)-ground>2.3)
      for(let i=0;i<=10;i++){
        const p=add(outside,sub(inside,outside),i/10)
        assert.equal(stairHeight(s,p,ground),ground)
        assert(!space.solid(p,ground,.324),s.id+' blocked bay')
      }
      assert.equal(space.cast(outside,ground+1.67,inside,ground+1.67,.108),1)
      assert(space.solid(wall,ground,.317))
      assert(space.cast(inside,ground+1.11,inside,top+1.12,.024)<.71,s.id+' floor above')
      assert(!space.solid(inside,stairHeight(s,inside,top),.33))
    }
  }
  for(const k of ['straight','fork','elbow'])assert(shapes.has(k),k)
})

test('a continuous rail stops people and low shots while the space above is optically clear',()=>{
  let passages=0
  for(let i=0;i<80;i++){
    const {s,f}=building(i)
    if(s.kind!=='straight'||!s.design.open)continue
    const space=collisionWorld(s,f),x=s.run*.266
    const point=z=>onStair(s,x,z)
    const a=point(-s.half-.66),b=point(0)
    const y=stairHeight(s,b,s.y)
    assert.equal(space.cast(a,y+1.49,b,y+1.49,.064),1,s.id+' blocked aim')
    assert(space.cast(a,y+.92,b,y+.92,.29)<1)
    assert(space.cast(a,y+.1,b,y+.1,.031)<1)
    assert(space.solid(point(-s.half),y,.322))
    passages++
  }
  assert(passages>=4)
})

test('a spiral rotates foot travel along the world tangent at every orientation',()=>{
  let checked=0
  for(let i=0;i<1400&&checked<19;i++){
    const {s}=building(i)
    if(s.kind!=='wind')continue
    for(let j=1;j<s.steps-1;j++){
      const a=arc*(1-2*(j+.5)/s.steps)
      const place=t=>spiralPoint(s,t,s.walkRadius||s.half*.62)
      const up=sub(place(a-.002),place(a+.002)),yaw=heading(up)
      const y=s.y+s.rise*(j+.5)/s.steps
      for(const sign of [-1,1]){
        const g={room:{stairs:s},p:place(a),y,yaw:yaw+(sign<0?Math.PI:0),speed:1.4}
        const step=stairGait(g)
        assert(step)
        assert.equal(step.travel,sign,s.id+' '+j)
        assert(Math.cos(step.angle-g.yaw)>.9999,s.id+' boot alignment')
      }
    }
    if(s.design.frame==='stone'){
      assert(s.core>=.168&&s.core<=.204&&s.half<1.68,s.id+' stacked stone')
      assert(s.walkRadius-s.core>.523&&s.run/s.steps>=.218)
    }else{
      assert(s.core*2>=.101&&s.core*2<.19,s.id+' centre column')
      assert(s.half<1.41)
    }
    assert(s.walkRadius<s.half-.42&&s.run/s.steps>.19)
    checked++
  }
  assert(checked>=12)
})

test('the top slab has a guard at waist height and open sky above, including along lined flights',()=>{
  const frames=new Set()
  for(let i=1;i<=170;i++){
    const {s,f}=building(i)
    if(s.kind==='wind'||s.kind==='fork')continue
    const space=collisionWorld(s,f)
    const p=onStair(s,s.run*.31,s.half+.488),q=onStair(s,s.run*.31,s.half-.411)
    const floor=s.y+s.rise*(s.levels-1)
    assert.equal(space.cast(p,floor+1.51,q,floor+1.51,.02),1,s.id+' raised sight line')
    assert(space.cast(p,floor+.871,q,floor+.871,.02)<1,s.id+' rail')
    frames.add(s.design.frame)
  }
  assert(frames.size>=5)
})

test('a stone spandrel has one sloping underside without exposed flat bottoms under the steps',()=>{
  let found=0
  for(let i=0;i<520&&found<12;i++){
    const {s}=building(i,i%2?'house':'retail')
    if(s.design.frame!=='stone')continue
    const m=new Batch(s.p)
    stairMesh(m,{stairs:s,y:s.y})
    const {data,indices}=m.bake()
    for(const f of flightList(s)){
      const off=sub(f.p,s.p),a=f.run/f.steps
      let inclined=0
      for(let j=0;j<indices.length;j+=3){
        const p=indices[j]*STRIDE,q=indices[j+1]*STRIDE,r=indices[j+2]*STRIDE
        // Inspect the cut blocks. A horizontal bearing beam at the
        // headroom boundary is a separate, intentionally flat support.
        if(data[p+8]!==T.slab)continue
        const v=[(data[p]+data[q]+data[r])/3-off[0],(data[p+2]+data[q+2]+data[r+2])/3-off[1]]
        const x=dot(v,f.u),z=dot(v,f.v)
        if(Math.abs(z)>.88*f.half||x<.04||x>f.run-.04)continue
        const h=(data[p+1]+data[q+1]+data[r+1])/3-s.y-f.base
        if(Math.abs(h-x*f.rise/f.run)>.239||h<.03)continue
        if(data[p+4]<-.999&&x%a<a-.036)assert.fail(s.id+' flat underside '+x)
        if(Math.abs(data[p+4])>.51&&Math.abs(data[p+4])<.97)inclined++
      }
      assert(inclined>=f.steps,s.id+' missing inclined soffit')
    }
    found++
  }
  assert(found>=5)
})

test('the concealed end of a straight wall-hung flight uses an available bearing wall',()=>{
  let count=0
  for(let i=1;i<=1500&&count<11;i++){
    const {s}=building(i)
    if(s.kind!=='straight'||s.design.frame!=='folded')continue
    assert(s.abut.right>0&&s.abut.right<.45,s.id+' unsupported at right')
    count++
  }
  assert(count>=5,count+' examples')
})

test('under the last spiral treads a walker can enter from the side without changing levels',()=>{
  let checked=0
  for(let i=0;i<1200&&checked<14;i++){
    const {s,f}=building(i)
    if(s.kind!=='wind')continue
    const space=collisionWorld(s,f)
    const angle=-arc+.51
    for(let k=0;k<=18;k++){
      const p=spiralPoint(s,angle,s.half+.472-k*.047)
      assert.equal(stairHeight(s,p,s.y),s.y,s.id+' climbed through a tread')
      assert(!space.solid(p,s.y,.317),s.id+' obstructed entry')
      if(k===18){
        assert(stairHeight(s,p,s.y+s.rise)-s.y>2.412,s.id+' wrong end level')
        assert(space.cast(p,s.y+1.1,p,s.y+s.rise+.4,.019)<1)
      }
    }
    const post=onStair(s,s.half,0)
    assert(space.solid(post,s.y,.317))
    assert(space.solid(spiralPoint(s,0,s.half),s.y,.317))
    const upper=s.y+s.rise+1.47
    assert.equal(space.cast(spiralPoint(s,0,.6),upper,spiralPoint(s,Math.PI,.6),upper,.034),1)
    checked++
  }
  assert(checked>=8)
})

test('paired stair niches are cut into the wall with a real arch, imposts and sill, clear of the bay',()=>{
  let found=0
  for(let i=1;i<570&&found<7;i++){
    const {s}=building(i,'retail')
    if(s.kind!=='fork'||s.design.frame!=='stone'||s.design.year>=1935)continue
    const m=new Batch(s.p)
    stairMesh(m,{stairs:s,y:s.y})
    const {data}=m.bake()
    for(const f of flightList(s).slice(1)){
      const offset=sub(f.p,s.p),plane=f.run-s.bay
      let back=0,front=0,curve=0,plinth=0
      for(let j=0;j<data.length;j+=STRIDE){
        const p=[data[j]-offset[0],data[j+2]-offset[1]]
        const x=dot(p,f.u)-plane,z=Math.abs(dot(p,f.v)),y=data[j+1]-s.y
        if(z>f.half+.001||y<.08||y>2.04||x<-.39||x>.293)continue
        if(x<-.142&&z<f.half*.7&&y>.7)back++
        if(x>.042&&z>.26&&y>1.19)front++
        if(y>1.42&&y<2&&Math.abs(data[j+4])>.1&&Math.abs(data[j+4])<.99)curve++
        if(y>.619&&y<.978&&x>.034&&data[j+4]>.99)plinth++
        // The adjacent rail and its bolts sit directly on the division.
        if(z<f.half-.084&&Math.abs(x)<.27)assert(x<.15,s.id+' stand clearance')
      }
      assert(back>=4&&front>=8&&curve>=12&&plinth>=4,
        [s.id,back,front,curve,plinth].join('/'))
    }
    assert(stairConcepts(s).includes('300002704'))
    found++
  }
  assert(found>=2)
})

test('the space between diagonal braces transmits sight but still stops feet',()=>{
  let examined=0
  for(let i=1;i<=130;i++){
    const {s,f}=building(i)
    if(s.kind!=='straight'||!s.bay||!s.design.open||s.design.frame!=='steel')continue
    const space=collisionWorld(s,f),x=s.run-s.bay
    const a=onStair(s,x-.332,0),b=onStair(s,x+.339,0)
    assert(space.solid(onStair(s,x,0),s.y,.32))
    for(const h of [.39,1.57])assert.equal(space.cast(a,s.y+h,b,s.y+h,.027),1,s.id+' clear opening')
    assert(space.cast(a,s.y+1,b,s.y+1,.027)<1,s.id+' brace crossing')
    examined++
  }
  assert(examined>=2)
})

test('landing nosings close the slab gap on every edge without a second coplanar fascia',()=>{
  const seen=new Set()
  for(let seed=50000;seed<50400&&seen.size<6;seed++){
    const s=stairExample(seed)?.s
    if(!s||seen.has(s.kind))continue
    seen.add(s.kind)
    const q=basis(s.p,s.u),y=s.y+s.rise
    const room={stairs:s,level:1,y,p:[q(-6,-7),q(12,-7),q(12,7),q(-6,7)],u:s.u,
      finish:{tex:T.boards,color:0x92784f}}
    const hole=wellOpening(s),direction=Math.sign(area(hole))
    for(const coarse of [false,true]){
      const m=new Batch(s.p),range={}
      m.coarse=coarse
      stairMesh(m,room,null,null,range)
      const batch=m.bake(),covered=deck(batch)
      for(let i=0;i<hole.length;i++){
        const a=hole[i],b=hole[(i+1)%hole.length],u=unit(sub(b,a)),v=normal(u)
        for(const k of [.025,.5,.975]){
          const pt=add(lerp(a,b,k),v,.008*direction)
          assert(covered(sub(pt,s.p),y),s.kind+' open strip at edge '+i+' fraction '+k)
        }
        let faces=0
        const mid=sub(lerp(a,b,.5),s.p)
        for(let j=0;j<range.start;j+=3){
          const verts=[0,1,2].map(k=>batch.indices[j+k]*STRIDE)
          if(!verts.every(k=>Math.abs(dot(sub([batch.data[k],batch.data[k+2]],mid),v))<.00005))continue
          const heights=verts.map(k=>batch.data[k+1]-y)
          if(Math.min(...heights)<-.034&&Math.max(...heights)>-.034)faces++
        }
        assert(faces<=2,s.kind+' overlapping fascia at edge '+i)
      }
    }
  }
  assert.equal(seen.size,6)
})

test('a plaster parapet bears on its landing and a steel guard has intermediate fixings',()=>{
  for(const key of ['parapet','metal']){
    const s=building(6).s
    s.railing=s.design.rail=key
    s.design.frame=key==='metal'?'steel':'masonry'
    s.design.side='open'
    const m=new Batch([0,0])
    guardLevel(m,s,[0,0],[4.84,0],0,stairFinish(s),false)
    const {data}=m.bake()
    let feet=0,supports=0
    for(let k=0;k<data.length;k+=STRIDE){
      const x=data[k],y=data[k+1],z=data[k+2]
      if(key==='parapet'&&data[k+8]===T.limewash&&y<=.001)feet++
      if(key==='metal'&&x>.3&&x<4.54&&Math.abs(z)>.02&&y<.04)supports++
    }
    if(key==='parapet')assert(feet>=4,'open air below wall')
    else assert(supports>=8,'unsupported long guard')
  }
})

test('the intermediate floor has no buried posts poking through its closed landing wall',()=>{
  const {s}=building(6,'house',3)
  assert.equal(s.design.side,'open')
  const q=basis(s.p,s.u),m=new Batch(s.p),h=s.y+s.rise
  assert(['dogleg','well'].includes(s.kind))
  const p=[q(-6,-7),q(12,-7),q(12,7),q(-6,7)]
  stairMesh(m,{stairs:s,y:h,level:1,p,u:s.u,finish:{tex:T.boards,color:0x92784f}})
  const {data}=m.bake()
  let count=0
  for(let i=0;i<data.length;i+=STRIDE){
    const x=data[i]*s.u[0]+data[i+2]*s.u[1]
    const z=data[i]*s.v[0]+data[i+2]*s.v[1]
    if(Math.abs(z)<s.half-.25&&Math.abs(x-s.length)<.116&&data[i+1]>h+.031&&data[i+1]<h+.931)count++
  }
  assert.equal(count,0)
})
function markedStair(s,coarse=false){
  const m=Object.assign(new Batch(s.p),stairInspection(),{coarse})
  stairMesh(m,{stairs:s,level:0,y:s.y})
  const batch=m.bake()
  const points=key=>stairOutline(m,key).map(i=>{
    const j=i*STRIDE,d=batch.data,p=[d[j],d[j+2]]
    return [dot(p,s.u),d[j+1]-s.y,dot(p,s.v),d[j+8]]
  })
  return {points,batch,parts:m.parts}
}

test('each wide open wooden flight bears on a full carriage below the boards',()=>{
  let count=0
  for(let i=0;i<1200&&count<25;i++){
    const {s}=building(i),ids=stairConcepts(s)
    if(!ids.includes('300003290'))continue
    assert.equal(s.design.frame,'timber')
    assert(s.design.open)
    const {parts,batch}=markedStair(s),beams=parts.get('carriage')
    assert.equal(beams?.length,flightList(s).length,s.id)
    for(const [i,f] of flightList(s).entries()){
      const [a,b]=beams[i],seats=new Set()
      for(let j=a*STRIDE;j<b*STRIDE;j+=STRIDE){
        const d=batch.data,p=add(s.p,[d[j],d[j+2]]),[x,z]=local(f,p)
        const h=d[j+1]-s.y-f.base+s.design.section.board
        assert(Math.abs(z)<.09&&x>=-.005&&x<=f.run+.005,s.id+' stays central')
        const k=Math.round(h*f.steps/f.rise)
        if(Math.abs(h-k*f.rise/f.steps)<.001)seats.add(k)
      }
      for(let k=1;k<=f.steps;k++)assert(seats.has(k),s.id+' no support at '+k)
    }
    count++
  }
  assert(count>=4,'no visible centre members')
})

test('a stone turret has one stacked boss and a raking soffit on every step, with no metal shaft',()=>{
  let seen=0
  for(let i=0;i<2600&&seen<9;i++){
    const {s}=building(i)
    if(!stairConcepts(s).includes('300003339'))continue
    assert(s.core>=.16&&s.core<=.214&&s.walkRadius>s.core+.52,s.id)
    assert.equal(s.kind,'wind')
    assert.equal(s.design.frame,'stone')
    for(const coarse of [false,true]){
      const {points,batch,parts}=markedStair(s,coarse),boss=points('solidNewel')
      assert.equal(parts.get('turret')?.length,s.steps,s.id)
      assert(boss.length&&boss.every(([x,,z,t])=>t===T.dressedStone&&Math.hypot(x-s.half,z)<s.core+.085))
      const b=s.rise/s.steps
      for(let j=0;j<=s.steps;j++)assert(boss.some(([,h])=>Math.abs(h-j*b)<.006),s.id+' course '+j)
      const t=arc*(1-2*3.35/s.steps),q=spiralPoint(s,t,s.walkRadius)
      const h=s.y+3.35*b-.044
      assert(stairTrace(s,q,h,q,h+.01,0)<1,s.id+' missed stone')
      assert.equal(stairTrace(s,q,h-.343,q,h-.303,0),1,s.id+' blocked beneath soffit')
      checkTreads(s,batch)
    }
    const {min,hit}=overhead(s)
    assert(min>2.099,s.id+' '+JSON.stringify(hit))
    seen++
  }
  assert(seen>=3,'not enough fitted stone stairs')
})

test('a quarter turn climbs across four real winding steps and keeps the walking line tangent',()=>{
  let seen=0
  for(let i=0;i<2400&&seen<13;i++){
    const {s}=building(i)
    if(!s.winders)continue
    const {turn:b,half:w,run,winders:n,steps}=s
    const total=2*steps+n,dy=s.rise/total
    assert.equal(n,4)
    assert(stairConcepts(s).includes('300003240')&&!stairConcepts(s).includes('300003242'))
    assert(Math.abs(b*Math.PI/4/n-run/steps)<.0001)
    assert(s.core*Math.tan(Math.PI/(2*n))>=.05)
    for(const coarse of [false,true]){
      const {batch,parts}=markedStair(s,coarse),surface=deck(batch)
      assert.equal(parts.get('winder')?.length,n)
      assert(!parts.has('halfpace'))
      checkTreads(s,batch)
      for(let j=0;j<n;j++)for(const dz of [-.18,0,.18]){
        const a=(j+.456)*Math.PI/(2*n),r=b/2+dz
        const p=onStair(s,run+Math.sin(a)*r,w-b+Math.cos(a)*r)
        const top=s.y+(steps+j+1)*dy
        assert(surface(sub(p,s.p),top),s.id+' winder '+j)
        assert(Math.abs(stairHeight(s,p,top,true)-top)<.001)
        assert(stairTrace(s,p,top+.06,p,top-.11,0)<1)
        assert.equal(stairTrace(s,p,top+.22,p,top+.32,0),1)
        const ahead=add(s.u.map(k=>k*Math.cos(a)),s.v,-Math.sin(a))
        const g={room:{stairs:s},p,y:stairHeight(s,p,top),speed:1,yaw:heading(ahead)}
        const step=stairGait(g)
        assert(step&&dot(step.s.u,ahead)>.999&&Math.abs(step.width-run/steps)<.001,s.id+' gait '+j)
      }
    }
    const {min,hit}=overhead(s)
    assert(min>2.099,s.id+' '+JSON.stringify(hit))
    seen++
  }
  assert(seen>=6,'no fitted stairs with a winding corner')
})
// Inspect both floor batches together. A post set on the lip of the slab
// in addition to the one on the last tread looks plausible from below,
// but presents a pair of nearly touching finials on the way down.
test('the upper spiral guard and rising grip share exactly one landing post',()=>{
  const frames=new Set()
  for(let i=0;i<2000;i++){
    const {s}=building(i)
    if(s.kind!=='wind'||frames.has(s.design.frame))continue
    frames.add(s.design.frame)
    const center=sub(spiralPoint(s,-arc,s.half-.047),s.p)
    const u=unit(sub(center,s.u.map(x=>x*s.half))),v=normal(u)
    for(const coarse of [false,true]){
      const floor=s.y+s.rise
      const m=Object.assign(new Batch(s.p),{coarse})
      for(const level of [0,1])spiral(m,s,s.y+s.rise*level,stairFinish(s),level)
      const {data,indices}=m.bake()
      let sides=0
      // Slice every upright at half height. Exclude balusters
      // either side of the joint using the tangent at the last tread.
      for(let j=0;j<indices.length;j+=3)for(let k=0;k<3;k++){
        const a=indices[j+k]*STRIDE,b=indices[j+(k+1)%3]*STRIDE
        const z=floor+.482
        if(data[a+1]>z||data[b+1]<=z)continue
        const t=(z-data[a+1])/(data[b+1]-data[a+1])
        const p=sub(lerp([data[a],data[a+2]],[data[b],data[b+2]],t),center)
        if(Math.abs(dot(p,v))>.039||Math.abs(dot(p,u))>.138)continue
        assert(Math.hypot(...p)<.038,s.id+' second shaft at '+Math.hypot(...p))
        sides++
      }
      assert(sides>=9,s.id+' missing landing post')
      // The level grip must reach that very same shaft. Inspect its end
      // ring separately from the rising grip, which arrives from below.
      const guard=Object.assign(new Batch(s.p),{coarse})
      spiral(guard,s,floor,stairFinish(s),1)
      const mesh=guard.bake()
      let ends=0
      for(let k=0;k<mesh.data.length;k+=STRIDE){
        const d=mesh.data,t=Math.hypot(d[k]-center[0],d[k+2]-center[1],d[k+1]-floor-1.06)
        if(t<.033)ends++
      }
      assert(ends>=6,s.id+' guard does not meet post')
    }
    if(frames.size===3)break
  }
  assert.deepEqual(frames,new Set(['timber','stone','steel']))
})

test('public stair notices keep two separate illustrations inside the cork frame',()=>{
  const c={under:0xbac0b8,metal:0x555555,handle:0x806349}
  function board(seed,w,detail){
    const m=new Batch()
    m.coarse=detail===0
    m.lightDetail=detail===1
    serviceFront(m,{p:[0,0],u:[1,0],w},0,2.52,c,{wayfinding:true,seed})
    const icons=new Set(),titles=new Set()
    for(let i=0;i<m.n*STRIDE;i+=STRIDE){
      const x=m.data[i],y=m.data[i+1],z=m.data[i+2],color=m.data[i+9]
      if(z<.057)continue
      assert.ok(Math.abs(x)<(w*.742-.058)/2&&y>.993&&y<1.656&&z<=.068)
      if(color===0x22202a)icons.add(Math.sign(x))
      if(color===0xe9d2a2)titles.add(Math.sign(x))
    }
    assert.ok(m.indices.length/3<=265)
    assert.deepEqual(icons,detail?new Set([-1,1]):new Set())
    assert.deepEqual(titles,detail===2?icons:new Set())
    return m.data.slice(0,m.n*STRIDE)
  }
  for(const w of [.62,1.1055,2.08]){
    for(const quality of [0,1,2]){
      const built=board(916080813,w,quality)
      assert.deepEqual(board(916080813,w,quality),built)
      for(let seed=1;seed<=16;seed++){
        const other=board(seed,w,quality)
        if(quality===0)assert.deepEqual(other,built)
      }
    }
  }
  assert.notDeepEqual(board(1,1.1,2),board(2,1.1,2))
})
