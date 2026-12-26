import test from 'node:test'
import assert from 'node:assert/strict'
import {LinearFilter} from 'three'
import {basis,bounds,dist,dot,normal,random} from '../src/geo.js'
import {roomWalls} from '../src/interior.js'
import {shadeCode,shadeOpening} from '../src/window-dressing.js'
import {roomTrim} from '../src/room-style.js'
import {RoomDaylight} from '../src/daylight/view.js'
import {floorPlan} from '../src/daylight/plan.js'
import {area,side,rows,bytes,storeys} from '../src/daylight/layout.js'
import {lightCuts,updateCuts} from '../src/daylight/cuts.js'
import {transferBuffer,transfer} from '../src/daylight/field.js'

function site(angle=0,origin=[0,0],recess=false){
  const u=[Math.cos(angle),Math.sin(angle)],q=basis(origin,u)
  const p=[q(0,0),q(8,0),q(8,8),...recess?[q(5,8),q(5,5),q(3,5),q(3,8)]:[],q(0,8)]
  // Clear, undressed sash. Specific drapery cases use their own salt.
  const room={id:'home',p,u,y:8,salt:415,box:bounds(p),architecture:'brick',door:q(6,0),fittings:[]}
  const cut={x:2,w:1.6,h:1.61,b:.79}
  const door={x:6,w:1.42,h:2.37,b:0,door:true}
  room.walls=roomWalls(room,[[cut,door]])
  const g={p:q(6,-1.2),y:room.y,time:0,brokenPanes:{},space:{open:new Set(),blocked:new Set(),patches:new Map()}}
  const view=new RoomDaylight()
  const draw=(r=room,o=origin)=>view.sync(r,g,o)
  const sample=(x,z,state=0)=>probe(view.slots[state].plan,view.slots[state].data,q(x,z))
  return {room,g,origin,u,q,view,cut,door,draw,sample}
}

function probe(plan,data,[x,z]){
  const i=Math.floor((x-plan.x)/plan.step),j=Math.floor((z-plan.z)/plan.step)
  const k=4*(j*side+i)
  const at=offset=>Array.from(data.subarray(k+offset*area*4,k+offset*area*4+4))
  const [energy,east,south,mask]=at(0)
  return {mask,energy,dir:[(east-128)/127,(south-128)/127],past:at(1)[0],wear:at(2),
    sky:[...at(3),...at(4),...at(5),...at(6)]}
}

test('one aperture creates a local directional pool on a rotated floor, not in a recess or courtyard',()=>{
  for(const turn of [0,.07,.314,1.29,2.04,2.7,3.91,4.53,5.92]){
    const r=site(turn,[9233247.889,-6624728.527],true)
    const {room,u,q,draw,sample}=r
    room.holes=[[q(5.46,2),q(7,2),q(7,5),q(5.46,5)]]
    const before=structuredClone(room)
    draw()
    const sill=sample(2,.91),side=sample(3.9,.91),back=sample(2,5.75)
    assert.equal(sill.mask,192,'an intact pane holds back rain')
    assert(sill.energy>145&&side.energy<90&&back.energy<24,turn)
    assert(dot(sill.dir,normal(u))<-.93,turn)
    assert(sill.sky.includes(1))
    assert(sill.wear[2]>100,'old window footprint')
    assert(sample(6,.5).wear[1]>160,'threshold')
    for(const v of [sample(4,6),sample(6,3),sample(4,-.29)]){
      assert.equal(v.mask,0)
      assert.equal(v.energy,0)
      assert(v.sky.every(k=>!k))
    }
    assert.deepEqual(room,before)
  }
})

