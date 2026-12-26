import assert from 'node:assert/strict'
import test from 'node:test'
import {Matrix4,PerspectiveCamera,Scene,ShaderMaterial,Vector3} from 'three'
import {coachPlan} from '../src/coach/plan.js'
import {assemble} from '../src/coach/assembly.js'
import {buildOrder,orderVehicle,orderCode} from '../src/coach/catalogue.js'
import {MotorBand} from '../src/coach/pool.js'
import {steerPoint} from '../src/cycles/rig.js'
import {carRotation} from '../src/driver.js'
import {indicate} from '../src/vehicle-electrics.js'
import {lampMounts,vehicleLampUniforms,writeVehicleLamps,placeBeamCamera} from '../src/vehicle-lights.js'
import {dippedRange,highRange} from '../src/lamp-field.js'
import {Game} from '../src/game.js'
import {SharedState} from '../src/shared-state.js'
import {spawnCar} from '../src/exploration-cars.js'
import {pose} from '../src/peer-motion.js'
import {packPeer,unpackPeer} from '../src/peer-wire.js'
import {PeerView} from '../src/peer-view.js'
import {Fleet} from '../src/vehicles.js'
import {hitch,settleCaravan,camper} from '../src/caravan.js'
import {workshopTrailer,couple} from '../src/tow.js'
import {facing,add} from '../src/geo.js'
import {advance,flat,world} from './fixture.mjs'

const close=(a,b,tol=1e-5)=>assert.ok(Math.abs(a-b)<tol,a+' ≠ '+b)
const point=(a,b)=>close(new Vector3(a.x,a.y,a.z).distanceTo(b),0)
const build=key=>({...orderVehicle(buildOrder(917,key),'Test'),headlights:true,brake:true,
  p:[8240027,-12566337],u:[.8,.6],pitch:.126,bank:-.18,y:272.18,ride:.025,gear:1,hp:100})
function fit(key){
  const p=coachPlan(build(key)),{solid,glass}=assemble(p)
  const rig=lampMounts(p,solid)
  solid.dispose();glass?.dispose()
  return {...rig,p}
}
function scene(capacity=3){
  const u=vehicleLampUniforms()
  const view={scene:new Scene(),material:()=>new ShaderMaterial(),uniforms:u,
    settings:{motion:true},origin:[8240000,-12566400]}
  const band=new MotorBand(view,{},capacity,0)
  view.fleet={bands:[band]}
  const g={time:4,vehicles:{}}
  function draw(v){
    g.vehicles[v.id]=v;g.driving=v.id
    const pose=new Matrix4().makeRotationFromEuler(carRotation(v)).setPosition(
      v.p[0]-view.origin[0],v.y+v.ride,v.p[1]-view.origin[1])
    band.begin()
    band.add(band.key(v,false),v,false,pose,{running:true,driver:true})
    band.flush()
    writeVehicleLamps(view,g)
    return pose
  }
  return {u,view,g,band,draw}
}

test('factory lamp spacing follows the actual face, including single forks, twin fairings and a roof rack',()=>{
  const single=fit('bobber'),twins=fit('superbike'),scout=fit('scout'),coach=fit('citybus')
  close(single.front.pair.z,0)
  assert.ok(single.hub&&single.front.center.y>.7)
  assert.ok(twins.front.pair.z>.08&&twins.front.pair.z<.16&&!twins.hub)
  assert.ok(scout.front.center.y<1&&scout.front.center.x>scout.p.F-.06)
  assert.ok(coach.front.pair.z>.65&&coach.rear.pair.z>.77)
  assert.ok(coach.reverse.y<-.3&&coach.reverse.w<coach.rear.pair.z)
  assert.ok(coach.turn.w>coach.rear.pair.z&&coach.turn.y<-.3)
  assert.ok(coach.front.center.x-coach.rear.center.x>10)
  assert.ok(single.front.center.x-single.rear.center.x<1.8)
  for(const key of ['formula','dragster']){
    const rig=fit(key)
    assert.ok(rig.front.center.x>=rig.p.F&&rig.front.center.y>.1)
  }
})

