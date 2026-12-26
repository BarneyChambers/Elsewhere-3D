import test from 'node:test'
import assert from 'node:assert/strict'
import {settingsContent} from '../src/panels.js'
import {World} from '../Elsewhere/src/world.js'
import {mapRecords} from '../src/tiles.js'
import {centerBox,sub} from '../src/geo.js'
import {minimap} from '../src/minimap.js'
import {flat,world} from './fixture.mjs'

test('the minimap is available on older settings and can be switched off independently of controls',()=>{
  const on=settingsContent({hints:false}),off=settingsContent({hints:true,minimap:false})
  assert.match(on,/data-option="minimap" checked/)
  assert.match(off,/data-option="minimap"/)
  assert.doesNotMatch(off,/data-option="minimap" checked/)
})

function chart(g){
  const frames=[],listeners={},sheets=[]
  function canvas(offscreen=false){
    const record={tiles:[],angles:[],labels:[],points:[],lines:[],wet:[],fills:[],starts:[],arcs:[]}
    const c={
      save(){},restore(){},setTransform(){},beginPath(){},closePath(){},lineTo(){},arc(x,y){record.arcs.push([x,y])},setLineDash(){},
      fillRect(){record.base=this.fillStyle},
      moveTo(...p){record.starts.push(p)},
      fill(rule){record.fills.push(rule)},
      rect(...r){record.wet.push(r)},
      stroke(){record.lines.push([this.lineWidth,this.strokeStyle])},
      drawImage(sheet,...args){record.tiles.push([sheet,...args])},
      translate(...point){record.points.push(point)},
      rotate(angle){record.angles.push(angle)},
      fillText(text){record.labels.push(text)}
    }
    const el={record,width:320,height:320,hidden:true,ownerDocument:{fonts:{status:'loaded'},createElement:()=>canvas(true)},
      getContext(){return c},addEventListener(k,f){if(!offscreen)listeners[k]=f}}
    if(offscreen)sheets.push(el)
    else frames.push(record)
    return el
  }
  const el=canvas()
  return {el,sheets,listeners,paint:(enabled=true,...args)=>minimap(g,el,enabled,...args),...frames[0]}
}

test('the north-up minimap follows the camera, widens for driving and stays out of photos and instrument views',()=>{
  const g=world(),map=chart(g)
  g.camYaw=Math.PI/2
  map.paint(false)
  assert(map.el.hidden)
  map.paint()
  assert(!map.el.hidden)
  assert.equal(map.angles.at(-1),Math.PI/2)
  assert(map.labels.includes('25 m'))
  g.driving='truck';map.paint()
  assert(map.labels.includes('50 m'))
  g.telemetry=true;map.paint()
  assert(map.el.hidden)
  g.driving=null;g.glasses=1;map.paint()
  assert(map.el.hidden)
  g.glasses=0;g.photo={};map.paint()
  assert(map.el.hidden)
  g.photo=null;map.paint()
  assert(!map.el.hidden)
})

test('a seam places west and east charts side by side and refreshes on late terrain, a tide or a restored canvas',()=>{
  const west=flat(-1,-1),east=flat(0,-1)
  const g=world({},west),map=chart(g)
  g.p=[-64,-128]
  map.paint()
  assert.deepEqual(map.tiles.map(t=>t.slice(1)),[[-160,0,320,320]])
  g.integrate(east);map.paint()
  assert.deepEqual(map.tiles.slice(-2).map(t=>t.slice(1)),[[-160,0,320,320],[160,0,320,320]])
  for(let i=0;i<200;i++)map.paint()
  assert.equal(map.tiles.length,3)
  east.wetLimit=21;map.paint()
  assert.equal(map.tiles.length,5)
  map.listeners.contextrestored();map.paint()
  assert.equal(map.tiles.length,7)
  g.p[0]+=2;map.paint()
  assert.deepEqual(map.tiles.slice(-2).map(t=>t.slice(1)),[[-165,0,320,320],[155,0,320,320]])
  g.space.remove(east.key);map.paint()
  assert.equal(map.tiles.length,10)
  assert.equal(map.sheets.length,2,'no new backing canvases on a tide change, movement or partial unload')
})

