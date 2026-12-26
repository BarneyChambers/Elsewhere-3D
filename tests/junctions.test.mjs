import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {anchors,site} from '../Elsewhere/src/network.js'
import {add,centerBox,dist,dot,inShape,line,normal,point,rect,sub,tile,width} from '../src/geo.js'
import {droppedKerb} from '../src/active-street.js'
import {planJunctions,touchesJunction} from '../src/junctions.js'
import {signalPlan} from '../src/signals.js'
import {streetFeatures} from '../src/street-lots.js'
import {roadContact} from '../src/road-grip.js'
import {roadSpace} from '../src/roadside.js'
import {Space} from '../src/space.js'
import {Land} from '../src/tiles.js'
import {paint} from '../src/ground.js'

const origin=[0,0],box=centerBox(origin,64)
const main=line('main',[[-70,0],[2,0],[70,0]],{highway:'secondary',width:8,maxspeed:'50'})
const side=(tags={},p=[[0,-40],[0,40]])=>line('side',p,{highway:'residential',width:6,surface:'brick',...tags})

test('a crossroads follows both widths, including a grade sample inside the turn',()=>{
  const fs=[main,side()],before=structuredClone(fs)
  const [j]=planJunctions(fs,box)
  assert.equal(j.corners.length,4)
  assert.equal(j.arms.filter(a=>a.mark==='yield').length,2)
  for(const c of j.corners){
    for(const p of c.p)assert.ok(Math.abs(dist(c.centre,p)-c.r)<1e-6)
    const [a,b]=[c.p[0],c.p.at(-1)].sort((a,b)=>Math.abs(a[0])-Math.abs(b[0]))
    assert.ok(Math.abs(Math.abs(a[0])-3)<1e-6&&Math.abs(Math.abs(b[1])-4)<1e-6)
  }
  assert.ok(inShape([3.3,4.3],j))
  assert.ok(!touchesJunction([j],[5,6]))
  assert.ok(touchesJunction([j],[5,6],2))
  assert.deepEqual(fs,before)
})

test('T junctions keep the far kerb and only mark incoming lanes',()=>{
  const stem=side({oneway:'yes'},[[0,-40],origin])
  const [j]=planJunctions([main,stem],box)
  assert.equal(j.corners.length,2)
  assert.equal(j.box[3],4)
  assert.equal(j.arms.filter(a=>a.mark==='yield').length,1)
  const [out]=planJunctions([main,side({oneway:'-1'},stem.p)],box)
  assert.ok(!out.arms.some(a=>a.mark))
  const lights=point('lights',origin,{highway:'traffic_signals'})
  const [lit]=planJunctions([main,stem,lights],box)
  assert.ok(lit.arms.every(a=>a.mark==='stop'))
})

test('separate levels, driveways, paths and near misses do not interrupt the road',()=>{
  for(const tags of [{bridge:'yes'},{layer:'1'},{tunnel:'yes'},{highway:'service'},{highway:'footway'},
    {highway:'motorway'},{junction:'roundabout'},{surface:'gravel'},{access:'private'}])
    assert.deepEqual(planJunctions([main,side(tags)],box),[])
  assert.deepEqual(planJunctions([main,side({},[[0,-55],[0,-7]])],box),[])
})

test('E37 and the parallel street get separate kerb returns across the old bridge seam',()=>{
  const world=new World('Hollow-ULRIC6'),here=[2620653,-9941376],box=centerBox(here,48)
  const fs=streetFeatures(world,box),junctions=planJunctions(fs,box)
  const major=junctions.find(j=>inShape(here,j)),local=junctions.find(j=>inShape([2620674,-9941373],j))
  assert.ok(major&&local&&major!==local)
  assert.equal(major.surface,'concrete')
  assert.equal(major.corners.length,4)
  assert.equal(local.corners.length,4)
  assert.ok(!major.p.some(p=>inShape(p,local)))
  assert.ok(!local.p.some(p=>inShape(p,major)))
  const stops=major.arms.filter(a=>a.mark==='stop')
  assert.equal(stops.length,2)
  for(const a of stops){
    assert.ok(a.walk&&a.w<4&&a.line>9&&a.line<a.depth)
    assert.ok(a.sign&&!touchesJunction(junctions,a.sign,.45))
  }
  assert.equal(major.arms.filter(a=>a.w===9&&!a.mark&&a.opening>3.55&&a.opening<a.depth).length,2)
  assert.equal(local.arms.filter(a=>a.mark==='yield'&&a.crosswalk+1<a.line).length,2)
  assert.ok(local.corners.every(c=>c.ramp))
})

