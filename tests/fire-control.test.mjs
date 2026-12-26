import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {advance,flat,world} from './fixture.mjs'
import {guns,gunIds} from '../src/field-kit.js'
import {selectGun} from '../src/field-state.js'
import {fieldRay,handling,dispersion,shotPower} from '../src/fire-control.js'
import {gunSight} from '../src/weapon-design.js'
import {opticFov} from '../src/optics.js'
import {recoil} from '../src/field-motion.js'
import {Effects} from '../src/effects.js'
import {infected} from '../src/horde.js'
import {head,trunk} from '../src/injury.js'
import {Sound} from '../src/audio.js'
import {actionFoley} from '../src/audio-fire.js'

function scene(id,tile){
  const g=world({mode:'explore'},tile)
  assert(selectGun(g,id),id)
  g.aim={p:[0,0],y:1.19,axis:[0,0,-1]}
  return g
}
const target=(x,d)=>Object.assign(infected('t'+x+'/'+d,[x,-d],7,true),
  {yaw:Math.PI,model:1,scale:1,hp:1000})

test('every gun fires its own report, spends once and resolves direct or swept contact',()=>{
  for(const id of gunIds){
    const g=scene(id),gun=guns[id],front=target(0,8),sounds=[]
    const start=g.bag.ammo
    g.enemies=[front]
    g.sound=key=>sounds.push(key)
    g.horde.shoot();g.horde.shoot()
    assert.equal(g.bag.ammo,start-1,id)
    assert.equal(g.loaded[id],gun.size-1,id)
    assert.equal(sounds.filter(k=>k===id).length,1,id)
    assert.equal(g.horde.noise.radius,handling[id].noise)
    const fx=g.shotFX
    assert.equal(fx.id,id)
    assert.equal(fx.spread,0)
    assert(fx.heat>0&&fx.heat<=1,id)
    if(gun.family==='launcher'&&id!=='fw188'||id==='fw190'){
      assert.equal(fx.surface,'projectile',id)
      assert.equal(front.hp,1000)
      assert.equal(g.effects.flying.length,1)
      g.effects=new Effects(JSON.parse(JSON.stringify(g.effects.snapshot())))
      assert.equal(g.effects.flying[0].source,id)
      selectGun(g,'courier')
      g.effects.update(g,.39)
      assert.equal(g.effects.flying.length,0)
      assert.equal(g.effects.blasts.length,id==='fw190'?0:1)
      assert(front.hp<1000,id)
    }else{
      assert.equal(fx.surface,'actor',id)
      assert.equal(fx.count,1)
      assert.equal(fx.down,0)
      assert.equal(front.hp,1000-gun.power,id)
      assert.equal(g.effects.flying.length,0)
    }
  }
})

test('a flying object keeps its original blast after a swap and validates older saves',()=>{
  const blast=id=>{
    const g=scene(id)
    g.horde.shoot()
    const sample=g.effects.snapshot()[0]
    for(const source of [undefined,'warden','constructor',{},null]){
      const saved=new Effects([{...sample,source,power:99999}]).snapshot()[0]
      assert.equal(saved.source,'comet')
      assert(!Object.hasOwn(saved,'power'))
    }
    g.effects=new Effects([sample])
    assert(selectGun(g,'burst'))
    g.effects.detonate(g,g.effects.flying[0])
    return g.effects.blasts[0].size
  }
  assert(blast('fw180')>blast('comet'))
  assert(blast('comet')>blast('fw183'))
  const g=scene('fw179')
  g.effects.flying.length=6
  const start=g.bag.ammo
  g.horde.shoot()
  assert.equal(g.bag.ammo,start)
  assert(!g.shotFX)
})

