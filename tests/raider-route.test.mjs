import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {Game} from '../src/game.js'
import {enterEncounter} from '../src/encounter-visits.js'
import {add,dist,dist2,heading,segDist2,sub} from '../src/geo.js'
import {openAmount,useDoor} from '../src/interaction.js'
import {newGroup,postGuard} from '../src/raid-state.js'
import {findPosts} from '../src/raider-sites.js'
import {guideRaider,raiderFooting} from '../src/raider-route.js'
import {route} from '../src/stair-frame.js'
import {flat,world} from './fixture.mjs'
import {house} from './raid-house.mjs'

const wall=(a,b,extra)=>({a,b,y:0,h:2.8,r:.085,...extra})
const aim=(p,open=true,y=0)=>({p,y,open})
function team(g,site,posts){
  const group=newGroup(site.id,site.p,site.y)
  for(const [i,p] of posts.entries()){
    const a=postGuard(g.seedInt,site,p,i)
    group.members.push(a)
    g.raids.actors.set(a.id,a)
  }
  return {g,site,group,a:group.members[0]}
}
function indoor(tile=house(),posts=[[0,-20]]){
  const g=world({},tile),site=[...g.raids.sites.values()][0]
  return team(g,site,posts??findPosts(g.space,site))
}

function step({g,site,group},goals,dt=.05,speed=3){
  g.time+=dt;g.tick++
  let all=true
  for(const [i,a] of group.members.entries()){
    const p=a.p.slice(),y=a.y,walked=a.travel,yaw=a.yaw
    const done=guideRaider(g,group,site,a,Array.isArray(goals)?goals[i]:goals,dt,speed)
    all&&=done
    const d=dist(a.p,p)
    assert.ok(d<=speed*dt+1e-7,'never exceed the walking budget')
    assert.ok(Math.abs(a.travel-walked-d)<1e-7)
    assert.ok(Math.abs(a.speed-d/dt)<1e-7)
    assert.equal(a.yaw,yaw,'aim belongs to tactics')
    if(!d)continue
    assert.equal(a.moveYaw,heading(sub(a.p,p)))
    assert.ok(Math.abs(a.y-y)<.45)
    assert.equal(raiderFooting(g,a.p,a.y),a.y)
    for(const b of group.members)if(b!==a&&Math.abs(b.y-y)<1.5)
      assert.ok(segDist2(b.p,p,a.p)>=.64**2)
  }
  return all
}
function arrive(scene,dest,seconds=16){
  for(let i=0;i<seconds*20;i++)if(step(scene,dest))return
  assert.fail('stalled at '+JSON.stringify(scene.group.members.map(a=>[...a.p,a.y]))+' heading to '+JSON.stringify(dest))
}

test('four moving guards use one real front door and clear the porch in both directions',()=>{
  const t=indoor(house(),null),{g,group,site}=t
  assert.equal(group.members.length,4)
  const posts=group.members.map(a=>aim(a.post))
  const street=group.members.map((_,i)=>aim([(i-1.5)*1.75,-10]))
  const sounds=[]
  g.sound=(name,p)=>{
    if(name==='door'){
      assert.ok(group.members.some(a=>dist(a.p,p)<1.1))
      sounds.push(p)
    }
  }
  arrive(t,street)
  assert.deepEqual(sounds,[site.p])
  assert(g.space.open.has(site.door.id))
  assert.ok(useDoor(g,site.door))
  arrive(t,posts,19)
  assert.deepEqual(sounds,[site.p,site.p])
  assert(group.members.every(a=>g.space.room(a.p,a.y)===site.room))
})

