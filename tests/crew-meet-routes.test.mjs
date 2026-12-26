import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {campDistance} from '../src/camp-plan.js'
import {canTalk,speak} from '../src/company.js'
import {crewTab} from '../src/contact.js'
import {meeting} from '../src/crew/meet-record.js'
import {crewMeet,meetingReply,previewMeeting} from '../src/crew/meet-order.js'
import {meetingReason} from '../src/crew/meet-sites.js'
import {meetingWalk} from '../src/crew/meet-walk.js'
import {crewMeetCommand} from '../src/crew/meet-panel.js'
import {stairLabel,stairCue} from '../src/crew/meet-guide.js'
import {Game} from '../src/game.js'
import {companionPose} from '../src/partner.js'
import {add,dist,heading,sub,tile,tileAt} from '../src/geo.js'
import {atDestination,restoreDirections} from '../src/itinerary.js'
import {meetingPoint} from '../src/reunion.js'
import {onFlight,route} from '../src/stair-frame.js'
import {stairVisits} from '../src/stair-visits.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {Land} from '../src/tiles.js'
import {dawn,party,reopen,wire} from './crew-party.mjs'
import {agree,arrive,discuss,split,steps} from './crew-meeting.mjs'
import {input} from './fixture.mjs'

const routePair=()=>split(dawn(party()),[13,10],false)

test('companion footfalls test the right actor in a loaded metro district and respect stair material',()=>{
  const g=routePair(),a=g.partner
  const seen=[],sounds=[]
  const layer=g.space.metro.bind(g.space)
  // A nearby station activates the indexed lookup even above street level.
  g.space.metroSectors.add(g.space.get(a.p))
  g.space.metro=(p,y)=>{seen.push([p,y]);return layer(p,y)}
  g.sound=(...args)=>sounds.push(args)
  const actor=companionPose(g,a)
  const p=add(a.p,[1,0],.15)
  actor.footfall(p,1,'floor')
  assert.deepEqual(seen.at(-1),[a.p,a.y])
  // The follower uses the same gait and surface gains as the survivor,
  // attenuated at the footstep source on the follower's own level.
  assert.deepEqual(sounds.at(-1),['floor',p,.83*.46,a.y])
  g.crouch=true;a.speed=.65
  actor.footfall(p,1,'floor')
  assert.deepEqual(sounds.at(-1),['floor',p,.23*.46,a.y])
  g.space.metro=()=>({y:a.y})
  actor.footfall(p,-1,'floor')
  assert.deepEqual(sounds.at(-1),['step',p,.23*1.04*.46,a.y])
})
function gate(g,x=7,r=70){
  g.space.index(g.space.get(g.p),[{a:[x,10-r],b:[x,10+r],door:'mill',fence:true,y:0,h:2.44,r:.082}])
}
function build(g,type,x,z){
  const p=g.p
  g.p=[x,z+campDistance];g.camYaw=0
  assert(g.build(type),g.messages.at(-1)?.text)
  g.p=p
  return g.structures.at(-1)
}
function noOrder(g){
  const a=structuredClone(g.partner),q=previewMeeting(g,'half')
  assert(q.problem&&!q.request)
  assert.deepEqual(g.partner,a)
  return q.problem
}

test('a full barrier leaves only a dry approach. A short one gets a real bend, without opening the gate',()=>{
  const g=routePair()
  gate(g)
  assert.equal(meetingReason(g),'gate')
  assert.match(noOrder(g),/No clear route/)
  const near=meetingPoint(g,true)
  assert(!near.near)
  assert(near.points.every(([x])=>x>7.34))
  assert(!g.space.open.has('mill'))
  const h=routePair()
  gate(h,7,2)
  const q=agree(h)
  assert.equal(q.cause,'gate')
  assert(q.companion.some(({p})=>Math.abs(p[1]-10)>2.3))
  const site=arrive(h)
  assert(site.p[0]>7)
  assert(!h.space.open.has('mill'))
  assert.equal(discuss(h).cause,'gate')
})