test('the first stationary shot is centred and the same movement and burst produce the same ray',()=>{
  const trace=()=>{
    const g=scene('burst')
    const before=structuredClone(g.aim)
    assert.equal(dispersion(g),0)
    g.speed=3
    const walk=dispersion(g)
    g.focus=true
    const aim=dispersion(g)
    g.crouch=true
    assert(walk>aim&&aim>dispersion(g)&&dispersion(g)>0)
    g.speed=0;g.crouch=g.focus=false
    const points=[]
    for(let i=0;i<6;i++){
      g.horde.shoot()
      const {point,spread}=g.shotFX
      assert.equal(i===0,spread===0)
      assert(Math.hypot(point.p[0],point.y-g.aim.y)<=46*spread+1e-8)
      points.push(point.p)
      g.time+=guns.burst.period;g.cooldown=0
    }
    assert.deepEqual(g.aim,before)
    assert(dispersion(g)>walk)
    g.time+=.6
    assert.equal(dispersion(g),0)
    assert(new Set(points.map(p=>p[0])).size>4)
    return points
  }
  assert.deepEqual(trace(),trace())
})

test('held fire carries frame fractions across repeat intervals without catching up after a pause',()=>{
  for(const id of ['burst','falcon','fw002']){
    const counts=[]
    for(const hz of [24,30,60,144]){
      const g=scene(id)
      const start=g.bag.ammo
      advance(g,1.5,{hit:true},hz)
      counts.push(start-g.bag.ammo)
      g.cooldown=0;g.time+=4
      g.horde.shoot()
      assert.equal(g.cooldown,guns[id].period)
      assert.equal(g.shotFX.spread,0)
    }
    assert(Math.max(...counts)-Math.min(...counts)<=1,id)
    assert(Math.abs(1.5/guns[id].period-counts[0])<1,id)
  }
})

test('camera parallax, ground, water, wall and open sky give distinct impact feedback',()=>{
  const g=scene('courier')
  const behind=target(0,-1.4),front=target(0,8)
  g.aim.p=[0,3]
  g.enemies=[behind,front]
  g.horde.shoot()
  assert.equal(behind.hp,1000)
  assert(front.hp<1000)
  for(const wet of [false,true]){
    const lane=scene('courier')
    lane.aim.axis=[0,-.6,-.8]
    lane.space.water=()=>wet
    lane.horde.shoot()
    assert.equal(lane.shotFX.surface,wet?'water':'ground')
    assert(Math.abs(lane.shotFX.point.y)<.006)
  }
  const open=scene('courier')
  open.horde.shoot()
  assert.equal(open.shotFX.surface,'air')
  const blocked=scene('courier',flat(0,0,[{a:[-2,-3],b:[2,-3],r:.05,y:0,h:3}]))
  blocked.enemies=[target(0,8)]
  blocked.horde.shoot()
  assert.equal(blocked.shotFX.surface,'wall')
  assert(!blocked.shotFX.hit&&blocked.shotFX.point.p[1]>-3)
})

test('a raised muzzle clears a low sill on either shoulder and in first person while a high one stops the shot',()=>{
  for(const crouch of [false,true])for(const [offset,x] of [[0,0],[.65,-.38],[1.5,.52],[3.4,-.63]]){
    const sill=crouch?.962:1.39
    for(const [h,focus,pass] of [[sill,true,true],[sill,false,false],[crouch?1.03:1.44,true,false]]){
      const g=scene('courier',flat(0,0,[{a:[-1,-.48],b:[1,-.48],r:.055,y:0,h}]))
      g.crouch=crouch;g.focus=focus;g.firstPerson=focus&&!offset
      g.aim={p:[x,offset],y:crouch?1.072:1.569,axis:[0,0,-1]}
      const front=target(x,6),rear=target(x,-1.33)
      g.enemies=[front,rear]
      g.horde.shoot()
      assert.equal(g.shotFX.surface,pass?'actor':'wall')
      assert.equal(front.hp<1000,pass)
      assert.equal(rear.hp,1000)
    }
  }
})

test('range, centre assistance and close fan width are measured from the survivor at every camera distance',()=>{
  for(const offset of [0,.22,1.42,3,4.55]){
    for(const [id,x,d,hit] of [['courier',0,44,true],['courier',0,47,false],
      ['courier',.61,9.8,false],['courier',.61,13,true],['fw092',.79,1,false],['fw092',.51,1,true]]){
      const g=scene(id)
      g.aim.p=[0,offset]
      g.enemies=[target(x,d)]
      g.horde.shoot()
      assert.equal(g.shotFX.hit,hit,id+' at '+d+', camera '+offset)
      if(!hit)assert.equal(g.shotFX.point.p[1],-46)
    }
  }
})

