import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {add,centerBox,centroid,dist,middle,rect,sub} from '../src/geo.js'
import {civicBuilding} from '../src/civic-buildings.js'
import {cityRoof} from '../src/city-roofs.js'
import {architecture,massing} from '../src/regions.js'
import {roofPlan} from '../src/roofline.js'
import {russianCivic} from '../src/russian-civic.js'
import {Space} from '../src/space.js'
import {streetFeatures} from '../src/street-lots.js'
import {Land} from '../src/tiles.js'
import {campusShade} from '../src/venues/campus.js'
import {education} from '../src/venues/education.js'
import {overviewVenue} from '../src/venues/sites.js'
import {buildVenue,rectangle,venueSkyline} from '../src/venues/structure.js'
import {worship} from '../src/venues/worship.js'

const town={city:{lang:'ru'}},world={s:1636},origin=[4536752.1,-2268189.6]
const tags={building:'church',amenity:'place_of_worship',religion:'christian',name:'Храм «Громовка»'}
function parcel(id,w,d,t=tags){
  const p=rect(origin,[.6,.8],w,d)
  p.splice(1,0,middle(p[0],p[1]))
  return {kind:'area',id,p,tags:t}
}
function skyline(hall,top,p){
  const points=[],indices=[]
  venueSkyline(hall,top,p,(...v)=>points.push(v)-1,indices)
  assert(indices.length&&indices.every(i=>i>=0&&i<points.length))
  assert(points.every(v=>v.every(Number.isFinite)))
  return points
}
function mesh(hall,C=Batch){
  const reserved=[],base=new C(origin),near=new C(origin)
  buildVenue({base,near},hall,14,(...args)=>reserved.push(args),{})
  return {base,near,reserved}
}
const key=(x,y,z)=>[x,y,z].map(Math.fround).join()
function vertices(data){
  const set=new Set()
  for(let i=0;i<data.length;i+=STRIDE)set.add(key(data[i],data[i+1],data[i+2]))
  return set
}

test('Russian Christian churches retain mapped denominations, specialist parcels and materials',()=>{
  const f=parcel('ordinary',31,13)
  const local=(changes,details={})=>{
    const g={...f,...details,tags:{...tags,...changes}},plan=roofPlan(g)
    const fixture=plan.main
    const hall=civicBuilding(world,g,town,plan)
    if(!hall)assert.equal(plan.main,fixture)
    return hall
  }
  for(const changes of [{denomination:'catholic'},{religion:'muslim'},{building:'synagogue'},
    {amenity:'museum'},{historic:'monastery'},{'roof:material':'copper'},{'building:material':'wood'}])
    assert.equal(local(changes),undefined)
  for(const details of [{abbey:{}},{campus:{}},{ghost:{}},{holes:[rect(origin,[1,0],1,2)]}])
    assert.equal(local({},details),undefined)
  assert.equal(russianCivic(world,f,null,roofPlan(f),null,{lang:'de'}),undefined)
  assert(local({denomination:'orthodox'}))
  const plan=roofPlan(f),spire=plan.main,hall=civicBuilding(world,f,town,plan)
  assert.equal(plan.main,undefined)
  assert.equal(plan.reservation,spire)
  assert.equal(plan.skin,T.seam)
  assert.deepEqual(mesh(hall).reserved,[])
  // The upper drum starts above the bell. No skin from the collar may
  // extend through the full height of the open chamber.
  const base=mesh(hall).base.bake()
  const sill=14+plan.rise+spire.r*1.543,ceiling=sill+spire.r*1.693
  for(let i=0;i<base.indices.length;i+=3){
    const heights=[0,1,2].map(j=>base.data[STRIDE*base.indices[i+j]+1])
    assert(!(Math.min(...heights)<sill-.01&&Math.max(...heights)>ceiling+.01))
  }
})

test('each parish section keeps the original roof obstacles and a matching distant cross',()=>{
  const peaks=new Set()
  for(const model of worship.slice(0,6)){
    const [w,d]=model.id==='bell-gable'?[17.98,7.54]:model.id==='stave'?[21,9]:[31,13]
    const f=parcel(model.id,w,d),plan=roofPlan(f)
    plan.main=undefined
    const site={...rectangle(f),rise:plan.rise,model}
    const hall=civicBuilding(world,f,town,plan,site)
    const geometry=mesh(hall),layout=mesh(hall,BatchLayout)
    assert.deepEqual(geometry.reserved,mesh(site).reserved)
    for(const k of ['base','near']){
      assert.equal(geometry[k].n,layout[k].n)
      assert.equal(geometry[k].indices.length,layout[k].indices.length)
      assert(geometry[k].bake().data.every(Number.isFinite))
    }
    const far=skyline(hall,14,origin),near=vertices(geometry.base.bake().data)
    const high=Math.max(...far.map(v=>v[1]))
    assert(high>14+plan.rise+3)
    assert(far.filter(v=>v[1]===high).every(v=>near.has(key(...v))))
    if(model.id==='onion')assert(far.some(v=>v[4]===79))
    peaks.add(high)
  }
  assert.equal(peaks.size,6)
})