test('a door that shuts during a walk stops the body once. Retry walks from that exact position',()=>{
  const g=routePair(),a=g.partner
  gate(g)
  g.space.open.add('mill')
  const {site}=agree(g)
  steps(g,25)
  g.space.open.delete('mill')
  steps(g,165)
  assert.equal(meeting(a).phase,'closed')
  const blocked=a.p.slice(),count=g.messages.length
  assert(blocked[0]<6.68&&blocked[0]>5.9)
  const cast=g.space.cast
  let probes=0
  g.space.cast=(...args)=>{probes++;return cast.apply(g.space,args)}
  steps(g,420)
  assert.equal(probes,0)
  assert.deepEqual(a.p,blocked)
  assert.equal(g.messages.length,count)
  assert(!previewMeeting(g,'retry').request)
  assert.match(crewTab(g),/Check the path again/)
  g.space.open.add('mill')
  const retry=agree(g,'retry')
  assert.deepEqual(retry.companion[0].p,blocked)
  assert.deepEqual(retry.site,site)
  arrive(g)
  assert.equal(discuss(g).cause,'distance')
})

test('close separation is detected even if opposite sides of a gate share talking range',()=>{
  const g=routePair(),a=g.partner
  a.p=[6.4,10];g.p=[7.65,10]
  gate(g)
  assert.equal(meetingReason(g),'gate')
  steps(g,170)
  assert(a.stuck>1.5)
  assert.match(g.objective().hint,/gate|door/)
  assert.match(noOrder(g),/clear route/)
  g.space.open.add('mill')
  steps(g,15)
  assert.equal(a.stuck,0)
  assert(!meetingReason(g))
})

test('water means a dry bridge, or one short exit if already swimming. It never authorises a swim across',()=>{
  const g=routePair(),a=g.partner
  g.space.water=([x])=>x>7&&x<11
  assert.equal(meetingReason(g),'water')
  assert.match(noOrder(g),/bank|crossing/)
  assert(meetingPoint(g,true).points.every(([x])=>x>=11))
  g.space.water=([x,z])=>x>7&&x<11&&z<13
  const crossing=agree(g)
  assert(crossing.companion.some(({p})=>p[1]>=13))
  assert(crossing.companion.every(q=>!q.wet&&!g.space.water(q.p)))
  arrive(g);discuss(g)
  split(g,[13,10],false)
  g.space.water=([x])=>x<7
  g.space.bedHeight=()=>-.69
  a.immersion=.77;a.y=-.69
  assert.match(noOrder(g),/clear bank/)
  g.space.water=([x])=>x<3
  const shore=agree(g)
  const land=shore.companion.findIndex((q,i)=>i>0&&!q.wet)
  assert(land>1&&land<=8)
  assert(!shore.companion.slice(land).some(q=>q.wet))
  arrive(g)
  assert.equal(a.immersion,0)
  assert.equal(discuss(g).cause,'water')
})

test('a change in water, nearby infected, the tile ring or the floor pauses without completing the walk',()=>{
  for(const phase of ['flood','danger','away','site']){
    const g=routePair(),a=g.partner,{site}=agree(g)
    steps(g,15)
    if(phase==='flood')g.space.water=([x])=>x>=4&&x<=6
    if(phase==='danger')g.enemies.push({p:site.p,hp:74,floorY:0})
    if(phase==='away'){
      const get=g.space.get.bind(g.space)
      g.space.get=p=>p[0]<9?get(p):null
    }
    if(phase==='site')g.space.ground=([x])=>x>=10?3:0
    steps(g,100)
    assert.equal(meeting(a).phase,phase)
    assert(!previewMeeting(g,'retry').request)
    assert(!a.passbook.meetings.history.length&&!a.follow)
  }
})