test('a shut, restricted, claimed or barricaded entrance stays solid until entry is allowed',()=>{
  const t=indoor(),{g,site,a}=t
  const f=site.door,goal=aim([0,-9],false)
  const wait=()=>{
    for(let i=0;i<95;i++){
      assert(!step(t,goal))
      assert(!g.space.open.has(f.id))
      assert(a.p[1]<-16.36)
    }
  }
  wait()
  goal.open=true
  for(const name of ['locked','roller','gate','metro','restricted']){
    f[name]=true;wait()
    delete f[name]
  }
  f.tags.access='private';wait()
  delete f.tags.access
  f.tags.locked='yes';wait()
  delete f.tags.locked
  g.homePin={p:[1,-19]};wait()
  g.homePin=null
  g.space.blocked.add(f.id);wait()
  g.space.blocked.delete(f.id)
  arrive(t,goal)
  assert.ok(g.space.open.has(f.id))
})

test('a live guard holds the passage clear while changing course in the doorway',()=>{
  const t=indoor(),{g,a,site}=t
  const goal=aim([0,-9]),f=site.door
  for(let i=0;i<90&&a.p[1]<-16.07;i++)step(t,goal)
  assert(Math.abs(a.p[1]+16)<.13)
  assert(openAmount(g,f)>.93)
  assert(!useDoor(g,f),'the player cannot close the door on a living raider')
  g.p=[0,-15.2]
  arrive(t,aim([2,-20]),4)
  assert(g.space.room(a.p,a.y)===site.room)
  g.p=[0,0]
  assert(useDoor(g,f))
  g.space.open.add(f.id)
  a.p=f.p
  a.y=3.2
  assert(useDoor(g,f),'a guard one floor up does not obstruct the entrance')
  g.space.open.add(f.id)
  a.hp=0;a.y=0
  assert(useDoor(g,f),'a body does not permanently pin a door')
})

test('a guard waiting in the path of an exit yields instead of blocking both orders',()=>{
  for(const z of [-15.28,-14.9,-16.7]){
    const t=indoor(house(),[[0,-17.45],[0,z]])
    const targets=[aim([0,-11]),aim([1,z<-16?-10:-21])]
    arrive(t,targets,11)
  }
})

test('a guard who paused to aim halfway through a doorway can resume ahead of the queue',()=>{
  const t=indoor(house(),[[0,-16.66],[0,-17.56]])
  const targets=[aim([1,-11]),aim([-1,-10])]
  t.g.space.open.add(t.site.door.id)
  for(let i=0;i<5;i++)step(t,[targets[0],null])
  for(let i=0;i<49;i++)step(t,[null,targets[1]])
  assert(Math.abs(t.a.p[1]+16)<.12)
  assert(t.group.members[1].blocked)
  arrive(t,targets,5)
})

test('a scout approaching from across the room ignores an old stopping point after a teammate leaves',()=>{
  const t=indoor(house(),[[-5.02,-16.66],[0,-16.66]])
  const targets=[aim([1,-11]),aim([-1,-10])]
  t.g.space.open.add(t.site.door.id)
  for(let i=0;i<80;i++){
    if(step(t,targets))break
    assert(!t.a.blocked,'the door has been clear since the other scout went out')
  }
  assert(dist(t.a.p,targets[0].p)<.14)
})

test('a barred front door still permits a legal exit by the back door',()=>{
  const d=house(),id='back',a=[-.78,-26],b=[.78,-26]
  d.solids.splice(1,1,wall([-6,-26],a),wall(a,b,{door:id}),wall(b,[6,-26]))
  d.doors.push({...d.doors[0],id,p:[0,-26],a,b,out:[0,-1]})
  const t=indoor(d),{g,site}=t
  g.space.blocked.add(site.door.id)
  arrive(t,aim([0,-30]))
  assert(g.space.open.has(id))
  assert(!g.space.open.has(site.door.id))
})

test('a recessed post between grid lines can be left and reoccupied without clipping the furniture',()=>{
  const d=flat(),post=[.105,0]
  for(const x of [-.379,.565])d.solids.push(wall([x,-2],[x,.76]))
  d.solids.push(wall([-.379,-2],[.565,-2]))
  const g=world({},d)
  g.p=[12,14]
  const t=team(g,{id:'raid/unit',p:[0,0],y:0},[post])
  arrive(t,aim([3.5,3]),7)
  arrive(t,aim(post),7)
})