test('opening a real leaf changes its own light, preserving settled wear and reusing the texture',()=>{
  const {room,g,draw,view,sample}=site()
  draw()
  const first=sample(6,1),u=view.uniforms,map=u.daylightMap.value
  assert(first.energy<12)
  assert(sample(6,.67).wear[3]<111&&sample(6,1.38).wear[3]>137,'signed wear across the swing')
  assert.equal(sample(2,1).wear[3],255,'no false sweep below a window')
  assert.equal(map.image.data.byteLength,bytes*storeys)
  assert.equal(map.image.width,side)
  assert.equal(map.image.height,rows*storeys)
  assert(map.image.height<=2048&&map.image.data.byteLength<800000)
  assert.equal(map.magFilter,LinearFilter)
  assert.equal(map.minFilter,LinearFilter)
  assert(!map.generateMipmaps)
  const version=map.version
  const plan=view.slots[0].plan,work=view.field
  g.space.open.add('neighbour')
  g.space.patches.set('unrelated',{})
  g.brokenPanes.other=true
  for(let i=0;i<120;i++){
    g.time+=.068
    g.unlit={home:!!(i%2)}
    draw(room,[128,-128])
  }
  assert.equal(map.version,version)
  assert.equal(view.slots[0].plan,plan)
  assert.equal(view.field,work)
  assert.equal(u.daylightFrame.value.x,plan.x-128)
  assert.equal(u.daylightFrame.value.y,plan.z+128)
  g.space.open.add(room.id)
  draw()
  const lit=sample(6,1)
  assert(lit.energy>148&&lit.sky.includes(2))
  assert(lit.mask>204&&first.mask===192)
  assert.equal(lit.past,first.energy)
  assert.equal(u.daylightTerms.value.z,0)
  assert.deepEqual(lit.wear,first.wear)
  assert.equal(map.version,version+1)
  g.time+=.36
  draw()
  assert.equal(u.daylightTerms.value.z,1)
  g.space.blocked.add(room.id)
  draw()
  assert.equal(sample(6,1).energy,first.energy)
  assert.equal(sample(6,1).mask,192)
  assert.equal(sample(6,1).past,lit.energy)
  assert.equal(map.version,version+2)
  assert.equal(u.daylightMap.value,map)
  let disposed=0
  map.addEventListener('dispose',()=>disposed++)
  view.reset();view.reset()
  assert.equal(disposed,1)
  assert.equal(u.daylightFrame.value.w,0)
  assert.equal(u.daylightMap.value,null)
  assert.equal(view.field,null)
  assert.equal(view.slots,null)
})

test('opaque dividers, tall storage, frosted screens and a sliding door control transmission',()=>{
  for(const angle of [.02,.78,1.4,3.04]){
    const {room,q,u,g,draw,sample}=site(angle)
    const wall=(x,w,kind)=>({type:'partition',p:q(x,1.66),u,d:.076,w,h:2.88,kind})
    room.fittings=[wall(.65,1.3),wall(5.35,5.3)]
    const f={id:'inner',p:q(2,1.66),u,w:1.4,travel:1.29}
    room.pockets=[f]
    draw()
    const before=sample(2,2.74)
    assert.equal(before.energy,0)
    assert(before.sky.every(v=>v===0))
    g.space.open.add(f.id)
    draw()
    const through=sample(2,2.74)
    assert(through.energy>50&&through.sky.includes(1))
    assert.equal(sample(4.3,2.74).energy,0,'neighbouring wall')
    const replacement={...room,pockets:null}
    for(const [material,type] of [['glass','partition'],['shoji','partition'],['solid','wardrobe']]){
      draw({...replacement,fittings:[{...wall(4,8,material),type}]})
      const back=sample(2,2.74)
      if(type==='partition')assert(back.energy>0&&back.energy<through.energy*.55)
      else assert.equal(back.energy,0)
      assert(back.sky.every(v=>!v))
    }
  }
})

test('a moving leaf reverses without false open or closed states on repeated frames',()=>{
  const {room,g,view,draw,sample}=site()
  const id=room.id
  draw()
  const map=view.uniforms.daylightMap.value
  g.space.open.add(id)
  g.doorTimers={[id]:{from:0,to:1,length:1,until:1}}
  const tick=t=>{g.time=t;draw();return sample(6,1).mask}
  assert.equal(tick(.42),192)
  assert.equal(map.version,1)
  const opened=tick(.75)
  assert(opened>204)
  g.space.open.delete(id)
  g.doorTimers[id]={from:.844,to:0,length:1,until:1.75}
  assert.equal(tick(1),opened)
  // Another walker is in the way. The sliding panel reverses before
  // losing its clear opening.
  g.space.open.add(id)
  g.doorTimers[id]={from:.712,to:1,length:1,until:2}
  assert.equal(tick(1.75),opened)
  assert.equal(map.version,2)
  // A peer closes it while a stale timer still describes the old motion.
  g.space.open.delete(id)
  assert.equal(tick(1.78),192)
  assert.equal(map.version,3)
})

