import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {World} from '../Elsewhere/src/world.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {visitRun,positionVisit} from '../src/benchmark-camera.js'
import {area,basis,contains,dir,dot,normal,rect,sub,tile} from '../src/geo.js'
import {Batch,T,STRIDE} from '../src/mesh.js'
import {layFloor,floorShadow} from '../src/room-style.js'
import {livingSpace} from '../src/garage-space.js'
import {galleryFloor} from '../src/gallery.js'
import {wellOpening} from '../src/stairs.js'
import {residence} from '../tools/interior-samples.js'

// A second quad over the old floor can look right from one direction.
// Require an actual material boundary without gaps, duplicate surfaces
// or floorboards bridging a garage, private courtyard or stair opening.
function survey(room){
  const m=new Batch(room.center),floor=livingSpace(room,room.garage)
  const holes=galleryFloor(room).slice()
  if(room.level)holes.push(wellOpening(room.stairs))
  layFloor(m,floor,holes)
  const {data,indices}=m.bake(),faces=[]
  let sum=0
  for(let i=0;i<indices.length;i+=3){
    const face=[]
    for(let j=i;j<i+3;j++){
      const k=indices[j]*STRIDE
      assert(Math.abs(data[k+1]-room.y)<.001)
      face.push([data[k],data[k+2]])
    }
    sum+=Math.abs(area(face))
    const tex=data[indices[i]*STRIDE+8]
    faces.push({tex,face})
  }
  const target=Math.abs(area(floor.p))-holes.reduce((n,p)=>n+Math.abs(area(p)),0)
  assert(Math.abs(sum-target)<.002,room.id+' floor area '+sum+' expected '+target)
  return p=>new Set(faces.filter(t=>contains([p[0]-room.center[0],p[1]-room.center[1]],t.face)).map(t=>t.tex))
}
test('the Arcades kitchen and all its stools share a hard floor under the installed cabinets',()=>{
  const start=JSON.parse(readFileSync(new URL('../assets/postcards/arcades.json',import.meta.url)))
  const g=new Game(start,visitRun('kitchen'))
  g.integrate(new Land(new World(start.seed)).generate(...start.p.map(tile),0))
  g.readyAtSpawn(false)
  positionVisit(g,'kitchen')
  const r=g.room,at=survey(r),kitchen=r.fittings.filter(f=>['kitchen','island'].includes(f.type))
  assert.equal(kitchen.length,2)
  for(const f of kitchen)for(const p of [f.p,...rect(f.p,f.u,f.w-.04,f.d-.04)]){
    const surfaces=at(p)
    assert.equal(surfaces.size,1)
    assert(surfaces.has(T.ceramic)||surfaces.has(T.terrazzo)||surfaces.has(T.fir),f.type+' still on carpet')
  }
  assert(at(kitchen[0].p).has(r.finish.fields.find(f=>f.role==='kitchen').tex))
  assert.equal(r.finish.tex,T.carpet,'leave the adjoining carpet in place')
})
test('resurfacing wet areas conserves usable area and respects wells and cut corners',()=>{
  const types=new Set()
  let bath=0,cook=0,partial=0
  for(let i=0;i<256;i++){
    const {room}=residence(i)
    const at=survey(room)
    for(const f of room.finish.fields||[]){
      assert(at(f.p).has(f.tex),room.id+' '+f.role+' floor')
      assert.notEqual(f.tex,T.carpet)
      if(f.role==='bathroom')bath++
      if(f.role==='kitchen'){cook++;types.add(f.tex)}
      if(f.role==='kitchen'&&room.finish.tex===T.carpet)partial++
    }
  }
  assert(bath>70&&cook>80&&partial>10&&types.size>=3,[bath,cook,partial,types.size].join(', '))
})

test('home textiles are supported, clear of walls and free from workshop paint',async()=>{
  const {floorTextiles}=await import('../src/room-style.js')
  const {insideFloor}=await import('../src/floor-space.js')
  const {overlap}=await import('../src/interior-space.js')
  let rugs=0
  for(let i=1;i<370;i+=2){
    const {room:r,parcel}=residence(i)
    const partitions=r.fittings.filter(f=>f.type==='partition')
    const floor=livingSpace(r,r.garage)
    const name='seed '+parcel.seed
    const areas=[]
    const m={flat(p,u,y,w,d,color,tex){
      assert.notEqual(tex,T.mark,name+' industrial line')
      if(tex!==T.rug)return
      const area={p,u,w,d}
      assert(insideFloor(floor,p,u,w,d),name+' unsupported rug')
      assert(!partitions.some(f=>overlap(area,f)),name+' rug crosses wall')
      assert(!areas.some(f=>overlap(area,f)),name+' stacked rugs')
      areas.push(area)
      rugs++
    }}
    floorTextiles(m,r,{trim:0x493f37,spot:0x985d37,ink:0x213b46})
  }
  assert(rugs>70,'retain woven surfaces')
})

test('contact shadows respect both sides of rotated tile boundaries and keep the floor texture aligned',()=>{
  const origin=[2216080,-9039197],u=dir(.349),q=basis(origin,u)
  const fields=[{p:q(0,0),u,w:1.46,d:2.65,color:0x879d9a,tex:T.ceramic},
    {p:q(1.1,.4),u:normal(u),w:1.2,d:.57,color:0xb2a28b,tex:T.terrazzo}]
  const room={p:[q(-3,-5)],u:dir(.87),y:164,finish:{fields,color:0x7a573e,tex:T.fir}}
  for(const angle of [.349,1.05,2.41]){
    const m=new Batch(origin)
    const f={p:q(.76,.3),u:dir(angle),w:1.26,d:.57}
    floorShadow(m,room,f)
    const {data,indices}=m.bake(),used=new Set()
    let total=0
    for(let i=0;i<indices.length;i+=3){
      const offsets=Array.from(indices.slice(i,i+3),k=>k*STRIDE)
      const tri=offsets.map(k=>[data[k]+origin[0],data[k+2]+origin[1]])
      total+=Math.abs(area(tri.map(p=>sub(p,origin))))
      const center=[0,1].map(j=>(tri[0][j]+tri[1][j]+tri[2][j])/3)
      const field=fields.find(r=>contains(center,rect(r.p,r.u,r.w,r.d)))
      const axis=field?.u||room.u
      for(const [j,k] of offsets.entries()){
        used.add(data[k+8])
        assert.equal(data[k+8],field?.tex??room.finish.tex)
        const delta=sub(tri[j],room.p[0])
        assert(Math.abs(data[k+6]-dot(delta,axis))<.00001)
        assert(Math.abs(data[k+7]-dot(delta,normal(axis)))<.00001)
      }
    }
    assert.equal(used.size,3)
    assert(Math.abs(total-(f.w+.307)*(f.d+.307))<.00001)
  }
})