test('the motorway opening is local to the dry span and identical across sector boundaries',()=>{
  const motorway=line('road',[[63,-100],[63,100]],{highway:'motorway',lanes:'4'})
  const dry=line('dry',[[38,0],[88,0]],{highway:'tertiary',bridge:'yes',layer:'1',maxspeed:'50'})
  const wet=line('other',[[20,27],[100,27]],{highway:'secondary',bridge:'yes',layer:'1'})
  const stream=line('water',[[41,22],[41,32]],{waterway:'stream'})
  const road=line('straight',[[0,-28],[120,-28]],{highway:'secondary'})
  const fs=streetFeatures({query:()=>[dry,motorway,wet,stream,road]},box)
  const left=planJunctions(fs,box),right=planJunctions(fs,centerBox([128,0],64))
  assert.equal(left.length,1)
  assert.ok(inShape([63,0],left[0]))
  assert.deepEqual(left,right)
})

test('a skew turn straddling a sector edge has one surface on both sides',()=>{
  const fs=[main,side({},[[43,-40],[83,40]])]
  const [a]=planJunctions(fs,box),[b]=planJunctions(fs,centerBox([128,0],64))
  assert.deepEqual(a,b)
  assert.ok(a.box[0]<64&&a.box[2]>64)
  assert.ok(a.corners.some(c=>c.start>7))
})

test('the rounded turn clears a parked car’s nose and leaves other decks alone',()=>{
  const fs=[main,side()],junctions=planJunctions(fs,box)
  const clear=roadSpace({fs,box,junctions})
  assert.equal(clear([6.7,2.7],1,'main',2),false)
  assert.equal(clear([8,2.7],1,'main',2),true)
  const deck={env:{},roads:[side()],features:[],junctions}
  const space={get:()=>deck,height:()=>0}
  assert.equal(roadContact(space,[0,5],false,false,0).grip,1)
  assert.equal(roadContact(space,[0,5],false,false,5).label,'Brick')
})

test('Calle de la Vega has a clear asphalt turn, with paving stones retained up the side street',()=>{
  const land=new Land(new World('Salt-1X5H1H9')),space=new Space()
  const centre=[3227742.702,-8911158.064],corner=[3227747.03462,-8911163.44767]
  const d=land.generate(...centre.map(tile),0,'explore')
  space.add(d)
  const turn=d.junctions.find(j=>inShape(centre,j))
  assert.ok(inShape(corner,turn))
  assert.equal(roadContact(space,corner,false,false,space.height(corner)).grip,1)
  assert.equal(roadContact(space,corner,true,false).name,'snow')
  const beyond=[3227739.54,-8911136.7]
  assert.equal(roadContact(space,beyond,false,false).label,'Paving')
  assert.ok(!d.vehicles.some(v=>inShape(v.p,turn)))
  assert.ok(!d.scenery.some(f=>inShape(f.p,turn)))
  assert.deepEqual(land.generate(...centre.map(tile),0,'explore','near'),d.near)
})

