import {Matrix4,Vector3} from 'three'
import {skull} from './gear-fit.js'

// The cycle system owns a borrowed shell and can replace or dispose it
// before the avatar update. Only restore a mesh that it still owns.
const helmets=new WeakMap()
export function anchorHelmet(actor,avatar){
  const shell=actor.helmet?.mesh
  let entry=helmets.get(actor)
  if(entry&&entry.shell!==shell){
    helmets.delete(actor)
    entry=null
  }
  if(!shell)return
  if(!avatar){
    if(!entry)return
    entry.parent.add(shell)
    shell.position.copy(entry.position)
    shell.quaternion.copy(entry.rotation)
    shell.scale.copy(entry.scale)
    helmets.delete(actor)
    return
  }
  const {pose,morph}=avatar,joint=pose.at.head
  if(entry?.joint===joint&&entry.version===morph.version&&shell.parent===joint.bone)return
  if(!entry){
    entry={shell,parent:shell.parent??actor.head,position:shell.position.clone(),
      rotation:shell.quaternion.clone(),scale:shell.scale.clone()}
    helmets.set(actor,entry)
  }
  const {cx,cy,cz,width,upper,lower,depth}=skull(pose.positions)
  const closed=actor.helmet.coverage==='closed'
  const chin=(cy-lower*114)*.001,height=(upper*127+lower*114)*.001
  if(!shell.geometry.boundingBox)shell.geometry.computeBoundingBox()
  const bounds=shell.geometry.boundingBox
  // The original sections are authored in metres from a neck pivot.
  // Preserve the visor, peak and chin strap as a single rigid assembly.
  const size=width*.155+(closed?.081:.054)
  const sx=size/(2*Math.max(bounds.max.x,-bounds.min.x))
  const sy=(height+(closed?.046:.034))/(bounds.max.y-bounds.min.y)
  const sz=(depth*.223+(closed?.066:.052))/(closed?.344:.317)
  shell.scale.set(sx,sy,sz)
  // The closed shell's central underside rises above its lowest neck
  // edge. Leave room for the jaw as well as the exterior rubber trim.
  shell.position.set(cx*.001,chin-(closed?.027:.009)-bounds.min.y*sy,cz*.001-(closed?.031:.022)*sz)
    .sub(joint.bind)
  joint.bone.add(shell)
  entry.joint=joint
  entry.version=morph.version
}

// The material point beneath the clip stays on the original triangle as
// the shirt, pockets and harness flex. Keep only nonzero contributions.
// Read just these three points per frame so breathing offsets remain live.
function stitch(surface,nodes,at){
  const {geometry:g,a,b,c,u,v,w}=surface
  const {position,skinWeight,skinIndex}=g.attributes
  const terms=[],q=new Vector3()
  for(const [i,corner] of [[a,u],[b,v],[c,w]]){
    for(let k=0;k<4;k++){
      const f=corner*skinWeight.getComponent(i,k)
      if(!f)continue
      const joint=nodes[skinIndex.getComponent(i,k)]
      terms.push({joint,weight:f,i})
    }
  }
  return ()=>{
    at.set(0,0,0)
    for(const {joint,weight,i} of terms){
      q.fromBufferAttribute(position,i).sub(joint.bind).applyQuaternion(joint.rotation).add(joint.point)
      at.addScaledVector(q,weight)
    }
  }
}

function front(layers,torso,x,y){
  let depth=-Infinity,hit
  for(const geometry of layers){
    const {position:p,skinIndex}=geometry.attributes,indices=geometry.index.array
    for(let j=0;j<indices.length;j+=3){
      const a=indices[j],b=indices[j+1],c=indices[j+2]
      if(!torso[skinIndex.getX(a)])continue
      const ay=p.getY(a)-y,by=p.getY(b)-y,cy=p.getY(c)-y
      if(ay<0&&by<0&&cy<0||ay>0&&by>0&&cy>0)continue
      const ax=p.getX(a)-x,bx=p.getX(b)-x,cx=p.getX(c)-x
      const u=bx*cy-by*cx,v=cx*ay-cy*ax,w=ax*by-ay*bx
      if((u<0||v<0||w<0)&&(u>0||v>0||w>0))continue
      const sum=u+v+w
      if(!sum)continue
      const z=(u*p.getZ(a)+v*p.getZ(b)+w*p.getZ(c))/sum
      if(z<=depth)continue
      hit={geometry,a,b,c,u:u/sum,v:v/sum,w:w/sum}
      depth=z
    }
  }
  return hit
}

const lamps=new WeakMap()
function fitClip(avatar,shirt,gear){
  const {nodes,at}=avatar.pose
  const torso=nodes.map(j=>/^(spine_|clavicle_|neck_|pelvis)/.test(j.name))
  const x=at.upperarm_r.bind.x*.385
  const y=at.pelvis.bind.y+(at.neck_01.bind.y-at.pelvis.bind.y)*.76
  const layers=gear?[shirt,gear]:[shirt]
  const clip=front(layers,torso,x,y),lower=front(layers,torso,x,y-.084)
  if(!clip)return null
  const top=new Vector3(),base=new Vector3(),up=new Vector3(),right=new Vector3(),out=new Vector3()
  const pin=stitch(clip,nodes,top),handle=lower&&stitch(lower,nodes,base),matrix=new Matrix4()
  const {spine_03:spine}=at
  return {shirt,gear,version:avatar.fitRevision,place(root,lamp){
    pin()
    right.set(1,0,0).applyQuaternion(spine.rotation)
    out.set(0,0,1).applyQuaternion(spine.rotation)
    up.set(0,1,0).applyQuaternion(spine.rotation)
    // Keep the handle near the chest without letting a radio or the lip
    // of a pocket turn it horizontal. No ray tests in the animation loop.
    if(handle){
      handle()
      const slope=top.dot(out)-base.dot(out)
      up.addScaledVector(out,Math.max(-.39,Math.min(.09,slope/.084-.09))).normalize()
      out.crossVectors(right,up).normalize()
    }
    lamp.rotation.x=0
    lamp.position.set(0,-.122,.015)
    matrix.makeBasis(right,up,out).setPosition(top)
    avatar.root.updateWorldMatrix(true,false)
    root.matrix.multiplyMatrices(avatar.root.matrixWorld,matrix)
    root.matrixWorldNeedsUpdate=true
  }}
}

export function anchorLamp(equipment,avatar){
  if(!avatar?.root.visible)return false
  const shirt=avatar.outfit?.group.getObjectByName('HM08 cloth')?.geometry
  if(!shirt)return false
  const gear=avatar.gear?.group.children[0]?.geometry
  let clip=lamps.get(avatar)
  if(!clip||clip.shirt!==shirt||clip.gear!==gear||clip.version!==avatar.fitRevision){
    clip=fitClip(avatar,shirt,gear)
    if(!clip)return false
    lamps.set(avatar,clip)
  }
  clip.place(equipment.root,equipment.slots.lamp)
  return true
}
