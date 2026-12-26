import {Vector3,Quaternion,Euler,Matrix4} from 'three'
import {reach} from './grip.js'

const span=25,scale=50,vertical=18,forward=9

// Fill the spaces between stitches. Let the profile recede by at most
// 12 mm per sample, even where a small pouch ends above the thigh.
function spread(profile,stride){
  for(let i=stride;i<profile.length;i++)if(stride!==1||i%span)
    profile[i]=Math.max(profile[i],profile[i-stride]-.012)
  for(let i=profile.length-stride-1;i>=0;i--)if(stride!==1||(i+1)%span)
    profile[i]=Math.max(profile[i],profile[i+stride]-.012)
}

function clearance(side,local,points,origin,s,sample){
  let gap=.16
  for(const p of points){
    const v=sample.copy(p).applyMatrix4(local)
    const y=Math.min(span-1,Math.max(0,(v.y-origin.y)*scale+vertical-.5))
    const z=Math.min(span-1,Math.max(0,(v.z-origin.z)*scale+forward-.5))
    const r=Math.min(span-2,Math.floor(y)),c=Math.min(span-2,Math.floor(z)),i=r*span+c
    const a=side[i]+(side[i+1]-side[i])*(z-c)
    const b=side[i+span]+(side[i+span+1]-side[i+span])*(z-c)
    gap=Math.min(gap,v.x*s-(a+(b-a)*(y-r)))
  }
  return gap
}

