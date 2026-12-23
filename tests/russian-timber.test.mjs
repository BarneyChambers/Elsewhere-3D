import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {fabricFor} from '../Elsewhere/src/fabric.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {districtLeaf,gateLeaf} from '../src/neighbourhood-doors.js'
import {districtOutline} from '../src/neighbourhood-view.js'
import {exterior} from '../src/neighbourhood-walls.js'
import {timberWall} from '../src/russian-timber.js'
import {joinery,verges} from '../src/russian-verges.js'
import {doorHandle,doorHeight} from '../src/interaction.js'
import {architecture,massing} from '../src/regions.js'
import {cityRoof} from '../src/city-roofs.js'
import {add,centerBox,centroid,dist,sub} from '../src/geo.js'
import {shutterHeight} from '../src/garage-space.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {streetFeatures} from '../src/street-lots.js'

const quarter={region:'ru',district:'timber',form:'cottage'}
const house={quarter,seed:4037331983,block:626344182,variant:1,c:0x675c43,trim:0xe9e1ca,ink:0x27433e,tex:T.siding}
const wall={q:(x,z=0)=>[x,z],u:[1,0],out:[0,1],flip:1,front:true,index:0,mid:6.75,dw:1.42,cols:5,len:13.5,
  dy:3.3,y:0,top:6.6,levels:2,open:true,gap:2.15,windows:[]}
const roof={rise:4.86,depth:13.5,ps:[[0,0],[0,-16],[13.5,-16],[13.5,0]]}

test('a timber street keeps the exposed verges of pitched wings and the masonry of inherited cottages',()=>{
  assert.equal(exterior(house),timberWall)
  assert.notEqual(exterior({quarter:{...quarter,region:'zh'}}),timberWall)
  assert.notEqual(exterior({quarter:{...quarter,form:'walkup'}}),timberWall)
  assert(joinery(house,{structure:'log'}).log)
  assert(!joinery({...house,tex:T.brick},{structure:'masonry'}).log)
  assert.equal(verges(wall,roof,house).length,1)
  const inside={...roof,ps:roof.ps.map(([x,z])=>[x,z-4])}
  const folded={...roof,parts:[roof,inside]}
  assert.deepEqual(verges(wall,folded,house),verges(wall,roof,house))
  for(const section of [{...roof,inset:2},{...roof,shell:{shape:'gambrel'}},{...roof,rise:0},inside])
    assert.equal(verges(wall,section,house).length,0)
  assert.equal(verges({...wall,gap:.022},roof,house).length,0)
})

function elevation(a,w,C=Batch){
  const tile={base:new C(),near:new C()}
  timberWall(tile,{},a,w)
  return tile
}

test('interlocking log courses, shutters and porch never cross an opening or its approach',()=>{
  const bay={offset:-4.397,w:3.657}
  const windows=[]
  for(let level=0;level<2;level++)for(let k=0;k<5;k++){
    if(!level&&k<3)continue
    windows.push({level,k,x:(k+.5)*2.7,w:1.68,h:1.7,base:level*wall.dy+.81})
  }
  const holes=windows.concat({x:wall.mid,w:wall.dw,base:0,h:doorHeight},{x:wall.mid+bay.offset,w:bay.w,base:0,h:shutterHeight})
  const motifs=new Set()
  for(const structure of ['log','timber'])for(let j=0;j<4;j++){
    const a={...house,seed:j*128,block:j*32}
    const w={...wall,bay,roof,windows,fabric:{structure,renovated:false,wear:.42}}
    const tile=elevation(a,w),layout=elevation(a,w,BatchLayout)
    motifs.add(joinery(a,w.fabric).crest)
    for(const key of ['base','near']){
      const {data,indices}=tile[key].bake()
      assert.equal(indices.length,layout[key].indices.length)
      assert.equal(data.length,STRIDE*layout[key].n)
      assert(data.every(Number.isFinite))
      for(let i=0;i<indices.length;i+=3){
        const triangle=[indices[i],indices[i+1],indices[i+2]]
        const col=k=>triangle.map(v=>data[STRIDE*v+k])
        const xs=col(0),ys=col(1),zs=col(2)
        assert(Math.max(...zs)<w.gap)
        const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys)
        assert(!holes.some(o=>x0<o.x+o.w*.5-.001&&x1>o.x-o.w*.5+.001&&y0<o.base+o.h-.001&&y1>o.base+.001))
      }
    }
  }
  assert.equal(motifs.size,4)
})

test('Мостинск keeps the surveyed gables, accessible doors and vehicle bay after a detail reload',()=>{
  const world=new World('Salt-1XQQGTC'),land=new Land(world),space=new Space()
  const tile=land.generate(164658,68424,0,'explore')
  const near=land.generate(164658,68424,0,'explore','near')
  assert.deepEqual(near,tile.near)
  space.add(tile)
  const box=centerBox(tile.origin,141),street=streetFeatures(world,box),far=streetFeatures(world,box,16)
  const lots=[['binjdlm~bba/lot0-1','log'],['bhscyol~ba/lot0-9','log'],['b1tledvl~aa/lot0-10','timber']]
  let garage=false
  for(const [lot,structure] of lots){
    const id='p2/5042/2095/'+lot,f=far.find(g=>g.id===id),r=tile.rooms.find(r=>r.id===id)
    assert.deepEqual(f.p,r.p)
    assert.equal(fabricFor(f.tags).structure,structure)
    const a=architecture(world,f),{levels,height}=massing(f)
    const roof=cityRoof(f,centroid(f.p),a,levels),vertices=[],indices=[]
    districtOutline(f,a,r.y,height,levels,tile.origin,(...p)=>vertices.push(p)-1,indices,far,roof)
    assert(indices.length>0&&indices.every(i=>i>=0&&i<vertices.length))
    const tips=vertices.filter(p=>p[1]>r.top+roof.rise+.22)
    assert.equal(tips.length,4)
    for(const [x,y,z] of tips){
      const data=tile.base.data
      let found=false
      for(let j=0;j<data.length;j+=STRIDE){
        if(Math.abs(data[j]-x)<.001&&Math.abs(data[j+1]-y)<.001&&Math.abs(data[j+2]-z)<.001){found=true;break}
      }
      assert(found)
    }
    for(const key of r.garage?[id,id+'/garage']:[id]){
      const d=tile.doors.find(d=>d.id===key)
      if(d.roller){
        assert.equal(districtLeaf(d),undefined)
        garage=true
      }else{
        assert(dist(street.find(g=>g.id===id+'/door').p[0],d.p)<.001)
        const {data}=gateLeaf(districtLeaf(d))
        for(const side of [-1,1]){
          const handle=doorHandle({a:[0,0],u:wall.u,out:wall.out,y:0,w:d.w},0,side)
          const [x,z]=handle.p
          let reach=Infinity
          for(let i=0;i<data.length;i+=STRIDE){
            assert(data[i]>=0&&data[i]<=d.w+.001&&data[i+1]>=0&&data[i+1]<=doorHeight+.001)
            reach=Math.min(reach,Math.hypot(data[i]-x,data[i+1]-handle.y,data[i+2]-z))
          }
          assert(reach<.123)
        }
      }
      const start=add(d.p,d.out,1.28),end=add(d.p,d.out,-.89)
      assert(space.solid(d.p,d.y))
      space.open.add(key)
      assert(dist(space.move(start,sub(end,start),d.y),end)<.02)
      assert.equal(space.room(end,d.y).id,id)
      space.blocked.add(key)
      assert(space.solid(d.p,d.y))
    }
  }
  assert(garage)
})