test('the map shows a world pin at the correct distance, follows route changes and keeps distant destinations on the rim',()=>{
  const g=world(),map=chart(g)
  g.marker=[20,-12]
  map.paint()
  assert(map.points.some(([x,y])=>x===210&&y===130))
  g.route=[[0,0],[12,0],[12,-12],g.marker]
  g.directions={next:[12,0]}
  map.paint()
  assert.equal(map.tiles.length,2)
  assert(map.points.some(([x,y])=>x===190&&y===160))
  map.paint()
  assert.equal(map.tiles.length,2)
  g.marker=null;g.route=null
  map.points.length=0;map.paint(true,[0,2000])
  assert(map.points.some(([x,y])=>x===160&&y>280&&y<317))
  assert(!map.points.some(([x,y])=>x===190&&y===160),'discard stale instructions with the old pin')
  map.paint(true,[0,2000])
  assert.equal(map.tiles.length,3)
  map.paint()
  assert.equal(map.tiles.length,4,'clearing the objective removes its arrow')
})

test('the chart replaces unloaded tiles even when a cached neighbour returns in the same frame',()=>{
  const west=flat(-1,0),east=flat(0,0),g=world({},west),map=chart(g)
  g.integrate(east)
  g.p=[-64,0];map.paint()
  g.space.remove(west.key);map.paint()
  g.space.remove(east.key);g.integrate(west);map.paint()
  assert.deepEqual(map.tiles.at(-1).slice(1),[-160,0,320,320])
  g.driving='test'
  for(let x=1;x<=24;x++){
    for(let y=-1;y<=1;y++)g.integrate(flat(x,y))
    g.p=[128*(x-1),0];map.paint()
  }
  assert.equal(map.sheets.length,9)
})

test('survey coordinates retain courtyards and deck widths above the river at large negative positions',()=>{
  const d=flat(-62500,-62500),at=(x,z)=>[d.origin[0]+x,d.origin[1]+z]
  d.features=[
    {kind:'area',tags:{building:'apartments'},p:[at(-49,-20),at(-16,-20),at(-16,-46),at(-49,-46)],
      holes:[[at(-44,-25),at(-21,-25),at(-21,-39),at(-44,-39)]]},
    {id:'viaduct',kind:'line',tags:{highway:'primary',bridge:'yes',width:8},p:[at(12.5,15),at(36,15)]},
    {kind:'line',tags:{highway:'primary',width:7},p:[at(-64,15),at(62,15)]},
    {kind:'line',tags:{waterway:'river',width:18},p:[at(24,-64),at(24,64)]}
  ]
  d.crossings=[{id:'viaduct',p:d.features[1].p,r:6.1}]
  const g=world({},d),map=chart(g)
  g.p=at(0,0);map.paint()
  const {fills,starts,wet,lines}=map.sheets[0].record
  assert(fills.includes('evenodd'))
  assert(starts.some(([x,z])=>x===-44&&z===-25))
  assert(starts.some(([x,z])=>x===12.5&&z===15))
  assert(wet.some(([x,z,w])=>z===-10&&x<24&&x+w>24),'river visible')
  assert(!wet.some(([x,z,w])=>z===15&&x<24&&x+w>24),'dry walking surface')
  assert(lines.some(([w])=>w===7))
  assert(lines.at(-2)[0]>=12.2,'the deck includes the surveyed sidewalks')
  assert.equal(lines.at(-1)[0],8,'the carriageway is drawn over the deck')
  assert.notEqual(lines.at(-1)[1],lines.find(([w])=>w===7)[1])
})

test('dry, icy and alpine sectors have distinct ground tones, with green banks on coastal tiles',()=>{
  const ground=(biome,wet=false)=>{
    const d=flat()
    d.env={biome}
    if(wet)d.shore=new Uint8Array(128*128)
    const map=chart(world({},d))
    map.paint()
    return map.sheets[0].record.base
  }
  assert.equal(new Set(['desert','grass','rainforest','alpine','ice','ocean'].map(b=>ground(b))).size,6)
  assert.notEqual(ground('ocean',true),ground('ocean'))
})

test('a long trip draws a bounded window from current progress and leaves undiscovered entities alone',()=>{
  const g=world(),map=chart(g),reads=[]
  g.marker=[24000,10]
  g.route=new Proxy({length:20000},{get(o,k){
    if(k==='length')return o.length
    reads.push(Number(k))
    return [(Number(k)-5000)/2,0]
  }})
  g.navigator={path:g.route,index:5000}
  g.horde.reports=()=>assert.fail('minimap must not scan encounters')
  map.paint()
  assert.equal(Math.min(...reads),4999)
  assert(Math.max(...reads)<5128)
  assert(reads.length>3)
  reads.length=0;map.paint()
  assert.equal(reads.length,0)
})

