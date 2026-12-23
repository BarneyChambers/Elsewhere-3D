import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {site} from '../Elsewhere/src/network.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {architecture,massing} from '../src/regions.js'
import {centerBox,centroid,dist,tile} from '../src/geo.js'
import {cityRoof} from '../src/city-roofs.js'
import {distantGables,fireWalls,gableEnds} from '../src/chinese-gables.js'
import {exterior} from '../src/neighbourhood-walls.js'
import {laneWall} from '../src/chinese-lanes.js'
import {districtLeaf,gateLeaf} from '../src/neighbourhood-doors.js'
import {doorHandle,doorHeight} from '../src/interaction.js'
import {Land} from '../src/tiles.js'
import {streetFeatures} from '../src/street-lots.js'

const levels=3,dy=3.14
const house={id:'house',p:[[0,0],[14,0],[14,-9],[0,-9]],
  tags:{building:'house','elsewhere:district':'zh/lilong/row'}}
const base={q:(x,d=0)=>[x,d],u:[1,0],out:[0,1],y:0,top:levels*dy,levels,dy,len:14,cols:5,
  front:true,facing:1,index:0,mid:7,dw:1.42,gap:2.15,open:true,pitched:true,flip:1}
const finish={lane:'village',block:3,seed:198,variant:1,c:0xf0eee7,trim:0xd1c6b0,ink:0x3a2729,roof:0x36393b,
  chinese:'lane',pattern:{entrance:0,crown:1,columns:2,windows:3}}
const draw=(a,w,C=Batch)=>{
  const tile={near:new C(),base:new C(),label(){}}
  exterior(a)(tile,house,a,w)
  return tile
}

test('folding a house excludes internal gables, holes, narrow slivers and apex roofs',()=>{
  const wing={ps:house.p,rise:1.63,depth:9,u:[1,0],inset:0}
  const l={...house,p:[[0,0],[14,0],[14,-9],[7,-9],[7,-14],[-6,-14],[-6,-5],[0,-5]]}
  const ends=gableEnds(l,finish,{...wing,parts:[wing]})
  assert.equal(ends.length,1)
  assert.equal(ends[0].p,house.p[1])
  assert.equal(ends[0].out[0],1)
  assert.equal(gableEnds({...house,holes:[house.p]},finish,wing),undefined)
  for(const part of [{rise:0},{depth:3},{utility:{}},{main:{}},{pyramid:true},{shell:{}}])
    assert.equal(gableEnds(house,finish,{...wing,...part}),undefined)
  assert.equal(exterior(finish),laneWall)
})

test('stone jambs, woodwork and clothes leave windows, the entrance, the garage and the address clear',()=>{
  for(const lane of ['village','timber','court','shikumen'])for(let k=0;k<12;k++){
    const a={...finish,lane,seed:k+198,pattern:{...finish.pattern,entrance:k%4}}
    const holes=[{x:7,w:1.42,h:2.37,b:0,door:true},{x:11.2,w:3.09,h:2.28,b:0,door:true}]
    const windows=[]
    for(let level=0;level<levels;level++)for(let i=0;i<5;i++){
      if(!level&&i>1)continue
      const o={x:(i+.5)*2.8,w:1.58,k:i,h:1.7,base:level*dy+.81,level}
      windows.push(o)
      if(!level)holes.push({...o,b:.81})
    }
    const w={...base,holes,windows,bay:{w:3.09,offset:4.2}}
    const layout=draw(a,w,BatchLayout),mesh=draw(a,w)
    const cuts=windows.concat(holes.filter(h=>h.door).map(h=>({...h,base:0})))
    for(const band of ['base','near']){
      assert.equal(layout[band].n,mesh[band].n)
      assert.equal(layout[band].indices.length,mesh[band].indices.length)
      const {data}=mesh[band].bake()
      for(let j=0;j<data.length;j+=STRIDE){
        const x=data[j],h=data[j+1],z=data[j+2]
        assert.ok(Number.isFinite(x+z+h)&&z<w.gap)
        for(const p of cuts)if(Math.abs(x-p.x)<p.w*.5-.002&&z<.43)
          assert(h<=p.base+.002||h>=p.base+p.h-.002,lane+' '+[x,h,z])
        if(Math.abs(x-8.185)<.259&&z>.107)assert(h<1.54||h>1.869)
      }
    }
  }
})

