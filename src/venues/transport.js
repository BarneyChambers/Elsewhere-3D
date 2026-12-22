import {T} from '../mesh.js'
import {at,clamp} from '../geo.js'

const red=0xb43330,yellow=0xf4c14b,iron=0x3a444b,white=0xf0e6d4
const amber=0xd58632,teal=0x296c68,cream=0xe7d8af,steel=0x949e99,blue=0x235c80

function freight({w,d,cover,m,n,pt,footprint,block}){
  // A pair of clear-span roofs fit the deep airport freight sheds. Keep
  // the intermediate ribs above the same profile used for roof support.
  const h=clamp(w*.096,3.1,8.416),span=w*.5
  for(const side of [-1,1]){
    const x=side*span*.5
    const profile=Array.from({length:13},(_,i)=>{
      const t=i/6-1
      return [span*t*.5,.416+h*(1-t*t)]
    })
    cover(x,0,d,profile,0x95a9b8,T.seam,blue,T.siding)
    if(!m)continue
    const ribs=Math.min(11,Math.max(3,Math.ceil(d/8)))
    for(let j=0;j<=ribs;j++){
      const z=(j/ribs-.5)*d
      for(let i=1;i<profile.length;i++){
        const [a,l]=profile[i-1],[b,r]=profile[i]
        m.beam(pt(x+a,z,l+.074),pt(x+b,z,r+.074),.156,white,T.metal,5)
      }
      if(!j||j===ribs)for(const [a,l] of profile.slice(1,-1)){
        const Z=z+(j?.083:-.083)
        n.beam(pt(x+a,Z,.21),pt(x+a,Z,l-.039),.128,steel,T.metal,5)
      }
    }
  }
  const L=d*.09
  for(const s of [-1,1]){
    const z=d*.274*s
    footprint(0,z,2.487,L+.17)
    block(0,z,0,2.383,L,2.188,iron,T.louver)
    block(0,z,2.156,2.487,L+.17,.232,white,T.enamel)
  }
}

function motorLodge({w,d,cover,footprint,block,n,q,top,u}){
  const a=w*.5,b=d*.5
  cover(-a*.5,0,d,[[-a*.5,1.689],[a*.5,.238]],teal,T.seam,cream,T.siding)
  cover(a*.5,0,d,[[-a*.5,.238],[a*.5,.951]],teal,T.seam,cream,T.siding)
  const x=-w*.224,z=b*.397
  footprint(x,z,1.542,1.188)
  block(x,z,0,1.516,1.17,1.709,iron,T.louver)
  block(x,z,1.68,1.541,1.184,.187,white,T.enamel)
  if(n)for(let i=-2;i<=2;i++)
    n.box(q(x+i*.27,z),top+1.866,.046,.11,1.112,steel,T.metal,u)
}

function fillingStation({w,d,footprint,tiers,block,m,pt}){
  const x=-w*.312,z=-d*.107,a=w*.212,b=d*.581
  footprint(x,z,a+.224,b+.226)
  tiers(x,z,[[0,a,b],[3.612,a,b,white,T.seam],[3.823,a+.21,b+.222,red,T.enamel],
    [5.18,a+.21,b+.222,red,T.enamel],[5.267,a+.074,b+.074,yellow,T.enamel]])
  block(x,z,5.26,a*.783,b*.744,.219,iron,T.metal)
  const X=w*.174
  footprint(X,0,w*.388,d*.419)
  block(X,0,0,w*.347,d*.399,.743,iron,T.precast)
  block(X,0,.714,w*.388,d*.419,.252,white,T.metal)
  if(!m)return
  for(const sign of [-1,1]){
    const Z=z+sign*b*.512
    m.beam(pt(x-a*.273,Z,4.477),pt(x+a*.284,Z,4.477),.121,white,T.enamel,6)
    for(const t of [-1,1])
      m.beam(pt(x+.25*a,Z,4.48),pt(x,Z,4.48+t*.32),.101,white,T.enamel,6)
  }
}

export const transport=[
  ['air-cargo','Air freight terminal',freight,steel,T.seam,blue],
  ['motel','Roadside motel',motorLodge,cream,T.siding,teal],
  ['service-station','Highway service station',fillingStation,white,T.siding,red]
].map(([id,title,draw,wall,material,trim])=>({id,title,draw,wall,material,trim,roof:iron,transport:true}))

export function transportModel(f,{w,d}){
  const t=f.tags
  if(f.airportId&&t.building==='warehouse'&&w>=22&&d>=18)return transport[0]
  if(!f.highwayStop||w<7||d<6)return
  if(t.tourism==='motel')return transport[1]
  if(t.shop==='convenience'&&f.id===f.highwayStop.id+'/kiosk')return transport[2]
}