test('six approaches at Northwick share one turning surface and a continuous fork across sectors',()=>{
  const world=new World('Halcyon')
  const fs=streetFeatures(world,centerBox(origin,464)),north=centerBox([0,-128],64)
  const here=planJunctions(fs,box).find(j=>inShape(origin,j))
  const next=planJunctions(fs,north).find(j=>inShape(origin,j))
  assert.ok(here)
  assert.deepEqual(next,here)
  assert.equal(here.arms.length,6)
  assert.equal(here.corners.length,6)
  assert.equal(here.surface,'fresh_asphalt')
  const pairs=here.arms.filter(a=>a.fork)
  assert.equal(pairs.length,1)
  const [a]=pairs,b=here.arms[(here.arms.indexOf(a)+1)%here.arms.length]
  assert.ok(a.depth>86&&a.depth<99)
  assert.equal(a.edges[1],a.depth)
  assert.equal(b.edges[0],b.depth)
  assert.ok(a.edges[0]<16&&b.edges[1]<16)
  assert.equal(b.mark,undefined)
  assert.ok(fs.some(f=>f.tags.highway==='traffic_signals'&&(f.controls||f.p).some(p=>dist(p,origin)<.5)))
  assert.equal(a.mark,'stop')
  assert.ok(a.line<17)
  const {u,split}=a.fork
  assert.ok(split>55&&split<a.depth-10)
  const at=x=>[u[0]*x,u[1]*x]
  for(const x of [0,45,69,74,85])assert.ok(inShape(at(x),here))
  // The sharp inside edges would cross around 87 m. A short rounded
  // island nose closes the taper just beyond that mathematical point.
  const island=here.corners.find(c=>c.fork)
  const tip=dist(origin,island.centre)-island.r
  assert.ok(tip>87&&tip<94)
  assert.ok(inShape(at(tip-.2),here))
  assert.ok(!inShape(at(tip+.2),here))
  const land=new Land(world),space=new Space()
  const left=land.generate(0,0,0,'explore'),right=land.generate(0,-1,0,'explore')
  for(const d of [left,right])space.add(d)
  const inside=d=>d.junctions?.find(j=>inShape(origin,j))
  assert.deepEqual(inside(left),inside(right))
  assert.deepEqual(inside(left)?.p,here.p)
  for(const x of [69,74]){
    const q=at(x)
    assert.equal(roadContact(space,q,false,false,space.height(q)).grip,
      roadContact(space,origin,false,false,space.height(origin)).grip)
  }
  assert.ok(!left.vehicles.some(v=>inShape(v.p,here)))
  assert.ok(!left.scenery.some(f=>inShape(f.p,here)))
})

test('a narrow shared stem must fit both straight lengths and stay on the same level',()=>{
  const lane=(id,x,z,extra={})=>line(id,[[0,0],[x,z]],{highway:'tertiary',width:7,lanes:'2',maxspeed:'40',...extra})
  const side=lane('left',-5,-120),branch=(length=120,extra)=>lane('right',length/24,-length,extra)
  const unbroken=[side,branch(),main]
  const turn=fs=>planJunctions(fs,box).find(j=>inShape(origin,j))
  const clean=turn(unbroken)
  assert.ok(clean?.arms.some(a=>a.fork))
  assert.deepEqual(turn(unbroken.slice().reverse()),clean)
  const sampled=branch()
  sampled.p.splice(1,0,[25/24,-25],[66/24,-66])
  const graded=turn([side,sampled,main])
  assert.equal(graded?.p.length,clean.p.length,'a straight grade sample is not the end of an approach')
  assert.ok(graded.p.every((p,i)=>dist(p,clean.p[i])<1e-8))
  sampled.p[1]=[3,-25]
  assert.ok(!turn([side,sampled,main])?.arms.some(a=>a.fork),'a real turn ends the shared approach')
  assert.ok(!turn([side,branch(28),main])?.arms.some(a=>a.fork))
  for(const t of [{tunnel:'yes'},{bridge:'yes'},{layer:'1'},{oneway:'yes'},{lanes:'3'},{surface:'dirt'}])
    assert.ok(!turn([side,branch(120,t),main])?.arms.some(a=>a.fork))
  const cut=line('crossing',[[-7,-52],[15,-52]],{highway:'residential',width:6})
  assert.ok(!turn([...unbroken,cut])?.arms.some(a=>a.fork))
})

test('two opposing long forks share their straight length across the survey boundary',()=>{
  const tags={highway:'tertiary',width:7,lanes:'2',maxspeed:'40'}
  const p=[0,6],end=[6.9,224.5]
  const fs=[line('left',[p,[-end[0],end[1]]],tags),line('right',[p,end],tags),
    line('main',[[-120,6],[120,6]],{highway:'secondary',width:8,lanes:'2'}),line('north',[p,[0,-140]],tags),
    line('far1',[end,[11,152]],tags),line('far2',[end,[69,231]],tags)]
  const near=(roads,z)=>planJunctions(roads,centerBox([0,z],192)).find(j=>inShape([0,-.5],j))
  assert.ok(near(fs.slice(0,4),-192)?.arms.some(a=>a.fork))
  assert.equal(near(fs,192),undefined)
  assert.equal(near(fs,-192),undefined)
})

