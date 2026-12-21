import {AnimationClip,MathUtils,Quaternion,QuaternionKeyframeTrack,Vector3} from 'three'
import {reach} from './grip.js'

const bind=(skeleton,name)=>skeleton.boneInverses[skeleton.bones.indexOf(skeleton.getBoneByName(name))].clone().invert()

// The imported walk holds the heel up and the toe bent back even at
// midstance. Use each boot's own planted key as its neutral orientation.
// Bake only the affected tracks once, before binding the mixer.
export function walkClip(walk,skeleton,preview=false){
  const tracks=Object.fromEntries(walk.tracks.map(t=>[t.name,t]))
  const edit=name=>(tracks[name]=tracks[name].clone())
  const pelvis=tracks['Hips.quaternion'].createInterpolant()
  const hips=preview&&edit('Hips.position')
  const rest=new Quaternion(),shin=new Quaternion(),q=new Quaternion(),joint=new Quaternion()
  const offset=new Vector3(),v=new Vector3()
  for(const side of ['Left','Right']){
    const boot=side+'Foot',toe=side+'ToeBase',stance=side==='Left'?walk.duration*.5:0
    const axis=bind(skeleton,boot),flat=new Quaternion().setFromRotationMatrix(axis)
    const localToe=new Quaternion().setFromRotationMatrix(axis.clone().invert().multiply(bind(skeleton,toe)))
    const chain=[side+'UpLeg',side+'Leg',boot].map(name=>({
      position:hips&&tracks[name+'.position'].createInterpolant(),
      rotation:tracks[name+'.quaternion'].createInterpolant()
    }))
    // Sample the leg without posing the live skeleton. For a flat sole
    // the foot's world rotation must equal its bind rotation.
    function ankle(time){
      offset.set(0,0,0)
      q.fromArray(pelvis.evaluate(time))
      for(const bone of chain){
        if(hips)offset.add(v.fromArray(bone.position.evaluate(time)).applyQuaternion(q))
        shin.copy(q)
        q.multiply(joint.fromArray(bone.rotation.evaluate(time)))
      }
      return q
    }
    const level=ankle(stance).clone().invert()
    const roll=time=>ankle(time).multiply(level).slerp(rest,.22)
    const foot=edit(boot+'.quaternion')
    for(const [i,time] of foot.times.entries()){
      const tilt=roll(time)
      shin.invert().multiply(tilt).multiply(flat).normalize().toArray(foot.values,4*i)
    }
    // Leave some flex at push-off, with the toe moving relative to
    // the boot so it follows the heel through the passing swing.
    const tip=edit(toe+'.quaternion')
    const neutral=new Quaternion().fromArray(tip.createInterpolant().evaluate(stance)).invert()
    for(let i=0;i<tip.values.length;i+=4){
      q.fromArray(tip.values,i).multiply(neutral).slerp(rest,.44)
        .multiply(localToe).normalize().toArray(tip.values,i)
    }
    // Gameplay has terrain contact. Studio needs the lower of the
    // two soles on a level floor. Project the heel and ball from the
    // ankle at each pelvis key without changing horizontal travel.
    if(hips){
      const height=axis.elements[13]
      for(const [i,time] of hips.times.entries()){
        const tilt=roll(time)
        const up=v.set(0,1,0).applyQuaternion(tilt.invert())
        const low=offset.y-height*up.y+Math.min(-.09*up.z,.115*up.z)
        const y=3*i+1
        hips.values[y]=side==='Left'?-low:Math.max(-low,hips.values[y])
      }
    }
  }
  return new AnimationClip(walk.name,walk.duration,Object.values(tracks))
}

