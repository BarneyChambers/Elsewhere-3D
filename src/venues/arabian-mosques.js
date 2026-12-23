import {T} from '../surfaces.js'
import {add,scale,TAU} from '../geo.js'
import {crescent,minaret,squareTower} from './arabian-minarets.js'

const ivory=0xf7e9c9,gold=0xcf9953
const sea=[0x296c6a,0x317c79,0x27667c,0x3d867f]
const tile=[0x246150,0x1c5266,0x30536b,0x246561]

function dome(k,x,z,r,base,style,large=false){
  const {trim,stone}=style
  const cap=large?style.glaze:style.small
  const h=(large?1.196:style.tall?.974:.812)*r
  const curve=[[0,1.036],[.212,1.016],[.434,.934],[.657,.774],[.84,.523],[.954,.288],[1,.119]]
  const profile=curve.map(([t,w])=>[base+t*h,r*w,cap,T.seam])
  const neck=[
    [-.024,r],[base*.691,r,stone,T.limewash],[base*.814,1.04*r,trim,T.azulejo],
    [base-.073*r,1.07*r,stone,T.ashlar],[base-.038*r,1.07*r,gold,T.brass]
  ]
  const top=base+h
  k.drum(x,z,[...neck,...profile,[top+.057*r,.118*r,gold,T.brass],[top+.182*r,.026*r,gold,T.brass]],large?24:8)
  if(large)crescent(k,x,z,top+.169*r,.182*r)
  if(!k.m)return
  const count=large?12:8
  for(let i=0;i<count;i++){
    const a=i*TAU/count,c=Math.cos(a),b=Math.sin(a),axis=add(add([0,0],k.u,-b),k.v,c)
    const t=large?1:.934
    const pane=(d,y,w,h,colour,skin)=>k.n.panel(k.q(x+r*d*c,z+r*d*b),axis,
      k.top+base*y,r*w,base*h,colour,skin)
    pane(t,.099,.288,.318,0x343736,T.louver)
    pane(t+.008,.409,.311,.197,trim,T.arch)
    pane(t+.013,.112,.267,.298,gold,T.screen)
    if(!large)continue
    const p=(j,theta,d)=>{
      const [height,width]=profile[j]
      return k.pt(x+Math.cos(theta)*(width+d),z+Math.sin(theta)*(width+d),height)
    }
    for(let j=0;j<profile.length-1;j++){
      const edge=a+Math.PI/24,offset=.011/curve[j][1]
      const point=(j,dir)=>p(j,edge+dir*offset,.012)
      k.m.quad(point(j,-1),point(j,1),point(j+1,1),point(j+1,-1),ivory,T.brass)
    }
  }
}

// Keep all five existing roof exclusions, in their original order. The
// two street-side platforms carry the minarets and the rear platforms
// carry the secondary domes, leaving the skyline open over the main hall.
function twin(k,style){
  const {w,d,footprint}=k,s=Math.min(w/31,d/13),r=4.57*s
  footprint(0,0,2.15*r,2.15*r)
  dome(k,0,0,r,3.86*s,style,true)
  for(const sign of [-1,1]){
    const x=w*.298,z=sign*d*.222,R=2.37*s
    footprint(x,z,2.15*R,2.15*R)
    const left=-w*.387,side=sign*d*.304,t=1.1*s
    footprint(left,side,3.44*t,3.44*t)
    if(sign<0){
      minaret(k,x,z,s,style)
      minaret(k,left,side,s,style)
    }else{
      dome(k,x,z,R,1.701*s,style)
      dome(k,left,side,1.735*s,1.109*s,style)
    }
  }
}

function court(k,style){
  const {w,d,footprint}=k,s=Math.min(w/31,d/13),x=-w*.363
  footprint(x,0,4.95*s,4.95*s)
  squareTower(k,x,s,style)
  for(let i=-1;i<=1;i++)for(const side of [-1,1]){
    const cx=(i*6.72+3.45)*s,z=side*3.07*s,r=2.51*s
    footprint(cx,z,2.15*r,2.15*r)
    dome(k,cx,z,r,(i===0?2.157:1.49)*s,style)
  }
}

// The established hall ID controls the niche, prayer rows, columns, internal
// vaults and visit. Only the exterior uses this palette.
export function mosqueModel(model,city,key,drum){
  const square=model?.id==='square-minaret'
  const rocky=city.mountain||city.arid
  const stone=city.port?0xfbf1d5:rocky?0xddc6a1:ivory
  const earth=rocky?0xc98e62:city.port?0xe4c898:0xdca674
  const trim=tile[(city.key>>>9)%4]
  const glaze=sea[(key>>>6)%4]
  const small=square?(rocky?0xbd7e46:0xdeb677):scale(glaze,.836)
  const mosque={trim,glaze,stone,earth,small,square,tall:city.large||city.mountain}
  function draw(k){
    // A traditional drum has one central reservation, owned by the roof
    // plan. Keep it and the established, unassigned interior intact.
    if(drum)return dome(k,0,0,.955*drum.r,drum.shoulder,mosque,true)
    if(square)court(k,mosque)
    else twin(k,mosque)
  }
  return {...model,mosque,trim,wall:square?earth:stone,draw}
}
