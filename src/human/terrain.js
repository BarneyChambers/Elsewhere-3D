import {Quaternion,Vector3} from 'three'

const inverse=new Quaternion(),sample=new Vector3(),source=new Vector3(),axis=new Vector3()
const contact=()=>({normal:new Vector3(),target:new Vector3(),goal:new Vector3(),pole:new Vector3(),
  down:new Vector3(),limit:Infinity})

// The original gait has already placed an ankle, oriented its heel and
// flexed its toe. Read the resulting boot depth along the support normal.
// This distinguishes a raised heel from a foot leaving the floor entirely.
function supportDepth(mesh,leg){
  const position=mesh.geometry.attributes.position
  const normal=leg.graded?leg.normal:null
  source.setFromMatrixPosition(leg.boot.matrixWorld)
  let depth=Infinity
  for(const id of leg.indices){
    sample.fromBufferAttribute(position,id)
    mesh.applyBoneTransform(id,sample).applyMatrix4(mesh.matrixWorld).sub(source)
    const d=normal?sample.dot(normal)/normal.y:sample.y
    depth=Math.min(depth,d)
  }
  return depth
}

// Footing's targets and the scene root share the same moving origin.
// Subtract the root before rotating, leaving all distances in metres.
export function terrainTarget(actor,avatar,g){
  const legs=actor.feet?.legs
  if(!avatar.soles||legs?.length!==2||!actor.mesh)return
  const feet=actor.fittedTerrain??=[contact(),contact()]
  inverse.copy(actor.root.quaternion).invert()
  for(let i=0;i<2;i++){
    const leg=legs[i],{normal,target}=feet[i]
    if(!leg?.boot||!leg.indices?.length||!leg.target||!Number.isFinite(leg.shadow?.y))return
    target.subVectors(leg.target,actor.root.position).applyQuaternion(inverse)
    if(!(target.lengthSq()<4))return
    if(leg.graded){
      if(!(leg.normal?.y>.5))return
      normal.copy(leg.normal).applyQuaternion(inverse)
      if(!(normal.y>.5))return
      normal.divideScalar(normal.y)
    }else normal.set(0,1,0)
    const depth=supportDepth(actor.mesh,leg)
    if(!Number.isFinite(depth)||!Number.isFinite(normal.lengthSq()))return
    const support=leg.shadow.y-actor.root.position.y+.003
    // A tread's ground already includes its lifting arc. On a planted
    // stair remove the source shoe margin before measuring the new sole.
    const planted=actor.treads?.amount>.99&&leg.tread?.touch
    target.y=planted?support:Math.max(support,target.y+depth)
    feet[i].release=actor.treads?0:Math.max(0,Math.min(1,((leg.clearance||0)-.012)/.025))
    feet[i].limit=Infinity
    if(actor.treads&&leg.tread)clearRiser(actor,leg,feet[i],avatar.soles.edges[i],g)
    if(!(target.lengthSq()<4))return
  }
  return feet
}

// Keep the uphill edge behind the next riser. The original step planner
// already reserved a margin for its boot. Move only the excess length,
// retaining the same offset throughout a loaded tread and swing.
function clearRiser(actor,leg,contact,edge,g){
  const {s,travel,amount,width,pivot,shuffle}=actor.treads
  const {target,down}=contact
  if(!s||!Number.isFinite(amount)||!leg.tread.forward||!Number.isFinite(leg.tread.edge))return
  const up=travel>0
  const extra=(up?edge.front+.008:edge.heel+.02)-leg.tread.edge
  const shift=Math.max(0,Math.min(.145,extra))*amount
  sample.copy(leg.tread.forward).multiplyScalar(up?-shift:shift)
  if(!s.source&&s.v&&s.p&&g?.p&&Number.isFinite(s.half)){
    const dx=leg.target.x-actor.root.position.x+g.p[0]-s.p[0]+sample.x
    const dz=leg.target.z-actor.root.position.z+g.p[1]-s.p[1]+sample.z
    const lane=dx*s.v[0]+dz*s.v[1],limit=Math.max(0,s.half-edge.half-.005)
    const adjust=Math.max(-.1,Math.min(.1,Math.max(-limit,Math.min(limit,lane))-lane))
    sample.x+=s.v[0]*adjust
    sample.z+=s.v[1]*adjust
  }
  target.add(sample.applyQuaternion(inverse))
  // During a full plant a longer shoe may overhang the tread. Ignore
  // that unsupported part of the sole when refining its contact height.
  if(!s.source&&s.p&&s.u&&!pivot&&!shuffle&&amount>.99&&leg.tread.touch&&width>0&&leg.tread.contact){
    const [x,z]=leg.tread.contact
    const along=(x-s.p[0])*s.u[0]+(z-s.p[1])*s.u[1]
    const centre=along+travel*actor.treads.dir*(leg.tread.edge-width*.5)
    if(!(centre>0&&centre<s.run))return
    down.copy(leg.tread.forward).multiplyScalar(up?-1:1).applyQuaternion(inverse)
    contact.limit=target.dot(down)+width-leg.tread.edge-shift+.004
  }
}

