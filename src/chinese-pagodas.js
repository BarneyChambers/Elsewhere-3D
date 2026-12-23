import {TAU} from './geo.js'
import {T} from './mesh.js'

const brass=0xe2b756,iron=0x302622,bronze=0x856037

// Return a point on the rim of a rectangular or octagonal tier. The
// apothem is in wall coordinates so the corners follow its reservation.
function edge(side,sides){
  if(sides===4){
    if(side===0)return (x,z,t)=>[x*t,-z]
    if(side===1)return (x,z,t)=>[x,z*t]
    if(side===2)return (x,z,t)=>[-x*t,z]
    return (x,z,t)=>[-x,-z*t]
  }
  const angle=TAU*side/sides,c=Math.cos(angle),s=Math.sin(angle),a=Math.tan(Math.PI/sides)
  return (x,z,t)=>[x*(s+a*c*t),z*(-c+a*s*t)]
}

// The underside, fascia, tile courses and hip roll all follow the same
// sweep. Only the final stations turn up. At the horizon retain each
// corner and omit just the intermediate arc and the hidden soffit.
export function flared(k,hall,bands,run,sides=4,cx=0){
  const {pt,face,m}=k,{finish:{roof},skin}=hall
  for(let side=0;side<sides;side++){
    const point=edge(side,sides)
    const half=bands[1][side%2]*Math.tan(Math.PI/sides)
    const turn=Math.min(.619,run/half),bend=1-turn
    const rim=[[-1,1],[-bend,0],[bend,0],[1,1]]
    if(m){
      rim.splice(1,0,[-1+turn*.46,.25])
      rim.splice(4,0,[1-turn*.46,.25])
    }
    let last
    for(const [along,kick] of rim){
      const row=bands.map(([x,z,y,lift])=>{
        const [dx,dz]=point(x,z,along)
        return pt(dx+cx,dz,y+kick*lift)
      })
      if(last){
        const length=(along-last.along)*half/3.69
        for(let j=1;j<row.length-(m?0:1);j++){
          const [,,,,colour,tex]=bands[j],a=row[j],b=row[j-1]
          const depth=Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])/2.81
          face(a,last.row[j],last.row[j-1],b,colour,tex,length,depth)
        }
      }
      if(m&&along===-1){
        for(let j=1;j<row.length-2;j++)m.beam(row[j-1],row[j],.078,roof,skin,5)
      }
      last={row,along}
    }
  }
}

function hallEaves(k,hall,s){
  const {w,d,rise,block,m,n,pt}=k,{finish:{roof},jade,red,lift,skin,wood,setting}=hall
  const depth=setting==='lane'?1.69:setting==='wharf'?2.229:2.015
  const rim=(offset,y,h,c,t)=>[w*.5+offset*s,d*.5+offset*s,y*s,h*s,c,t]
  flared(k,hall,[
    rim(-.046,.106,0),
    rim(.77,-.077,.22*lift,roof,skin),
    rim(depth,-.181,lift,roof,skin),
    rim(depth,-.376,lift,wood,T.wood),
    rim(0,-.469,0,red,T.wood)
  ],4.91*s)
  block(0,0,rise-.102,w+.58,.41,.334,roof,skin)
  for(const sign of [-1,1]){
    const x=sign*w*.5
    const tall=setting==='wharf',height=tall?1.407:.974
    for(let j=0;j<3;j++){
      const length=(1.29-.218*j)*s
      block(x+sign*(.149*j-.358)*s,0,rise+(.169+j*height*.28)*s,length,.56-.06*j,
        height*.299*s,j===1?jade:roof,skin)
    }
    if(!m)continue
    const h=rise+(.146+height*.814)*s,p=pt(x-sign*.18,0,h)
    m.beam(p,pt(x-sign*.65,0,h+.514*s),.191*s,roof,skin,7,.079*s)
    m.beam(pt(x+sign*.097,0,h),pt(x+sign*(tall?.791:.309),0,h+(tall?1.174:.26)*s),.163*s,roof,skin,6,.051*s)
    // Carved bargeboards sit on the gable side of the load-bearing
    // pitches. Return at the deeper eaves with a short, raised tail.
    for(const dir of [-1,1]){
      const verge=z=>pt(x+sign*.682,dir*z*d*.5,rise*(1-z)+.068)
      const eave=pt(x+sign*.682,dir*(d*.5+depth*.767*s),.276*s)
      const inner=z=>pt(x,dir*z*d*.5,rise*(1-z)+.049)
      m.quad(inner(0),inner(.913),verge(.913),verge(0),roof,skin,.234,2.43)
      m.beam(verge(0),verge(.913),.198,roof,skin,6)
      m.beam(verge(.913),eave,.189,roof,skin,6)
      for(let i=1;i<9;i++)n.beam(inner(i*.104),verge(i*.104),.106,red,T.wood,4)
    }
  }
}

