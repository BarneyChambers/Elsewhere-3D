import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {add,centerBox} from '../src/geo.js'
import {architecture,massing} from '../src/regions.js'
import {streetFeatures} from '../src/street-lots.js'
import {exterior} from '../src/neighbourhood-walls.js'
import {districtOutline} from '../src/neighbourhood-view.js'
import {villaFrame,villaFinish} from '../src/arabian-villa-forms.js'
import {villaWall} from '../src/arabian-villas.js'
import {courtPier,courtSection,gardenScreen} from '../src/arabian-boundaries.js'

const quarter={region:'ar',district:'villas',form:'villa'}
const house={quarter,city:{hot:true},block:123,seed:733,variant:1,trim:0xffeecc,ink:0x353126,pattern:{entrance:2}}
const tags={building:'detached','elsewhere:district':'ar/villas/villa','roof:shape':'flat'}
const f={id:'villa',tags}
const brick={...f,tags:{...tags,'roof:shape':'gabled','building:material':'brick'}}
const timber={...f,tags:{...brick.tags,'building:material':'wood'}}
const y=673,dy=3.24
const wall={q:(x,z=0)=>[x,z],u:[1,0],out:[0,1],index:0,len:15,cols:5,front:true,
  levels:4,top:y+dy*4,y,dy,gap:2.15,home:true,dw:1.42,mid:7.5}

test('a villa shades its terrace or main hall according to its roof, climate and measured clearance',()=>{
  assert.equal(exterior(house),villaWall)
  assert.equal(exterior(house,{model:{}}),undefined)
  assert.equal(exterior({...house,glazed:true}),undefined)
  assert.equal(exterior({...house,quarter:{...quarter,region:'fr'}}),undefined)
  const cold={...house,city:{frozen:true}}
  const frame=(f,w=wall,a=house)=>villaFrame(a,w,villaFinish(f,a))
  const low={...wall,levels:1,top:y+dy}
  assert.equal(frame(brick,low),undefined)
  assert.equal(frame(f,{...wall,gap:.72}),undefined)
  assert.equal(frame(f,{...wall,index:1}),undefined)
  assert(frame(f,low).high>low.top+1.25)
  assert(frame(f).d>frame(f,wall,cold).d)
  assert(frame(brick).high<wall.top)
  assert.equal(frame(brick).count,3)
  assert.equal(frame(timber).floor,1)
})

test('gallery rails, window shutters and deep entrances stay clear of all real cuts on a high site',()=>{
  const holes=[{x:wall.mid,w:wall.dw,h:2.37,door:true},{x:10.77,w:2.91,h:2.46,door:true}]
  const windows=[]
  for(let level=0;level<wall.levels;level++)for(let k=0;k<wall.cols;k++){
    if(!level&&(k===2||k===3))continue
    windows.push({x:3*k+1.5,w:k%2?2.5:1.62,h:1.7,base:y+level*dy+.81,level,k})
  }
  const cuts=holes.map(o=>({...o,base:y})).concat(windows)
  for(const source of [f,timber,brick])for(const gap of [.23,.577,.814,2.15]){
    const w={...wall,windows,holes,gap}
    const draw=Mesh=>{
      const tile={base:new Mesh(),near:new Mesh()}
      villaWall(tile,source,house,w)
      return tile
    }
    const tile=draw(Batch),layout=draw(BatchLayout)
    if(gap<.3)assert.equal(tile.base.n+tile.near.n,0)
    assert(tile.base.n<1500&&tile.near.n<2400)
    for(const k of ['base','near']){
      assert.equal(tile[k].n,layout[k].n)
      assert.equal(tile[k].indices.length,layout[k].indices.length)
      if(!tile[k].n)continue
      const {data,indices}=tile[k].bake()
      assert(data.every(Number.isFinite))
      for(let j=0;j<indices.length;j+=3){
        const p=indices[j]*STRIDE,q=indices[j+1]*STRIDE,r=indices[j+2]*STRIDE
        const l=Math.min(data[p],data[q],data[r]),right=Math.max(data[p],data[q],data[r])
        const b=Math.min(data[p+1],data[q+1],data[r+1]),t=Math.max(data[p+1],data[q+1],data[r+1])
        const d=Math.max(data[p+2],data[q+2],data[r+2])
        assert(l>=-.001&&right<=wall.len+.001&&d<gap&&t<wall.top+2)
        assert(!cuts.some(o=>l<o.x+o.w*.5-.003&&right>o.x-o.w*.5+.003&&b<o.base+o.h-.003&&t>o.base+.003))
      }
    }
  }
})