test('a guide chooses a bedroll, a harbour hand the collector, and a mechanic the light. Each spot remains tied to that kit',async()=>{
  for(const [i,item] of ['bedroll','collector','markerLamp'].entries()){
    let g=split(dawn(party(i)))
    build(g,'bedroll',13,6);build(g,'collector',13,14);build(g,'markerLamp',13,10)
    const {anchor,site,player,companion}=agree(g,'camp')
    assert.equal(anchor.type,item)
    for(const route of [player,companion]){
      assert.deepEqual(route.at(-1).p,site.p)
      for(const {p,y} of route)assert(!g.space.solid(p,y,.305,1.68))
    }
    steps(g,36)
    g=await reopen(g)
    const b=g.structures.find(s=>s.id===anchor.id)
    assert.deepEqual(b.p,anchor.p)
    // A second survivor moved the kit during the walk.
    b.p=add(b.p,[0,1],3)
    g.reindex()
    steps(g,42)
    assert.equal(meeting(g.partner).phase,'site')
    assert(!previewMeeting(g,'retry').request)
    const next=agree(g,'camp')
    assert.notDeepEqual(next.site.p,site.p)
    arrive(g)
    assert.equal(discuss(g).decision,'walk')
  }
})

test('no camp order through a shut gate, to a burning shelter or to a site changed after the preview',()=>{
  const g=split()
  const s=build(g,'bedroll',13,6),q=previewMeeting(g,'camp')
  assert(q.request)
  g.shelter=[{stage:1,p:s.p,y:0,sites:[{p:s.p},{p:[10,7]}]}]
  assert(!previewMeeting(g,'camp').request)
  assert(!crewMeet(g,q.request))
  g.shelter=[]
  gate(g)
  assert(!previewMeeting(g,'camp').request)
  g.space.open.add('mill')
  g.structures.length=0
  g.reindex()
  assert(!crewMeet(g,q.request))
  assert(!meeting(g.partner))
})

test('each walk skirts real fires, mats and burning contacts. A new fire will stop a previously clear route',()=>{
  for(const type of ['fire','snare','burn']){
    const g=routePair()
    if(type==='burn')g.shelter=[{stage:2,p:[7,10],y:0,sites:[{p:[7,11]},{p:[7,9]}]}]
    else build(g,type,7,10)
    const plan=agree(g)
    const radius=type==='burn'?5:1.22
    assert(plan.companion.every(({p})=>dist([7,10],p)>radius))
    arrive(g)
  }
  const g=routePair()
  agree(g)
  steps(g,25)
  build(g,'fire',7,10)
  steps(g,180)
  assert.equal(meeting(g.partner).phase,'danger')
  assert(g.partner.p[0]<5.78)
  agree(g,'retry')
  arrive(g)
})

test('a traced meeting marker cannot arrive through a slab or a closed wall. Other pins keep their usual meaning',()=>{
  const g=split(),{site}=agree(g)
  arrive(g)
  g.marker=site.p.slice()
  g.p=site.p.slice();g.y=site.y+3
  assert(!atDestination(g))
  g.y=site.y-6
  assert(!atDestination(g))
  g.y=site.y
  assert(atDestination(g))
  g.p=add(site.p,[1,0],1.55)
  gate(g,site.p[0]+.72)
  assert(!atDestination(g))
  assert(!speak(g,'meetwalk/1'))
  g.marker=add(site.p,[1,0],-.15)
  assert(atDestination(g))
  g.marker=site.p.slice()
  g.space.open.add('mill')
  assert(atDestination(g))
})