test('the Yeniçay fan and the next crossing share one strip across the sector boundary',()=>{
  const world=new World('Ember-WHZPMV'),p=[8221301.751397833,-12566051.5950139]
  const fs=streetFeatures(world,centerBox(p,451))
  const plans=planJunctions(fs,centerBox(p,95))
  const here=plans.find(j=>inShape(p,j))
  const next=plans.find(j=>inShape(add(p,[-48.48,21.90]),j))
  assert.ok(here&&next&&here!==next)
  assert.ok(inShape(add(p,[-1.35,-.87]),here))
  assert.ok(inShape(add(p,[-41.93,21.97]),next))
  assert.equal(here.arms.find(a=>a.fan).fan.count,3)
  assert.equal(next.arms.find(a=>a.fan).fan.count,2)
  assert.equal(here.surface,next.surface)
  assert.equal(here.corners.filter(c=>c.fork).length,2)
  const a=here.arms.find(a=>a.shared),b=next.arms.find(a=>a.shared)
  assert.ok(a.divider&&b.divider)
  // Both outside kerbs and the double yellow meet at the same cut.
  for(const side of [-1,0,1]){
    const end=(r,k)=>add(add(r.origin,r.u,r.depth),normal(r.u),k*r.w)
    assert.ok(dist(end(a,side),end(b,-side))<1e-6)
  }
  const west=planJunctions(fs.slice().reverse(),centerBox([8221184,-12566016],64))
  assert.deepEqual(west.find(j=>inShape(next.centre,j))?.p,next.p)
  const light=fs.find(f=>f.tags.highway==='traffic_signals'&&dist(f.p[0],p)<.1)
  const posts=signalPlan(light,fs,plans)
  const {branch}=here.arms.find(a=>a.fan)
  const heads=posts.filter(r=>dot(r.u,normal(branch.u))>.999)
  assert.equal(heads.length,2)
  assert.equal(heads[0].timing,heads[1].timing)
  for(const post of posts)assert.ok(!touchesJunction(plans,post.p,.55))
  for(const {origin,u,depth} of [...here.arms,...next.arms]){
    for(let x=1;x<depth-.1;x+=.75)assert.ok(touchesJunction([here,next],add(origin,u,x)))
  }
})

function wideFork(tags={}){
  const arm=(id,y,t={})=>line(id,[origin,[20,20*y],[155,155*y]],
    {highway:'primary',width:9,lanes:2,...t})
  return [arm('left',-.23),arm('middle',0,{width:10.5,highway:'trunk',...tags}),arm('right',.27),
    line('west',[origin,[-60,0]],{highway:'tertiary',width:7}),side(),point('lights',origin,{highway:'traffic_signals'})]
}

test('wide forks look through straight samples but respect levels, direction, lanes and intervening turns',()=>{
  const fan=fs=>planJunctions(fs,box).find(j=>inShape(origin,j))?.arms.find(a=>a.fan)
  assert.equal(fan(wideFork()).fan.count,3)
  for(const tags of [{bridge:'yes'},{tunnel:'yes'},{layer:1},{oneway:'yes'},{lanes:4},{surface:'gravel'}])
    assert.equal(fan(wideFork(tags)),undefined)
  assert.equal(fan([...wideFork(),side({},[[24,-1],[24,2]])]),undefined)
})

function recordPaint(t){
  const records=[]
  globalThis.Path2D=class{
    points=[]
    moveTo(...p){this.points.push(p)}
    lineTo(...p){this.points.push(p)}
    closePath(){}
    bezierCurveTo(...p){this.points.push(p.slice(0,2),p.slice(2,4),p.slice(4))}
  }
  globalThis.OffscreenCanvas=class{
    getContext(){return this}
    save(){} restore(){} beginPath(){} setTransform(){} fillRect(){} setLineDash(){}
    fill(p){records.push({ink:this.fillStyle,points:p.points})}
    stroke(p){records.push({ink:this.strokeStyle,points:p.points,size:this.lineWidth})}
    getImageData(){return {data:new Uint8ClampedArray(64)}}
    isContextLost(){return true}
  }
  t.after(()=>{delete globalThis.OffscreenCanvas;delete globalThis.Path2D})
  return records
}

