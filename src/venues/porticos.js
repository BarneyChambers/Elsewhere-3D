import {at,TAU} from '../geo.js'
import {T} from '../mesh.js'
import {ring} from './pavilions.js'

const ivory=0xf5edd4,bronze=0xcd9945,navy=0x233652,iron=0x404a4b,glass=0x7fa7a7
const colours=[0xda613e,0xe2aa3e,0x4c9666,0x2876a4,0x845b99]

// These pieces sit on the canopy and above its sign. Columns follow
// the wall, behind the plane of the open door and away from the path.
export function portico(tile,wall,id,x,w,d,h,trim){
  const {q,u,y}=wall,{base:m,near:n}=tile
  const point=(a,b,z=d)=>at(q(x+a,z),y+h+b)
  const box=(a,z,b,W,D,H,c,t=T.enamel)=>m.box(q(x+a,z),y+h+b,W,H,D,c,t,u,true)
  const arc=(a,z,b,r,H,thick,c,t=T.metal,count=14)=>{
    let last
    for(let j=0;j<=count;j++){
      const p=point(a+r*Math.cos(j*Math.PI/count),b+H*Math.sin(j*Math.PI/count),z)
      if(last)m.beam(last,p,thick,c,t,5)
      last=p
    }
  }
  const front=d+.021
  if(id==='observatory'||id==='planetarium'){
    const night=id==='planetarium',r=Math.min(w*.454,4.528),height=night?2.379:1.886
    const hull=(i,z)=>point(r*Math.cos(i*Math.PI/16),height*Math.sin(i*Math.PI/16),z)
    for(let i=0;i<16;i++){
      m.quad(hull(i,.076),hull(i,front),hull(i+1,front),hull(i+1,.076),night?navy:trim,T.seam)
      if(night)m.tri(point(0,-.012,front),hull(i,front),hull(i+1,front),navy,T.enamel)
    }
    arc(0,front,.033,r,height,.073,bronze)
    const center=y+h+height*.429
    ring(m,q,x,front+.096,center,r*.436,height*.221,.064,bronze,T.brass,18)
    m.beam(point(0,height*.43,front),point(0,height*.43,front+.173),height*.286,night?0x5381a5:bronze,T.enamel,14,height*.286,true)
    for(const sign of [-1,1]){
      const b=height*(sign>0?.538:.289)
      n.beam(point(sign*r*.403,b,front+.072),point(sign*r*.403,b,front+.176),.139,ivory,T.light,7,.139,true)
    }
    if(night)for(let i=0;i<21;i++){
      const a=(i+.5)*TAU/21
      const p=point(Math.cos(a)*r*.718,height*(.442+.261*Math.sin(a)),front+.032)
      n.beam(p,[p[0],p[1]+.064,p[2]],.037,ivory,T.light,4)
    }
  }else if(id==='courthouse'){
    const W=w*.519
    for(const sign of [-1,1]){
      const edge=point(sign*W,.066),apex=point(0,1.929)
      m.tri(point(0,-.049),edge,apex,ivory,T.ashlar)
      m.quad(edge,apex,point(0,1.929,.077),point(sign*W,.066,.077),trim,T.seam)
      m.beam(edge,apex,.149,trim,T.ashlar,4)
      for(const f of [.311,.429]){
        const a=x+sign*w*f
        m.pole(q(a,.079),y+.13,h-.176,.188,ivory,T.ashlar,8,.165)
        for(const b of [.009,h-.272])box(a-x,.077,b-h,.478,.459,.223,trim,T.ashlar)
      }
    }
    box(0,d+.083,.169,.095,.167,1.206,bronze,T.brass)
    box(0,d+.089,1.063,1.543,.121,.083,bronze,T.brass)
    for(const sign of [-1,1]){
      const a=sign*.719
      for(const s of [-1,1])m.beam(point(a,1.08,d+.137),point(a+s*.254,.493,d+.137),.024,bronze,T.brass,5)
      box(a,d+.141,.401,.607,.156,.108,bronze,T.brass)
    }
  }else if(id==='children'){
    const r=Math.min(w*.449,4.19)
    for(let j=0;j<5;j++)arc(0,d+.081,.003,r-.206*j,2.04-.213*j,.127,colours[j],T.enamel,15)
    for(const side of [-1,1])for(let j=0;j<3;j++){
      const x=side*(r-.069-j*.37)
      m.beam(point(x,.21,d),point(x,.21,d+.171),j===1?.466:.336,ivory,T.enamel,10,.341,true)
    }
  }else if(id==='emergency'){
    box(0,d*.5,.029,w*.417,d,1.602,trim)
    box(0,d+.067,.156,.416,.169,1.311,ivory,T.light)
    box(0,d+.078,.611,1.316,.19,.413,ivory,T.light)
    for(const s of [-1,1]){
      const a=s*w*.354
      box(a,d,.019,w*.298,.188,.653,ivory)
      for(let j=-2;j<=2;j++){
        const z=a+j*.284
        n.beam(point(z-.092,.193,d+.106),point(z+.096,.507,d+.106),.058,trim,T.enamel,4)
      }
      box(a,d*.492,-.571,.096,d*.791,.162,0x6bdbef,T.light)
    }
  }else if(id==='botanical'){
    for(let j=-2;j<=2;j++){
      const a=w*.193*j,r=w*.096
      arc(a,d,.038,r,1.196,.058,ivory,T.metal,7)
      for(const s of [-1,1]){
        m.tri(point(a,1.165),point(a+s*r,0),point(a,0),glass,T.curtain)
        m.beam(point(a,.052,d+.057),point(a+s*r*.417,.573,d+.057),.107,trim,T.enamel,4,.048)
      }
      m.beam(point(a,0,d+.064),point(a,.857,d+.064),.034,trim,T.metal,4)
    }
  }else if(id==='ateliers'){
    for(let j=-2;j<=2;j++){
      const a=j*w*.194,r=w*.096
      const H=1.303+.58*Math.cos(j*1.903)
      m.tri(point(a-r,0),point(a+r,0),point(a-r,H),colours[j+2],T.enamel)
      m.quad(point(a-r,H),point(a+r,0),point(a+r,0,.058),point(a-r,H,.058),ivory,T.seam)
      n.beam(point(a-r,H),point(a+r,0),.045,iron,T.metal,4)
    }
  }else if(id==='conservatoire'){
    for(let i=-8;i<=8;i++){
      const a=i*w*.048,H=2.143-Math.abs(i)*.212
      m.pole(q(x+a,d-.228),y+h,H,.161,i%3?bronze:ivory,T.brass,8)
      n.pole(q(x+a,d-.228),y+h+H,.023,.128,iron,T.dark,8)
      box(a,d-.068,H*.728,.157,.051,.126,iron)
    }
    box(0,d-.188,.213,w*.829,.436,.106,trim)
  }
}