test('an off-axis pocket door is approached through its actual sliding span',()=>{
  const d=house(),id='flat/door',a=[.03,-21],b=[1.22,-21],stop=[.24,-21]
  const pocket={id,p:[.625,-21],a,b,u:[1,0],out:[0,1],w:1.19,travel:.98,pocket:true,y:0}
  d.rooms[0].pockets=[pocket]
  d.solids.push(wall([-6,-21],a),wall(b,[6,-21]),wall(a,stop,{r:.041,entity:id}),
    wall(stop,b,{r:.041,door:id,entity:id,pocket:true}))
  const t=indoor(d,[[-3,-24]]),goal=aim([-3,-18])
  const {g}=t
  let crossed=false
  for(let i=0;i<200;i++){
    if(step(t,goal))break
    const [x,z]=t.a.p
    if(Math.abs(z+21)<.13){
      crossed=true
      assert(openAmount(g,pocket)>.84)
      assert(x>.6&&x<.81)
    }
  }
  assert.ok(crossed)
  assert(g.space.open.has(id))
  assert(!g.space.open.has(t.site.door.id))
  assert(dist(t.a.p,goal.p)<.14)
})

test('a pursuit rounds successive blind corners, avoids water and crosses a loaded sector seam',()=>{
  const d=flat()
  for(const z of [-7,7])d.solids.push(wall([21,z],[76,z]))
  for(let i=0;i<4;i++){
    const x=32+10*i,bias=i%2?-1:1
    d.solids.push(wall([x,bias*7],[x,-bias*2]))
  }
  const g=world({},d)
  g.integrate(flat(1))
  const wet=p=>dist2(p,[55,1])<1.6**2
  const subway=p=>dist2(p,[27,0])<.8**2
  g.space.water=wet
  g.space.metro=subway
  assert.equal(raiderFooting(g,[27,0],0),undefined)
  const t=team(g,{id:'raid/unit',p:[26,0],y:0},[[26,0]])
  const goal=aim([71,0]),turns=new Set()
  let samples=0,peak=0
  const solid=g.space.solid
  g.space.solid=function(...args){samples++;return solid.apply(this,args)}
  for(let i=0;i<800;i++){
    samples=0
    const done=step(t,goal)
    peak=Math.max(peak,samples)
    const [x,z]=t.a.p
    assert(!wet(t.a.p)&&!subway(t.a.p))
    for(let j=0;j<4;j++)if(Math.abs(x-(32+10*j))<.15){
      assert(z*(j%2?-1:1)<-2.3)
      turns.add(j)
    }
    if(done)break
  }
  assert.equal(turns.size,4)
  assert(dist(t.a.p,goal.p)<.14)
  assert(peak<250,'bounded work in one physics step: '+peak)
  assert(t.a.travel>49)
})

test('a live crowd cannot be walked through, and a moving survivor can release an occupied goal',()=>{
  const g=world(),t=team(g,{id:'raid/unit',p:[0,0],y:0},[[0,0]])
  g.p=[12,0]
  const goal=aim(g.p)
  const guard={id:'other',p:[8,0],y:0,hp:72}
  g.raids.actors.set(guard.id,guard)
  g.enemies=[{id:'infected',p:[4,0],floorY:0,hp:90}]
  const actors=[g,guard,...g.enemies]
  for(let i=0;i<300;i++){
    const from=t.a.p
    assert(!step(t,goal))
    for(const b of actors)assert(segDist2(b.p,from,t.a.p)>=.64**2)
  }
  assert(dist(t.a.p,g.p)<1.2)
  const stop=t.a.travel
  for(let i=0;i<50;i++)step(t,goal)
  assert.equal(t.a.travel,stop)
  g.p=[17,4]
  arrive(t,goal,4)
})