// Find the outside seam on the actual outfit once per change of clothes.
// The coat, tool pouches and underlying build can move it by several inches.
export class RestingArm{
  constructor(actor){
    const sk=actor.mesh.skeleton
    this.hip=sk.boneInverses[sk.bones.indexOf(actor.hips)]
    this.origin=new Vector3().setFromMatrixPosition(this.hip.clone().invert())
    this.seam=new Vector3()
    // Wrist height, forward offset and palm pitch, yaw and roll in
    // pelvis space. The wrist axes differ across the three bind poses.
    const [height,depth,pitch,yaw,roll]=actor.name==='female-mechanic'?[.029,.045,-.18,-.21,-.03]:
      actor.name==='hiker'?[.026,.024,-.156,-.289,-.193]:[.04,.045,-.28,-.21,-.18]
    this.height=height;this.depth=depth
    this.wristIndex=sk.bones.indexOf(actor.hand)
    this.wristOrigin=new Vector3().setFromMatrixPosition(sk.boneInverses[this.wristIndex].clone().invert())
    this.cant=new Quaternion().setFromEuler(new Euler(pitch,yaw,roll,'YXZ'))
    this.palm=new Quaternion().setFromRotationMatrix(this.hip)
      .multiply(this.cant)
      .multiply(new Quaternion().setFromRotationMatrix(sk.boneInverses[this.wristIndex]).invert())
    this.goal=new Vector3();this.pole=new Vector3()
    this.local=new Matrix4();this.sample=new Vector3()
    this.arm=new Quaternion();this.fore=new Quaternion();this.wrist=new Quaternion()
    this.q=new Quaternion()
  }
  measure(actor){
    const mesh=actor.clothes,sk=mesh.skeleton
    // Only the local survivor needs moving profiles for both arms.
    if(actor.view.player===actor)this.hands??=actor.swing.arms.map(({hand,thigh})=>({
      index:sk.bones.indexOf(hand),thigh:sk.boneInverses[sk.bones.indexOf(thigh)],
      hip:new Float32Array(span*span),leg:new Float32Array(span*span),points:[]
    }))
    const {position,skinIndex,skinWeight}=mesh.geometry.attributes
    const waist=sk.bones.map(b=>b.name.endsWith('UpLeg')?'leg':/Hips|Spine/.test(b.name)?'hip':null)
    // Project the jacket, pouches and thigh onto a 2 cm grid beside
    // the belt. A padded mitten can be much thicker than a bare palm.
    // Measure the actual hand against this profile in the settled pose.
    if(this.hands)for(const hand of this.hands){hand.hip.fill(0);hand.leg.fill(0)}
    const side=new Float32Array(span*span)
    let edge=.134
    for(let i=0;i<position.count;i++){
      const x=position.getX(i)
      if(Math.abs(x)<.08||!waist[skinIndex.getX(i)])continue
      const y=position.getY(i)-this.origin.y,z=position.getZ(i)-this.origin.z
      if(y>-.092&&y<.124&&z>-.087&&z<.169)edge=Math.max(edge,x)
      const row=Math.floor(scale*y)+vertical,col=Math.floor(scale*z)+forward
      if(row<0||row>=span||col<0||col>=span)continue
      const at=span*row+col
      if(this.hands){
        const parent=skinWeight.getX(i)>.5?skinIndex.getX(i):skinIndex.getY(i)
        const grid=this.hands[x>0?0:1][waist[parent]||'hip']
        grid[at]=Math.max(grid[at],Math.abs(x))
      }
      if(x>0)side[at]=Math.max(side[at],x)
    }
    const point=new Vector3()
    let contact=0
    for(let i=0;i<position.count;i++){
      if(skinIndex.getX(i)!==this.wristIndex)continue
      point.fromBufferAttribute(position,i).sub(this.wristOrigin).applyQuaternion(this.cant)
      const row=Math.floor(scale*(this.height+point.y))+vertical,col=Math.floor(scale*(this.depth+point.z))+forward
      if(row<1||row>=span-1||col<1||col>=span-1)continue
      const at=span*row+col
      // Neighbours contribute a tapered margin across empty cells.
      for(let j=at-span;j<=at+span;j+=span){
        const nearby=Math.max(side[j],Math.max(side[j-1],side[j+1])-.016)
        contact=Math.max(contact,nearby-point.x-(j===at?0:.016))
      }
    }
    // Keep the cuff clear as well. The coarser mesh samples fewer
    // folds and thumb vertices, so it needs an extra few millimetres.
    const x=Math.max(edge+.012,contact+(actor.fittedHero?.014:.024))
    this.seam.set(x,this.origin.y+this.height,this.origin.z+this.depth).applyMatrix4(this.hip)
    this.outfit=mesh.geometry.id
    if(!this.hands)return
    // Keep only the exposed corners of a fitted hand. At most 26
    // samples per wrist, independent of the number of glove stitches.
    const support=new Float32Array(26),ids=new Uint32Array(26)
    for(const hand of this.hands){
      for(const grid of [hand.hip,hand.leg]){
        spread(grid,1);spread(grid,span)
      }
      support.fill(-Infinity)
      for(let i=0;i<position.count;i++){
        if(skinIndex.getX(i)!==hand.index)continue
        const {x,y,z}=point.fromBufferAttribute(position,i)
        let j=0
        for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(let c=-1;c<=1;c++){
          if(!a&&!b&&!c)continue
          const d=a*x+b*y+c*z
          if(d>support[j]){support[j]=d;ids[j]=i}
          j++
        }
      }
      hand.points.length=0
      if(Number.isFinite(support[0]))for(const i of new Set(ids))
        hand.points.push(new Vector3().fromBufferAttribute(position,i))
    }
  }
  // A hand hanging behind a hammer can settle much closer than one
  // swinging past it. Test belt and cargo pockets separately. The thigh
  // turns away from the hip as the body shifts its weight.
  slack(actor,arm,skin){
    if(!this.hands||this.outfit!==actor.clothes.geometry.id)this.measure(actor)
    const {points,hip,leg,thigh}=this.hands[arm.s>0?0:1]
    if(!points.length)return 0
    const local=this.local.multiplyMatrices(actor.hips.matrixWorld,this.hip).invert().multiply(skin)
    const belt=clearance(hip,local,points,this.origin,arm.s,this.sample)
    local.multiplyMatrices(arm.thigh.matrixWorld,thigh).invert().multiply(skin)
    const gap=Math.min(belt,clearance(leg,local,points,this.origin,arm.s,this.sample))
    // Leave a little freedom for the swing. Inside the pouch margin
    // reverse the correction, including for a padded boxing glove.
    if(gap<.021)return Math.max(-.055,gap-.021)
    return Math.min(.105,Math.max(0,gap-(actor.fittedHero?.042:.05))*.74)
  }
  fit(actor,w){
    if(this.outfit!==actor.clothes.geometry.id)this.measure(actor)
    const {upper,hand}=actor.swing.arms[0],fore=hand.parent
    const {arm,wrist,q,goal,pole}=this
    arm.copy(upper.quaternion);this.fore.copy(fore.quaternion);wrist.copy(hand.quaternion)
    // The elbow leads. Let the wrist swing out around the coat before
    // turning the palm in to follow the pelvis as the weight shifts.
    goal.copy(this.seam).applyMatrix4(actor.hips.matrixWorld)
    goal.add(pole.set(.068*4*w*(1-w),0,0).applyQuaternion(actor.root.quaternion))
    pole.set(.131,-.097,-.25).applyQuaternion(actor.root.quaternion)
    reach(upper,fore,hand,goal,pole)
    q.setFromRotationMatrix(fore.matrixWorld).invert()
    upper.quaternion.slerp(arm,1-w*(.73+.27*w))
    fore.quaternion.slerp(this.fore,1-w*(1.21-.21*w))
    hand.quaternion.setFromRotationMatrix(actor.hips.matrixWorld).multiply(this.palm).premultiply(q)
      .slerp(wrist,1-w*(.53+.47*w))
    upper.updateMatrixWorld(true)
  }
}