// The full engine must use the real stair lane, including on a reload
// where the actor has no breadcrumbs or saved path. Work in both directions.
test('checked generated return stairs, straight cases and a spiral survive a mid-flight save',async()=>{
  const cache=new Map()
  for(const key of ['clinic','case','wind']){
    const {seed,point,address,id}=stairVisits.get('stair-'+key),land=new Land(new World(seed))
    const get=p=>{
      const k=seed+tileAt(p)
      if(!cache.has(k)){
        const d=land.generate(...p.map(tile),0)
        for(const field of ['base','glass','near','mask','bands','cover'])delete d[field]
        cache.set(k,d)
      }
      return cache.get(k)
    }
    const room=get(point).rooms.find(q=>q.id===id),s=room.stairs,flights=key==='clinic'?4:1
    for(const sign of [1,-1]){
      const path=route(s,sign)
      const start={seed,p:point.slice(),town:address,centre:point.slice(),yaw:0}
      const build=saved=>{
        const g=new Game(start,{mode:'explore',nonce:47,testKit:false,saved})
        const tiles=new Map([point,...path].map(p=>[tileAt(p),get(p)]))
        for(const d of tiles.values())g.integrate(structuredClone(d))
        g.readyAtSpawn(!!saved)
        return g
      }
      let g=build(),a=g.partner
      g.p=add(a.p,[1,0],.6);g.y=a.y
      assert(speak(g,'join'))
      a.p=path[0].slice();a.y=s.y+(sign<0?s.rise*flights:0);a.follow=true
      g.p=path.at(-1).slice();g.y=s.y+(sign>0?s.rise*flights:0);g.updateContext()
      assert.equal(meetingReason(g),'stairs')
      const full=meetingWalk(g,a,g)
      assert(full&&full.at(-1).d>s.rise)
      assert(Math.abs(full.at(-1).y-g.y)<.01)
      const q=agree(g)
      assert(!onFlight(s,q.site.p,q.site.y,.12))
      if(flights===4){
        assert.equal(g.space.room(q.site.p,q.site.y).level,2)
        const app={game:g,group:'Crew',panelId:'journal',show(id){assert.equal(id,'map')}}
        crewMeetCommand(app,assert.fail,'route/1')
        assert.match(stairLabel(g,g.marker),/floor 3 · 20 m/i)
        assert.equal(stairLabel(g,add(g.marker,[1,0],4)),undefined)
        g.updateGuidance()
        assert.equal(g.directions.meeting,1)
        assert.equal(g.directions.preview,true)
        assert(Math.abs(g.directions.nextY-g.y)<1.2)
        const snapshot=wire(g.snapshot())
        assert(!snapshot.route&&snapshot.navigation.meeting===1)
        for(const change of [{meeting:0},{meeting:1.5},{ground:'camp'},{mode:'drive'}]){
          const invalid=structuredClone(snapshot)
          Object.assign(invalid.navigation,change)
          assert.throws(()=>validateSurvivor(invalid),/meeting walk/)
        }
      }
      steps(g,Math.floor(q.companion.at(-1).d/2.86*21))
      if(q.companion.at(-1).d>4)assert(onFlight(s,a.p,a.y,.18))
      const p=a.p.slice()
      g=build(validateSurvivor(wire(g.snapshot())));a=g.partner
      if(flights===4){
        assert(await restoreDirections(g,{ask:assert.fail}))
        const index=a.passbook.meetings.sequence
        a.passbook.meetings.sequence++
        assert(!stairCue(g))
        a.passbook.meetings.sequence=index
        g.updateGuidance()
        assert.equal(g.directions.meeting,index)
      }
      assert(dist(a.p,p)<.01)
      const end=arrive(g)
      assert.deepEqual(end,q.site)
      validateSurvivor(wire(g.snapshot()))
      const player=meetingWalk(g,g,end)
      assert(player)
      // Walk the other side of the agreement with ordinary controls.
      let remaining=Infinity
      for(const stop of player.slice(1)){
        if(canTalk(g,a)&&Math.abs(g.y-end.y)<.24&&dist(g.p,end.p)<1.62)break
        for(let i=0;i<35&&dist(g.p,stop.p)>.076;i++){
          const y=g.y
          g.camYaw=heading(sub(stop.p,g.p))
          g.update(1/60,{...input,w:true})
          assert(Math.abs(g.y-y)<.15)
        }
        assert(dist(g.p,stop.p)<.15,key+' '+sign+' at '+g.p)
        if(flights===4&&g.marker){
          const cue=stairCue(g)
          assert(cue&&Math.abs(g.y-cue.nextY)<1.25)
          assert(cue.remaining<=remaining+.42)
          remaining=cue.remaining
        }
      }
      if(flights===4)assert(remaining<5)
      assert(canTalk(g,a))
      assert(speak(g,meetingReply(a,'walk')))
      assert(a.follow&&!meeting(a))
      validateSurvivor(wire(g.snapshot()))
    }
  }
})