test('timber and masonry garden walls keep their surveyed caps and single-course cutouts',()=>{
  const court=gardenScreen(f)
  assert(court.villa)
  for(const kind of ['rail','picket','iron','stone','brick'])for(const h of [.68,1.34]){
    const style={court,kind,h},rows=[],tops=[]
    courtSection(style,3.7,(...row)=>rows.push(row),(...cap)=>tops.push(cap),0xb68443)
    assert(rows.every(([,b,t])=>b<t&&t<=h))
    const pattern=rows.find(([, , , ,texture])=>[T.screen,T.fret].includes(texture))
    assert(pattern)
    if(pattern[4]===T.fret)assert.equal(pattern[6],1)
    assert.equal(tops.at(-1)[1],h)
    const tile={base:new Batch(),near:new Batch()}
    courtPier(tile,[0,0],[1,0],style,y,true)
    const {data}=tile.base.bake()
    assert(data.some((x,i)=>i%STRIDE===8&&x===T.shopLamp))
    assert(data.every((x,i)=>i%STRIDE!==1||x<=y+h+.335))
  }
})

test('a terrace, garage villa and courtyard keep their entrances and exact skyline in Kafr al-Salam',()=>{
  const world=new World('Elsewhere',{cacheScale:.12}),sector=[153409,-73986]
  const box=centerBox(sector.map(v=>128*v+64),162),far=streetFeatures(world,box,16),close=streetFeatures(world,box)
  const block=new Land(world).generate(...sector,0),space=new Space()
  space.add(block)
  for(const lot of ['aaaaab/lot0-1','aaaaab/lot3-1','aaaabaa/lot2-0']){
    const id='p0/368/-177/b1jdp3hc~'+lot,g=far.find(f=>f.id===id)
    const a=architecture(world,g),{height,levels}=massing(g)
    const door=block.doors.find(d=>d.id===id),room=block.rooms.find(r=>r.id===id)
    assert.equal(a.quarter.district,'villas')
    assert.deepEqual(a.quarter,room.district)
    assert.deepEqual(door.p,close.find(f=>f.id===id+'/door').p[0])
    assert(space.solid(door.p,door.y,.29))
    space.open.add(id)
    const p=space.move(add(door.p,door.out,.757),door.out.map(v=>-1.55*v),door.y,.27)
    assert.equal(space.room(p,door.y)?.id,id)
    if(lot==='aaaabaa/lot2-0')assert.equal(room.holes.length,1)
    if(lot==='aaaaab/lot3-1'){
      const garage=block.doors.find(d=>d.room===id&&d.roller)
      assert(garage.inner&&garage.button&&space.solid(garage.p,door.y,.31))
      space.open.add(garage.id)
      assert(!space.solid(garage.p,door.y,.31))
      assert(block.containers.some(c=>c.id===id+'/post'&&c.post))
    }
    const points=[],indices=[]
    districtOutline(g,a,room.y,height,levels,block.origin,(...p)=>points.push(p)-1,indices,far)
    assert(points.length>=20&&points.length<80&&indices.every(i=>i>=0&&i<points.length))
    const {data}=block.base
    for(const [x,y,z] of points){
      let found=false
      for(let j=0;j<data.length;j+=STRIDE){
        if(Math.abs(x-data[j])+Math.abs(y-data[j+1])+Math.abs(z-data[j+2])<.001){found=true;break}
      }
      assert(found,id+' has a displaced skyline vertex at '+[x,y,z])
    }
  }
})
