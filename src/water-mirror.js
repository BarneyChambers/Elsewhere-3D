import {Plane,Vector4,WebGLCoordinateSystem} from 'three'
import {GRID,HALF,SIZE} from './geo.js'
import {riverDatum} from './riverbed.js'

// From a dry bank the reflected eye can end up level with the water.
// Every point down the channel then projects onto the same row of the
// mirror. Look for open water on the two-metre grid, near to far.
const pitch=SIZE/GRID,probe=[0,0],offsets=[]
for(const r of [6,16,32,56]){
  for(const [x,z] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]])offsets.push([r*x,r*z])
}
// Signed river soundings, falls, seas and islands use their own levels.
const bank=d=>d&&!d.riverDepth&&!d.falls?.length&&!d.isles&&!d.seafloor
export function mirrorDatum(space,p,wet){
  const here=space.get?.(p)
  if(!bank(here)||here.quays?.length||wet&&here.roads?.length)return riverDatum(space,p)
  const ground=space.height(p)
  const cell=Math.floor(p[0]-here.origin[0]+HALF)+SIZE*Math.floor(p[1]-here.origin[1]+HALF)
  if(here.shore?.[cell])return ground
  const x=Math.round(p[0]/pitch)*pitch,z=Math.round(p[1]/pitch)*pitch
  for(const [dx,dz] of offsets){
    probe[0]=x+dx;probe[1]=z+dz
    const d=space.get(probe)
    if(!d?.shore||!bank(d))continue
    const i=probe[0]-d.origin[0]+HALF,j=probe[1]-d.origin[1]+HALF
    const k=i+j*SIZE
    // Stay off sloped bank triangles, temporary flood bands and steps
    // between unrelated water bodies. Only nearby banks need correction.
    if(i<pitch||j<pitch||i>=SIZE-pitch||j>=SIZE-pitch||d.bands?.[k]>2||
      !d.shore[k]||!d.shore[k-pitch]||!d.shore[k+pitch]||!d.shore[k-SIZE*pitch]||!d.shore[k+SIZE*pitch])continue
    const y=d.heights[(i+j*(GRID+1))/pitch]
    if(y<=ground&&ground-y<4)return y
  }
  return ground
}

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
export function reusableMirror(c,cam,level,extended=false){
  const dx=c.position.x-cam.position.x,dz=c.position.z-cam.position.z
  const dy=c.position.y+cam.position.y-2*(level+.004)
  // Reproject a second time only for a nearly stationary view. Use
  // displacement since the original capture, never frame-to-frame drift.
  if(extended)return dx*dx+dy*dy+dz*dz<.01&&c.fov===cam.fov&&
    Math.cos(c.rotation.y-cam.rotation.y)>.99989&&Math.abs(c.rotation.x+cam.rotation.x)<.015&&
    Math.abs(c.rotation.z+cam.rotation.z)<.015
  return dx*dx+dy*dy+dz*dz<.7225&&Math.abs(c.fov-cam.fov)<3&&
    Math.cos(c.rotation.y-cam.rotation.y)>.988&&Math.abs(c.rotation.x+cam.rotation.x)<.14&&
    Math.abs(c.rotation.z+cam.rotation.z)<.14
}

// Forward travel keeps the next view inside the previous projection. On
// a straight run a car at 185 km/h covers .857 m at 60 Hz, just outside
// the ordinary cutoff. Allow that step only along the viewing axis, with
// much tighter limits on sideways motion, heave, banking and steering.
export function forwardMirror(c,cam,level){
  const dx=c.position.x-cam.position.x,dz=c.position.z-cam.position.z
  const length=dx*dx+dz*dz
  if(length>1.08**2||c.aspect!==cam.aspect||Math.abs(c.fov-cam.fov)>.35||
    Math.abs(c.position.y+cam.position.y-2*(level+.004))>.135||
    Math.abs(c.rotation.x+cam.rotation.x)>.012||Math.abs(c.rotation.z+cam.rotation.z)>.012||
    Math.cos(c.rotation.y-cam.rotation.y)<.99987)return false
  const along=dx*Math.sin(c.rotation.y)+dz*Math.cos(c.rotation.y)
  return along>=0&&length-along*along<.15**2
}