test('only a near wall at the actual window height blocks light and rain across a streaming boundary',()=>{
  const {room,g,cut,q,view,draw,sample}=site(.077,[62,-62])
  let reads=0
  const sectors=g.space.sectors=new class extends Map{
    get(key){reads++;return super.get(key)}
    values(){throw Error('a light survey must stay local')}
  }()
  sectors.set('0:0',{rooms:[room]})
  room.walls[2].holes.push({...cut})
  g.brokenPanes['home@0/0/2000']=true
  draw()
  const map=view.uniforms.daylightMap.value
  const exposed=sample(2,.69),far=sample(6,7.31)
  assert(exposed.mask>204&&far.energy>130)
  const p=[q(.7,-.02),q(3.4,-.02),q(3.4,-5),q(.7,-5)]
  const join={id:'next',p,box:bounds(p),y:room.y-1,top:room.y+cut.b}
  sectors.set('1:-1',{rooms:[join]})
  sectors.set('7239:7',{rooms:[{...join,top:room.y+3}]})
  draw()
  assert.equal(map.version,1)
  sectors.set('1:-1',{rooms:[{...join,top:join.top+.81}]})
  draw()
  const half=sample(2,.69)
  assert(half.energy>0&&half.energy<exposed.energy)
  assert(half.mask>192&&half.mask<exposed.mask)
  sectors.set('1:-1',{rooms:[{...join,top:room.y+3}]})
  draw()
  const closed=sample(2,.69)
  assert.equal(closed.mask,192)
  assert.equal(closed.energy,0)
  assert(closed.sky.every(id=>!id))
  assert.equal(sample(6,7.31).energy,far.energy)
  assert.equal(map.version,3)
  reads=0
  for(let i=0;i<40;i++)draw()
  assert(reads<=25*40)
  assert.equal(map.version,3)
  // Courtyard inside the neighbour's bounding box. The opening is clear.
  const hole=[q(.87,-.04),q(3.14,-.04),q(3.14,-3),q(.87,-3)]
  sectors.set('1:-1',{rooms:[{...join,top:room.y+3,holes:[hole]}]})
  draw()
  assert.equal(sample(2,.69).energy,exposed.energy)
  assert.equal(sample(2,.69).mask,exposed.mask)
  sectors.delete('1:-1')
  draw()
  assert.equal(map.version,4)
})

test('pane break, board, recovery and reglazing track the saved pane on its exact floor',()=>{
  const {room,g,draw,cut,view,sample}=site()
  room.stairs={id:'flats',ceiling:2.92}
  room.id='flats/level/2';room.level=2;room.tier=0
  while((shadeCode(room.salt,0,cut.x,0)&7)!==7)room.salt++
  draw()
  const plan=view.slots[2].plan
  const id=plan.items[0].id
  assert.equal(id,'flats@0/2/2000')
  const before=sample(2,1,2)
  assert.equal(plan.items[0].source.rail,roomTrim(room).rail*cut.h)
  const map=view.uniforms.daylightMap.value
  const v=map.version
  g.brokenPanes['flats@0/1/2000']=true
  draw()
  assert.equal(map.version,v)
  g.brokenPanes[id]=true
  draw()
  const opened=sample(2,1,2)
  assert(opened.energy>before.energy+30)
  assert(sample(2,.52,2).mask>212)
  assert.equal(plan.items[0].source.bars,0)
  assert.equal(plan.items[0].source.rail,0)
  g.space.patches.set(id,{})
  draw()
  const dark=sample(2,1,2)
  assert.equal(dark.energy,0)
  assert.equal(sample(2,.52,2).mask,192)
  assert(dark.sky.every(x=>x===0))
  assert.deepEqual(dark.wear,before.wear)
  g.space.patches.delete(id)
  g.space.patches.set('flats@0/1/2000',{})
  draw()
  assert.equal(sample(2,1,2).energy,opened.energy)
  delete g.brokenPanes[id]
  draw()
  assert.equal(sample(2,1,2).energy,before.energy)
  assert.equal(map.version,v+4)
})

