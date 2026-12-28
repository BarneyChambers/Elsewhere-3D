import {bikeType,hasSidecar} from './cycles/catalogue.js'
import {Sphere,Vector3,Mesh,Quaternion,ShaderMaterial} from 'three'
import {guns} from './field-kit.js'
import {opticChoices,weaponFit} from './weapon-design.js'
import {moves} from './combat.js'
import {selectedQuality,flashesAllowed} from './display-options.js'
import {visibleGear} from './peer-motion.js'
import {validPublicHuman} from './dna-format.mjs'
import {PeerHumans} from './human/peers.js'
import {dropHuman} from './human/live.js'
import {blades,weaponMove} from './melee-kit.js'
import {ordnance} from './ordnance.js'
import {setMechanism,setMelee} from './weapon-finish.js'
import {Survivor,outfits} from './survivor.js'
import {cars} from './car-models.js'
import {dist2,heading,sub,turn,readableDistance} from './geo.js'
import {storey} from './stairs.js'
import {esc,icon} from './icons.js'

// The HUD remains useful even when the other player is outside streamed land.
export function peerMarker(g,view){
  const a=g.peer
  if(!a||g.photo?.hide||a.passenger||g.passenger)return ''
  const at=view.project(a.p,a.y+(a.car?2.34:a.dead?.64:a.crouch?1.59:2.04))
  const off=!at||at.x<.04||at.x>.96
  const left=off&&turn(g.camYaw,heading(sub(a.p,g.p)))<0
  const place=off?(left?'left':'right')+':3%;top:37%;transform:translateY(-50%)':
    'left:clamp(min(42vw,132px),'+(at.x*100).toFixed(2)+'%,max(58vw,100% - 132px));top:clamp(14%,'+(at.y*100).toFixed(2)+'%,79%)'
  const distance=readableDistance(Math.sqrt(dist2(a.p,g.p)+(a.y-g.y)**2))
  const glyph=off?left?'back':'arrow':a.dead?'skull':a.car?bikeType(a.car)?.kind||'car':'crew'
  const arrowRight=off&&!left
  return '<span class="target peer" style="'+place+';color:#a9f5de;background:#041c29e6;border-bottom:2px solid #79d9b2;padding:4px 8px;white-space:nowrap">'+
    (arrowRight?'':icon(glyph,16))+'<b style="max-width:min(25vw,14ch);overflow:hidden;text-overflow:ellipsis">'+esc(a.name)+'</b>'+
    (g.peerRole?'('+esc(g.peerRole)+') ':'')+(a.paused?'Paused · ':'')+distance+(arrowRight?icon(glyph,16):'')+'</span>'
}

const distanceLimit=[17**2,27**2,38**2]
const empty=[]
const rigName=a=>Object.hasOwn(outfits,a.outfit)?a.outfit:'hiker'

// Share geometry, lighting and the finish sheet with the local prop cache.
// The remote mechanism needs its own uniforms even with identical equipment.
function peerFinish(base){
  const {vertexShader,fragmentShader,side}=base,u=base.uniforms
  return new ShaderMaterial({vertexShader,fragmentShader,side,uniforms:{
    ...u,movement:{value:u.movement.value.clone()},travel:{value:u.travel.value.clone()},spin:{value:0}
  }})
}

