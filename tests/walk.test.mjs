import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {AnimationMixer,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Survivor,outfits} from '../src/survivor.js'
import {closeLoop,motionClips} from '../src/stride.js'
import {walkClip,previewFloor,switchGait} from '../src/walk.js'
import {GRID,SIZE} from '../src/geo.js'
import {flat,world,input} from './fixture.mjs'

globalThis.self=globalThis
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}})

// The fitted boots have a different sole from the hidden contact mesh.
// Test both ends of the load-bearing surface and include the toe at release.
function boot(skin,leg){
  const {skeleton,geometry:{attributes:{position:p}}}=skin
  const ankle=new Vector3().setFromMatrixPosition(skeleton.boneInverses[skeleton.bones.indexOf(leg.boot)].clone().invert())
  const {toe,localToe}=leg.profile
  const sole=[],v=new Vector3()
  for(let i=0;i<p.count;i++)if(p.getY(i)<.04&&p.getX(i)*ankle.x>0)sole.push(i)
  let push=0
  return {
    sample(terrain){
      let heel=Infinity,ball=Infinity,low=Infinity
      for(const i of sole){
        const z=p.getZ(i)-ankle.z
        skin.applyBoneTransform(i,v.fromBufferAttribute(p,i)).applyMatrix4(skin.matrixWorld)
        const y=v.y-(terrain?terrain(v.x,v.z):0)
        if(z<0)heel=Math.min(heel,y)
        if(z>.05&&z<.115)ball=Math.min(ball,y)
        low=Math.min(low,y)
      }
      return {heel,ball,low,bend:toe.quaternion.angleTo(localToe)}
    },
    check(time){
      const phase=(time+leg.offset)%1
      const {heel,ball,low,bend}=this.sample()
      assert(bend<.26,'toe bend '+bend)
      if(phase>.75&&phase<.85)push=Math.max(push,bend)
      if(Math.abs(phase-.5)<.105){
        assert(Math.abs(heel)<.012&&Math.abs(ball)<.012,'planted heel and ball '+[heel,ball])
        assert(bend<.05,'planted toe '+bend)
      }
      if(phase<.09||phase>.91)assert(low>.008,'passing clearance '+low)
      return low
    },
    finish(){assert(push>.12,'lost toe-off')}
  }
}