test('slats stop over a worktop, curtains pull aside and narrow fixed boards cannot project a whole shaft',()=>{
  const {room,cut,g}=site()
  const clear=(code,broken=false,height=0)=>shadeOpening(code,cut,broken,()=>height)
  assert(clear(7).h<clear(7,false,1.58).h)
  assert.equal(clear(7,true).h,cut.h)
  assert(clear(2).w<clear(2,true).w)
  assert(clear(4).w<clear(1).w)
  assert(clear(7+32).gap>0)
  assert.equal(clear(7+32,true).h,cut.h)
  const open=lightCuts(room).items[0].intact
  cut.boards=[[.03,.05],[.72,-.18]]
  const braced=lightCuts(room).items[0].intact
  assert(braced.area>0&&braced.area<open.area)
  assert.equal(braced.beam,0)
  const plan=floorPlan(room),field=transferBuffer()
  updateCuts(plan,g);transfer(field,plan,true)
  assert(field.data.some(v=>v))
  assert(field.data.subarray(12*area).every(n=>n===0))
})

test('the visible gap follows a curtain lifted or omitted by an adjacent cupboard',()=>{
  const {room,cut,u,q}=site(.88,[7156535.17,-29741.2])
  room.tier=0
  while((shadeCode(room.salt,0,cut.x,0)&7)!==4)room.salt++
  const before=lightCuts(room).items[0].intact
  assert.equal(before.centre,null)
  const cupboard={type:'cabinet',p:q(cut.x-.58,.32),u,w:.47,d:.51,h:1.49}
  room.fittings.push(cupboard)
  const lifted=lightCuts(room).items[0].intact
  assert.equal(lifted.width,before.width)
  assert(lifted.area>before.area)
  cupboard.h=2.7
  const one=lightCuts(room).items[0].intact
  assert(one.width>before.width+.6)
  assert(dist(one.centre,q(cut.x-cut.w*.414/2,0))<1e-7)
  room.fittings.push({...cupboard,p:q(cut.x+.58,.32)})
  const bare=lightCuts(room).items[0].intact
  assert.equal(bare.centre,null)
  assert.equal(bare.width,cut.w-.065)
})

test('untiered curtain widths follow the actual lining stream, including skipped halves',()=>{
  const {room,cut,q,u,draw,view}=site()
  room.salt=428
  room.walls[0].holes.splice(1,0,{...cut,x:4})
  const drawPair=random(room.salt),gap=x=>{
    assert(drawPair()<.64)
    const left=drawPair(.13,.35)*cut.w-.09
    drawPair(.18,.64)
    const right=drawPair(.13,.35)*cut.w-.09
    drawPair(.18,.64)
    return {w:cut.w-left-right-.065,p:q(x+(left-right)/2,0)}
  }
  for(const [i,port] of lightCuts(room).items.slice(0,2).entries()){
    const x=2+i*2,expected=gap(x)
    assert(Math.abs(port.intact.width-expected.w)<1e-7)
    assert(dist(port.intact.centre,expected.p)<1e-7)
    assert.equal(port.intact.width,port.broken.width)
  }
  draw()
  const plan=view.slots[0].plan,first=plan.items[0]
  assert(dist(first.intact.centre,first.p)>.03)
  const before=plan.items[1].intact
  // Cover both halves of the first opening. The next pair must not move.
  draw({...room,fittings:[{type:'cabinet',p:q(cut.x,.31),u,w:cut.w,d:.5,h:2.61}]})
  const after=view.slots[0].plan
  assert.equal(after.items[0].intact.centre,null)
  assert.deepEqual(after.items[1].intact,before)
})