test('looking down at a close horde cannot sweep sideways or behind the survivor',()=>{
  for(const offset of [0,1.42,4.4])for(const yaw of [0,Math.PI/2,2.7]){
    const pitch=1.21,s=Math.sin(yaw),c=Math.cos(yaw)
    const at=(x,d)=>[s*d+c*x,-c*d+s*x]
    const g=scene('fw092')
    g.firstPerson=g.focus=offset===0
    g.aim={p:at(0,-offset*Math.cos(pitch)),y:1.569+offset*Math.sin(pitch),
      axis:[s*Math.cos(pitch),-Math.sin(pitch),-c*Math.cos(pitch)]}
    g.enemies=[[0,.52],[1.3,.5],[-1.3,.5],[.31,-.34]].map(([x,d])=>
      Object.assign(target(x,d),{p:at(x,d),yaw:Math.PI+yaw}))
    g.horde.shoot()
    assert.equal(g.shotFX.count,1)
    assert(g.enemies[0].hp<1000)
    assert(g.enemies.slice(1).every(z=>z.hp===1000))
  }
})

function scoped(choice){
  const g=scene('fw072')
  g.gunOptics={fw072:choice}
  g.focus=g.firstPerson=true
  const power=choice==='precision'?8:4
  assert.equal(gunSight(g).magnification,power)
  g.aim={p:g.p,y:1.569,axis:[0,0,-1],fov:opticFov(59,power),aspect:16/9}
  return g
}
test('4× and 8× use the centre ray without snapping to a nearby silhouette',()=>{
  for(const choice of ['scope','precision']){
    const g=scoped(choice)
    g.camYaw=1.4
    g.enemies=[target(.68,15),target(1.05,40)]
    g.horde.shoot()
    assert(!g.shotFX.hit)
    assert.equal(g.shotFX.point.p[0],0)
    assert(g.enemies.every(z=>z.hp===1000))
  }
  const group=scene('fw092')
  group.gunOptics={fw092:'scope'}
  group.firstPerson=group.focus=true
  group.enemies=[target(.77,8)]
  group.horde.shoot()
  assert(group.shotFX.hit)
})
test('magnified contacts beyond 46 m require loaded ground and a clear lane to the target',()=>{
  for(const choice of ['scope','precision']){
    for(const lane of ['clear','wall','absent','rise']){
      const g=scoped(choice),z=target(0,94)
      if(lane!=='absent'){
        const wall={a:[-2,-70],b:[2,-70],r:.07,y:0,h:4}
        const d=flat(0,-1,lane==='wall'?[wall]:[])
        if(lane==='rise')d.heights.fill(3)
        g.integrate(d)
      }
      g.enemies=[z]
      const before=g.space.sectors.size
      g.horde.shoot()
      assert.equal(g.space.sectors.size,before)
      assert.equal(g.shotFX.hit,lane==='clear',choice+' '+lane)
      if(lane==='clear')assert(z.hp<1000&&g.shotFX.point.p[1]<-93)
      else assert.equal(z.hp,1000)
    }
  }
})
test('a headless focused shot reconstructs eye height, pitch, yaw and recoil from controls',()=>{
  for(const crouch of [false,true]){
    const g=scoped('precision')
    g.aim=null;g.pitch=.4;g.camYaw=.72;g.crouch=crouch
    g.horde.shoot()
    const d=(crouch?1.072:1.569)/Math.tan(.4)
    assert.equal(g.shotFX.surface,'ground')
    const [x,z]=g.shotFX.point.p
    assert(Math.hypot(x-d*Math.sin(.72),z+d*Math.cos(.72))<.01)
    g.time+=.049
    const kick=recoil(g),{axis}=fieldRay(g,1.37)
    assert(Math.abs(axis[1]+Math.sin(g.pitch+kick.pitch))<1e-7)
    assert(Math.abs(Math.atan2(axis[0],-axis[2])-g.camYaw-kick.yaw)<1e-7)
  }
})