// The base is a small hipped roof tucked into the two pitches of the
// hall. Its lower edge meets the existing roof near both valleys. The
// gallery above it can step back without exposing a bare square shaft.
function saddle(k,hall,s,sides){
  const {rise}=k,{finish:{roof},skin,wood}=hall
  const rim=(a,b,h,l,c,t)=>[a*s,b*s,rise+h*s,l*s,c,t]
  const depth=sides===8?4.371:3.687
  flared(k,hall,[
    rim(2.408,1.868,.258,0),
    rim(3.472,2.691,-1.17,.061,roof,skin),
    rim(4.819,depth,-2.37,.373,roof,skin),
    rim(4.819,depth,-2.53,.373,wood,T.wood),
    rim(3.309,2.194,-2.817,0,wood,T.wood)
  ],2.141*s,sides)
}

function gallery(k,hall,s,y,r,sides){
  const {top,q,pt,m,n,drum}=k,{red,jade,wood}=hall
  const open=sides===8,width=(open?.454:.527)*r
  const c=Math.cos(Math.PI/sides)
  const h=(open?1.239:.491)*s
  const lip=(open?.741:.614)*r
  drum(0,0,[
    [y-1.319*s,width/c],[y-.686*s,width/c,wood,T.wood],
    [y-.632*s,lip/c,wood,T.wood],[y-.489*s,lip/c,jade,T.enamel],
    [y-.455*s,width/c,brass,T.brass],[y+h,width/c,red,T.wood],
    [y+h+.038*s,lip/c,wood,T.wood],[y+h+.222*s,lip/c,jade,T.enamel],
    [y+h+.316*s,(lip+.143*s)/c,brass,T.brass]
  ],sides)
  if(!m)return
  const bays=open?1:r>3.3*s?5:3
  const length=2*width*Math.tan(Math.PI/sides)
  for(let j=0;j<sides;j++){
    const point=edge(j,sides)
    const face=(a,t)=>q(...point(a,a,t))
    const angle=TAU*j/sides,co=Math.cos(angle),si=Math.sin(angle)
    const axis=k.u.map((x,i)=>x*co+k.v[i]*si)
    for(let i=0;i<bays;i++){
      const x=2*(i+.5)/bays-1,a=length/bays*.677
      m.panel(face(width+.011,x),axis,top+y-.362*s,a,h+.261*s,iron,T.wood)
      n.panel(face(width+.022,x),axis,top+y-.349*s,a,h+.247*s,brass,T.screen,2,open?3:2)
    }
    if(open){
      const rail=face(lip,0)
      const foot=y-.469*s,rim=foot+.558*s
      const [x,z]=point(lip*.963,lip*.963,-1)
      m.beam(pt(x,z,foot),pt(x,z,y+h+.114*s),.078*s,red,T.wood,6)
      m.panel(rail,axis,top+foot,lip*.822,.527*s,red,T.screen,5,1)
      m.box(rail,top+rim,lip*.831,.077*s,.112*s,brass,T.brass,axis)
    }
  }
}

function pagoda(k,hall,s,sides,count){
  const {rise,drum,pt,n,q}=k,{finish:{roof},skin,wood,lift,pitch,red}=hall
  const high=sides===8,step=hall.porch?3.02:pitch
  const start=rise+.733*s
  for(let i=0;i<count;i++){
    const y=start+i*step*s,r=(4.796-i*(high?.483:.753))*s
    const turn=lift*s*(1-.114*i),edgeHeight=high?1.844:1.026
    gallery(k,hall,s,y,r,sides)
    const rim=(a,h,l,c,t)=>[a*r,a*r,y+h*s,l*turn,c,t]
    flared(k,hall,[
      rim(.286,step+.017,0),
      rim(.536,edgeHeight+.703,.096,roof,skin),
      rim(.758,edgeHeight+.162,.361,roof,skin),
      rim(1,edgeHeight,1,roof,skin),
      rim(1,edgeHeight-.174,1,wood,T.wood),
      rim(.511,edgeHeight-.392,0,red,T.wood)
    ],2.518*s,sides)
    if(n)for(let j=0;j<sides;j++){
      const [x,z]=edge(j,sides)(r,r,-1)
      const h=y+edgeHeight*s+turn
      k.m.beam(pt(x*.979,z*.979,h-.063*s),pt(x*1.013,z*1.013,h+.237*s),.091*s,roof,skin,5,.038*s)
      const p=q(x*.947,z*.947)
      n.pole(p,k.top+h-.68*s,.537*s,.019*s,wood,T.metal,4)
      n.pole(p,k.top+h-.79*s,.16*s,.119*s,brass,T.brass,7,.047*s)
    }
  }
  const h=start+step*count*s
  const radius=(4.796-(count-1)*(high?.483:.753))*.304*s/Math.cos(Math.PI/sides)
  drum(0,0,[[h-.237*s,radius],[h+.079*s,radius,wood,T.wood]],sides)
  const spire=[[h,.72*s],[h+.337*s,.5*s,brass,T.brass]]
  for(let i=0;i<5;i++){
    const y=h+(.399+i*.309)*s,r=(.591-i*.073)*s
    spire.push([y,r,wood,T.brass],[y+.126*s,r,brass,T.brass],[y+.271*s,r*.477,brass,T.brass])
  }
  spire.push([h+2.239*s,.245*s,brass,T.brass],[h+3.497*s,.021*s,brass,T.brass])
  drum(0,0,spire,8)
}