test('nearby expedition partners and unpinned rallies update without a terrain refresh or a second route',()=>{
  const g=world(),map=chart(g),peer=[20,-12],meet=[-24,20]
  map.paint(true,null,peer,meet)
  assert(map.points.some(([x,y])=>x===210&&y===130))
  assert(map.points.some(([x,y])=>x===100&&y===210))
  map.points.length=0
  peer[0]+=.01
  map.paint(true,null,peer,meet)
  assert.equal(map.points.length,0,'skip subpixel updates')
  peer[0]=32
  map.paint(true,null,peer)
  assert(map.points.some(([x,y])=>x===240&&y===130))
  assert(!map.points.some(([x,y])=>x===100&&y===210))
  peer[0]=1200
  map.points.length=0
  map.paint(true,null,peer)
  assert.deepEqual(map.points,[[160,160]],'the existing world indicator takes over beyond the local map')
  peer[0]++
  map.paint(true,null,peer)
  assert.equal(map.tiles.length,3,'skip updates when teammates move outside the window')
  assert.equal(map.sheets.length,1)
})

test('a private co-op peer has its own local marker and shares the wide passenger view',()=>{
  const g=world(),map=chart(g)
  g.peer={p:[-28,8]}
  map.paint(true,null,[20,-12])
  assert(map.points.some(([x,y])=>x===90&&y===180))
  assert(map.points.some(([x,y])=>x===210&&y===130))
  map.points.length=0
  g.peer.p[1]=12
  map.paint(true,null,[20,-12])
  assert(map.points.some(([x,y])=>x===90&&y===190))
  g.passenger='van'
  map.points.length=0
  map.paint()
  assert.deepEqual(map.points,[[160,160]])
  assert(map.labels.includes('50 m'))
})

test('enlarging the HUD repaints the scale legend even when the player stays still',()=>{
  const map=chart(world())
  const dataset={hud:'100'}
  map.el.ownerDocument.documentElement={dataset}
  map.paint()
  const font=()=>Number.parseInt(map.el.getContext().font.split(' ')[1])
  const before=font(),sheets=map.sheets.length
  dataset.hud='150'
  map.paint()
  assert.ok(font()>before)
  assert.equal(map.sheets.length,sheets)
  assert.deepEqual(map.labels.slice(-2),['N','25 m'])
})

test('the helm minimap carries both solid breakwaters and the light at their surveyed positions',()=>{
  const w=new World('Halcyon'),d=flat(2609,259),box=centerBox(d.origin,64)
  d.features=mapRecords(w.query(box,19),box).filter(f=>['breakwater','lighthouse'].includes(f.tags.man_made))
  const walls=d.features.filter(f=>f.kind==='line')
  const light=d.features.find(f=>f.kind==='point')
  assert.equal(walls.length,2)
  const g=world({},d),map=chart(g)
  g.p=[333857,33181];g.helm={}
  map.paint()
  const {lines,starts,arcs}=map.sheets[0].record
  for(const wall of walls)assert.deepEqual(starts.shift(),sub(wall.p[0],d.origin))
  assert.equal(lines.filter(([w,c])=>w===3&&c==='#cec5b0').length,2)
  assert.deepEqual(arcs,[sub(light.p[0],d.origin)])
})

test('light coverage repaints on preview, placement, packing and burnout with the same position and camera',()=>{
  const g=world(),map=chart(g)
  map.paint()
  const count=()=>map.lines.filter(row=>row[1]==='#95fadaab').length
  const paint=()=>{map.paint();return count()}
  assert.equal(count(),0)
  g.placement={plan:{p:[0,1],type:'lantern'}}
  map.paint()
  assert(map.lines.some(row=>row[1]==='#ffd686'))
  delete g.placement
  g.structures=[{type:'lantern',p:[0,1],y:0}]
  assert.equal(paint(),1)
  assert.equal(paint(),1)
  g.structures=[]
  const updates=map.angles.length
  assert.equal(paint(),1)
  assert(map.angles.length>updates)
  g.structures=[{type:'fire',p:[0,1],y:0,until:g.clock+10}]
  assert.equal(paint(),2)
  g.clock+=10
  const last=map.angles.length
  assert.equal(paint(),2)
  assert(map.angles.length>last)
  const preview=()=>map.lines.filter(row=>row[1]==='#ffd686').length
  const n=preview()
  g.placement={plan:{p:[2,1],type:'fire',kit:'coldFire'}}
  map.paint()
  assert.equal(preview(),n)
  g.placement.plan.kit='fire'
  map.paint()
  assert.equal(preview(),n+1)
})

