import assert from 'node:assert/strict'
import test from 'node:test'
import {Box3,Ray,Triangle,Vector3} from 'three'
import {World} from '../Elsewhere/src/world.js'
import {add,basis,dist,dot,lerp,normal,sub} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {civicBuilding} from '../src/civic-buildings.js'
import {farms} from '../src/venues/farms.js'
import {buildVenue,venueSkyline} from '../src/venues/structure.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'

const p=[-17541925.464,1170537.229],u=[.8,.6],v=normal(u)
function design(model,w=17.218,d=12.1,key=85){
  const f={id:'p2/1/1~p2/2/1/farm19/'+(model.house?'house':'barn'),tags:{building:model.house?'farm':'barn'}}
  const site={model,p,u,v,w,d,rise:0},city={lang:'zh',key}
  return {f,site,hall:civicBuilding({},f,{city},{},site)}
}

function roof(site,C=Batch){
  const tile={base:new C(p),near:new C(p)},room={},reserved=[]
  buildVenue(tile,site,128,(...q)=>reserved.push(q),room)
  return {...tile,room,reserved}
}

test('ten farm uses keep their walkable pitches and working equipment in both detail bands',()=>{
  for(const model of farms)for(const [w,d,key] of [[13.054,11.163,51],[24.771,19.467,171]]){
    const {site,hall}=design(model,w,d,key)
    const actual=roof(hall),layout=roof(hall,BatchLayout),original=roof(site)
    assert.equal(hall.model.id,model.id)
    assert.equal(hall.model.title,model.title)
    assert.deepEqual(actual.room,original.room)
    assert.deepEqual(actual.reserved,original.reserved)
    const near=[],far=[],indices=[]
    for(const band of ['base','near']){
      const mesh=actual[band],{data,indices}=mesh.bake()
      assert(data.every(Number.isFinite)&&indices.every(j=>j<mesh.n))
      assert.equal(layout[band].n,mesh.n)
      assert.equal(layout[band].indices.length,indices.length)
      for(let j=0;j<data.length;j+=STRIDE){
        const q=[data[j],data[j+2]]
        near.push({x:dot(q,u),z:dot(q,v),y:data[j+1]-128,t:data[j+8]})
      }
    }
    venueSkyline(hall,128,p,(x,y,z)=>far.push({x:dot([x,z],u),z:dot([x,z],v),y:y-128})-1,indices)
    assert(indices.every(i=>i>=0&&i<far.length)&&indices.length<2400)
    for(const a of [...near,...far]){
      assert(Math.abs(a.x)<w*.5+.281&&Math.abs(a.z)<d*.5+1.31,model.id)
      assert(a.y>-.18&&a.y<14.1,model.id)
    }
    const peak=points=>Math.max(...points.map(a=>a.y))
    assert(Math.abs(peak(near)-peak(far))<.097,model.id)
    if(model.id==='mill'){
      const [[q,,W,D]]=actual.reserved,X=dot(sub(q,p),u),Z=dot(sub(q,p),v)
      const sails=near.filter(a=>a.t===T.cloth)
      assert(sails.length>=24)
      assert(sails.every(a=>Math.abs(a.x-X)<W/2&&Math.abs(a.z-Z)<D/2&&a.y>4.4))
      assert(far.filter(a=>a.y>10&&Math.abs(a.x-X)>.6).length>=8)
    }
  }
})