test('a fork turns the pool and shadow axis with the lamp, keeping the rear anchored on a bank',()=>{
  const {draw,u}=scene()
  for(const key of ['bobber','citybike','superbike','hatch']){
    const v=build(key),{front,p,hub}=fit(key)
    draw(v)
    const tail=u.rearOrigin.value.clone(),ahead=u.beamDirection.value.clone(),axis=u.rearFrame.value.clone()
    for(const angle of [.42,-.391]){
      v.wheelAngle=angle
      const pose=draw(v)
      const local=front.center.toArray()
      const mount=new Vector3().fromArray(hub?steerPoint(p,local,angle):local)
      point(u.beams.value,mount.applyMatrix4(pose))
      const aim=u.beamDirection.value
      close(aim.length(),1)
      close(aim.dot(u.beamSide.value),0)
      if(hub){
        const forward=[local[0]+1,local[1]-.057,local[2]]
        point(aim,new Vector3().fromArray(steerPoint(p,forward,angle)).applyMatrix4(pose).sub(mount).normalize())
        assert.ok(aim.distanceTo(ahead)>.23)
      }else point(aim,ahead)
      point(u.rearOrigin.value,tail)
      assert.ok(axis.equals(u.rearFrame.value))
    }
    v.highBeam=true
    draw(v)
    assert.equal(u.beams.value.w,2)
    point(u.rearOrigin.value,tail)
    assert.ok(axis.equals(u.rearFrame.value))
  }
})

test('the motorcycle and its sidecar emit at different depths, heights and tracks, with indicators still on the bike',()=>{
  const {draw,u}=scene()
  const v=build('sidecar'),pose=draw(v)
  const center=u.rearOrigin.value.clone().applyMatrix4(pose.clone().invert())
  const pair=u.rearPair.value
  const tub=center.clone().add(pair),bike=center.clone().sub(pair)
  close(bike.z,0,.01)
  assert.ok(tub.z>.93&&tub.y<bike.y-.14&&tub.x>bike.x+.09)
  close(u.turnFit.value.z+center.z,0)
  assert.ok(u.turnFit.value.w<.21)
  const delta=tub.applyMatrix4(pose).sub(u.rearOrigin.value)
  point(delta.applyMatrix3(u.rearFrame.value),pair)
  const marker=u.sideLamp.value.clone(),front=u.beams.value.clone()
  const mount=new Vector3(marker.x,marker.y,marker.z).applyMatrix4(pose.clone().invert())
  assert.ok(mount.z>1.3&&mount.x<0&&mount.y>.6)
  v.wheelAngle=.46;draw(v)
  point(u.sideLamp.value,marker)
  assert.ok(front.sub(u.beams.value).length()>.04)
  v.headlights=false;draw(v)
  assert.equal(u.sideLamp.value.w,0)
  draw(build('bobber'))
  assert.equal(u.sideLamp.value.w,0)
})

test('the depth pass follows both banks and includes the full useful throw without rendering the far side of town',()=>{
  const {draw,u}=scene(),cam=new PerspectiveCamera(57,2.14,.17,89)
  const nearWidth=[]
  for(const key of ['bobber','citybus']){
    const v=build(key)
    for(const sign of [-1,1])for(const full of [false,true]){
      v.bank=.51*sign;v.wheelAngle=.39*sign;v.highBeam=full
      draw(v);placeBeamCamera(cam,u)
      const {x,y,z,w}=u.beamSide.value
      const right=new Vector3(x,y,z),forward=u.beamDirection.value
      const limit=full?highRange:dippedRange
      point(cam.getWorldDirection(new Vector3()),forward)
      point(cam.position,u.beams.value)
      close(cam.up.dot(right),0)
      assert.ok(cam.far>=limit&&cam.far<limit+2)
      for(const along of [2,6,limit-.04]){
        for(const side of [-1,1]){
          const at=cam.position.clone().addScaledVector(forward,along)
            .addScaledVector(right,side*(w+.33+along*.41)).addScaledVector(cam.up,.18+along*.24).project(cam)
          assert.ok(Math.abs(at.x)<1&&Math.abs(at.y)<1&&Math.abs(at.z)<1)
        }
      }
    }
    nearWidth.push(cam.aspect)
  }
  assert.ok(nearWidth[0]<nearWidth[1])
})

