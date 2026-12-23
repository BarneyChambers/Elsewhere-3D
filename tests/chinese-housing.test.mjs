import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {site} from '../Elsewhere/src/network.js'
import {districtFor} from '../Elsewhere/src/districts.js'
import {Batch,STRIDE,T} from '../src/mesh.js'
import {architecture,massing} from '../src/regions.js'
import {gardenBays,housingWall} from '../src/chinese-housing.js'
import {exterior,projection} from '../src/neighbourhood-walls.js'
import {districtOutline,outsideWall} from '../src/neighbourhood-view.js'
import {Land} from '../src/tiles.js'
import {centerBox,centroid,dist,inShape,tile} from '../src/geo.js'

const face={q:(x,z=0)=>[x,z],u:[1,0],out:[0,1],index:0,len:17,cols:6,levels:14,gap:2.15,dy:3.1,y:0,top:43.4}
const apartment={id:'a',kind:'area',p:[[0,0],[17,0],[17,-11],[0,-11]],box:[0,-11,17,0],tags:{building:'apartments'}}
const finish={seed:3154,quarter:{region:'zh',district:'gardens'},block:928,variant:2,c:0xac9564,ink:0x23242a,trim:0xeeeee1}

test('galleries leave party walls, folded plans and single windows clear',()=>{
  const b={...apartment,id:'b',box:[16,.145,28,12],p:[[16,.145],[28,.145],[28,12],[16,12]]}
  assert.equal(projection(apartment,face,[apartment,b]),.145)
  const folded={...apartment,p:[[0,0],[17,0],[17,-11],[-2,-11],[-2,3],[3,3],[3,1],[0,1]]}
  assert.equal(projection(folded,face,[folded]),.86)
  for(const fields of [{gap:.145},{cols:1,len:4},{levels:1}]){
    assert.deepEqual(gardenBays(finish,{...face,...fields}).stacks,[])
  }
  assert.equal(exterior(finish),housingWall)
  assert.notEqual(exterior({quarter:{region:'ru',district:'estate'}}),housingWall)
  assert.equal(exterior(),undefined)
})

test('two generations of laundry, balcony slabs and condenser housings preserve the opening of every pane',()=>{
  const step=face.len/face.cols
  for(const district of ['gardens','workUnits']){
    const textures=new Set(),depths=new Set()
    for(let k=0;k<7;k++){
      const a={...finish,block:k,quarter:{region:'zh',district}}
      const levels=district==='gardens'?14:6,top=levels*face.dy
      const windows=[]
      for(let level=0;level<levels;level++)for(let j=0;j<face.cols;j++)
        windows.push({x:(j+.5)*step,w:step-.5,h:1.7,k:j,level,base:.81+level*face.dy})
      const wall={...face,windows,levels,top,front:true,mid:8.5,dw:1.42}
      const parts={base:new Batch([0,0]),near:new Batch([0,0])}
      housingWall(parts,apartment,a,wall)
      const plan=gardenBays(a,wall)
      assert.equal(plan.stacks.length,district==='gardens'?2:1)
      depths.add(plan.depth)
      const {data}=parts.near.bake()
      for(let j=8;j<data.length;j+=STRIDE)textures.add(data[j])
      for(const mesh of [parts.base.bake().data,data]){
        for(let j=0;j<mesh.length;j+=STRIDE){
          const x=mesh[j],y=mesh[j+1],z=mesh[j+2]
          assert(Number.isFinite(x+y+z)&&z>=-.01&&z<wall.gap&&y<=top+plan.up+.064)
          if(y<face.dy||y>top)continue
          const pane=windows[Math.floor(y/face.dy)*face.cols+Math.floor(x/step)]
          if(!pane||Math.abs(x-pane.x)>=pane.w*.5-.001)continue
          assert(y<=pane.base||y>=pane.base+pane.h,district+' window at '+[x,y,z])
        }
      }
    }
    assert(textures.has(T.cloth)&&textures.has(T.condenser))
    assert.equal(depths.size,7)
  }
})

test('the distant frame lands on the same garden tower as the playable stairs and roof',()=>{
  const world=new World('Salt-1XQQGTC'),town=site(world,0,70,-93)
  const features=world.query(centerBox(town.p,396),19)
  const towers=features.filter(f=>districtFor(f.tags)?.form==='point'&&f.id.startsWith(town.id+'/'))
  assert(towers.length>4)
  const land=new Land(world)
  let inspected=0
  for(const f of towers.slice(0,16)){
    const {height,levels,dy}=massing(f),p=centroid(f.p)
    const a=architecture(world,f,p)
    if(!a||exterior(a)!==housingWall)continue
    const positions=[],indices=[]
    districtOutline(f,a,0,height,levels,p,(...v)=>positions.push(v)-1,indices,features)
    if(!positions.length)continue
    for(const index of indices)assert(index>=0&&index<positions.length)
    const parts={base:new Batch(p),near:new Batch(p)}
    for(let i=0;i<f.p.length;i++){
      const wall=outsideWall(f,i,levels,features)
      if(wall)housingWall(parts,f,a,{...wall,dy,y:0,top:height,windows:[]})
    }
    const {data}=parts.base.bake()
    const crowns=positions.filter(v=>v[1]>height+.55&&v[4]===78)
    assert(crowns.length>0)
    for(const [x,y,z] of crowns){
      assert(!inShape([x+p[0],z+p[1]],f))
      let closest=Infinity
      for(let j=0;j<data.length;j+=STRIDE){
        if(Math.abs(data[j+1]-y)>.001)continue
        closest=Math.min(closest,Math.abs(x-data[j])+Math.abs(z-data[j+2]))
      }
      assert(closest<.001,f.id+' roof frame shifted '+closest+' m at '+[x,y,z])
    }
    if(inspected++===0){
      const block=land.generate(...p.map(tile),256)
      const room=block.rooms.find(r=>r.id===f.id)
      assert.deepEqual(room.district,a.quarter)
      assert.equal(room.stairs.windows.length,levels)
      const door=block.doors.find(d=>d.id===f.id)
      assert(dist(door.p,features.find(g=>g.id===f.id+'/door').p[0])<.01)
    }
  }
  assert(inspected>=4)
})
