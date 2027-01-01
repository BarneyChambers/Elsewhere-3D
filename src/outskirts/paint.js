import {hash,roll,TAU} from '../geo.js'

// A yard is a planning boundary, not the edge of a poured slab. Reserve
// paving for deliveries and machinery. Everywhere else the surrounding
// climate can run into the lot between the tire marks and foot traffic.
// Work in parcel metres on both the close material mask and horizon chart.
const sealed=new Set(['depot','shop','fuel'])
const corners=t=>Math.sign(t)*Math.abs(t)**.49

export function paintHolding(ctx,g,origin,mats,ink,far=false){
  const {centre,u,kind,id,w,d}=g,{soil,rock,concrete,asphalt,mud,paving}=mats
  const s=hash(id),front=-d*.5,entry=front+4
  ctx.save()
  ctx.translate(centre[0]-origin[0],centre[1]-origin[1])
  ctx.rotate(Math.atan2(u[1],u[0]))
  ctx.lineJoin='round';ctx.lineCap='round'
  function patch(x,z,width,depth,m,light=184,salt=0){
    const path=new Path2D()
    for(let i=0;i<23;i++){
      const t=TAU*i/23,r=.44+.068*roll(s,i+salt)
      const a=x+width*r*corners(Math.cos(t)),b=z+depth*r*corners(Math.sin(t))
      if(!i)path.moveTo(a,b)
      else path.lineTo(a,b)
    }
    path.closePath()
    ctx.fillStyle=ink(m,light)
    ctx.fill(path)
  }
  function trace(ps,m,width,light){
    const path=new Path2D()
    path.moveTo(...ps[0])
    for(let i=1;i<ps.length;i++)path.lineTo(...ps[i])
    ctx.strokeStyle=ink(m,light)
    ctx.lineWidth=width
    ctx.stroke(path)
  }
  function strip(x,z,width,depth,m=concrete,light=183){
    ctx.fillStyle=ink(m,light)
    ctx.fillRect(x-width*.5,z-depth*.5,width,depth)
  }
  function ruts(ps,m=soil){
    if(far){trace(ps,m,2.87,178);return}
    // Offset each wheel by the local tangent. Rounding the joins through
    // bends avoids the pinched centre of a sheared pair of painted lines.
    for(const side of [-.79,.79]){
      const edge=ps.map(([x,z],i)=>{
        const a=ps[Math.max(0,i-1)],b=ps[Math.min(ps.length-1,i+1)]
        const dx=b[0]-a[0],dz=b[1]-a[1],k=side/Math.hypot(dx,dz)
        return [x-dz*k,z+dx*k]
      })
      trace(edge,m,.46,194)
      trace(edge,m,.25,151)
    }
  }
  if(sealed.has(kind)){
    patch(0,0,w-2,d-2,soil)
    patch(0,-2,w-6,d-7,concrete,181,14)
    strip(0,(front+2)*.5,6,2-front,asphalt)
    strip(0,-6,w-13,10.6,asphalt,178)
    if(kind!=='fuel')ruts([[0,entry],[0,-10],[3,-7],[w*.31,-6]],asphalt)
  }else if(kind==='homes'){
    trace([[-17,-12.35],[17,-12.35]],concrete,4.52,192)
    trace([[0,entry],[0,-12.35]],asphalt,5.6,188)
    for(const x of [-15.4,0,15.4]){
      patch(x,4,13.2,14.4,soil,177,x===0?4:19)
      trace([[x,-11],[x,3]],paving,1.46,185)
    }
  }else if(kind==='camp'||kind==='ruin'){
    patch(0,1,kind==='camp'?16:13,11.8,soil,186)
    if(kind==='ruin')patch(-.6,1,10,7.34,rock,165,36)
    else patch(0,-1,2.13,2.07,mud,128,12)
    trace([[0,1],[-.51,-3],[.42,entry],[0,front+.5]],soil,1.11,171)
  }else if(kind==='well'||kind==='relay'||kind==='water'){
    patch(2.91,3,7.67,7,kind==='well'?soil:concrete,185)
    if(kind!=='well')strip(-4,2.5,4,4.91)
    trace([[-4,1],[.67,-.22],[3.12,1.76]],soil,1.41,173)
    ruts([[0,front+.69],[.32,-4.85],[.38,.96]])
  }else if(kind==='farm'||kind==='cottage'){
    const farm=kind==='farm',x=farm?-11.5:-3
    patch(x,5,15.3,14.2,soil,180)
    trace([[x,3],[x,-3],[x*.38,-8],[0,entry]],soil,1.37,171)
    if(farm){
      patch(10,3,21.8,24.54,soil,184,16)
      strip(10,-3,8.38,5.35,concrete)
    }
    ruts([[0,front+.67],[.19,entry],[3.7,-9.82],[8.37,-7.11],[10,-4.64]])
  }else{
    const wide=kind==='quarry'||kind==='salvage'
    patch(0,0,w-1,d-1,soil,185)
    if(kind==='quarry')patch(9.24,2,25.6,27.3,rock,174,18)
    if(kind==='salvage'||kind==='works')strip(-9,5.21,17.35,15.82,concrete)
    if(kind==='checkpoint'||kind==='layby')patch(0,-1,w-5,d-6,concrete,169,43)
    if(kind==='substation')strip(6.6,1.67,16.4,17)
    ruts([[0,front+.78],[0,entry],[.71,-7.54],[4,-4.76],[7.71,1.62]],wide?mud:soil)
    if(wide)ruts([[0,-12.68],[-4.25,-7.42],[-9,-6.23],[-14.65,-7.35]],soil)
    if(kind==='salvage')trace([[-8.99,-5.82],[-9,2.1]],mud,1.34,156)
    if(kind==='substation')trace([[0,entry],[-7,-5],[-8,4.53]],paving,1.75,181)
  }
  ctx.restore()
}
