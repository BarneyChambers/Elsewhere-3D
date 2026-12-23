import {TAU} from '../geo.js'
import {T} from '../mesh.js'

const navy=0x1c3554,white=0xf5f2dc,red=0xd34120,steel=0x9eabad,black=0x1b1715

export function hoop(frame,height){
  const {box,bar}=frame
  const full=height>3,level=full?3.05:1.895
  const H=full?1.05:.799
  // The weighted base and padded upright are wholly inside the mapped
  // stand. A pair of steel stays carries the cantilevered backboard.
  box(0,-.13,.017,1.466,.938,.18,navy,T.enamel)
  box(0,-.439,.183,.171,.183,level+.198,steel,T.metal)
  box(0,-.43,.174,.367,.362,level-.56,navy,T.cloth)
  box(0,-.24,.294,.376,.028,level-.84,0x34547d,T.cloth)
  box(0,-.223,level-.552,.37,.019,.059,red,T.cloth)
  for(const s of [-1,1]){
    bar(0,-.449,level-.451,s*.41,-.128,level+.041,.042,steel)
    bar(0,-.449,level+.27,s*.47,-.128,level+H*.53,.046,steel)
  }
  basket(frame,level,H)
}

// The outdoor stand shares the gym backboard and ring. Store the fine
// weave in the near batch when a court is seen across several streets.
export function basket({box,m,pt,bar,threads=m,paint=navy},level=3.05,H=1.05){
  const W=H>1?1.8:1.44,bottom=level-.15
  box(0,-.092,bottom,W,.084,H,paint,T.enamel)
  box(0,-.048,bottom+.042,W-.084,.018,H-.084,white,T.solid)
  for(const s of [-1,1]){
    box(s*.282,-.031,level-.012,.04,.018,.45,red,T.enamel)
    box(0,-.031,level+.192+s*.204,.604,.019,.044,red,T.enamel)
  }
  box(0,-.083,bottom-.025,W+.016,.177,.086,paint,T.cloth)
  box(0,.016,level-.143,.236,.079,.185,red,T.enamel)
  box(0,.106,level-.065,.163,.122,.052,red,T.enamel)
  for(const s of [-1,1])bar(s*.067,.058,level-.127,s*.095,.245,level-.006,.012,red)
  const point=(i,r,h)=>pt(r*Math.cos(i*TAU/24),.373+r*Math.sin(i*TAU/24),level-h)
  for(let i=0;i<24;i++)m.beam(point(i,.231,0),point(i+1,.231,0),.016,red,T.enamel,7)
  // Twelve loops interlace at successive rows. Keep the bottom open.
  const radii=[.226,.207,.149,.117,.126]
  for(let j=1;j<radii.length;j++)for(let i=j%2;i<24;i+=2){
    const lower=point(i,radii[j],.104*j)
    for(const s of [-1,1])
      threads.beam(lower,point(i+s,radii[j-1],.104*(j-1)),.0065,white,T.cloth,4)
  }
}

// Smooth shared latitude rings for the rubber surface. Narrow curved
// strips follow four channels, rotated independently on each ball.
function basketball({m,pt,u},x,y,index){
  const steps=m.coarse?8:18,layers=m.coarse?5:10
  const radius=.121,angle=index*1.27,tilt=index*.71
  const ca=Math.cos(angle),sa=Math.sin(angle),ct=Math.cos(tilt),st=Math.sin(tilt)
  const color=[0xd95f25,0xb84519,0xea7725][index%3]
  function vertex(X,Y,Z,r,c){
    const dx=ca*X-sa*Y,h=sa*X+ca*Y,dy=ct*h-st*Z,dz=st*h+ct*Z
    const n=[dx*u[0]-dz*u[1],dy,dx*u[1]+dz*u[0]]
    return m.vertex(pt(x+dx*r,dz*r,y+dy*r),n,0,0,T.solid,c)
  }
  const bottom=vertex(0,-1,0,radius,color)
  for(let j=1;j<layers;j++)for(let i=0;i<steps;i++){
    const lat=Math.PI*(j/layers-.5),lon=TAU*i/steps
    const a=vertex(Math.cos(lon)*Math.cos(lat),Math.sin(lat),Math.sin(lon)*Math.cos(lat),radius,color)
    const b=i+1===steps?a+1-steps:a+1
    if(j===1)m.indices.push(bottom,a,b)
    else m.indices.push(a-steps,a,b,a-steps,b,b-steps)
    if(j===layers-1)m.indices.push(a,bottom+1+(layers-1)*steps,b)
  }
  vertex(0,1,0,radius,color)
  if(m.coarse)return
  // A channel is a narrow band of latitude about its own pole, so the
  // stripe never disappears where a line of longitude would converge.
  for(let seam=0;seam<4;seam++)for(let i=0;i<=32;i++){
    const t=i*TAU/32
    for(const side of [-.031,.031]){
      const b=side+(seam<2?0:(seam===2?1:-1)*(.495+.448*Math.sin(t)**2))
      const h=Math.sin(b),a=Math.cos(b)*Math.cos(t),c=Math.cos(b)*Math.sin(t)
      const n=seam===0?vertex(a,h,c,.123,black):vertex(h,a,c,.123,black)
      if(i&&side>0)m.indices.push(n-3,n-2,n,n-3,n,n-1)
    }
  }
}

export function balls(frame){
  const {box,bar}=frame
  for(const s of [-1,1]){
    for(const t of [-1,1]){
      box(s*.85,t*.193,.084,.047,.051,1.088,navy,T.metal)
      box(s*.85,t*.193,1.16,.055,.058,.04,red,T.enamel)
      bar(s*.82,t*.211,.068,s*.89,t*.211,.068,.066,black)
    }
    for(const h of [.117,.611,1.085])
      box(s*.85,0,h,.051,.431,.048,steel,T.metal)
    bar(s*.85,.198,.145,s*.85,-.19,1.046,.019,navy)
  }
  for(let j=0;j<3;j++){
    const h=.158+j*.397
    for(const side of [-1,1]){
      box(0,side*.11,h,1.691,.038,.043,steel,T.metal)
      box(0,side*.19,h+.051,1.717,.036,.05,navy,T.enamel)
    }
    for(let i=0;i<5;i++)basketball(frame,(i-2)*.321,h+.121,i+j*5)
  }
}