test('school and hospital wings keep the service equipment, original covered entrance and open panes',()=>{
  for(const model of education.filter(m=>m.campus)){
    const hospital=['emergency','children'].includes(model.id)
    const f=parcel(model.id,45,22,{building:hospital?'hospital':'school'}),plan=roofPlan(f)
    const site={...rectangle(f),rise:0,model}
    const hall=civicBuilding(world,f,town,plan,site)
    const geometry=mesh(hall),original=mesh(site)
    assert.deepEqual(geometry.reserved,original.reserved)
    const data=geometry.base.bake().data,first=original.base.bake().data
    assert.deepEqual(data.slice(0,first.length),first)
    assert(data.every(Number.isFinite))
    const far=skyline(hall,14,origin)
    const sign=far.filter(v=>v[4]===79),near=vertices(data)
    assert(sign.length&&sign.every(v=>near.has(key(...v))))
    const name=hospital?'Больница «Речноречье»':'Школа «Тихицы»',door={},before={},labels=[]
    const tile={base:new Batch(),near:new Batch(),label(...args){labels.push(args[5])},h:([x,z])=>.01*(x-z)}
    const levels=hospital?4:2,windows=[]
    const wall={q:(x,z=0)=>[x,z],u:[1,0],out:[0,1],len:45,mid:22.5,front:true,cols:15,dw:1.63,
      flip:1,y:0,top:levels*3.24,dy:3.24,levels,windows}
    for(let i=0;i<wall.cols;i++)for(let j=0;j<levels;j++){
      if(!j&&i===7)continue
      windows.push({x:3*i+1.5,w:2.5,base:j*wall.dy+.81,h:1.7,level:j})
    }
    campusShade(tile,wall,name,model.id,before)
    hall.front(tile,f,{...hall,u:[1,0],v:[0,1]},wall,name,door)
    assert.deepEqual(door.awning,before.awning)
    assert.deepEqual(labels,[name])
    for(const mesh of [tile.base,tile.near]){
      const {data,indices}=mesh.bake()
      assert(data.every(Number.isFinite))
      for(let i=0;i<indices.length;i+=3){
        const p=[0,1,2].map(j=>STRIDE*indices[i+j])
        const x=p.map(j=>data[j]),y=p.map(j=>data[j+1])
        const left=Math.min(...x),right=Math.max(...x),bottom=Math.min(...y),top=Math.max(...y)
        for(const o of windows)
          assert(left>=o.x+o.w*.5-.001||right<=o.x-o.w*.5+.001||bottom>=o.base+o.h-.001||top<=o.base+.001)
      }
    }
  }
})

test('a compact school keeps both illuminated signs and the stair screen outside the usable roof',()=>{
  const f=parcel('ordinary',24.9,9.6,{building:'school'}),plan=roofPlan(f)
  const hall=civicBuilding(world,f,town,plan)
  const full=mesh(hall),near=vertices(full.base.bake().data)
  assert.deepEqual(full.reserved,[])
  const far=skyline(hall,14,origin)
  for(const side of [-1,1]){
    const face=far.filter(([x,,z])=>side*(hall.v[0]*x+hall.v[1]*z)>0)
    assert(face.every(([x,,z])=>side*(hall.v[0]*x+hall.v[1]*z)>=hall.d*.5-.001))
    const letters=face.filter(v=>v[4]===79)
    assert(letters.length>40&&letters.every(v=>near.has(key(...v))))
    const tip=Math.max(...face.map(v=>v[1]))
    assert(tip>17.751)
    assert(face.filter(v=>v[1]===tip).every(([x,,z])=>side*(hall.u[0]*x+hall.u[1]*z)<0))
  }
})

test('mapped parish, school and emergency doors lead to the same furnished upper floors after a detail reload',()=>{
  const world=new World('Salt-1XQQGTC'),land=new Land(world),space=new Space()
  for(const [i,j,id,model,obstacles] of [
    [145153,70015,'p1/1183/571/b17t8liv~b/main','onion',5],
    [140683,65086,'p1/1147/531/b1mdk3ic~baba/main',undefined,1],
    [145148,70014,'p1/1183/571/b1b4zdpu~babb/main','observatory',2],
    [-34690,75176,'p1/-283/613/b1nlcuta~aba/main',undefined,1],
    [-66284,-95156,'p0/-159/-228/b8i0nu8~aabbaaaab/main','emergency',1]
  ]){
    const tile=land.generate(i,j,0,'explore')
    space.add(tile)
    const room=tile.rooms.find(r=>r.id===id),door=tile.doors.find(d=>d.id===id)
    const f=streetFeatures(world,centerBox(tile.origin,156),16).find(g=>g.id===id)
    const regional=architecture(world,f),{levels}=massing(f)
    const plan=cityRoof(f,centroid(f.p),regional,levels)
    const site=overviewVenue(f,plan,null,regional,world.s,1024)
    const hall=civicBuilding(world,f,regional,plan,site)
    assert.equal(hall.id,model)
    assert.equal(room.venue,model)
    assert.equal(room.roofObstacles.length,obstacles)
    if(f.tags.building==='church'){
      assert.equal(room.hall,'nave')
      assert.equal(!!room.gallery,!!model)
      const far=skyline(hall,room.top,tile.origin),near=vertices(tile.base.data)
      const high=Math.max(...far.map(v=>v[1]))
      assert(far.filter(v=>v[1]===high).every(v=>near.has(key(...v))))
    }
    if(!model&&f.tags.building==='school')assert(tile.labels.some(l=>l.text==='Школа «Громино»'))
    if(model==='emergency')assert.equal(door.awning.depth,2.43)
    assert(space.solid(door.p,door.y))
    space.open.add(id)
    const a=add(door.p,door.out,1.28),b=add(door.p,door.out,-.89)
    assert(dist(space.move(a,sub(b,a),door.y),b)<.02)
    assert.equal(space.room(b,door.y).id,id)
    const upper=space.level(room,levels-1)
    assert.equal(upper.id,id+'/level/'+(levels-1))
    assert(upper.fittings.length)
    assert.deepEqual(land.generate(i,j,0,'explore','near'),tile.near)
  }
})