test('a three-road fan has just one centre divider and two broken guides after resurfacing',t=>{
  const records=recordPaint(t),fs=wideFork(),junctions=planJunctions(fs,box)
  const j=junctions.find(j=>inShape(origin,j)),{branch}=j.arms.find(a=>a.fan)
  paint({origin,box,fs,shadows:[],junctions,env:{biome:'grass'}},4)
  const index=records.findLastIndex(s=>!s.size&&s.points.length===j.p.length)
  assert.ok(index>=0)
  const ink=records.slice(index+1)
  const dividers=ink.filter(s=>s.size===.52)
  assert.equal(dividers.length,1)
  assert.equal(ink.filter(s=>s.points.length===4&&s.size===.186).length,2)
  assert.deepEqual(dividers[0].points[0],add(branch.origin,branch.u,branch.line))
  assert.ok(dividers[0].points.every(p=>dist(p,origin)>6))
})

test('fork paint covers the original dividers and continues the same two outer lines across a tile boundary',t=>{
  const records=recordPaint(t)
  const roads=[-5,5].map(x=>line('fork/'+x,[[0,0],[x,-120]],{highway:'tertiary',width:7,lanes:'2'}))
  const fs=[...roads,main]
  function afterFill(z){
    const o=[0,z],bounds=centerBox(o,64),junctions=planJunctions(fs,bounds)
    records.length=0
    paint({origin:o,box:bounds,fs,shadows:[],junctions,env:{biome:'grass'}},4)
    const end=records.findLastIndex(s=>!s.size&&s.points.length===junctions[0].p.length)
    assert.ok(end>0)
    return records.slice(end+1).map(s=>({...s,points:s.points.map(([x,y])=>[x,Math.round((y+z)*1e6)/1e6])}))
  }
  const strokes=afterFill(0)
  assert.deepEqual(afterFill(-128),strokes)
  const across=strokes.filter(s=>s.points.some(p=>p[1]<-64)&&s.points.some(p=>p[1]>-64))
  assert.equal(across.filter(s=>s.size===.18).length,2)
  const guides=strokes.filter(s=>s.size===.202)
  assert.equal(guides.length,3)
  const branches=guides.filter(s=>s.points.length===4)
  assert.equal(branches.length,2)
  assert.deepEqual(branches[0].points[0],branches[1].points[0])
  assert.ok(branches[0].points[3][0]*branches[1].points[3][0]<0)
})