// Only the presentation sees this character and its car. Never add either to
// the local vehicle registry, contact queries, companion AI or save slots.
export class PeerView{
  constructor(load=Survivor.create,humans){
    this.load=load
    this.humans=humans
    this.car={u:[0,0]}
    this.shot={};this.reload={};this.toss={};this.inverse=new Quaternion()
    this.pose={equip:{},gunOptics:{},melee:{readyUntil:0},effects:{},loaded:{},horde:{nearest:Infinity},attack:0,stagger:0,pitch:.12,stamina:100,
      velocity:[0,0],vehicles:{peer:this.car},footfall(){}}
    this.elapsed=this.idle=0
  }
  reset(){
    this.prop?.removeFromParent()
    this.finish?.dispose()
    this.finish=this.prop=this.handOffset=this.cut=null
    this.actor?.dispose()
    this.actor=this.outfit=this.failedHuman=null
    this.pose.human=this.pose.humanState=undefined
    this.elapsed=this.retry=this.idle=0
    this.pose.space=this.pose.room=this.pose.deathTime=this.pose.gesture=this.pose.interaction=null
    this.pulse=this.land=this.lastSwing=this.loadPulse=null
  }
  prepare(view,outfit){
    if(this.outfit!==outfit){
      this.reset()
      this.outfit=outfit
    }
    if(this.actor||this.pending||performance.now()<this.retry)return
    // Allow only one decode in flight, including during reconnect and reset.
    this.pending=this.load(view,outfit).then(actor=>{
      if(this.outfit!==outfit){actor.dispose();return}
      actor.mesh.layers.disable(3) // local silhouette pass
      // A conservative local sphere covers the animated limbs on all three
      // metre-scale rigs without scanning the 41k triangles on each pose.
      actor.mesh.boundingSphere=new Sphere(new Vector3(0,.87,0),2.5)
      actor.mesh.frustumCulled=true
      actor.root.visible=false
      this.actor=actor
    },error=>{
      console.warn('Could not load the other player',error)
      this.retry=performance.now()+10000
    }).finally(()=>{this.pending=null})
  }
  vehicle(a){
    const car=a.car,v=this.car
    if(!car||!Number.isInteger(car.model)||!cars[car.model])return null
    if(v.source!==car.id){v.source=car.id;v.id='peer/'+car.id}
    const trim=car.trim
    v.model=car.model;v.variant=trim?.legacy?undefined:car.variant;v.scheme=car.scheme
    v.operator=trim?.operator??undefined;v.finish=trim?.finish??undefined;v.livery=trim?.livery??undefined
    v.rack=!!trim?.rack;v.headlights=!!trim?.lights;v.wheelAngle=trim?.steer||0;v.travel=trim?.travel||0
    v.steer=trim?.hands||0;v.manual=trim?.shift!=null;v.throwAge=trim?.shift;v.throwDir=trim?.direction
    v.v=a.speed||0;v.crank=trim?.crank||0;v.brake=!!trim?.brake
    v.pedalling=!!trim?.effort;v.sprinting=trim?.effort===2
    v.ride=car.ride||0;v.pitch=car.pitch||0;v.bank=car.bank||0
    v.p=car.p??a.p;v.y=car.y??a.y;v.yaw=car.yaw??a.yaw
    v.tip=car.tip
    v.peerDoor=car.board?.door?{id:v.id,side:car.board.side,door:car.board.door,angle:car.board.angle}:null
    v.u[0]=Math.sin(v.yaw);v.u[1]=-Math.cos(v.yaw)
    return v
  }
  held(kit){
    const s=this.pose
    s.effects.toss=s.shotFX=s.reload=s.melee.active=s.equip.gun=s.equip.blade=null
    s.focus=false;s.pitch=.12
    if(!Array.isArray(kit)||kit.length!==5&&kit.length!==6||s.dead||s.air||s.driving||s.board||s.swimming||s.seat||s.vault)return
    const [id,pitch,focus,phase,t,optic]=kit
    if(typeof id!=='string'||!Number.isFinite(pitch)||Math.abs(pitch)>1.58||
       typeof focus!=='boolean'||!Number.isFinite(t)||t<0||t>1)return
    if(kit.length===6&&(!Object.hasOwn(guns,id)||typeof optic!=='string'||
       s.gunOptics[id]!==optic&&!opticChoices(id).includes(optic)))return
    if(Object.hasOwn(guns,id)){
      s.equip.gun=id
      s.gunOptics[id]=optic
      if(phase==='load'){
        this.reload.id=id;this.reload.progress=t;s.reload=this.reload;s.loaded[id]=0
      }else if(phase==='shot'){
        this.shot.id=id;this.shot.time=s.time-t;this.shot.focused=focus;s.shotFX=this.shot
      }
    }else if(id==='sword'||Object.hasOwn(blades,id)){
      s.equip.blade=id
      if(typeof phase==='string'&&Object.hasOwn(moves,phase)&&moves[phase].clip){
        if(this.cut?.id!==id||this.cut.kind!==phase){
          const move=id==='sword'?moves[phase]:weaponMove(blades[id],phase)
          this.cut={id,move,kind:phase}
        }
        this.cut.age=t*this.cut.move.end
        s.melee.active=this.cut
      }
    }else if(phase==='toss'&&(id==='grenade'||Object.hasOwn(ordnance,id))){
      this.toss.progress=t;this.toss.released=t>=.427
      s.effects.toss=this.toss
      if(this.toss.released)return
    }else return
    s.focus=focus;s.pitch=pitch
    return id
  }
  propPose(view,id){
    if(this.prop)this.prop.visible=false
    if(!id)return
    const {root,driver,fieldPose,fight}=this.actor
    const gun=this.pose.equip.gun
    if(gun&&!fieldPose.show)return
    const optic=this.pose.gunOptics[id]
    // A remote sight can differ from the local sight on the very same gun.
    // Peek at the cached variant without churning the local LRU on every pose.
    if(id!==this.sourceId||optic!==this.sourceOptic){
      this.sourceId=id;this.sourceOptic=optic
      this.sourceKey=optic?id+'/'+optic:id
    }
    const src=view.props.meshes?.get(this.sourceKey)??view.props.get(id,optic)
    const prop=this.prop??=new Mesh(src.geometry,src.material)
    if(!prop.parent)root.add(prop)
    prop.geometry=src.geometry
    prop.material=src.material===view.props.material?(this.finish??=peerFinish(src.material)):src.material
    prop.visible=true
    if(gun||this.pose.equip.blade){
      const fitted=gun?fieldPose:fight.weapon
      prop.position.copy(fitted.position);prop.quaternion.copy(fitted.rotation)
      if(this.actor.humanPropOffset)prop.position.add(this.actor.humanPropOffset)
    }else{
      const arm=driver.arms[1]
      arm.hand.updateWorldMatrix(true,false)
      prop.position.copy(arm.palm).applyMatrix4(arm.hand.matrixWorld)
      prop.quaternion.setFromRotationMatrix(arm.hand.matrixWorld).multiply(this.handOffset??=arm.offset.clone().invert())
    }
    root.worldToLocal(prop.position)
    prop.quaternion.premultiply(this.inverse.copy(root.quaternion).invert())
    if(gun)setMechanism(prop.material,fieldPose.mechanics)
    else setMelee(prop.material,id,this.pose.melee.active)
  }
  actions(a){
    const s=this.pose
    for(const e of a.events||empty){
      const [,,kind,name,length,drink,,item]=e
      if(kind==='gesture'&&Object.hasOwn(this.actor.clips||{},name))s.gesture={name,length,drink,item}
      if(kind==='jump')this.land=s.time+.082
      if(kind==='shot'){this.pulse={id:name,time:s.time};this.loadPulse=null}
      if(kind==='reload')this.loadPulse={id:name,time:s.time}
      if(kind==='swing')this.lastSwing={kind:name,time:s.time,blade:length}
    }
    s.air=a.air||s.time<this.land
    s.vertical=a.vertical||0
    s.stagger=a.stagger||0
    s.evading=a.evade&&Object.hasOwn(this.actor.clips||{},a.evade[0])?{clip:a.evade[0],progress:a.evade[1]}:null
    s.interaction=null
    if(a.reach&&Object.hasOwn(this.actor.clips||{},a.reach[0])){
      const [name,[x,y,z],progress,weight,door]=a.reach
      if(s.gesture?.name!==name||!s.gesture.reach)s.gesture={name,reach:true}
      s.interaction={name,target:{p:[x,z],y},progress,weight,door,gesture:s.gesture}
    }
    s.attack=0
    if(a.fist&&Object.hasOwn(moves,a.fist[0])){
      const [kind,t]=a.fist,move=moves[kind]
      s.melee.active={kind,age:t*move.end,move}
      s.attack=1-t
    }
    const pulse=this.pulse
    if(pulse&&s.equip.gun===pulse.id&&s.time-pulse.time<.11){
      this.shot.id=pulse.id;this.shot.time=pulse.time;this.shot.focused=s.focus
      s.shotFX=this.shot
    }
    const load=this.loadPulse
    if(load&&!s.reload&&s.equip.gun===load.id&&s.time-load.time<.11){
      this.reload.id=load.id;this.reload.progress=.06;s.reload=this.reload;s.loaded[load.id]=0
    }
    const swing=this.lastSwing
    if(swing&&!s.melee.active&&s.time-swing.time<.12&&Object.hasOwn(moves,swing.kind)){
      const move=moves[swing.kind]
      if(!move.clip||s.equip.blade&&s.equip.blade===swing.blade){
        s.attack=1-(s.time-swing.time)/move.end
        s.melee.active={kind:swing.kind,move,age:s.time-swing.time}
      }
    }
  }
  hide(){
    if(this.actor?.humanAvatar)dropHuman(this.actor)
    if(this.actor?.root.visible){
      this.actor.root.visible=false
      this.actor.root.removeFromParent()
    }
  }
  sync(view,g,dt,shadow,a=g.peer,detailed=true){
    // Passenger and driver can both be remote. Anchor the passenger to
    // the driver's interpolated suspension without submitting another car.
    let passenger
    const vehicle=a?.passenger||a?.rideBoard?.id
    if(vehicle){
      if(vehicle===g.driving)passenger=g.vehicles[g.driving]
      else if(detailed){
        const driver=g.peers?.find(other=>other.car?.id===vehicle&&!other.car.board?.exit)
        if(driver)passenger=this.vehicle(driver)
      }
    }
    const chair=!!passenger&&(!bikeType(passenger)||hasSidecar(passenger))
    if(!a||a.passenger&&!chair||g.aircrew?.has(a.role)){
      if(!a&&this.outfit)this.reset()
      else this.hide()
      return null
    }
    const aboard=a.helm&&g.boats?.get(a.helm)
    const at=aboard||(chair?passenger:a)
    const d=dist2(at.p,g.p)+(at.y-g.y)**2
    const loaded=d<170**2&&g.space.get(at.p)
    const car=loaded&&!aboard&&!chair?this.vehicle(a):null
    // Beyond the detailed cabin only the instanced body is visible.
    if(!detailed||!loaded||d>(car||chair?[15,26,39][view.quality]:68)**2||g.photo?.hide&&g.photo.subject==='free'){
      this.hide()
      return car
    }
    this.prepare(view,rigName(a))
    if(!this.actor)return car
    const {root}=this.actor,s=this.pose,visible=root.visible
    if(!visible)view.scene.add(root)
    view.pos(at.p,at.y,root.position)
    root.visible=true
    if(!aboard&&!car&&!chair)shadow?.set(root.position.x,a.y,root.position.z,1)
    // Keep the interpolated root at display rate. Sample the expensive
    // skeleton and boot placement less often when it occupies few pixels.
    this.elapsed+=dt
    if(!aboard&&!s.helm&&!car&&!chair&&!s.driving&&visible&&!a.events?.length&&this.elapsed<(d>35**2?1/12:d>14**2?1/24:0)&&
      s.human===a.human&&this.humans?.pending?.peer!==this){
      root.rotation.y=Math.PI-a.yaw
      if(s.human&&this.actor.samplePose)this.humans?.show(this,false)
      return null
    }
    s.p=at.p;s.y=at.y;s.yaw=at.yaw;s.camYaw=a.camYaw??at.yaw;s.time=g.time
    s.dna=a.dna
    if(s.human!==a.human)s.human=validPublicHuman(a.human)?a.human:undefined
    s.humanState=s.human?a.humanState:undefined
    s.wardrobe=a.wardrobe
    for(let i=0;i<visibleGear.length;i++)s.equip[visibleGear[i]]=a.wear?.[i]
    s.speed=car||chair||a.paused?0:a.speed
    s.velocity[0]=a.velocity?.[0]??Math.sin(a.yaw)*s.speed;s.velocity[1]=a.velocity?.[1]??-Math.cos(a.yaw)*s.speed
    s.crouch=a.crouch;s.air=a.air;s.immersion=a.immersion||0;s.swimming=s.immersion>.28
    s.vehicles.peer=chair?passenger:this.car
    s.passenger=chair
    s.helm=aboard||null;s.helmSeat=a.helmSeat??0
    s.vault=a.vault||null;s.seat=a.seat||null
    const board=chair?a.rideBoard:car&&a.car.board
    s.board=board?{...board,id:'peer'}:null
    s.driving=s.board?.pickup||s.board?.exit?null:car||chair?'peer':null
    s.dead=a.dead;s.deathTime=a.dead?(s.deathTime??g.time):null
    s.rain=g.rain;s.dark=g.dark;s.degrees=g.degrees??16;s.space=g.space
    // Space.level registers collision and loot. Use the camera's read-only
    // floor cache instead, even if the peer is standing upstairs.
    const room=aboard||car||chair||g.space.metro?.(a.p,a.y)?null:g.space.room(a.p)
    s.room=room?.stairs?view.flightLevel(room,storey(room.stairs,a.y)):room
    const id=this.held(!aboard&&view.props&&d<distanceLimit[view.quality]?a.kit:null)
    s.pitch=a.pitch??s.pitch;s.focus=a.focus??s.focus
    this.actions(a)
    if(this.humans&&s.human&&this.actor.samplePose){
      this.actor.samplePose(s,g.time,this.elapsed)
      this.humans.show(this)
    }else this.actor.pose(s,g.time,this.elapsed)
    this.propPose(view,id)
    this.elapsed=0
    return car
  }
}