test('coasting, damage, reduced flashes, switching drivers and exiting never leave light from a previous body',()=>{
  const {g,u,view,draw}=scene()
  const v=build('citybus')
  v.headlights=false;v.gear=-1
  indicate(v,-1,g.time)
  draw(v)
  assert.equal(u.beams.value.w,0)
  assert.deepEqual(u.rearLamps.value.toArray(),[1,0,1,1])
  g.time+=.49
  draw(v)
  assert.deepEqual(u.rearLamps.value.toArray(),[0,0,1,1])
  view.settings.flashMode=1
  draw(v)
  assert.deepEqual(u.rearLamps.value.toArray(),[1,0,1,1])
  v.dents=[0,0,1,0]
  draw(v)
  assert.ok(u.rearLamps.value.x<.1&&u.rearLamps.value.w<.1)
  const bike=build('bobber')
  bike.brake=false
  draw(bike)
  assert.deepEqual(u.rearLamps.value.toArray(),[0,0,.228,0])
  assert.equal(u.beams.value.w,1)
  g.driving=null
  writeVehicleLamps(view,g)
  assert.equal(u.beams.value.w,0)
  assert.equal(u.rearLamps.value.lengthSq(),0)
})

test('geometry is measured once per driver record, surviving a rebase, a slot replacement and another new body in the same buffer',()=>{
  const {view,u,g,draw,band}=scene(2)
  const bike=build('bobber'),bus=build('citybus')
  bike.brake=bike.headlights=false
  draw(bike)
  const mesh=band.solid.mesh,range=mesh.getGeometryRangeAt
  let reads=0
  mesh.getGeometryRangeAt=function(...args){reads++;return range.apply(this,args)}
  writeVehicleLamps(view,g)
  assert.equal(reads,0)
  bike.headlights=true;draw(bike)
  assert.equal(reads,1)
  const start=u.beams.value.clone(),back=u.rearOrigin.value.clone()
  view.origin[0]+=128;view.origin[1]-=128
  for(let i=0;i<30;i++)draw(bike)
  assert.equal(reads,1)
  close(u.beams.value.x,start.x-128);close(u.beams.value.z,start.z+128)
  close(u.rearOrigin.value.x,back.x-128);close(u.rearOrigin.value.z,back.z+128)
  draw(bus)
  assert.ok(u.rearPair.value.z>.75&&u.beamSide.value.w>.64)
  draw(build('superbike'))
  assert.ok(u.rearPair.value.z<.17&&u.beamSide.value.w<.19)
  draw(bike)
  close(u.beamSide.value.w,0)
  close(u.beams.value.x,start.x-128)
})

async function fleetView(){
  const fleet=new Fleet()
  const view={scene:new Scene(),mat:new ShaderMaterial(),material:uniforms=>new ShaderMaterial({uniforms}),
    settings:{motion:true,quality:1},quality:1,origin:[0,0],uniforms:vehicleLampUniforms(),fleet}
  await fleet.init(view)
  return view
}

