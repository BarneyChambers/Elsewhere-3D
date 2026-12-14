// Offline retargeting of the public-domain Universal Animation Library to
// the Grab3D humanoid rig. Both face +Z in glTF's Y-up coordinate frame.
// Compute a world-space change from the source bind pose, align the different
// T vs A arm poses, then recover local transforms down the destination hierarchy.
import {Matrix4,Quaternion,Vector3} from 'three'
const V=Vector3,Q=Quaternion
const names={
  Hips:'pelvis',Spine02:'spine_01',Spine01:'spine_02',Spine:'spine_03',
  neck:'neck_01',Head:'Head'
}
for(const [prefix,side] of [['Left','l'],['Right','r']]){
  for(const [dst,src] of Object.entries({Shoulder:'clavicle',Arm:'upperarm',ForeArm:'lowerarm',Hand:'hand',
    UpLeg:'thigh',Leg:'calf',Foot:'foot',ToeBase:'ball'}))names[prefix+dst]=src+'_'+side
}
// The KayKit medium rig has a shared upper chest and no clavicle or neck
// bones. Reusing chest's world rotation for those bind offsets preserves
// the full target hierarchy without multiplying its rotation twice.
const kayNames={Hips:'hips',Spine02:'spine',Spine01:'chest',Spine:'chest',neck:'chest',Head:'head'}
for(const [prefix,side] of [['Left','l'],['Right','r']]){
  kayNames[prefix+'Shoulder']='chest'
  for(const [dst,src] of Object.entries({Arm:'upperarm',ForeArm:'lowerarm',Hand:'hand',UpLeg:'upperleg',Leg:'lowerleg',Foot:'foot',ToeBase:'toes'}))kayNames[prefix+dst]=src+'.'+side
}
const worldP=n=>new V().fromArray(n.getWorldTranslation())
const worldQ=n=>new Q().fromArray(n.getWorldRotation()).normalize()
const nodeMap=root=>Object.fromEntries(root.listNodes().map(n=>[n.getName(),n]))
const between=(a,b)=>worldP(b).sub(worldP(a)).normalize()
function sample(source,clip){
  const nodes=source.getRoot().listNodes()
  const base=nodes.map(n=>[n.getTranslation().slice(),n.getRotation().slice()])
  // The animation source is reused, so reset it before sampling each take.
  const restore=()=>nodes.forEach((n,i)=>n.setTranslation(base[i][0]).setRotation(base[i][1]))
  let length=0
  const channels=[]
  for(const ch of clip.listChannels()){
    const sampler=ch.getSampler(),n=ch.getTargetNode(),path=ch.getTargetPath()
    if(!n||path==='scale'||/index|middle|pinky|ring|thumb/.test(n.getName()))continue
    const times=sampler.getInput().getArray(),data=sampler.getOutput().getArray(),rot=path==='rotation'
    length=Math.max(length,times.at(-1))
    let j=0
    channels.push(t=>{
      while(j<times.length-2&&times[j+1]<t)j++
      const k=Math.min(j+1,times.length-1),mix=Math.min(1,(t-times[j])/(times[k]-times[j]||1))
      if(rot)n.setRotation(new Q().fromArray(data,4*j).slerp(new Q().fromArray(data,4*k),mix).normalize().toArray())
      else n.setTranslation(new V().fromArray(data,3*j).lerp(new V().fromArray(data,3*k),mix).toArray())
    })
  }
  return {length,set:t=>{for(const fn of channels)fn(t)},restore}
}
export function normalizeRig(doc){
  const root=doc.getRoot(),nodes=nodeMap(root)
  // Make the bone and skinned mesh nodes share a metre-based bind space.
  const scale=nodes.Armature.getScale()[0]
  const skin=root.listSkins()[0],joints=skin.listJoints()
  if(!nodes.Hips||!nodes.Spine02||!(scale>0))throw Error('Unexpected target rig')
  const p=new Map(joints.map(n=>[n,worldP(n)]))
  nodes.Armature.setScale([1,1,1])
  for(const n of joints)n.setTranslation(n.getTranslation().map(x=>x*scale))
  for(const n of root.listNodes())if(n.getMesh())n.setScale([1,1,1])
  const inverse=skin.getInverseBindMatrices()
  for(const [i,n] of joints.entries()){
    if(p.get(n).distanceTo(worldP(n))>.001)throw Error('Rig unit conversion failed')
    inverse.setElement(i,new Matrix4().fromArray(n.getWorldMatrix()).invert().toArray())
  }
  for(const clip of root.listAnimations()){
    for(const ch of clip.listChannels()){
      if(ch.getTargetPath()==='translation'){
        const a=ch.getSampler().getOutput().getArray()
        for(let i=0;i<a.length;i++)a[i]*=scale
      }
    }
  }
}
// Extract a modest set of boot vertices, weighted to match the in-game skin.
// One fixed correction per clip preserves airborne phases and natural hip bob.
function floorProbe(doc){
  const root=doc.getRoot(),skin=root.listSkins()[0],joints=skin.listJoints()
  const inv=joints.map((n,i)=>new Matrix4().fromArray(skin.getInverseBindMatrices().getElement(i,[])))
  const geo=root.listMeshes()[0].listPrimitives()[0]
  const a=n=>geo.getAttribute(n).getArray(),pos=a('POSITION'),joint=a('JOINTS_0'),weights=a('WEIGHTS_0')
  const low=[]
  for(let i=0;i<pos.length/3;i++)if(pos[i*3+1]<.045)low.push(i)
  if(!low.length)throw Error('No soles near ground')
  const feet=low.filter((_,i)=>i%Math.max(1,Math.floor(low.length/420))===0)
  return ()=>{
    const mat=joints.map((n,i)=>new Matrix4().fromArray(n.getWorldMatrix()).multiply(inv[i]).elements)
    let floor=Infinity
    for(const i of feet){
      let y=0
      for(let k=4*i;k<4*i+4;k++)if(weights[k]){
        const m=mat[joint[k]]
        y+=weights[k]*(m[1]*pos[3*i]+m[5]*pos[3*i+1]+m[9]*pos[3*i+2]+m[13])
      }
      floor=Math.min(floor,y)
    }
    return floor
  }
}
export function retarget(dest,source,include){
  const root=dest.getRoot(),from=nodeMap(source.getRoot()),to=nodeMap(root),list=Object.keys(names)
  const kay=!!from['upperleg.l']
  const src=k=>from[(kay?kayNames:names)[k]]
  const probe=floorProbe(dest)
  const bind={},correction={}
  for(const k of list){
    if(!to[k]||!src(k))throw Error('Missing bone '+k)
    bind[k]={p:to[k].getTranslation().slice(),q:to[k].getRotation().slice()}
    let align=new Q()
    if(/Arm$|UpLeg$|Leg$|Hand$/.test(k)){
      const a=k.replace('Hand','ForeArm')
      const b=a.endsWith('ForeArm')?a.replace('ForeArm','Hand'):a.endsWith('Arm')?a.replace('Arm','ForeArm'):
        a.endsWith('UpLeg')?a.replace('UpLeg','Leg'):a.replace('Leg','Foot')
      align.setFromUnitVectors(between(to[a],to[b]),between(src(a),src(b)))
    }
    correction[k]=worldQ(src(k)).invert().multiply(align).multiply(worldQ(to[k]))
  }
  const baseTo=worldP(to.Hips),baseFrom=worldP(src('Hips'))
  const legLen=(a,b,c)=>worldP(a).distanceTo(worldP(b))+worldP(b).distanceTo(worldP(c))
  const legScale=legLen(to.LeftUpLeg,to.LeftLeg,to.LeftFoot)/legLen(src('LeftUpLeg'),src('LeftLeg'),src('LeftFoot'))
  for(const original of source.getRoot().listAnimations()){
    const name=original.getName()
    if(!include.includes(name))continue
    const animation=dest.createAnimation(name)
    const track=sample(source,original),count=Math.max(2,Math.round(track.length*30))
    const times=Float32Array.from({length:count+1},(_,i)=>i/count*track.length)
    const rotations=Object.fromEntries(list.map(k=>[k,[]])),offsets=[],floors=[]
    for(const t of times){
      track.set(t)
      const p=worldP(src('Hips')).sub(baseFrom)
      if(kay){
        // The physics controller owns displacement. Preserve pelvis bob but
        // remove the clip's global translation to keep a continuous sweep.
        p.sub(worldP(from.root))
        p.x=Math.max(-.042,Math.min(.042,p.x))
        p.z=Math.max(-.043,Math.min(.043,p.z))
        p.y*=.71
      }
      p.multiplyScalar(legScale).add(baseTo)
      to.Hips.setTranslation(p.toArray());offsets.push(p)
      // Order follows the parent chain, starting at the pelvis.
      for(const k of list){
        const n=to[k],parent=n.getParentNode()
        const q=worldQ(parent).invert().multiply(worldQ(src(k))).multiply(correction[k]).normalize()
        const last=rotations[k].at(-1)
        if(last&&q.dot(last)<0)q.set(-q.x,-q.y,-q.z,-q.w)
        n.setRotation(q.toArray())
        rotations[k].push(q)
      }
      floors.push(probe())
    }
    const min=Math.min(...floors),max=Math.max(...floors)
    const vertical=/^Swim/.test(name)?0:Math.min(.25,Math.max(-.25,-min+.002))
    // Adjust contact stances only during walking and idle, preserve jumps.
    const planted=/^Walk|^Idle|^Crouch|^Zombie/.test(name)
    for(let i=0;i<offsets.length;i++){
      const bias=planted?Math.min(.052,Math.max(0,floors[i]-min-.004)):0
      offsets[i].y+=vertical-bias
    }
    const input=dest.createAccessor().setType('SCALAR').setArray(times).setBuffer(root.listBuffers()[0])
    function channel(bone,path,type,values){
      const data=new Float32Array(values.flatMap(v=>v.toArray()))
      const out=dest.createAccessor().setType(type).setArray(data).setBuffer(root.listBuffers()[0])
      const curve=dest.createAnimationSampler().setInput(input).setOutput(out).setInterpolation('LINEAR')
      animation.addSampler(curve)
      animation.addChannel(dest.createAnimationChannel().setTargetNode(bone).setTargetPath(path).setSampler(curve))
    }
    channel(to.Hips,'translation','VEC3',offsets)
    for(const k of list)channel(to[k],'rotation','VEC4',rotations[k])
    if(process.env.VERBOSE)console.log(name,track.length.toFixed(3),'sole range',min.toFixed(3),max.toFixed(3))
    track.restore()
    for(const k of list)to[k].setTranslation(bind[k].p).setRotation(bind[k].q)
  }
}