test('the brass rings travel on the swinging mesh with the handle reachable on both sides',()=>{
  const f={w:1.42,id:house.id,tags:house.tags}
  for(const skip of [{store:true},{entrance:'grille'},{entrance:'louver'},{w:1.83},{roller:true},{venueLeaf:'library'},{tags:{}}])
    assert.equal(districtLeaf({...f,...skip}),undefined)
  const kinds=new Set()
  for(const form of ['row','homestead'])for(let i=0;i<50;i++){
    kinds.add(districtLeaf({...f,id:'a'+i,tags:{'elsewhere:district':'zh/lilong/'+form}}))
  }
  assert.deepEqual(kinds,new Set(['ebony','lacquer','chestnut']))
  for(const kind of kinds){
    const {data,indices}=gateLeaf(kind),points=[]
    assert(indices.length/3<1300)
    for(let j=0;j<data.length;j+=STRIDE){
      const [x,h,z]=data.subarray(j,j+3)
      points.push([x,h,z])
      assert(x>=0&&x<=1.421&&h>=0&&h<=doorHeight+.001&&Math.abs(z)<.14)
    }
    for(const side of [-1,1]){
      const {p:[x,z],y}=doorHandle({...f,u:[1,0],out:[0,1],y:0,a:[0,0]},0,side)
      assert(points.some(([u,h,v])=>Math.abs(x-u)<.086&&Math.hypot(y-h,z-v)<.03))
    }
  }
})

test('the high gables outside 柳城 have matching caps near and far and preserve the mapped door',()=>{
  const world=new World('Salt-1XQQGTC'),town=site(world,2,-1740,-4806)
  // Both game passes fit the frontage to the final kerb before choosing
  // an owner. This street needs the same setback applied to its door pin.
  const box=centerBox(town.p,360),fs=streetFeatures(world,box)
  const skyline=new Map(streetFeatures(world,box,16).map(f=>[f.id,f]))
  let count=0,plain=0
  const steps=new Set()
  for(const f of fs){
    if(!f.id.startsWith(town.id+'/')||!f.tags.building)continue
    const a=architecture(world,f)
    if(a?.lane!=='village')continue
    const {levels,height}=massing(f),p=centroid(f.p)
    const plan=cityRoof(f,p,a,levels)
    if(!plan.fireWalls){plain++;continue}
    assert.equal(a.tex,T.limewash)
    assert.equal(plan.skin,T.greyTile)
    const positions=[],indices=[]
    const far=skyline.get(f.id)
    assert.deepEqual(far.p,f.p)
    const distant=cityRoof(far,centroid(far.p),architecture(world,far),levels)
    distantGables(distant.fireWalls,height,p,(...v)=>positions.push(v)-1,indices)
    assert(indices.every(i=>i>=0&&i<positions.length))
    const tileMesh={base:new Batch(p),near:new Batch(p)}
    const reserved=[]
    fireWalls(tileMesh,plan.fireWalls,height,(...x)=>reserved.push(x))
    assert.equal(reserved.length,plan.fireWalls.length)
    const {data}=tileMesh.base.bake()
    const caps=positions.filter(v=>v[3]===a.roof)
    assert(caps.length>0)
    for(const [x,y,z] of caps){
      let gap=Infinity
      for(let i=0;i<data.length;i+=STRIDE)
        gap=Math.min(gap,Math.abs(x-data[i])+Math.abs(y-data[i+1])+Math.abs(z-data[i+2]))
      assert(gap<.001)
    }
    for(const wall of plan.fireWalls)steps.add(wall.levels.length)
    if(!count){
      const sector=new Land(world).generate(...p.map(tile),256)
      const door=sector.doors.find(d=>d.id===f.id)
      assert(dist(door.p,fs.find(g=>g.id===f.id+'/door').p[0])<.01)
      assert.equal(sector.rooms.find(r=>r.id===f.id).district.district,'lilong')
    }
    if(++count>=30&&steps.size>=2&&plain>3)break
  }
  assert(count>=30&&steps.size>=2&&plain>3)
})
