import test from 'node:test'
import assert from 'node:assert/strict'
import {centerBox,bounds,dist,GRID,HALF,SIZE,surface,tileAt} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {buildRiverBridge,riverCamera,riverCrossings} from '../src/river-bridges.js'
import {supportPoint} from '../src/levels.js'
import {Space} from '../src/space.js'

const near=(a,b)=>assert.ok(Math.abs(a-b)<.00001,a+' differs from '+b)
const finish={'elsewhere:village':'english','bridge:material':'stone'}
const lane=(id,p,tags={})=>({id,p,box:bounds(p),kind:'line',
  tags:{highway:'residential',bridge:'yes',width:'5.36',...finish,...tags}})

// Construct the same measured channel and deck survey the worker uses.
// Road in x, current in z, stage 10 m, both approaches on dry ground.
function crossing({width=12,skew=0,span=32,centre=0,tags,other=[]}={}){
  const dx=180*skew,dz=180,d=dx*dx+dz*dz
  const row={id:'brook/meadow',bounds:centerBox([centre,0],190),x:centre-dx/2,z:-90,dx,dz,u:dx/d,v:dz/d,
    left:{width,datum:10},right:{width,datum:10}}
  const f=lane('village/bridge/45',[[centre-span/2,0],[centre+span/2,0]],tags)
  const fs=[f,...other]
  const decks=riverCrossings({height:()=>13},fs,[row],row.bounds)
  return {plan:decks.get(f.id),centre,width,skew,row,fs}
}

function draw({plan,centre,width,skew,row,fs,bankGrade=0},Mesh=Batch,origin=[0,0],owns=p=>tileAt(p)===tileAt(origin)){
  const heights=new Float32Array((GRID+1)**2),riverDepth=new Float32Array(heights.length)
  const box=centerBox(origin,HALF)
  for(let i=0;i<heights.length;i++){
    const x=box[0]+(i%(GRID+1))*SIZE/GRID,z=box[1]+Math.floor(i/(GRID+1))*SIZE/GRID
    const gap=Math.abs(x-centre-z*skew)/Math.hypot(1,skew)-width/2
    const rise=Math.max(-1.4,Math.min(3,gap*.4+bankGrade*z))
    heights[i]=10+rise
    riverDepth[i]=-rise
  }
  const tile={key:tileAt(origin),origin,box,base:new Mesh(origin),near:new Mesh(origin),owns,solids:[],
    fs,paths:fs,tracks:[],blocks:[],features:fs,rooms:[],wrecks:[],doors:[],shore:new Uint8Array(SIZE*SIZE),
    heights,riverDepth,riverRows:[row],crossings:[plan.surface],solid(a,b,y,h,door,r){this.solids.push({a,b,y,h,door,r})}}
  buildRiverBridge(tile,plan,face=>face)
  return tile
}

test('only the paired village and stone tags select a masonry bridge, preserving the road survey',()=>{
  const stone=crossing(),{vault,...surface}=stone.plan.surface
  const d=draw(stone)
  assert.equal(vault.arches.length,3)
  for(const tags of [{'elsewhere:village':undefined},{'elsewhere:village':'other'},{'bridge:material':undefined}]){
    const ordinary=crossing({tags})
    assert.equal(ordinary.plan.shire,undefined)
    assert.deepEqual(ordinary.plan.surface,surface)
    assert.deepEqual(draw(ordinary).riverRoad,d.riverRoad)
  }
  assert.equal(crossing({width:4,span:22}).plan.surface.vault.arches.length,1)
  assert.equal(crossing({width:32,span:52}).plan.surface.vault.arches.length,5)
  const side=lane('branch',[[0,0],[14,15]])
  const junction=crossing({other:[side]})
  assert.ok(junction.plan.shire)
  assert.equal(junction.plan.surface.vault,undefined,'no masonry across a junction over water')
  const space=new Space()
  space.add(draw(junction))
  assert.equal(space.solid([0,0],space.height([0,0])),false)
})

