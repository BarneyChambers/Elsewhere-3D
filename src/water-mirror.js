import {Plane,Vector4,WebGLCoordinateSystem} from 'three'

const boundary=new Plane(),edge=new Vector4(),far=new Vector4()

// The reflected eye is below the surface. Keep the first decimetre of
// wet hull in the image, then clip submerged geometry so the keel and
// underwater side of a quay cannot reflect back over the waterline.
// Replace the near clip row only. XY and W retain a normal perspective.
function waterClip(c,level){
  if(c.coordinateSystem!==WebGLCoordinateSystem||c.reversedDepth||c.position.y>=level-.24)return
  boundary.setComponents(0,1,0,.12-level).applyMatrix4(c.matrixWorldInverse)
  const n=boundary.normal
  edge.set(n.x,n.y,n.z,boundary.constant)
  far.set(Math.sign(n.x)||1,Math.sign(n.y)||1,1,1).applyMatrix4(c.projectionMatrixInverse)
  const reach=edge.dot(far)
  if(reach<.01)return
  edge.multiplyScalar(2/reach)
  const row=c.projectionMatrix.elements
  row[2]=edge.x;row[6]=edge.y;row[10]=edge.z+1;row[14]=edge.w
  c.projectionMatrixInverse.copy(c.projectionMatrix).invert()
}

export function mirrorCamera(c,cam,level,sailing){
  c.position.copy(cam.position)
  c.position.y=2*(level+.004)-cam.position.y
  c.rotation.set(-cam.rotation.x,cam.rotation.y,-cam.rotation.z,'YXZ')
  c.aspect=cam.aspect;c.fov=cam.fov
  c.updateProjectionMatrix();c.updateMatrixWorld()
  if(sailing)waterClip(c,level)
}

// The previous image still projects onto the current world. A cut to a
// cockpit, a sudden turn or a change of pool can reveal uncovered areas.
export function reusableMirror(c,cam,level){
  const dx=c.position.x-cam.position.x,dz=c.position.z-cam.position.z
  const dy=c.position.y+cam.position.y-2*(level+.004)
  return dx*dx+dy*dy+dz*dz<.7225&&Math.abs(c.fov-cam.fov)<3&&
    Math.cos(c.rotation.y-cam.rotation.y)>.988&&Math.abs(c.rotation.x+cam.rotation.x)<.14&&
    Math.abs(c.rotation.z+cam.rotation.z)<.14
}
