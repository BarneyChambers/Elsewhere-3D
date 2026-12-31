import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {ShaderMaterial,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {world,flat,input} from './fixture.mjs'
import {outfits,Survivor} from '../src/survivor.js'
import {blades,weaponMove} from '../src/melee-kit.js'
import {meleeMesh} from '../src/melee-model.js'
import {selectGun} from '../src/field-state.js'
import {infected} from '../src/horde.js'

globalThis.self=globalThis
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}})
const ids=Object.keys(blades)

test('the 50 hand tools have unique silhouettes and a bounded single draw',()=>{
  const variants=new Set()
  for(const id of ids){
    const geo=meleeMesh(id)
    const {position,normal,partData,alloy}=geo.attributes
    for(const attr of [position,normal,partData,alloy]){
      assert.equal(attr.count,position.count,id)
      assert(attr.array.every(Number.isFinite),id)
    }
    assert.equal(geo.groups.length,0,id)
    assert(geo.index.count/3<=5500,id)
    assert(geo.index.array.every(i=>i<position.count),id)
    assert(Math.abs(geo.boundingBox.max.z-blades[id].length*.001)<.025,id)
    variants.add(createHash('sha256').update(position.array).digest('hex'))
    geo.dispose()
  }
  assert.equal(ids.length,50)
  assert.equal(variants.size,50)
})

test('each tool costs stamina, has a contact frame and cannot hit twice or through cover',()=>{
  for(const id of ids){
    const g=world({mode:'explore'})
    assert(selectGun(g,id))
    const hp=600,z=infected('test',[0,-.93],2,true)
    z.hp=hp
    g.enemies=[z]
    const start=g.stamina,ammo=g.bag.ammo
    g.melee.start(g)
    const a=g.melee.active
    assert(a&&a.style===blades[id]&&g.stamina<start,id)
    a.age=a.move.hit-.001;g.melee.impact(g)
    assert.equal(z.hp,hp,id)
    a.age=a.move.hit;g.melee.impact(g)
    const after=z.hp
    assert(after<hp&&a.pause>0,id)
    assert.equal(g.melee.event.weapon,id)
    if(id==='fw136')assert(z.stagger>1.4)
    g.melee.impact(g)
    assert.equal(z.hp,after,id)
    assert.equal(g.bag.ammo,ammo)
    assert(g.give(id,-1))
    assert(!g.equip.blade&&!g.melee.active)
  }
  const g=world({mode:'explore'},flat(0,0,[{a:[-2,-.74],b:[2,-.74],r:.09,y:0,h:3}]))
  const z=infected('blocked',[0,-1.54],2,true)
  g.enemies=[z]
  assert(selectGun(g,'fw143'))
  g.melee.start(g)
  g.melee.active.age=g.melee.active.move.hit;g.melee.impact(g)
  assert.equal(g.melee.event,null)
})

test('crowd spacing cannot force a miss with a short weapon at point-blank range',()=>{
  for(const id of ['fw113','fw134','fw135'])for(const rate of [30,60,144]){
    const g=world({mode:'explore',outfit:'female-mechanic'})
    assert(selectGun(g,id))
    const z=infected('guest0',[0,-.74],42,true)
    Object.assign(z,{hp:198,yaw:Math.PI,wait:8,scale:1})
    g.enemies.push(z)
    for(let i=0;i<.18*rate;i++)g.update(1/rate,{...input,tap:i===0})
    assert(z.hp<198,id+' at '+rate+' Hz')
  }
})

test('swinging tools carry through the impact beat, with a weighted frying pan resting outside the thigh',async()=>{
  const bytes=new Uint8Array(readFileSync('assets/characters/hiker.glb'))
  const {scene:root,animations}=await new GLTFLoader().parseAsync(bytes.buffer,'')
  const mesh=root.getObjectByProperty('isSkinnedMesh',true)
  const actor=new Survivor({material:uniforms=>new ShaderMaterial({uniforms})},'hiker',{root,mesh,animations})
  const g=world({mode:'explore',outfit:'hiker'})
  const weapon=actor.fight.weapon
  try{
    for(const id of ['fw149','fw126','fw110','fw125','fw122']){
      const style=blades[id],pan=id==='fw149'
      const span=pan?.322:style.length*.0009
      assert(selectGun(g,id))
      actor.reset()
      function step(age){
        const a=g.melee.active
        if(a){a.age=age;g.attack=1-age/a.move.end}
        g.time+=1/120
        actor.pose(g,g.time,1/120)
        root.updateMatrixWorld(true)
        return new Vector3(0,0,span).applyQuaternion(weapon.rotation).add(weapon.position)
      }
      for(let i=0;i<30;i++)step()
      const rest=step().sub(root.position).applyQuaternion(root.quaternion.clone().invert())
      if(pan){
        assert.ok(rest.x<-.31&&rest.y<.8&&rest.z<.47,'pan held out in front '+rest.toArray())
        const face=new Vector3(0,-1,0).applyQuaternion(weapon.rotation).applyQuaternion(root.quaternion.clone().invert())
        assert.ok(Math.abs(face.z)>.36,'pan vanishes edge-on from behind')
      }
      for(const kind of ['rising','return','turn']){
        const move=weaponMove(style,kind)
        g.melee.active={kind,style,move,age:0,step:0}
        const dt=1/120
        const before=step(move.hit-dt)
        const contact=step(move.hit)
        const normal=new Vector3(0,-1,0).applyQuaternion(weapon.rotation)
        const after=step(move.hit+dt)
        const entering=contact.clone().sub(before),leaving=after.clone().sub(contact)
        const tag=id+' '+kind
        assert.ok(entering.length()>dt*2.5,tag+' decelerated before contact')
        assert.ok(leaving.length()>dt*2.5,tag+' stalled at impact')
        assert.ok(entering.angleTo(leaving)<.46,tag+' changes direction on impact')
        if(pan)assert.ok(normal.dot(entering.normalize())>.78,tag+' edge-on pan')
        g.melee.reset(g)
      }
    }
  }finally{actor.dispose()}
})