// Keep a small set of full IK rigs in front of the player. A change in
// interest never hides a teammate while their detailed model decodes. The
// street palette covers every other pedestrian using instanced draws.
export class PeerPlayers{
  entries=new Map()
  order=[]
  rides=[]
  distant=[]
  bursts=[]
  anchor=new Vector3()
  frame=0
  nextLoad=0
  reused=0
  decodes=0
  constructor(load,humans=new PeerHumans()){this.load=load;this.humans=humans}
  reset(){
    this.humans.reset()
    for(const v of this.entries.values())v.reset()
    this.entries.clear()
    this.order.length=this.rides.length=this.distant.length=this.bursts.length=0
    this.nextLoad=this.frame=this.reused=this.decodes=0
  }
  reuse(receiver,limit){
    // Reassign a demoted skeleton instead of decoding the same GLB when
    // two teammates exchange places. Never transfer gameplay or FX state.
    for(let i=this.order.length-1;i>=limit;i--){
      const donor=this.order[i]
      if(!donor.actor||donor.outfit!==rigName(receiver.sample))continue
      donor.hide()
      receiver.reset()
      receiver.outfit=donor.outfit
      receiver.actor=donor.actor
      donor.actor=null
      donor.reset()
      receiver.actor.reset?.()
      this.reused++
      break
    }
  }
  sync(view,g,dt,soles,moreActors=false){
    const {entries,order,rides,distant}=this
    order.length=rides.length=distant.length=this.shadows=0
    this.frame++
    const samples=g.peers?.length?g.peers:g.peer?[g.peer]:empty
    this.humans.begin(view,dt,samples.length||moreActors)
    const sin=Math.sin(g.camYaw),cos=Math.cos(g.camYaw)
    for(const a of samples){
      const role=a.role||'peer'
      let v=entries.get(role)
      if(!v){v=new PeerView(this.load,this.humans);entries.set(role,v);v.phase=0}
      if(v.outfit&&v.outfit!==rigName(a))v.reset()
      const x=a.p[0]-g.p[0],z=a.p[1]-g.p[1]
      v.distance=x*x+z*z+(a.y-g.y)**2
      v.pixels=this.humans.pixels(view,a)
      const penalty=v.pixels===0?68**2:v.pixels===null&&x*sin-z*cos<-.5?220:0
      v.rank=v.distance*(v.actor?.root.visible?.67:1)+penalty
      if(a.helm&&a.helm===g.helm?.id||a.passenger&&a.passenger===g.driving||a.car&&a.car.id===g.passenger)v.rank=-1
      v.seen=this.frame
      v.phase=(v.phase+Math.abs(a.speed)*dt/1.46)%1
      v.sample=a
      order.push(v)
    }
    for(const [role,v] of entries)if(v.seen!==this.frame){v.reset();entries.delete(role)}
    order.sort((a,b)=>a.rank-b.rank)
    const limit=view.citizens?this.humans.limit:Infinity
    let budget=limit,spare=this.humans.limit
    // Adaptive graphics must not drop nearby gunfire or explosion captions.
    let voices=[4,8,12][selectedQuality(view)]
    for(let i=0;i<order.length;i++){
      const v=order[i]
      const a=v.sample,shadow=this.shadows<6?soles[this.shadows]:null
      const detail=budget>0&&v.distance<(a.car||a.passenger?[15,26,39][view.quality]:68)**2
      if(detail&&!v.actor&&!v.pending&&i<limit)this.reuse(v,limit)
      const promote=detail&&(v.actor||v.pending||!this.decoding&&this.frame>=this.nextLoad)
      const car=v.sync(view,g,dt,shadow,a,!!promote)
      if(car)rides.push(car)
      if(shadow?.w)this.shadows++
      if(promote&&v.pending&&!this.decoding){
        // The old scene may disappear during a GLB decode. Retain this
        // single reservation until the decoder releases its buffers.
        this.decoding=v.pending
        const done=()=>{this.decoding=null}
        v.pending.then(done,done)
        this.decodes++
        this.nextLoad=this.frame+3
      }
      if(v.actor?.root.visible||v.pending){
        budget--;v.idle=0
      }else if(v.actor&&((v.idle+=dt)>1||spare--<=0))v.reset()
      if(!v.actor?.root.visible&&!a.helm&&!a.car&&!a.passenger&&!g.aircrew?.has(a.role)&&v.distance<120**2&&
         g.space.get(a.p)&&!(g.photo?.hide&&g.photo.subject==='free'))distant.push(v)
      // A sample can be drawn twice (for instance on a context restore).
      // Never replay the same audio, impact or explosion.
      if(!a.events?.length||v.played===a.events)continue
      v.played=a.events
      for(const event of a.events){
        const [,,kind,id,serial,surface,point,wet,variant]=event
        let cue=kind,source=a.p,y=a.y+1
        if(kind==='shot'&&Object.hasOwn(guns,id)){
          cue=id
          this.shot(view,v,id,serial,surface,point)
        }else if(kind==='blast'){
          const [x,h,z]=id
          source=[x,z];y=h
          const blasts=g.effects?.blasts
          if(!blasts||blasts.some(b=>b.seed===serial))continue
          if(blasts.length>=6)blasts.shift()
          blasts.push({p:source,y,seed:serial,size:surface,time:g.time,ground:point,wet,kind:variant})
          cue=variant==='flash'?'flashPop':'boom'
        }else if(kind==='gesture')cue=event[6]?'door':'take'
        if(voices>0&&v.distance<100**2){
          g.sound?.(cue,source,.83,y)
          voices--
        }
      }
    }
    if(!moreActors)this.humans.finish()
    this.advanceBursts(dt)
    return rides
  }
  shot(view,v,id,serial,surface,point){
    if(v.distance>120**2)return
    const a=v.sample,m=this.anchor
    if(v.actor?.root.visible&&v.prop?.visible&&v.pose.equip.gun===id){
      const fit=v.actor.fieldPose
      m.fromArray(weaponFit(id).muzzle).applyQuaternion(fit.rotation).add(fit.position)
      if(v.actor.humanPropOffset)m.add(v.actor.humanPropOffset)
      m.x+=view.origin[0];m.z+=view.origin[1]
    }else{
      const yaw=a.camYaw??a.yaw
      m.set(a.p[0]+Math.sin(yaw)*.82,a.y+(a.crouch?1:1.37),a.p[1]-Math.cos(yaw)*.82)
    }
    if(this.bursts.length<48)this.bursts.push({x:m.x,y:m.y,z:m.z,id,serial,surface,point,age:0})
  }
  advanceBursts(dt){
    let i=0
    for(const b of this.bursts){
      if(b.drawn)b.age+=dt
      if(b.age<.27)this.bursts[i++]=b
    }
    this.bursts.length=i
  }
  // Use the existing transparent instance budget. No object, material or
  // draw call per shot. Anchors stay in world space across origin shifts.
  drawBursts(plumes,view,g){
    const [ox,oz]=view.origin
    for(const b of this.bursts){
      b.drawn=true
      const {age,id,point,surface}=b,x=b.x-ox,z=b.z-oz
      const flash=1-age/.074
      if(flash>0&&flashesAllowed(view.settings)&&id!=='fw190'&&id!=='fw060'&&id!=='fw078'){
        const w=.39*guns[id].weight
        plumes.puff(x,b.y,z,0,w,w,0,-1,3,2.1,.93,flash)
        if(point&&surface!=='projectile'&&(id==='fw188'||id==='fw189'||view.quality>0))
          plumes.ribbon(x,b.y,z,point[0]-ox,point[1],point[2]-oz,id==='fw188'?.22:.032,1,.78,.46,.48*flash)
      }
      if(!point||surface==='air'||surface==='projectile')continue
      const blood=surface==='actor'&&view.settings.blood!==false,w=.24+age
      plumes.puff(point[0]-ox,point[1]+age*.19,point[2]-oz,0,w,w*.82,g.time,0,
        blood?.51:.84,blood?.063:.76,blood?.034:.64,.91*(1-age/.27))
    }
  }
}
