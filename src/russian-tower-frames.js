import {at,basis,scale} from './geo.js'
import {T} from './surfaces.js'

// The two taller lots in an exchange block alternate the structural cap.
// If both have the same façade, only one gets the taller frame. Keep the
// 20–23 storey office on its simpler plant room and the same roof collar
// on every lot. All heights here are above the last usable floor.
export function exchangeProfile({variant,pattern},levels){
  if(!pattern||levels<24)return
  const phase=(pattern.tier+variant)%4
  if((levels>=30)!==(phase<2))return
  return ['twist','vault','spire','observatory'][variant]
}
export function exchangeFrame(cap,a,levels,h,sign,layer){
  const {variant,trim,ink,c}=a
  const profile=exchangeProfile(a,levels)
  if(!profile)return
  cap.form=profile
  cap.feature=cap.form
  cap.h=h
  cap.trim=trim
  cap.glass=c
  if(variant===0){
    cap.turn=sign
    cap.frame=twist
  }else if(variant===1){
    layer(.202,.929,T.curtain,c)
    layer(.225,.929,T.metal,ink)
    cap.frame=vault
  }else if(variant===2){
    // Limestone shoulders under a steep patinated metal roof. Four
    // flanking pinnacles stand off the corners of the central lantern.
    layer(.232,.849,T.louver,ink)
    layer(.25,.849,T.metal,trim)
    layer(.281,.561,T.ashlar,stone)
    layer(.515,.561,T.curtain,c)
    layer(.535,.561,T.tube,cap.light)
    layer(.564,.58,T.ashlar,stone)
    layer(.593,.356,T.metal,trim)
    layer(.729,.356,T.louver,ink)
    layer(.755,.372,T.ashlar,stone)
    layer(.948,.122,T.metal,copper)
    layer(.973,.122,T.tube,cap.light)
    layer(1.436,.023,T.metal,trim)
    layer(1.472,.015,T.tube,cap.light)
    cap.frame=pinnacles
  }else{
    // The dark service shaft flares into the observation floor. The
    // aerial's height budget includes both its trunk and the beacon.
    layer(.206,.785,T.louver,ink)
    layer(.259,.369,T.metal,trim)
    layer(.612,.281,T.curtain,c)
    layer(.739,.824,T.metal,trim)
    layer(.764,.845,T.tube,cap.light)
    layer(.908,.871,T.curtain,c)
    layer(.949,.871,T.louver,ink)
    layer(.977,.893,T.tube,cap.light)
    layer(1.047,.422,T.metal,trim)
    layer(1.104,.259,T.louver,ink)
    cap.feature='mast'
  }
  return cap
}

const stone=0xd7cbb6,copper=0x547980
const corners=[[1,-1],[-1,-1],[-1,1],[1,1]]

// Fractions of the half spans preserve handedness on long narrow plots.
function projection(cap,base){
  const q=basis(cap.p,cap.u)
  return (x,y,z)=>at(q(x*cap.aspect,z*cap.width),base+y*cap.h)
}

function twist(cap,base,face){
  const {turn,h,trim,glass,light}=cap,p=projection(cap,base)
  const dark=scale(glass,.893),pale=scale(glass,1.132)
  // Each chamfer is a metal or illuminated seam. Split the glazing on
  // its actual fold so adjacent facets catch different pieces of sky.
  function deck(y,w,t){
    const c=w*Math.cos(t),s=w*Math.sin(t)*turn
    const q=(x,z)=>p(c*x-s*z,y,s*x+c*z)
    return corners.flatMap(([x,z],i)=>i%2?[q(x*.948,z),q(x,z*.948)]:[q(x,z*.948),q(x*.948,z)])
  }
  let lo=deck(.109,.843,0)
  for(const [y,width,angle] of [[.394,.673,.289],[.676,.532,.592],[.928,.406,.914],[1.162,.264,1.202]]){
    const hi=deck(y,width,angle)
    for(let i=0;i<8;i+=2){
      const j=(i+2)%8,lit=i%4===0
      face(lo[i],lo[i+1],hi[i+1],hi[i],lit?light:trim,lit?T.tube:T.metal)
      const a=lo[i+1],b=lo[j],c=hi[j],d=hi[i+1]
      const w=Math.hypot(a[0]-b[0],a[2]-b[2])/2.84,dy=(d[1]-a[1])/2.81
      face(a,b,c,null,dark,T.curtain,w,dy)
      face(c,d,a,null,pale,T.curtain,Math.hypot(c[0]-d[0],c[2]-d[2])/2.84,dy)
    }
    lo=hi
  }
  const peak=p(-turn*.062,1.217,.04)
  for(let i=0;i<8;i++)face(lo[i],lo[(i+1)%8],peak,null,trim,T.metal,1,h*.055)
}