test('an open street pursuit closes on a moving survivor without stopping to replan each stride',()=>{
  for(const fps of [20,30,60]){
    const g=world(),t=team(g,{id:'raid/unit',p:[0,0],y:0},[[0,0]])
    for(let i=0;i<6*fps;i++){
      g.p=[10+2*i/fps,0]
      step(t,aim(g.p),1/fps,3.25)
    }
    assert(dist(t.a.p,g.p)<2.6)
  }
})

test('a vehicle blocking an already planned path forces a detour without a world rebuild',()=>{
  const d=flat()
  d.solids.push(wall([8,-1.1],[8,.45]))
  const g=world({},d),t=team(g,{id:'raid/unit',p:[0,0],y:0},[[0,0]])
  g.p=[-4,-8]
  const car=g.vehicles.car={id:'car',p:[5,12],u:[0,1],y:0,model:0}
  g.reindex()
  const version=g.navVersion,goal=aim([12,0])
  for(let i=0;i<16;i++)step(t,goal)
  assert(t.a.p[0]>1&&Math.abs(t.a.p[1])<.3)
  car.p=[5,0]
  g.space.reposition(car)
  arrive(t,goal,8)
  assert.equal(g.navVersion,version)
  assert(t.a.travel>13)
})

let street
function hartwick(){
  const seed='Halcyon',p=[-37.82295055629098,37.32250744345478]
  const g=new Game({seed,p,centre:p,yaw:0},{mode:'survival',nonce:71})
  street??=new Land(new World(seed)).generate(0,0,0,'survival')
  g.integrate(structuredClone(street))
  g.y=g.space.ground(p)
  const site=[...g.raids.sites.values()].find(s=>s.door.name==='19 Hartwick Way')
  return {g,site}
}

test('both scouts in the real Hartwick doorway queue reach the lure before searching',()=>{
  const {g,site}=hartwick()
  g.firstVisit='raiders'
  g.readyAtSpawn(false,true,true)
  enterEncounter(g,'raiders')
  const crew=g.raids.groups.get(site.id).members
  const clue=add(g.p,site.door.u,-15),searched=new Set()
  g.crouch=true
  g.horde.hear(clue,47,8,true,g.y)
  for(let i=0;i<450;i++){
    g.time+=1/30;g.tick++
    g.raids.update(1/30)
    for(const a of crew)if(a.state==='search'&&!searched.has(a.id)){
      assert(dist(a.p,clue)<3.5,'the scout began searching at '+dist(a.p,clue)+' m')
      searched.add(a.id)
    }
  }
  assert.equal(searched.size,2)
})

test('the real Hartwick stair, opposite shop and return to post remain connected',()=>{
  const {g,site}=hartwick()
  const t=team(g,site,findPosts(g.space,site).slice(0,1))
  const s=site.room.stairs,landing=route(s,1).at(-1)
  const upstairs=aim(landing,true,s.y+2*s.rise)
  const post=aim(t.a.post,true,site.y)
  for(let i=0;i<300&&t.a.y<s.y+1.13*s.rise;i++)step(t,upstairs)
  assert(t.a.y>s.y+1.1*s.rise)
  arrive(t,post,18)
  arrive(t,upstairs,22)
  assert.equal(g.space.room(t.a.p,t.a.y).level,2)
  const store=g.space.nearby(site.p,'doors',44).find(d=>d.name==='Northbrook Stores')
  const aisle=add(store.p,store.out,-2)
  assert.equal(g.space.room(aisle,store.y).id,store.id)
  arrive(t,aim(aisle,true,store.y),43)
  assert.equal(g.space.room(t.a.p,t.a.y).id,store.id)
  assert(g.space.open.has(site.door.id)&&g.space.open.has(store.id))
  arrive(t,post,28)
  assert.equal(g.space.room(t.a.p,t.a.y),site.room)
})
