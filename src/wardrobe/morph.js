import {roll} from '../geo.js'

// Compactly supported C1 ellipsoids. Each target stores only affected
// indices and one scalar per vertex. Displacement is in metres.
export function target(position,centre,radius,delta,scratch){
  if(![centre,radius,delta].every(a=>a.length===3&&a.every(Number.isFinite))||
    radius.some(x=>x<=0))throw Error('Invalid morph field')
  const indices=scratch?.indices??new Uint32Array(position.count)
  const weights=scratch?.weights??new Uint16Array(position.count)
  let count=0
  const inv=radius.map(r=>1/(r*r))
  const data=position.array
  if(position.itemSize!==3||position.isInterleavedBufferAttribute)throw Error('Morphs require packed xyz')
  for(let i=0;i<position.count;i++){
    const y=data[3*i+1]-centre[1]
    if(Math.abs(y)>=radius[1])continue
    const x=data[3*i]-centre[0],z=data[3*i+2]-centre[2]
    const t=1-x*x*inv[0]-y*y*inv[1]-z*z*inv[2]
    if(t>0){
      indices[count]=i
      weights[count++]=Math.round(65535*t*t)
    }
  }
  return {indices:indices.subarray(0,count),weights:weights.subarray(0,count),delta,centre,inv}
}

// Compose fields in order. For p'=p+d*w(p), J=I+d grad(w)^T.
// Sherman-Morrison gives J^-T n = n-grad(w)*(d.n)/(1+grad(w).d).
// max |grad(w).d| <= 8/(3 sqrt(3)) * length(d/r). Bound before writing.
export function applyTarget({position,normal},{indices,weights,delta,centre,inv},amount){
  const [a,b,c]=delta.map(x=>x*amount)
  if(!Number.isFinite(amount)||Math.abs(amount)>1||a*a*inv[0]+b*b*inv[1]+c*c*inv[2]>=.4)
    throw Error('Unsafe morph strength')
  const p=position.array,n=normal.array
  for(let k=0;k<indices.length;k++){
    const i=indices[k],w=weights[k]/65535,s=-4*Math.sqrt(w)
    const j=3*i,x=p[j],y=p[j+1],z=p[j+2]
    const u=s*(x-centre[0])*inv[0],v=s*(y-centre[1])*inv[1],r=s*(z-centre[2])*inv[2]
    const nx=n[j],ny=n[j+1],nz=n[j+2]
    const f=(a*nx+b*ny+c*nz)/(1+a*u+b*v+c*r)
    const length=Math.sqrt((nx-u*f)**2+(ny-v*f)**2+(nz-r*f)**2)||1
    n[j]=(nx-u*f)/length;n[j+1]=(ny-v*f)/length;n[j+2]=(nz-r*f)/length
    p[j]=x+a*w;p[j+1]=y+b*w;p[j+2]=z+c*w
  }
  normal.needsUpdate=position.needsUpdate=true
}

export function shapeBody(geo,{Head,neck,Hips},person,seed){
  const {traits,loss,physique}=person
  // Reuse both buffers within a single bake. Consume the view before
  // generating the next target, with no shared mutable state across actors.
  const count=geo.attributes.position.count
  const scratch={indices:count<=65536?new Uint16Array(count):new Uint32Array(count),weights:new Uint16Array(count)}
  const value=i=>traits?(traits[i]-31.5)/31.5:roll(seed,2000+i)+roll(seed,2100+i)-1
  const move=(x,y,z,rx,ry,rz,dx,dy,dz,amount)=>{
    if(Math.abs(amount)<.001)return
    const field=target(geo.attributes.position,[x*.001,y*.001,z*.001],
      [rx*.001,ry*.001,rz*.001],[dx*.001,dy*.001,dz*.001],scratch)
    applyTarget(geo.attributes,field,amount)
  }
  // Find the eye line with the same rig adaptation as Tailor.fit.
  const size=.57+.43*neck.y/1430,y=Head.y+101*size,z=Head.z+54*size
  move(Head.x,y+51,z+66,109,68,96,0,0,-10,value(38))
  move(Head.x,y-93,z+77,74,46,76,0,-7,0,value(39))
  move(Head.x,y-55,z+97,89,67,81,4,0,0,value(40))
  const waist=Hips.y+.28*(neck.y-Hips.y)
  move(0,waist,Hips.z+117,236,206,155,0,0,39,value(41))
  // Keep a broad waist from collapsing into the belt at negative fullness.
  const correction=Math.min(1,Math.max(0,(physique.waist-1)*7)*Math.max(0,-value(41)))
  move(0,waist-56,Hips.z+94,211,144,137,0,0,18,correction)
  for(const side of [-1,1]){
    move(side*196,neck.y-24,neck.z,153,164,233,0,-22,0,value(42))
    if(loss)move(side*47,y-33,z+77,44,43,56,0,-4,-9,loss*(.55+.45*roll(seed,3300+side)))
  }
  geo.computeBoundingSphere()
}