test('a dedicated sidecar passenger borrows only their active driver’s transmitted lamps until exit',async()=>{
  const config={seed:'Unit',mode:'explore',nonce:17},room=new SharedState(config)
  function player(role){
    const g=new Game({seed:config.seed,town:'Field',p:[0,0],centre:[0,0],yaw:0},config)
    room.bind(role,g);g.integrate(flat());g.readyAtSpawn(false)
    return g
  }
  const host=player('host'),guest=player('guest')
  const order=buildOrder('lamp view','sidecar')
  const {v}=spawnCar(host,order.variant,order.scheme,orderCode(order))
  room.sync();host.drive(v)
  assert.ok(guest.rideAlong())
  advance(host,2.4,{jump:true,d:true});room.sync()
  host.toggleLight(true);indicate(v,2,host.time)
  const packed=packPeer({...pose(host,false,true),role:'host',name:'A',epoch:2,outfit:'hiker'},{},true)
  const a=unpackPeer(JSON.parse(JSON.stringify(packed)),2,100)
  const peer=new PeerView().vehicle(a)
  const view=await fleetView(),{fleet,uniforms:u}=view
  view.peerView={rides:[peer]}
  fleet.sync(view,guest,[peer])
  const before=JSON.stringify(v)
  writeVehicleLamps(view,guest)
  assert.equal(u.beams.value.w,1)
  assert.ok(u.beamDirection.value.x>.21)
  assert.equal(u.sideLamp.value.w,1)
  assert.deepEqual(u.rearLamps.value.toArray(),[0,0,1,0])
  assert.equal(guest.driving,null)
  for(const other of [[],[{...peer,source:'another'}]]){
    view.peerView.rides=other
    writeVehicleLamps(view,guest)
    assert.equal(u.beams.value.w,0)
    assert.equal(u.rearLamps.value.lengthSq(),0)
  }
  view.peerView.rides=[peer]
  fleet.sync(view,guest,[])
  writeVehicleLamps(view,guest)
  assert.equal(u.beams.value.w,0)
  fleet.sync(view,guest,[peer])
  writeVehicleLamps(view,guest)
  assert.equal(u.beams.value.w,1)
  assert.equal(JSON.stringify(v),before)
  assert.ok(guest.rideAlong())
  writeVehicleLamps(view,guest)
  assert.equal(u.beams.value.w,0)
  assert.equal(u.sideLamp.value.w,0)
  assert.equal(u.rearLamps.value.lengthSq(),0)
  assert.equal(host.driving,v.id)
})

test('the trailer carries red and amber around the hitch while the white pair stays on the puller',async()=>{
  const view=await fleetView(),{fleet,uniforms:u}=view
  const g=world({mode:'explore',testKit:false})
  const v={...build('estate'),p:[0,0],u:[1,0],yaw:Math.PI/2,y:0,pitch:0,bank:0,ride:0,gear:-1,v:0,modified:true}
  g.driving=v.id;g.vehicles[v.id]=v;g.reindex()
  indicate(v,-1,g.time)
  const t=workshopTrailer(g,v,'lamp')
  t.yaw=v.yaw+.37;t.u=facing(t.yaw)
  t.p=add(hitch(v),t.u,-camper.arm)
  settleCaravan(g.space,t,v);g.reindex()
  const draw=()=>{
    fleet.sync(view,g,[])
    const before=JSON.stringify([v,t])
    writeVehicleLamps(view,g)
    assert.equal(JSON.stringify([v,t]),before)
  }
  draw()
  const at=add(t.p,t.u,-1.912)
  point(u.rearOrigin.value,new Vector3(at[0],.662,at[1]))
  close(u.rearPair.value.z,.687)
  close(u.turnFit.value.w,.687)
  close(u.turnFit.value.y,.079)
  assert.deepEqual(u.rearLamps.value.toArray(),[1,0,1,1])
  assert.ok(u.reverseReach.value>1.2&&u.reverseReach.value<1.6)
  const reverse=u.reverseFit.value.clone(),nose=u.beams.value.clone()
  assert.ok(reverse.x>-3&&reverse.x< -2)
  point(new Vector3(t.u[0],0,t.u[1]).applyMatrix3(u.rearFrame.value),new Vector3(1,0,0))
  point(new Vector3(1,0,0).applyMatrix3(u.reverseFrame.value),new Vector3(1,0,0))
  assert.ok(couple(g,v))
  draw()
  assert.ok(!v.tow&&!t.puller)
  assert.ok(u.rearOrigin.value.x>-3&&u.rearOrigin.value.x< -2)
  assert.ok(u.reverseReach.value>7)
  point(u.reverseFit.value,reverse)
  point(u.beams.value,nose)
})
