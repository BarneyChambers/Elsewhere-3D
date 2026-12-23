import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {atticPlan,perimeterBlock,streetOrder} from '../src/russian-attics.js'
import {courtArch} from '../src/russian-passages.js'
import {ironBays} from '../src/russian-windows.js'
import {perimeterWall} from '../src/russian-perimeter.js'
import {hallLeaves} from '../src/russian-doors.js'
import {exterior} from '../src/neighbourhood-walls.js'
import {districtOutline} from '../src/neighbourhood-view.js'
import {districtLeaf,gateLeaf} from '../src/neighbourhood-doors.js'
import {doorHandle,doorHeight} from '../src/interaction.js'
import {shutterHeight} from '../src/garage-space.js'
import {architecture,massing} from '../src/regions.js'
import {streetFeatures} from '../src/street-lots.js'
import {add,centerBox,centroid,dist,dot,middle,sub,unit} from '../src/geo.js'
import {Space} from '../src/space.js'
import {Land} from '../src/tiles.js'

const quarter={region:'ru',district:'perimeter',form:'mansion'}
const house={quarter,seed:214596337,block:123691566,c:0x94bbae,tex:T.ashlar,trim:0xf2e9d3,roof:0x364445}
const wall={q:(x,z=0)=>[x,z],u:[1,0],out:[0,1],flip:1,front:true,index:0,mid:7.25,dw:1.42,cols:5,len:14.5,
  y:0,dy:3.26,top:13.04,levels:4,open:true,gap:2.15,windows:[]}
const fabric={year:1845,portal:'segmental',wear:.31}

test('the roof profile follows the period of a Russian block and its available frontage',()=>{
  for(const [district,forms] of [['perimeter',['mansion','market','merchant','court']],['estate',['row','court']]])
    for(const form of forms)assert.equal(exterior({quarter:{...quarter,district,form}}),perimeterWall)
  for(const q of [{...quarter,region:'ar'},{...quarter,district:'timber',form:'court'},
    {...quarter,district:'estate',form:'walkup'},{...quarter,form:'tower'}])assert(!perimeterBlock(q))
  const old=streetOrder(house,fabric),late=streetOrder(house,{...fabric,year:1978})
  assert(!old.plain&&!old.curved&&late.plain)
  assert(streetOrder({...house,tex:T.brick},fabric).curved)
  const crown=atticPlan(house,wall,old)
  assert(crown.rise>1&&crown.span<wall.len)
  for(const w of [{...wall,index:1},{...wall,levels:1},{...wall,gap:.27}])assert(!atticPlan(house,w,old))
  assert(!atticPlan(house,wall,late))
  assert(!atticPlan(house,wall,streetOrder({...house,tex:T.siding},fabric)))
})

function clear(mesh,cuts,gap){
  const {data,indices}=mesh.bake()
  assert(data.every(Number.isFinite))
  for(let i=0;i<indices.length;i+=3){
    const triangle=[indices[i],indices[i+1],indices[i+2]]
    const col=k=>triangle.map(v=>data[STRIDE*v+k])
    const xs=col(0),ys=col(1),zs=col(2)
    assert(Math.max(...zs)<=gap)
    const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys)
    assert(!cuts.some(o=>x0<o.x+o.w*.5-.001&&x1>o.x-o.w*.5+.001&&y0<o.base+o.h-.001&&y1>o.base+.001))
  }
}

function elevation(a,w,C=Batch){
  const tile={base:new C(),near:new C(),label(){}}
  perimeterWall(tile,{},a,w)
  if(tile.porchCovers)for(const cover of tile.porchCovers.values()){
    cover.width=3.06
    cover.depth=1.49
    cover.draw(tile,cover)
  }
  return tile
}

test('a stone arch, projecting ironwork and garage trim surround their real cuts',()=>{
  for(const use of ['store','home','garage']){
    const store=use==='store',bay=use==='garage'?{offset:-4.8,w:3.578}:null
    const a={...house,quarter:{...quarter,form:store?'merchant':'mansion'}}
    const door={tags:{'addr:street':'Солнечная улица'},fittedPortal:!!bay}
    const w={...wall,dw:store?1.83:1.42,door,store,bay,type:'cafe',fabric,windows:[]}
    for(let level=0;level<w.levels;level++)for(let k=0;k<w.cols;k++){
      if(!level&&(k===2||bay&&k<2))continue
      const retail=store&&!level
      w.windows.push({level,k,x:(k+.5)*2.9,w:retail?2.4:1.66,h:retail?1.83:1.7,base:level*w.dy+(retail?.45:.81),retail})
    }
    const cuts=w.windows.concat({x:w.mid,w:w.dw,base:0,h:2.37})
    if(bay)cuts.push({x:w.mid+bay.offset,w:bay.w,base:0,h:shutterHeight})
    const t=streetOrder(a,fabric)
    assert(ironBays(a,w,t).length)
    assert(!ironBays(a,{...w,gap:.6},t).length)
    const tile=elevation(a,w),layout=elevation(a,w,BatchLayout)
    for(const key of ['base','near']){
      assert.equal(tile[key].n,layout[key].n)
      assert.equal(tile[key].indices.length,layout[key].indices.length)
      clear(tile[key],cuts,w.gap)
    }
  }
  const tile={base:new Batch(),near:new Batch()}
  courtArch(tile,{...wall,dw:1.64},streetOrder(house,fabric))
  assert(tile.base.n>0)
  for(const mesh of [tile.base,tile.near])clear(mesh,[{x:wall.mid,w:1.64,base:0,h:2.48}],.315)
})