export function transportFront(tile,model,wall,door,name,number){
  const {q,y,top,u,flip,len,front,mid,dw}=wall,{id,trim}=model,m=tile.base,n=tile.near
  const box=(x,z,h,w,d,H,c,t=T.enamel)=>m.box(q(x,z),y+h,w,H,d,c,t,u,true)
  const label=(x,z,h,w,H,text,c)=>tile.label(q(x,z),u,y+h,w,H,text,c,flip,{ink:white,glow:true})
  const pt=(x,z,h)=>at(q(x,z),y+h)
  const cap=top-y,cargo=id==='air-cargo',lodge=id==='motel'
  const stripe=cargo?amber:lodge?white:yellow
  box(len*.5,.134,cap-.44,len+.19,.416,.477,trim)
  box(len*.5,.244,cap-.21,len+.239,.276,.083,stripe)
  if(cargo)for(let i=.53;i<len;i+=7.932){
    if(front&&Math.abs(i-mid)<dw*.5+1)continue
    box(i,.269,.01,.386,.61,cap-.43,blue,T.metal)
    for(let j=0;j<4;j++)box(i,.584,.118+j*.364,.377,.056,.164,amber,T.mark)
  }
  if(!front)return
  const span=cargo?Math.min(len*.532,19):len-.289,x=clamp(mid,span*.5+.109,len-span*.5-.109)
  const depth=cargo?2.124:lodge?1.713:1.936
  box(x,depth*.5,2.679,span,depth,.19,white,T.enamel)
  box(x,depth,2.548,span+.11,.186,.436,trim)
  box(x,depth+.053,2.917,span+.131,.116,.082,stripe)
  for(let i=0;i<4;i++){
    const a=x+span*(i-1.5)/4
    n.box(q(a,depth*.675),y+2.625,.794,.059,.179,0xffeac1,T.shopLamp,u)
  }
  for(const sign of [-1,1]){
    const a=x+sign*span*.438
    box(mid+sign*(dw*.5+.161),.132,.008,.177,.318,2.677,trim)
    m.beam(pt(a,depth,.009+2.67),pt(a,.072,3.327),.062,iron,T.metal,5)
  }
  if(lodge){
    const sign=number==='01'?-1:1,a=x+sign*span*.293
    box(a,depth+.014,2.697,2.988,.23,1.471,teal)
    label(a,depth+.138,2.891,2.739,1.057,'MOTEL',teal)
    box(x-sign*span*.319,depth,2.588,1.836,.228,.947,red)
    label(x-sign*span*.319,depth+.119,2.68,1.697,.746,number,red)
    for(const s of [-1,1]){
      const X=a+s*1.224
      n.beam(pt(X,.041,3.076),pt(X,depth,4.073),.044,iron,T.metal,5)
      for(let j=0;j<5;j++)n.pole(q(a+s*1.383,depth+.146),y+2.788+j*.298,.076,.047,yellow,T.light,6)
    }
  }else{
    const a=cargo?Math.min(8.171,span*.74):span*.776
    const text=cargo?'AIR FREIGHT':name
    box(x,depth+.046,2.543,a,.277,.916,trim)
    label(x,depth+.193,2.622,a-.263,.716,text,trim)
    if(cargo)for(const side of [-1,1]){
      const b=mid+side*span*.117
      n.beam(pt(b,.015,2.649),pt(b,depth,2.649),.096,iron,T.metal,6)
    }
  }
  door.awning={p:q(x,depth),y:y+2.548,depth,span,left:tile.h(q(x-span/2,depth)),right:tile.h(q(x+span/2,depth))}
  door.shopLamp={kind:'fascia',p:q(x,depth*.675),y:y+2.643,out:door.out,gap:span*.368}
}

export const transportSizes={'air-cargo':[2.993,1.781,2.141],'service-station':[1.557,.82,1.623]}

export function serviceEquipment({m,box,bar,post},id){
  if(id==='air-cargo'){
    // A contoured unit load device with metal corners, tie-downs and manifest.
    box(0,0,.011,2.975,1.762,.146,iron,T.treadPlate)
    box(.304,0,.163,2.218,1.614,.621,steel,T.plate)
    box(0,0,.744,2.864,1.637,1.288,steel,T.plate)
    box(0,0,2.017,2.937,1.699,.117,iron,T.metal)
    for(const s of [-1,1]){
      const z=.826*s
      bar(-1.386,z,.767,-.83,z,.165,.063,iron)
      bar(-.83,z,.165,-.83,z,2.068,.056,amber)
      bar(.841,z,.164,.841,z,2.068,.056,amber)
      if(m.coarse)continue
      for(let i=0;i<4;i++){
        const x=-.756+i*.371
        bar(x,z,.777,x+.368,z,1.935,.017,iron)
        bar(x+.368,z,.777,x,z,1.935,.017,iron)
      }
      box(1.165,.831*s,1.327,.347,.055,.353,white,T.solid)
      for(let j=0;j<8;j++)box(1.056+j*.031,.864*s,1.443,j%2?.019:.008,.018,.136,iron,T.enamel)
      box(-.551,.831*s,1.486,.286,.053,.456,blue,T.enamel)
    }
  }else{
    box(0,0,.024,1.51,.792,.813,red,T.enamel)
    box(0,0,.823,1.543,.811,.089,iron,T.terrazzo)
    box(0,-.211,.927,1.441,.283,.646,steel,T.enamel)
    for(const x of [-.536,0,.536]){
      post(x,.114,.936,.148,.067,iron)
      post(x,.114,1.016,.109,.214,white,T.solid,.13)
      post(x,.114,1.101,.12,.058,x===0?red:blue,T.enamel,.128)
      box(x,.057,1.311,.109,.174,.109,iron,T.metal)
      box(x,-.038,1.44,.231,.084,.109,x===0?red:blue,T.screen)
    }
  }
}