test('tablets, timber piers and the projecting hood leave the real door and glazing clear',()=>{
  const names=new Set()
  for(const model of farms){
    const {f,hall}=design(model),q=basis([0,0],[1,0]),labels=[]
    const tile={base:new Batch(),near:new Batch(),h:()=>-.084,label(...a){labels.push(a)}}
    const windows=[],levels=model.house?2:1,len=18.21,mid=len/2,cols=model.house?6:4
    for(let l=0;l<levels;l++)for(let j=0;j<cols;j++){
      const x=(j+.5)*len/cols
      if(!l&&Math.abs(x-mid)<1.9)continue
      windows.push({x,w:model.house?1.57:2.3,h:model.house?1.7:.94,base:.81+l*3.3,level:l})
    }
    const wall={q,u:[1,0],y:0,top:levels===1?3.42:6.6,mid,levels,dy:3.3,len,front:true,flip:1,dw:1.42,cols,windows}
    const door={}
    hall.front(tile,f,hall,wall,'original',door)
    if(model.house){
      const cover=tile.porchCovers.get(door)
      assert(cover.timber)
      cover.width=6.662
      cover.depth=2.081
      cover.draw(tile,cover)
    }else assert.equal(tile.porchCovers,undefined)
    const [sign]=labels.filter(a=>!a[8]?.vertical)
    const [[x,z],,y,w,h,title]=sign
    names.add(title)
    assert.match(title,/^\p{Script=Han}+$/u)
    assert.equal(door.awning.depth,model.house?1.319:1.767)
    assert(z>(model.house?2.081:1.767)&&h>.32&&y>=2.419)
    const clear=windows.map(o=>new Box3(new Vector3(o.x-o.w/2+.003,o.base+.003,0),
      new Vector3(o.x+o.w/2-.003,o.base+o.h-.003,.121)))
    clear.push(new Box3(new Vector3(mid-.707,.007,-.06),new Vector3(mid+.707,2.363,2.49)))
    const rays=[],hit=new Vector3()
    for(const side of [-1,0,1])for(const a of [-.461,.461])for(const b of [.046,.934]){
      const eye=new Vector3(x+side*4.6,1.58,5.681),corner=new Vector3(x+w*a,y+h*b,z)
      rays.push([new Ray(eye,corner.clone().sub(eye).normalize()),eye.distanceTo(corner)])
    }
    for(const mesh of [tile.base,tile.near]){
      const {data,indices}=mesh.bake()
      for(let i=0;i<indices.length;i+=3){
        const point=j=>new Vector3().fromArray(data,indices[i+j]*STRIDE)
        const tri=new Triangle(point(0),point(1),point(2))
        assert(clear.every(box=>!box.intersectsTriangle(tri)),model.id+' crosses an opening')
        for(const [ray,d] of rays)if(ray.intersectTriangle(tri.a,tri.b,tri.c,false,hit))
          assert(ray.origin.distanceTo(hit)>=d-.001,model.id+' obscures the inscription')
      }
    }
  }
  assert.equal(names.size,10)
})

test('walk through the fitted farm porch, reach the original equipment and return to the lane',()=>{
  const land=new Land(new World('Salt-1XQQGTC',{cacheScale:.08})),space=new Space()
  for(const [j,address,use,name,turns] of [
    [33750,'25/house','nursery','育苗圃',[[-3.1305,4.9017]]],
    [33751,'27/house','honey','养蜂场',[[-1.245,4.447],[-2.9162,5.5288]]]
  ]){
    const id='p2/4529/1033~p2/4529/1034/farm'+address,d=land.generate(147899,j,0,'explore')
    const room=d.rooms.find(a=>a.id===id),door=d.doors.find(a=>a.id===id)
    const machine=room.fittings.find(a=>a.machine===use)
    assert.equal(room.venue,use)
    assert.equal(door.farmLeaf,use)
    assert.equal(room.name,door.name)
    assert(d.labels.some(a=>a.text===name))
    assert(!d.labels.some(a=>a.text===farms.find(m=>m.id===use).title))
    const q=(x,z)=>add(add(door.p,door.u,x),door.out,-z)
    const path=[q(0,-2.07),door.p,q(0,1.127),...turns.map(a=>q(...a))]
    assert(dist(path.at(-1),machine.p)<1.3)
    space.add(d)
    assert(space.solid(door.p,door.y))
    space.open.add(id)
    const tour=path.concat(path.slice(0,-1).reverse())
    let p=tour[0],h=space.ground(p,room.y)
    for(let i=1;i<tour.length;i++){
      const a=tour[i-1],b=tour[i],n=Math.ceil(dist(a,b)/.116)
      for(let j=1;j<=n;j++){
        const target=lerp(a,b,j/n)
        p=space.move(p,sub(target,p),h,.34,1.74)
        assert(dist(p,target)<.016,room.id)
        h=space.ground(p,h)
      }
    }
    if(use==='honey'){
      const layout=land.generate(147899,j,0,'explore','coarse')
      const near=land.generate(147899,j,0,'explore','near')
      assert.deepEqual(near.indices,d.near.indices)
      assert.deepEqual(near.data,d.near.data)
      assert.equal(layout.detailLayout[0],near.data.length/STRIDE)
    }
  }
})
