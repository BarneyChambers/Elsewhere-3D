import {Box3,Vector3} from 'three'

const presets={
  angle:[2.024,.283],bow:[Math.PI,.157],side:[Math.PI/2,.073],stern:[0,.172],top:[Math.PI/2,Math.PI/2],
  helm:[0,-.274],drive:[.47,-.147]
}
const limit=(x,lo,hi)=>Math.max(lo,Math.min(hi,x))

// Framing an entire bounding box leaves a tall mast's empty corners in
// the shot. Keep a small, conservative envelope along the length instead.
export function envelope(root,plan){
  const bins=Array.from({length:24},()=>new Box3())
  const p=new Vector3(),box=new Box3()
  root.updateMatrixWorld(true)
  root.traverse(node=>{
    if(!node.isMesh)return
    const positions=node.geometry.getAttribute('position')
    for(let i=0;i<positions.count;i++){
      p.fromBufferAttribute(positions,i).applyMatrix4(node.matrixWorld)
      const t=p.z/plan.length+.5
      bins[limit(Math.floor(t*bins.length),0,bins.length-1)].expandByPoint(p)
      box.expandByPoint(p)
    }
  })
  const origin=box.getCenter(new Vector3()),points=[]
  for(const b of bins)if(!b.isEmpty()){
    for(const {x} of [b.min,b.max])for(const {y} of [b.min,b.max])for(const {z} of [b.min,b.max]){
      points.push(new Vector3(x,y,z).sub(origin))
    }
  }
  const wet=points.slice()
  for(let i=0;i<48;i++){
    const theta=i*Math.PI/24
    wet.push(new Vector3(Math.sin(theta)*plan.beam*.879,0,Math.cos(theta)*plan.length*.59).sub(origin))
  }
  return {origin,points,box,wet:{origin,points:wet}}
}

export function preset(angle='angle'){
  const [yaw,pitch]=presets[angle]
  return {angle,yaw,pitch,zoom:1,manual:false}
}

export function orbit(view,dx,dy){
  view.manual=true
  const helm=view.angle==='helm'
  view.yaw+=dx
  view.pitch=limit(view.pitch+dy,helm?-1.34:-1.561,helm?1.15:1.561)
}

export function zoom(view,factor){
  view.zoom=limit(view.zoom*factor,.44,view.angle==='helm'?3.5:6)
}

// Solve each frustum side in camera coordinates for the distance needed
// to keep all the envelope corners in frame, including the near end.
function frame(bounds,right,up,back,tanX,tanY){
  let xl=Infinity,xh=-Infinity,yl=Infinity,yh=-Infinity
  for(const p of bounds.points){
    const x=right.dot(p),y=up.dot(p),z=back.dot(p)
    xl=Math.min(xl,x-z*tanX);xh=Math.max(xh,x+z*tanX)
    yl=Math.min(yl,y-z*tanY);yh=Math.max(yh,y+z*tanY)
  }
  const target=bounds.origin.clone().addScaledVector(right,(xl+xh)*.5).addScaledVector(up,(yl+yh)*.5)
  return {target,distance:Math.max((xh-xl)/(2*tanX),(yh-yl)/(2*tanY))}
}

export function positionCamera(camera,aspect,bounds,p,view){
  const {angle,yaw,pitch,zoom}=view
  const helm=angle==='helm',drive=angle==='drive'
  camera.aspect=aspect
  camera.fov=helm?Math.min(113,83/zoom):drive?32:27
  camera.near=helm?.012:.025
  camera.far=Math.max(p.length*24,65)
  camera.updateProjectionMatrix()
  const s=Math.sin(yaw),c=Math.cos(yaw),h=Math.cos(pitch),v=Math.sin(pitch)
  const back=new Vector3(s*h,v,c*h)
  const right=new Vector3(c,0,-s)
  camera.up.crossVectors(back,right)
  if(helm){
    camera.up.set(0,1,0)
    camera.position.fromArray(p.helm.eye)
    camera.lookAt(camera.position.clone().add(new Vector3(s*h,v,-c*h)))
    return
  }
  const tan=Math.tan(camera.fov*Math.PI/360)
  const {target,distance}=frame(bounds,right,camera.up,back,tan*aspect*.92,tan*.868)
  if(drive){
    const centre=new Vector3(0,-p.draft*.31,p.stern+(p.overhang?p.overhang*.59:-.39))
    const span=p.engines>1?p.beam*.92:Math.max(p.draft*1.44,p.overhang*1.31,.85)
    const radius=Math.max(span/aspect,p.draft*1.36,p.overhang*1.31,.85)/(tan*1.61)
    camera.position.copy(centre).addScaledVector(back,radius/zoom)
    camera.lookAt(centre)
  }else{
    camera.position.copy(target).addScaledVector(back,distance/zoom)
    camera.lookAt(target)
  }
}