test('the junction solver can still wrap all four crossings when no island is available',()=>{
  const world=new World('Salt-1XQQGTC'),p=[3725679,-4977957]
  // Replay the six approaches before the town cuts its new ring.
  // The developed street, with traffic, has its own driving test.
  const box=centerBox(p,380),town=site(world,0,70,-93),source=world.query(box,19)
  const end=source.find(f=>f.circle).circle
  const hosts=new Set(end.arms.map(a=>a.host))
  const original=[...world.townPlan(town).plan,...anchors(world,town)].filter(f=>hosts.has(f.id))
  const other=source.filter(f=>!f.rotary&&!hosts.has(f.id.split('/circle/')[0]))
  const fs=streetFeatures(world,box,19,[...other,...original])
  const roads=fs.filter(f=>f.kind==='line'&&f.tags.highway&&width(f.tags)>4)
  const paths=roads.map(f=>structuredClone(f.p))
  const where=(x,y)=>[p[0]+x,p[1]+y]
  const crossings=[[-1.42,2.55],[-1.47,2.38],[-1.38,2.42],[-.35,-.87]].map(([x,y])=>where(x,y))
  const nearby=planJunctions(fs,centerBox(p,64))
  const hits=nearby.filter(j=>crossings.some(q=>inShape(q,j)))
  assert.equal(hits.length,1)
  const j=hits[0]
  assert.equal(j.arms.length,6)
  assert.equal(j.corners.length,6)
  assert.equal(j.arms.filter(a=>a.mark==='yield').length,2)
  assert(crossings.every(q=>inShape(q,j)))
  assert.deepEqual(roads.map(f=>f.p),paths)
  // A displaced side street should still meet its own tangent, down to
  // the kerb construction tolerance. A centre averaged between nodes fails.
  for(const [i,a] of j.arms.entries()){
    const left=j.corners.at(i-1).p.at(-1),right=j.corners[i].p[0]
    const side=q=>dot(sub(q,a.origin),normal(a.u))
    assert(Math.abs(side(left)+a.w)<.001)
    assert(Math.abs(side(right)-a.w)<.001)
    assert(a.depth<=a.span)
    assert(inShape(add(a.origin,a.u,a.depth-.16),j))
  }
  for(const dx of [-64,64]){
    const adj=planJunctions(fs,centerBox(where(dx,0),64))
    assert.deepEqual(adj.find(k=>inShape(crossings[0],k)),j)
  }
  const lights=nearby.find(j=>inShape(where(-28.14,-10.11),j))
  assert(lights.arms.some(a=>a.bend))
  assert(lights.arms.every(a=>a.mark==='stop'))
  assert(nearby.every(k=>k===j||!k.p.some(q=>inShape(q,j))))
  assert.equal(roadSpace({fs,box:centerBox(p,64),junctions:nearby})(where(-1,2),1),false)
  const deck={env:{},roads,features:[],junctions:nearby}
  for(const q of crossings){
    const contact=roadContact({get:()=>deck,height:()=>0},q,false,false,0)
    assert.equal(contact.label,'Worn asphalt')
  }
})

test('tactile plates follow the recessed kerb returns instead of floating in the lanes',()=>{
  const world=new World('Salt-1XQQGTC'),p=[3725679,-4977957]
  const fs=streetFeatures(world,centerBox(p,380)),junctions=planJunctions(fs,centerBox(p,64))
  let count=0
  for(const j of junctions)for(const [key,end] of j.landings||[]){
    if(dist(j.centre,p)>46)continue
    const f=fs.find(f=>f.id===key)
    assert.ok(f&&end)
    assert(inShape(f.p[0],j))
    const tile={junctions,base:{drape(_tile,p,u,y,w,d){
      count++
      assert.ok(dist(p,end.centre)<.001&&w>.5&&w<=1.76)
      assert.ok(rect(p,u,w,d).every(q=>!touchesJunction(junctions,q)))
    }},near:{drape(){}}}
    droppedKerb(tile,f)
    assert(j.corners.some(c=>c.ramp&&dist(c.ramp.p,end.centre)<1))
  }
  assert(count>=4)
})

test('staggered streets must connect by an actual short road at the same level',()=>{
  const west=line('west',[[-60,0],[65,0]],{highway:'tertiary',width:7})
  const first=line('first',[[0,-47],origin],{highway:'residential',width:6.6})
  const other=(x,y,extra={})=>line('other',[[x,y],[x,51]],{highway:'residential',width:6.6,...extra})
  const find=last=>planJunctions([west,first,last],box)
  assert.equal(find(other(3,0))[0].arms.length,4)
  assert.equal(find(other(3,1))[0].arms.length,3)
  assert.equal(find(other(3,0,{bridge:'yes'}))[0].arms.length,3)
  assert.equal(find(other(3,0,{tunnel:'yes'}))[0].arms.length,3)
  assert.equal(find(other(21,0)).length,2)
})

test('an unseen junction past a bend cannot borrow space from the adjacent turn',()=>{
  const world=new World('Halcyon')
  const p=[584572.58,25224143.90],q=[584585.02,25224144.56]
  const fs=streetFeatures(world,centerBox(p,352))
  const turns=planJunctions(fs,centerBox(p,64))
  const ordinary=turns.find(j=>inShape(p,j))
  assert.ok(ordinary&&!inShape(q,ordinary))
  for(const k of turns)if(k!==ordinary)assert.ok(!k.p.some(point=>inShape(point,ordinary)))
})