test('the river follows the skew barrel beneath an uninterrupted dry walk and a solid parapet',()=>{
  for(const skew of [0,.57,-.41]){
    const road=crossing({span:40,skew}),d=draw(road),space=new Space()
    space.add(d)
    const {surface}=road.plan
    for(let i=-19;i<=19;i++){
      const p=[i,0],y=supportPoint(surface,p)
      assert.equal(space.height(p),y)
      assert.equal(space.water(p,y),false)
      assert.equal(space.solid(p,y,.86,1.7),false)
    }
    assert.equal(space.solid([0,surface.r-.1],space.height([0,0])),true)
    const a=[-6*skew,-6],water=9.11
    assert.ok(space.water([0,0],water))
    assert.ok(dist(space.move(a,[12*skew,12],water),[6*skew,6])<.0001)
    assert.equal(space.solid([0,0],water),false)
    const [,centre,right]=surface.vault.arches
    const pier=(centre.half+right.x-right.half)/2
    assert.ok(space.solid([pier,0],water),'pier is tangible under the road')
  }
})

test('two close diagonal crossings only share an apron where their real decks meet',()=>{
  const {row}=crossing()
  const a=lane('Manor Way',[[-18,-17],[18,1]]),b=lane('Kingscliff Road',[[-18,-1],[18,17]])
  const decks=riverCrossings({height:()=>13},[a,b],[row],row.bounds)
  for(const f of [a,b]){
    const plan=decks.get(f.id)
    assert.equal(plan.joins.length,0)
    assert.equal(plan.surface.vault.arches.length,3)
  }
})

test('a low dry approach allows individual crowns below the actual grade without lowering the main opening',()=>{
  const {row,fs}=crossing()
  const relief={height:x=>12.72-.054*x}
  const {surface}=riverCrossings(relief,fs,[row],row.bounds).get(fs[0].id)
  const {arches}=surface.vault
  const crowns=arches.map(a=>a.cy+a.radius)
  assert.ok(crowns[1]>11.84)
  assert.ok(crowns[0]>crowns[2])
  for(const [i,a] of arches.entries())for(const x of [a.x-a.half-.45,a.x,a.x+a.half+.45]){
    const deck=supportPoint(surface,[x,0])
    assert.ok(crowns[i]+surface.slab<deck)
  }
})

test('a low stone span clears a swimmer without lifting the bearings or steepening the road past 10.5%',()=>{
  // Hartfield Road at Barnwell. Both dry banks lie just below the surveyed
  // river datum. A uniform lift once left only 87 cm beneath this slab.
  const skew=.48,site=crossing({width:6.73,span:26.56,skew})
  const {row,fs}=site,relief={height:x=>9.849+x*.001}
  const plan=f=>riverCrossings(relief,[f],[row],row.bounds).get(f.id)
  const ordinary=plan(lane('ordinary',fs[0].p,{'bridge:material':undefined})).surface
  const stone=plan(fs[0]),{surface}=stone,{path,heights}=surface.structure
  assert.ok(supportPoint(ordinary,[0,0])-ordinary.slab<11)
  assert.deepEqual(path,ordinary.structure.path)
  assert.equal(surface.slab,ordinary.slab)
  for(const i of [0,-1])near(heights.at(i),ordinary.structure.heights.at(i))
  let previous
  for(let i=1;i<path.length;i++){
    const grade=(heights[i]-heights[i-1])/dist(path[i],path[i-1])
    assert.ok(Math.abs(grade)<=.105001)
    if(i>1)assert.ok(Math.abs(grade-previous)<=.08)
    previous=grade
  }
  const space=new Space(),ref=10-.72
  space.add(draw({...site,plan:stone}))
  const a=[-5*skew,-5],b=[5*skew,5]
  for(let i=-20;i<=20;i++){
    const p=[i*skew/4,i/4]
    assert.ok(space.water(p,ref))
    assert.equal(space.solid(p,ref,.33,1.74),false)
  }
  assert.ok(dist(space.move(a,[10*skew,10],ref,.33,1.74),b)<.0001)
  assert.ok(space.solid([0,0],ref,.33,2.1),'the raised slab still blocks taller objects')
})

test('the crown meets both streets without a steep first or last ramp',()=>{
  const {row,fs}=crossing({width:9,span:28})
  for(const sign of [1,-1]){
    const relief={height:x=>12.21+sign*.046*x}
    const make=f=>riverCrossings(relief,[f],[row],row.bounds).get(f.id).surface
    const old=make(lane('without-stone',fs[0].p,{'bridge:material':undefined}))
    const deck=make(fs[0]),{heights,path}=deck.structure
    const grades=s=>s.structure.heights.slice(1).map((h,i)=>
      Math.abs(h-s.structure.heights[i])/dist(path[i+1],path[i]))
    assert.ok(Math.max(...grades(old))>.12)
    assert.ok(Math.max(...grades(deck))<=.105001)
    for(const i of [0,-1])near(heights.at(i),old.structure.heights.at(i))
    assert.ok(supportPoint(deck,[0,0])-deck.slab>=12.12)
  }
})