for(const name of Object.keys(outfits))test(name+' keeps the handle planted at rest, during the wind-up and through contact',async()=>{
  const bytes=new Uint8Array(readFileSync('assets/characters/'+name+'.glb'))
  const {scene:root,animations}=await new GLTFLoader().parseAsync(bytes.buffer,'')
  const mesh=root.getObjectByProperty('isSkinnedMesh',true)
  const actor=new Survivor({material:uniforms=>new ShaderMaterial({uniforms})},name,{root,mesh,animations})
  const [left,right]=actor.driver.arms
  const palm=hand=>hand.palm.clone().applyMatrix4(hand.hand.matrixWorld)
  const g=world({mode:'explore',outfit:name})
  const pose=actor.fight.weapon
  for(const id of ids){
    assert(selectGun(g,id))
    actor.reset()
    const style=blades[id]
    const sample=(kind,time)=>{
      g.time+=1/60
      actor.pose(g,g.time,1/60)
      root.updateMatrixWorld()
      assert(palm(right).distanceTo(pose.position)<.002,id)
      if(style.grip){
        const p=new Vector3(0,style.family==='saw'?.126:style.n===150?.082:0,style.grip*.001)
        const d=palm(left).distanceTo(p.applyQuaternion(pose.rotation).add(pose.position))
        assert(d<.003,id+' '+kind+' phase '+time+' left palm '+d)
      }
    }
    sample('rest',0)
    const position=bone=>bone.getWorldPosition(new Vector3()).sub(root.position)
    const feet=actor.feet.legs.map(leg=>position(leg.boot))
    const head=position(actor.head)
    // At the actual limit of the lunge, a surface of the weapon must
    // reach the near side of the target. Check the mesh, including
    // offset heads and curved tools, rather than an imaginary tip.
    const geo=meleeMesh(id),vertices=geo.attributes.position,v=new Vector3()
    const contact=(y,tolerance)=>{
      g.stamina=100
      g.melee.start(g)
      const strike=g.melee.active,near=strike.reach-.079
      strike.point={p:[0,-near],y}
      strike.age=strike.move.hit
      g.attack=1-strike.age/strike.move.end
      sample(strike.kind,strike.age)
      const local=new Vector3(0,y,-near).add(root.position).sub(pose.position)
        .applyQuaternion(pose.rotation.clone().invert())
      let nearest=Infinity
      for(let i=0;i<vertices.count;i++)nearest=Math.min(nearest,v.fromBufferAttribute(vertices,i).distanceTo(local))
      assert(nearest<tolerance,id+' gap at contact '+nearest)
      g.melee.reset(g)
    }
    contact(1.21,.118)
    if(style.family==='saw'||style.n===150){
      g.focus=true
      for(let i=0;i<12;i++)sample('guard',i)
      const grip=pose.position.clone().sub(root.position)
      assert(grip.distanceTo(position(actor.head))>.293,id+' guard clearance')
      g.focus=false
    }
    for(const kind of ['rising','return','turn','riposte']){
      const move=weaponMove(style,kind)
      for(const age of [move.hit*.54,move.hit,move.hit+(move.end-move.hit)*.36]){
        g.melee.active={kind,style,move,age,step:0,point:{p:[0,-1.23],y:1.21}}
        g.attack=1-age/move.end
        root.position.set(age>=move.hit?128:0,0,0)
        sample(kind,age)
        // Stationary attacks must not inherit travel or a second crouch
        // from a stepping clip, even when the GPU origin changes mid-cut.
        const height=position(actor.head).y
        assert(height>head.y-.192,id+' '+kind+' head drop '+(head.y-height))
        for(const [i,leg] of actor.feet.legs.entries()){
          const p=position(leg.boot),q=feet[i]
          const drift=Math.hypot(p.x-q.x,p.z-q.z)
          assert(drift<.044,id+' '+kind+' planted boot '+drift)
        }
      }
    }
    g.melee.reset(g)
    g.crouch=true
    for(let i=0;i<32;i++)sample('crouch',i)
    contact(.895,.149)
    const move=weaponMove(style,'turn')
    for(const t of [0,.27,.54,.82,1]){
      const age=move.hit+(move.end-move.hit)*t
      g.melee.active={kind:'turn',style,move,age,step:0}
      g.attack=1-age/move.end
      sample('low',age)
      let base=Infinity
      for(let i=0;i<vertices.count;i++)
        base=Math.min(base,v.fromBufferAttribute(vertices,i).applyQuaternion(pose.rotation).y+pose.position.y)
      assert(base>-.005,id+' through floor '+base)
    }
    g.crouch=false
    g.melee.reset(g)
    geo.dispose()
  }
})