test('Липовский retains the dated attic, moving hall door and inner courtyard after a detail reload',()=>{
  const world=new World('Salt-1XQQGTC'),land=new Land(world),space=new Space()
  const tile=land.generate(145150,70014,0,'explore')
  assert.deepEqual(land.generate(145150,70014,0,'explore','near'),tile.near)
  space.add(tile)
  const {data}=tile.base
  const far=streetFeatures(world,centerBox(tile.origin,171),16)
  const id='p1/1183/571/b14k0rr8~ba/lot1-1'
  const f=far.find(g=>g.id===id),r=tile.rooms.find(g=>g.id===id),door=tile.doors.find(g=>g.id===id)
  const {height,levels}=massing(f),vertices=[],indices=[]
  districtOutline(f,architecture(world,f),r.y,height,levels,tile.origin,(...p)=>vertices.push(p)-1,indices,far)
  assert(indices.length>0&&vertices.length<=18&&indices.every(i=>i>=0&&i<vertices.length))
  for(const [x,y,z] of vertices){
    let found=false
    for(let j=0;j<data.length;j+=STRIDE)
      if(Math.abs(data[j]-x)<.001&&Math.abs(data[j+1]-y)<.001&&Math.abs(data[j+2]-z)<.001){found=true;break}
    assert(found)
  }
  for(const s of ['1845','КЛИНИКА','РЕЧНАЯ УЛИЦА'])assert(tile.labels.some(l=>l.text===s))
  assert(hallLeaves.includes(districtLeaf(door)))
  for(const feature of [{roller:true},{store:true},{entrance:'grille'},{farmLeaf:true}])
    assert.equal(districtLeaf({...door,...feature}),undefined)
  const leaf=gateLeaf(districtLeaf(door))
  for(const side of [-1,1]){
    const h=doorHandle({a:[0,0],u:wall.u,out:wall.out,y:0,w:door.w},0,side)
    let reach=Infinity
    for(let i=0;i<leaf.data.length;i+=STRIDE){
      const x=leaf.data[i],y=leaf.data[i+1],z=leaf.data[i+2]
      assert(x>=0&&x<=door.w+.001&&y>=0&&y<=doorHeight+.001)
      reach=Math.min(reach,Math.hypot(x-h.p[0],y-h.y,z-h.p[1]))
    }
    assert(reach<.081)
  }
  const start=add(door.p,door.out,1.11),end=add(door.p,door.out,-.79)
  assert(space.solid(door.p,r.y))
  space.open.add(id)
  assert(dist(space.move(start,sub(end,start),r.y),end)<.02)
  assert.equal(space.room(end,r.y).id,id)

  const court=tile.rooms.find(g=>g.id==='p1/1183/571/bkx8fdb~aaa/lot0-1')
  const ring=court.holes[0],centre=centroid(ring),gate=middle(ring[2],ring[3])
  const out=unit(sub(gate,centre)),a=add(gate,out,-.47),b=add(gate,out,.97)
  assert(space.solid(court.door,court.y))
  assert(dist(space.move(a,sub(b,a),court.y),b)<.02)
  assert.equal(space.room(b,court.y).id,court.id)
  // The fragment shader discards a fixed pane's back face. All panes
  // along this reversed ring must face the open courtyard.
  const along=unit(sub(ring[1],ring[0])),inward=unit(sub(centre,middle(ring[0],ring[1])))
  let seen=0
  for(let i=0;i<data.length;i+=STRIDE){
    if(data[i+8]!==T.pane)continue
    const local=sub(add(tile.origin,[data[i],data[i+2]]),ring[0]),x=dot(local,along)
    if(x<0||x>dist(ring[0],ring[1])||Math.abs(dot(local,inward)-.056)>.001)continue
    assert(dot(inward,[data[i+3],data[i+5]])>.999)
    seen++
  }
  assert(seen>=8)
})