test('head clearance, vertical rays and rising camera agree at the crown and the haunch',()=>{
  const road=crossing(),d=draw(road),space=new Space()
  space.add(d)
  const a=road.plan.surface.vault.arches[1]
  for(const i of [(a.stones-1)/2,a.stones-2]){
    const angle=j=>a.angle*(2*j/a.stones-1)
    const x=a.radius*(Math.sin(angle(i))+Math.sin(angle(i+1)))/2
    const y=a.cy+a.radius*(Math.cos(angle(i))+Math.cos(angle(i+1)))/2
    const p=[x,0]
    near(space.ceiling(p,10),y)
    near(space.cast(p,10,p,15,0)*5+10,y)
    near(riverCamera(space,p,10,p,5,1)*5+10.2,y)
    assert.ok(space.ceiling(p,10,.18)<=y+.0001)
    assert.equal(space.ceiling(p,space.height(p)),Infinity)
  }
})

test('both passes reproduce the full stonework and waterside planting across an ownership seam',()=>{
  const road=crossing({centre:64})
  const left=draw(road),right=draw(road,Batch,[128,0])
  const full=draw(road,Batch,[64,0],()=>true),layout=draw(road,BatchLayout,[64,0],()=>true)
  assert.equal(left.solids.length+right.solids.length,full.solids.length)
  const textures=new Set()
  for(const pass of ['base','near']){
    assert.equal(left[pass].n+right[pass].n,full[pass].n)
    assert.equal(full[pass].n,layout[pass].n)
    assert.equal(full[pass].indices.length,layout[pass].indices.length)
    const {data,indices}=full[pass].bake()
    assert.ok(data.every(Number.isFinite))
    assert.ok(indices.every(i=>i<full[pass].n))
    for(let i=8;i<data.length;i+=STRIDE)textures.add(data[i])
  }
  for(const t of [T.limestone,T.dressedStone,T.weeds])assert.ok(textures.has(t))
})

test('coping follows every station and the pitched pier caps have no triangles on the masonry face',()=>{
  const site=crossing(),{surface:deck}=site.plan
  const {data,indices}=draw(site).base.bake()
  for(const side of [-1,1]){
    const joints=[],joins=new Set()
    for(let i=0;i<data.length;i+=STRIDE){
      if(data[i+8]!==T.dressedStone)continue
      const x=data[i],d=side*data[i+2]-deck.r,h=data[i+1]-supportPoint(deck,[x,0])
      if(Math.abs(d+.024)<.00001&&Math.abs(h-.831)<.00001)joins.add(x.toFixed(4))
      if(d>-.031&&d<-.022&&h>.971&&h<.976)joints.push(x)
    }
    for(const [x] of deck.structure.path)assert.ok(joins.has(x.toFixed(4)))
    assert.ok(joints.length>28,'the groove is part of the coping itself')
  }
  for(let i=0;i<indices.length;i+=3){
    const face=[indices[i],indices[i+1],indices[i+2]].map(k=>k*STRIDE)
    if(data[face[0]+8]!==T.dressedStone)continue
    assert.equal(face.every(k=>Math.abs(Math.abs(data[k+2])-deck.r)<.00001&&
      data[k+1]<supportPoint(deck,[data[k],0])-.03),false,'cap flush against the wall')
  }
})

test('the ends of the coping stones on the stream bank bed into the rising turf',()=>{
  const site=crossing(),d=draw({...site,bankGrade:.029})
  const {data}=d.base.bake()
  let ends=0
  for(let i=0;i<data.length;i+=STRIDE){
    const x=Math.abs(data[i]),z=data[i+2]
    if(Math.abs(z)<site.plan.surface.r+.21||data[i+8]!==T.dressedStone||
      Math.abs(x-site.width/2-.658)>.00001)continue
    const grade=surface(d.heights,d.origin,Math.sign(data[i])*(site.width/2+.795),z)
    assert.ok(data[i+1]-grade>.023&&data[i+1]-grade<.14)
    ends++
  }
  assert.ok(ends>=16)
})