for(const name of Object.keys(outfits)){
  test(name+' plants the fitted heel and ball together across a changing grade',async()=>{
    const bytes=new Uint8Array(readFileSync('assets/characters/'+name+'.glb'))
    const {scene:root,animations}=await new GLTFLoader().parseAsync(bytes.buffer,'')
    const mesh=root.getObjectByProperty('isSkinnedMesh',true)
    const actor=new Survivor({material:()=>({defines:{}})},name,{root,mesh,animations})
    const tile=flat()
    for(let j=0;j<=GRID;j++)for(let i=0;i<=GRID;i++){
      const x=SIZE*(i/GRID-.5),z=SIZE*(j/GRID-.5)
      tile.heights[j*(GRID+1)+i]=.095*x-.116*z+.139*Math.sin(z*1.41)
    }
    const g=world({mode:'explore',outfit:name},tile)
    let boots,offset=0,low=Infinity,high=0,measured=0
    const ground=(x,z)=>g.space.height([x-offset,z])
    for(let i=0;i<220;i++){
      g.update(1/60,{...input,w:true,slow:true})
      offset=i>127?128:0
      root.position.set(g.p[0]+offset,g.y,g.p[1])
      actor.pose(g,g.time,1/60)
      root.updateMatrixWorld(true)
      if(i<45)continue
      boots??=actor.feet.legs.map(leg=>boot(actor.clothes,leg))
      for(const [j,b] of boots.entries()){
        const {heel,ball,low:sole}=b.sample(ground)
        low=Math.min(low,sole)
        const phase=(actor.phase/(2*Math.PI)+actor.feet.legs[j].offset+.5)%1-.5
        if(Math.abs(phase)<.077){
          high=Math.max(high,heel,ball)
          measured++
        }
      }
    }
    assert(measured>32)
    assert(low>-.014&&high<.025,'grade penetration, planted gap '+[low,high])
  })

  test(name+' rolls through Walk without changing game travel or lifting the supporting boot in Studio',async()=>{
    const bytes=new Uint8Array(readFileSync('assets/characters/'+name+'.glb'))
    const {scene:root,animations}=await new GLTFLoader().parseAsync(bytes.buffer,'')
    const mesh=root.getObjectByProperty('isSkinnedMesh',true)
    const source=closeLoop(animations.find(a=>a.name==='walk').clone())
    const original=source.tracks.map(t=>t.clone())
    const studio=walkClip(source,mesh.skeleton,true)
    const actor=new Survivor({material:()=>({defines:{}})},name,{root,mesh,animations})
    const walk=actor.clips.walk
    assert.deepEqual(source.tracks,original)
    assert.equal(walk.duration,source.duration)
    assert.equal(studio.duration,source.duration)
    for(const t of source.tracks){
      const view=studio.tracks.find(a=>a.name===t.name)
      const live=walk.tracks.find(a=>a.name===t.name)
      assert.deepEqual(view.times,t.times)
      if(t.name==='Hips.position'){
        assert.deepEqual(live.values,t.values)
        for(let i=0;i<t.values.length;i++)if(i%3!==1)assert.equal(view.values[i],t.values[i])
      }else if(/(Foot|ToeBase)\.quaternion$/.test(t.name)){
        assert.deepEqual(live.times,t.times)
        assert.deepEqual(live.values,view.values)
      }else assert.equal(view,t)
    }
    const g=world({mode:'explore',outfit:name}),dt=1/60
    function advance(){
      g.update(dt,{...input,w:true,slow:true})
      root.position.set(g.p[0],g.y,g.p[1])
      actor.pose(g,g.time,dt)
      root.updateMatrixWorld(true)
    }
    for(let i=0;i<100;i++)advance()
    const boots=()=>actor.feet.legs.map(leg=>boot(actor.clothes,leg))
    const game=boots()
    for(let i=0;i<70;i++){
      advance()
      const height=Math.min(...game.map(b=>b.check(actor.actions.walk.time/walk.duration)))
      assert(height>-.006&&height<.02,'game support '+height)
    }
    game.forEach(b=>b.finish())

    const preview=boots(),mixer=new AnimationMixer(root)
    mixer.clipAction(studio).play()
    // Include samples between keys, both support changes and the seam.
    for(let i=0;i<=96;i++){
      mixer.setTime(studio.duration*i/96)
      root.updateMatrixWorld(true)
      const height=Math.min(...preview.map(b=>b.check(i/96)))
      assert(height>-.004&&height<.009,'studio support '+height)
    }
    preview.forEach(b=>b.finish())
  })

  test(name+' clears the Studio floor when changing pace or coming to rest',async()=>{
    const bytes=new Uint8Array(readFileSync('assets/characters/'+name+'.glb'))
    const {scene:root,animations}=await new GLTFLoader().parseAsync(bytes.buffer,'')
    const mesh=root.getObjectByProperty('isSkinnedMesh',true)
    const {clips}=motionClips(animations,mesh.skeleton,name,true)
    const actor=new Survivor({material:()=>({defines:{}})},name,{root,mesh,animations})
    actor.pose(world({mode:'explore',outfit:name}),0,0)
    const boots=actor.feet.legs.map(leg=>boot(actor.clothes,leg))
    const mixer=new AnimationMixer(root),raise=previewFloor(actor.clothes)
    const [idle,walk,sprint,talk]=[clips.Standing,clips.walk,clips.Sprint_Loop,clips.Idle_Talking_Loop]
      .map(clip=>mixer.clipAction(clip))
    for(const [from,to] of [[walk,sprint],[sprint,walk],[idle,sprint],[sprint,idle],[walk,talk],[talk,walk]]){
      for(let j=0;j<8;j++){
        root.rotation.y=j*.71
        from.reset().play()
        from.time=from.getClip().duration*j/8
        mixer.update(0)
        from.fadeOut(.22)
        to.reset().play().fadeIn(.22)
        switchGait(from,to,walk,sprint,.22)
        if(from===idle||to===idle||from===talk||to===talk)assert.equal(to.time,0)
        else{
          const phase=a=>(a.time+.11)/a.getClip().duration-(a===walk?.5:.11)
          const beat=phase(from)-phase(to)
          assert(Math.abs(beat-Math.round(beat))<1e-6)
        }
        for(let i=1;i<=15;i++){
          mixer.update(1/60)
          root.position.y=0
          if(i/60<.22)root.position.y=raise()
          root.updateMatrixWorld(true)
          assert(root.position.y<.065)
          for(const b of boots)assert(b.sample().low>-.006,'boot crossed the shadow plane')
        }
        mixer.stopAllAction()
      }
    }
  })

  test(name+' rolls through the Studio sprint and leaves the live contact tracks intact',async()=>{
    const bytes=new Uint8Array(readFileSync('assets/characters/'+name+'.glb'))
    const {scene:root,animations}=await new GLTFLoader().parseAsync(bytes.buffer,'')
    const mesh=root.getObjectByProperty('isSkinnedMesh',true)
    const source=closeLoop(animations.find(a=>a.name==='Sprint_Loop').clone())
    const preview=motionClips(animations,mesh.skeleton,name,true).clips.Sprint_Loop
    const actor=new Survivor({material:()=>({defines:{}})},name,{root,mesh,animations})
    const live=actor.clips.Sprint_Loop
    const legs=t=>/(Leg|Foot|ToeBase)\.quaternion$/.test(t.name)
    assert.deepEqual(live.tracks.filter(legs),source.tracks.filter(legs))
    assert.deepEqual(preview.tracks.filter(t=>!legs(t)),live.tracks.filter(t=>!legs(t)))
    assert.equal(preview.tracks.length,live.tracks.length)
    assert.equal(preview.duration,source.duration)
    actor.pose(world({mode:'explore',outfit:name}),0,0)
    const mixer=new AnimationMixer(root)
    const boots=actor.feet.legs.map(leg=>boot(actor.clothes,leg))
    const ankle=leg=>leg.boot.getWorldPosition(new Vector3()).setY(0)
    const travel=[]
    mixer.clipAction(live).play()
    for(let i=0;i<=160;i++){
      mixer.setTime(live.duration*i/160)
      travel.push(actor.feet.legs.map(ankle))
    }
    mixer.stopAllAction()
    mixer.clipAction(preview).play()
    for(let i=0;i<=160;i++){
      mixer.setTime(preview.duration*i/160)
      root.updateMatrixWorld(true)
      for(const [j,leg] of actor.feet.legs.entries()){
        const t=(i/160+leg.offset)%1
        const {heel,ball,low,bend}=boots[j].sample()
        assert(ankle(leg).distanceTo(travel[i][j])<.004,'sprint reach changed')
        assert(low>-.005&&bend<.29,'sole or toe at '+t+' '+[low,bend])
        if(t>=.05&&t<=.175)assert(ball<.012,'supporting sole '+ball)
        if(t>=.06&&t<=.11)assert(heel<.012&&bend<.06,'landing '+[heel,bend])
        if(t>=.17&&t<=.18)assert(heel-ball>.017&&bend>.13,'no toe-off')
        if(t%.5>.31&&t%.5<.37)assert(low>.07,'lost sprint flight')
      }
    }
  })
}