test('wide hits respect the cap, distance and head response, with a bounded number of obstruction checks',()=>{
  for(const id of ['fw092','fw091','fw093','burst']){
    const g=scene(id),gun=guns[id]
    g.enemies=Array.from({length:250},(_,i)=>target((i%9-4)*.82,8+Math.floor(i/9)*1.08))
    const project=g.space.project.bind(g.space)
    let queries=0
    g.space.project=(...args)=>{queries++;return project(...args)}
    g.horde.shoot()
    assert.equal(g.shotFX.count,gun.limit,id)
    assert(queries<=1+3*gun.limit,id)
    assert.equal(g.enemies.filter(z=>z.hp<1000).length,gun.limit)
    assert(shotPower(id,8,trunk,false)>shotPower(id,43,trunk,false))
    assert(shotPower(id,8,head,false)>shotPower(id,8,trunk,false))
    if(gun.limit>1)assert(shotPower(id,8,trunk,true)<shotPower(id,8,trunk,false))
  }
})

test('left and right hits create opposite short reactions and count each down once',()=>{
  for(const side of [-1,1]){
    const g=scene('courier'),z=target(0,7)
    g.aim.p=[side*.12,0]
    g.enemies=[z]
    g.horde.shoot()
    assert.equal(Math.sign(z.reaction.side),side)
    assert(z.reaction.pause>0&&z.reaction.push>0)
    z.hp=1;g.time+=.7;g.cooldown=0
    g.horde.shoot()
    assert.equal(g.shotFX.down,1)
    assert.equal(g.stats.kills,1)
  }
})

function director(){
  const sounds=[],s=new Sound({mute:false},()=>.5)
  s.ctx={currentTime:0}
  s.mixer={voices:new Set(),play(plan,rel){sounds.push({...plan,rel});return true}}
  return {s,sounds}
}
test('all voices resolve in the existing banks with indoor reflections, ejection and rate limits',()=>{
  const {cues}=JSON.parse(readFileSync(new URL('../assets/audio/index.json',import.meta.url)))
  const pitches=new Set()
  for(const id of gunIds){
    const g=scene(id),{s,sounds}=director()
    g.room={id:'home'}
    g.horde.shoot()
    assert(s.play(id,g))
    assert(!s.play(id,g))
    const [dry,bounce]=sounds
    pitches.add(dry.family+dry.rate)
    const specific={fw188:'comet',fw189:'snap',fw190:'throw'}[id]
    assert.equal(dry.family,specific??guns[id].voice)
    if(!specific&&id!=='fw060'&&id!=='fw078'){
      assert(bounce.delay>0&&bounce.delay<.05&&bounce.gain<dry.gain)
      assert(bounce.rel.cutoff<dry.rel.cutoff)
    }
    for(const plan of sounds){
      assert(cues[plan.family]?.length,id+' '+plan.family)
      assert(plan.rate>0&&plan.gain>0&&plan.channel==='effects')
    }
    const cases=sounds.filter(p=>p.delay>.5)
    const eject=!specific&&guns[id].family!=='launcher'&&['slide','auto','pump','bolt','lever'].includes(guns[id].action)
    assert.equal(cases.length,Number(eject))
  }
  assert.equal(pitches.size,gunIds.length)
})

test('the sound director samples each stroke once, cancels on stow and skips stale strokes',()=>{
  const g=scene('grouse'),{s,sounds}=director()
  g.horde.shoot()
  const at=f=>{g.time=f*guns.grouse.period;actionFoley(s,g)}
  at(.25);assert.equal(sounds.length,0)
  at(.44);at(.47);assert.equal(sounds.length,1)
  at(.74);assert.deepEqual(sounds.map(p=>p.family),['rack','snap'])
  g.reload={id:'grouse',progress:.22}
  actionFoley(s,g)
  assert.equal(sounds.length,3)
  selectGun(g,'courier')
  actionFoley(s,g)
  assert(!s.action)
  g.reload={id:'courier',progress:.9}
  actionFoley(s,g)
  assert.equal(sounds.length,4)
  assert.equal(sounds.at(-1).family,'switch')
})