function vault(cap,base,face){
  const {aspect,width,h,glass,trim,light}=cap
  const project=projection(cap,base),wide=aspect>=width
  const radius=Math.max(aspect,width)*.831,axis=Math.min(aspect,width)*.819
  const rise=Math.min(.64*h,1.04*radius)
  // The glazed gables face across the longer wall. Turn the whole section
  // on deeper plots, keeping the same outward winding on the short ends.
  const p=(x,y,z)=>wide?project(x/aspect,.225+y/h,z/width):project(-z/aspect,.225+y/h,x/width)
  const arc=(i,z,r=0)=>{
    const t=Math.min(i,10-i)*Math.PI/10
    return p((radius-r)*Math.cos(t)*Math.sign(5-i),(rise-r)*Math.sin(t),z)
  }
  for(let i=0;i<10;i++){
    const j=i+1
    face(arc(i,axis),arc(i,-axis),arc(j,-axis),arc(j,axis),
      i===4||i===5?trim:glass,i===4||i===5?T.seam:T.curtain,axis*.68,rise*.103)
    for(const side of [-1,1]){
      const z=side*axis,l=side<0?i:j,r=side<0?j:i,lit=i>1&&i<8
      face(arc(l,z,.42),arc(r,z,.42),arc(r,z),arc(l,z),lit?light:trim,lit?T.tube:T.metal)
    }
  }
  for(const side of [-1,1]){
    // Follow each level across the full width of the arch. Splitting the
    // glazing vertically would bend the window rails at every joint.
    const end=i=>arc(i,side*axis,.42)
    for(let i=0;i<5;i++){
      const l=side>0?10-i:i,r=10-l
      const a=end(l),b=end(r),c=end(r+side),d=i===4?null:end(l-side)
      const w=Math.hypot(a[0]-b[0],a[2]-b[2])/2.67
      face(a,b,c,d,glass,T.curtain,w,(c[1]-b[1])/2.84)
    }
    // Three folded mullions meet the arch from the same collar that
    // carries the deep blades outside the uppermost occupied floor.
    for(const k of [-1,0,1]){
      const x=k*.565*radius
      const rib=(y,r,d)=>[p(x-r*side,y,side*(axis-.078)),p(x,y,side*(axis+d)),p(x+r*side,y,side*(axis-.078))]
      const lo=rib(0,.233,.328),hi=rib(rise*(k?.825:.976),.162,.135)
      for(let i=0;i<3;i++){
        const j=(i+1)%3
        face(lo[i],lo[j],hi[j],hi[i],i===1?trim:0x79879b,T.metal)
      }
      face(hi[0],hi[1],hi[2],null,trim,T.metal)
    }
  }
}

function pinnacles(cap,base,face){
  const p=projection(cap,base)
  for(const [x,z] of corners){
    const ring=(y,r)=>corners.map(([a,b])=>p(x*.659+r*a,y,z*.659+r*b))
    const lo=ring(.249,.093),hi=ring(.481,.077),tip=p(x*.659,.618,z*.659)
    for(let i=0;i<4;i++){
      const j=(i+1)%4
      face(lo[i],lo[j],hi[j],hi[i],stone,T.ashlar,1,cap.h*.079)
      face(hi[i],hi[j],tip,null,copper,T.metal)
    }
  }
}