// At a wharf a low clerestory follows the ridge. A bell hangs from
// the exposed frame at one end, visible through the open pavilion.
function bellPavilion(k,hall,s){
  const {rise,block,drum,m,n,q,u,v,top}=k,{finish:{roof},red,jade,wood,side,skin}=hall
  const x=side*1.93*s
  const rim=(a,b,h,l,c,t)=>[a*s,b*s,rise+h*s,l*s,c,t]
  block(0,0,rise-.934*s,7.649*s,3.653*s,1.92*s,red,T.wood)
  block(0,0,rise+.851*s,8.261*s,3.941*s,.291*s,jade,T.wood)
  for(const dir of [-1,1])for(let i=-4;i<=4;i++){
    const p=q(i*.818*s,dir*1.848*s)
    m?.panel(p,u,top+rise+.091*s,.632*s,.667*s,iron,T.wood)
    n?.panel(q(i*.818*s,dir*1.861*s),u,top+rise+.096*s,.629*s,.658*s,brass,T.screen,2,2)
  }
  flared(k,hall,[
    rim(3.089,.24,2.634,0),
    rim(4.021,1.671,1.756,.141,roof,skin),
    rim(4.786,2.827,1.413,.86,roof,skin),
    rim(4.786,2.827,1.246,.86,wood,T.wood),
    rim(3.79,1.746,1.011,0,red,T.wood)
  ],1.981*s)
  block(0,0,rise+2.594*s,6.318*s,.539*s,.246*s,roof,skin)
  block(x,0,rise+1.351*s,3.694*s,3.494*s,1.334*s,wood,T.wood)
  block(x,0,rise+2.622*s,4.008*s,3.982*s,.262*s,jade,T.wood)
  for(const a of [-1,1])for(const b of [-1,1]){
    const px=x+a*1.611*s,z=b*1.592*s
    block(px,z,rise+2.811*s,.245*s,.245*s,2.654*s,red,T.wood)
    block(px,z,rise+5.136*s,.439*s,.452*s,.43*s,brass,T.brass)
    if(n){
      n.box(q(px,z),top+rise+5.407*s,.781*s,.162*s,.781*s,jade,T.wood,u)
      n.box(q(px,z),top+rise+2.881*s,.392*s,.269*s,.392*s,brass,T.brass,u)
    }
  }
  const bell=[[3.16,.782],[3.282,.782],[3.476,.626],[4.51,.573],[4.763,.426],[4.856,.126],[5.491,.096]]
  drum(x,0,bell.map(([h,r],i)=>[rise+h*s,r*s,i===1||i===4?brass:bronze,T.brass]),12)
  if(n)for(const dir of [-1,1]){
    n.box(q(x,dir*1.59*s),top+rise+4.961*s,3.669*s,.223*s,.19*s,jade,T.wood,u)
    n.box(q(x+dir*1.611*s,0),top+rise+4.961*s,3.644*s,.219*s,.19*s,jade,T.wood,v)
  }
  block(x,0,rise+5.391*s,3.99*s,4.019*s,.246*s,wood,T.wood)
  flared(k,hall,[
    rim(.29,.29,7.739,0),
    rim(1.51,1.51,6.307,.194,roof,skin),
    rim(2.809,2.809,5.883,.856,roof,skin),
    rim(2.809,2.809,5.717,.856,wood,T.wood),
    rim(1.682,1.682,5.409,0,red,T.wood)
  ],1.476*s,4,x)
  drum(x,0,[[rise+7.576*s,.493*s],[rise+7.869*s,.413*s,wood,T.wood],[rise+8.061*s,.274*s,brass,T.brass],
    [rise+8.983*s,.037*s,brass,T.brass]],8)
}

export function templeRoof(k,hall){
  const s=Math.min(k.w/31,k.d/13)
  hallEaves(k,hall,s)
  if(hall.porch){
    // This smaller three-tier spire already has an obstruction on the
    // original deck. Its widest corner remains within that reservation.
    const unit=hall.porch.r*.208
    saddle(k,hall,unit,4)
    pagoda(k,hall,unit,4,3)
    return
  }
  k.footprint(0,0,10.01*s,10.01*s)
  const sides=hall.setting==='avenue'?8:4
  saddle(k,hall,s,sides)
  if(hall.setting==='wharf')bellPavilion(k,hall,s)
  else pagoda(k,hall,s,sides,4)
}