test('the Horde hold boundary follows the world, scales for a pilot and vanishes once the bonus is lost',()=>{
  const g=world({mode:'horde'}),map=chart(g),rings=[]
  g.p=[-8,0]
  g.marker=[14,3]
  map.el.getContext().arc=(x,y,r)=>{if(x&&y)rings.push([x,y,r])}
  map.paint()
  g.round={number:2,cleared:false,series:{choice:'hold',anchor:[0,0],extent:64}}
  map.paint()
  assert.deepEqual(rings.at(-1),[180,160,65])
  const draws=map.tiles.length
  map.paint()
  assert.equal(map.tiles.length,draws)
  g.pilot={}
  map.paint()
  assert.deepEqual(rings.at(-1),[170,160,32.5])
  const before=map.tiles.length,count=rings.length
  g.round.series.extent=27**2
  map.paint()
  assert(map.tiles.length>before)
  assert.equal(rings.length,count)
  map.paint()
  assert.equal(rings.length,count)
})

test('the Breakout circle locks at the signal, counts one clear second and retires without moving the pin',()=>{
  const g=world({mode:'horde'}),map=chart(g),rings=[]
  const b={runs:[],timeouts:0,lane:{start:[0,0],exit:[0,-38]}}
  g.round={number:2,start:0,series:{choice:'breakout',breakout:b}}
  g.marker=[20,-12]
  map.el.getContext().arc=(x,y,r,start,end)=>{if(r>=12)rings.push([r,end-start])}
  map.paint()
  assert(rings.some(([r])=>r===25))
  const first=map.tiles.length
  map.paint()
  assert.equal(map.tiles.length,first)
  g.horde.nearest=8;g.horde.closest={hp:1,p:[0,8]}
  map.paint()
  assert.equal(map.tiles.length,first+1)
  delete b.lane
  b.attempt={p:[0,0],at:1}
  g.p=[0,-30];g.time=7
  map.paint()
  assert(rings.some(([r])=>r===75))
  assert(map.points.some(([x,y])=>x===160&&y===235))
  assert(map.points.some(([x,y])=>x===210&&y===205),'the personal pin stays visible')
  b.attempt.clear=5.5
  map.paint()
  assert(rings.some(([r,arc])=>r===75&&arc===Math.PI))
  const drawn=map.tiles.length
  g.time+=.01
  map.paint()
  assert.equal(map.tiles.length,drawn)
  g.driving='test'
  map.paint()
  assert(rings.some(([r])=>r===37.5))
  delete b.attempt
  b.runs.push({by:'car',signal:'call',seconds:6.5})
  rings.length=0
  map.paint()
  assert(!rings.some(([r])=>r===37.5))
})

test('the cached military chart traces the real perimeter and keeps the callsign off the central junction',()=>{
  const d=flat(-8,-7),[x,y]=d.origin
  const p=[[x-512,y-512],[x+512,y-512],[x+512,y+512],[x-512,y+512]]
  const zone={kind:'area',id:'camp',p,box:centerBox(d.origin,512),tags:{landuse:'military'}}
  d.features=mapRecords([zone],centerBox(d.origin,64))
  d.garrison={id:zone.id}
  const g=world({},d),map=chart(g)
  g.p=d.origin.slice()
  map.paint();map.paint()
  const record=map.sheets[0].record
  assert.deepEqual(record.labels,['00'])
  assert(record.starts.some(([a,b])=>a===-512&&b===-512))
  assert.equal(map.tiles.length,1)
})

test('the Courier line and stop timer repaint independently of a personal pin and expire after delivery',()=>{
  const g=world({mode:'horde'}),map=chart(g),rings=[]
  g.marker=[22,4]
  const delivery={leg:'pickup',home:[0,0],pickup:[0,-20],held:0}
  g.round={number:2,series:{choice:'courier',delivery}}
  map.el.getContext().arc=(x,y,r,start,end)=>{if(r===12)rings.push([x,y,end-start])}
  map.paint()
  assert.deepEqual(rings.at(-1),[160,110,Math.PI*2])
  assert(map.points.some(([x,y])=>x===215&&y===170))
  const draws=map.tiles.length
  map.paint()
  assert.equal(map.tiles.length,draws)
  delivery.held=.5
  map.paint()
  assert.deepEqual(rings.at(-1),[160,110,Math.PI])
  delivery.leg='return';delivery.held=0
  map.paint()
  assert.deepEqual(rings.at(-1),[160,160,Math.PI*2])
  const count=rings.length,last=map.tiles.length
  delivery.leg='delivered'
  map.paint();map.paint()
  assert.equal(map.tiles.length,last+1)
  assert.equal(rings.length,count)
})