function kneePlane(pole,{thigh,calf,foot}){
  axis.subVectors(foot.sourcePoint,thigh.sourcePoint).normalize()
  pole.subVectors(calf.sourcePoint,thigh.sourcePoint)
  pole.addScaledVector(axis,-pole.dot(axis))
  if(pole.lengthSq()<.000025)pole.set(0,0,1).applyQuaternion(foot.rotation)
  pole.normalize()
}

// Match each ankle horizontally. The drawn HM08 skin and clothing set its
// vertical offset from the support, independently on the two sides. Move
// the root enough to keep the target inside both leg reach spheres.
export function plantFeet(pose,feet,soles,reach){
  const {root,limbs}=pose
  soles.scan(feet)
  // Preserve the retargeted pelvis path. Scaling a lifted ankle back
  // onto its source arc must not drive the whole body into the floor.
  let desired=root.position.y
  for(let i=0;i<2;i++){
    const {target,normal,goal,pole}=feet[i],limb=limbs[i]
    const {thigh,calf,foot}=limb
    const depth=normal.dot(foot.point)-soles.heights[i]
    if(!Number.isFinite(depth))return
    goal.copy(target)
    goal.y+=depth
    const length=calf.offset.length()+foot.offset.length()-.001
    let dx=goal.x-thigh.point.x,dz=goal.z-thigh.point.z
    // Beyond this point a long running stride on short legs would pull
    // the entire pelvis down to the ankle. Shorten the stride instead.
    const planar=Math.hypot(dx,dz)
    let maximum=.9*length
    if(feet[i].release){
      const rise=Math.max(0,thigh.point.y+root.position.y-goal.y-.018)
      if(rise<length){
        const free=Math.sqrt(length*length-rise*rise)
        maximum=Math.min(maximum,planar+(free-planar)*feet[i].release)
      }
    }
    if(planar>maximum){
      const scale=maximum/planar
      goal.x=thigh.point.x+dx*scale
      goal.z=thigh.point.z+dz*scale
      goal.y+=normal.x*dx*(1-scale)+normal.z*dz*(1-scale)
      dx*=scale
      dz*=scale
    }
    const vertical=Math.sqrt(Math.max(0,length*length-dx*dx-dz*dz))
    feet[i].reach=vertical-thigh.point.y
    desired=Math.min(desired,goal.y+feet[i].reach)
    kneePlane(pole,limb)
  }
  root.position.y=desired
  solve(limbs,feet,desired,reach)
  // Calf weights change with knee flexion. One measured refinement
  // removes the residual under the heel without modifying bone lengths.
  soles.scan(feet,true)
  for(let i=0;i<2;i++){
    const {target,normal,goal}=feet[i]
    const error=normal.dot(target)-soles.heights[i]-root.position.y
    feet[i].error=error
    desired=Math.min(desired,goal.y+error+feet[i].reach)
  }
  if(Math.max(Math.abs(feet[0].error),Math.abs(feet[1].error))<.001)return
  root.position.y=desired
  for(const foot of feet)foot.goal.y+=foot.error
  solve(limbs,feet,desired,reach)
}

function solve(limbs,feet,rootY,reach){
  for(let i=0;i<2;i++){
    const {thigh,calf,foot,toe}=limbs[i],{goal,pole}=feet[i]
    goal.y-=rootY
    reach(thigh,calf,foot,goal,pole)
    goal.y+=rootY
    toe.point.copy(toe.offset).applyQuaternion(foot.rotation).add(foot.point)
  }
}