// The sprint folds the toe back almost 40 degrees and leaves a gap
// under the shorter legs. In play the terrain solver sets the feet.
// For Studio, bake contact into copies of the two leg chains once.
// Keep the original pelvis motion and allow flight between supports.
export function previewSprint(clip,skeleton){
  const tracks=Object.fromEntries(clip.tracks.map(t=>[t.name,t]))
  const position=tracks['Hips.position'].createInterpolant()
  const {smoothstep}=MathUtils
  const q=new Quaternion(),tilt=new Quaternion()
  const up=new Vector3(),goal=new Vector3(),ahead=new Vector3(0,0,1)
  for(const side of ['Left','Right']){
    const phase=f=>(f+(side==='Left'?.5:1))%1-.5
    const joints=['Hips',side+'UpLeg',side+'Leg',side+'Foot'].map(name=>skeleton.getBoneByName(name).clone(false))
    const [hips,thigh,shin,boot]=joints
    hips.add(thigh);thigh.add(shin);shin.add(boot)
    const axis=bind(skeleton,boot.name),flat=new Quaternion().setFromRotationMatrix(axis)
    const span=shin.position.length()+boot.position.length()-.002
    const rotation=joints.map(j=>tracks[j.name+'.quaternion'].createInterpolant())
    const times=[],values=joints.map(()=>[])
    // Sample halfway between the 20 imported intervals during contact.
    // The knee straightens fast enough to dip the sole between keys.
    for(let k=0;k<=40;k++){
      const time=clip.duration*k/40,t=phase(k/40)
      const support=smoothstep(t,0,.05)-smoothstep(t,.175,.25)
      if(k%2&&!support)continue
      hips.position.fromArray(position.evaluate(time))
      joints.forEach((j,i)=>j.quaternion.fromArray(rotation[i].evaluate(time)))
      hips.updateMatrixWorld(true)
      const level=smoothstep(t,-.085,.06)-smoothstep(t,.11,.28)
      q.setFromRotationMatrix(boot.matrixWorld).slerp(flat,level)
      if(support){
        // Project the lower of the heel and ball. Limit the drop before
        // solving so full extension cannot pull the boot back inwards.
        tilt.copy(q).invert().premultiply(flat)
        up.set(0,1,0).applyQuaternion(tilt)
        const sole=axis.elements[13]*up.y-Math.min(-.09*up.z,.108*up.z)
        goal.setFromMatrixPosition(boot.matrixWorld)
        goal.y+=(sole+.005-goal.y)*support
        const hip=up.setFromMatrixPosition(thigh.matrixWorld)
        const extent=span*span-(goal.x-hip.x)**2-(goal.z-hip.z)**2
        goal.y=Math.max(goal.y,hip.y-Math.sqrt(Math.max(0,extent)))
        reach(thigh,shin,boot,goal,ahead,support)
      }
      boot.quaternion.setFromRotationMatrix(shin.matrixWorld).invert().multiply(q).normalize()
      times.push(time)
      for(let i=1;i<joints.length;i++)joints[i].quaternion.toArray(values[i],values[i].length)
    }
    for(let i=1;i<joints.length;i++){
      const name=joints[i].name+'.quaternion'
      tracks[name]=new QuaternionKeyframeTrack(name,times,values[i])
    }
    // Bring the toe along with the heel until the forefoot takes the load.
    const toe=side+'ToeBase',tip=tracks[toe+'.quaternion'].clone()
    const neutral=new Quaternion().setFromRotationMatrix(axis.invert().multiply(bind(skeleton,toe)))
    for(const [i,time] of tip.times.entries()){
      const flex=.39*smoothstep(phase(time/clip.duration),.115,.2)
      q.fromArray(tip.values,4*i).slerp(neutral,1-flex).normalize().toArray(tip.values,4*i)
    }
    tracks[tip.name]=tip
  }
  return new AnimationClip(clip.name,clip.duration,Object.values(tracks))
}

// Walk and sprint load the same leg at different points in their cycles.
// Line up midstance halfway through the blend, allowing for cadence.
export function switchGait(from,to,walk,sprint,fade){
  if(from!==walk&&from!==sprint||to!==walk&&to!==sprint)return
  const a=from.getClip().duration,b=to.getClip().duration
  const stance=to===walk?.39:-.39
  to.time=((from.time+fade*.5)/a+stance+1)%1*b-fade*.5
  if(to.time<0)to.time+=b
}

// Mixing two individually planted poses can lengthen the leg enough to
// drive the boot through the floor. Cache support points on the actual
// soles once. Only the short Studio crossfade needs a clearance check.
export function previewFloor(skin){
  const {skeleton,geometry:{attributes:{position:p}}}=skin
  const toes=['LeftToeBase','RightToeBase'].map(name=>skeleton.getBoneByName(name))
  const pitch=[-2,-.36,0,.36,2],size=pitch.length*2
  const low=new Float32Array(size*2).fill(Infinity)
  const at=new Int32Array(size*2).fill(-1)
  for(let i=0;i<p.count;i++){
    const y=p.getY(i)
    if(y>.06)continue
    const x=p.getX(i),z=p.getZ(i)
    let k=x<0?size:0
    for(const slope of pitch){
      const h=y+slope*z
      if(h-.28*x<low[k]){low[k]=h-.28*x;at[k]=i}
      k++
      if(h+.28*x<low[k]){low[k]=h+.28*x;at[k]=i}
      k++
    }
  }
  const supports=[...new Set(at)].filter(i=>i>=0),v=new Vector3()
  return ()=>{
    for(const toe of toes)toe.updateWorldMatrix(true,false)
    let lift=0
    for(const i of supports){
      const point=skin.applyBoneTransform(i,v.fromBufferAttribute(p,i))
      lift=Math.max(lift,-point.applyMatrix4(skin.matrixWorld).y)
    }
    return lift
  }
}
