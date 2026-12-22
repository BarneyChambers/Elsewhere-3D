import {at,clamp,rect} from '../geo.js'
import {T} from '../mesh.js'
import {reserved} from '../stair-frame.js'
import {ring,vault} from './pavilions.js'

const pearl=0xe4ddcc,brass=0xc69852,glass=0x76b0bc,iron=0x334149,jade=0x24555c
const colours=[0xa14d43,0x387b76,0x936280,0xb77931,0x3b587d,0x768641]

export const mall={id:'mall',title:'Shopping mall',wall:pearl,material:T.precast,roof:iron,trim:jade,
  lease:{amenity:'mall',supply:'clothes',w:18,d:14,area:400},draw:arcade}

// Three parallel roof lights step up towards the central barrel vault.
// Break the parapet into short strips of blue enamel and precast stone.
function arcade(k){
  const {w,d,rise,block,footprint,m,n,q,top,u}=k
  const width=w*.82,bay=d*.235
  for(let i=-1;i<=1;i++){
    const z=i*bay*1.12,h=rise+(i?.58:1.88),height=Math.min(bay*(i?.345:.64),i?1.97:3.79)
    footprint(0,z,width+.16,bay+.13)
    block(0,z,0,width,bay,h,pearl,T.precast)
    block(0,z,h-.227,width+.122,bay+.096,.242,jade,T.enamel)
    vault(k,0,z,h,width,bay,height,glass,T.curtain,pearl,6)
    if(m)for(const sign of [-1,1]){
      m.box(q(0,z+sign*bay*.5),top+h-.102,width,.184,.104,brass,T.brass,u)
      if(!i)n.box(q(0,z+sign*bay*.5),top+h-.937,width,.591,.081,glass,T.curtain,u)
    }
  }
}

// An ordinary stair remains the route between the shop floors.
// Reserve at least four metres of balcony between the rail and each wall,
// plus the complete stair apron, or keep a continuous slab on this lot.
export function mallAtrium(site,stairs){
  if(!stairs||stairs.levels<2)return
  const {p,u}=site
  for(const fraction of [1,.75,.52]){
    const w=Math.min(10.5,site.w-9)*fraction,d=Math.min(12.8,site.d-9)*fraction
    if(w<3.6||d<3.2||reserved(stairs,p,u,w,d,1.46))continue
    return {p,u,w,d,ring:rect(p,u,w,d),deck:false}
  }
}

export function mallFront(tile,wall,door,name){
  const {q,y,top,front,len,cols,flip,u,mid,dw,dy}=wall
  const m=tile.base,n=tile.near,height=top-y
  const box=(x,z,h,w,H,d,c,t=T.enamel)=>m.box(q(x,z),y+h,w,H,d,c,t,u,true)
  const pt=(x,z,h)=>at(q(x,z),y+h)
  box(len*.5,.122,height-.914,len+.162,.984,.439,jade)
  box(len*.5,.227,height-.435,len+.184,.076,.514,brass,T.brass)
  box(len*.5,.159,dy-.362,len,.424,.432,pearl,T.precast)
  for(let i=0;i<=cols;i++){
    const x=clamp(len*i/cols,.215,len-.215)
    if(front&&Math.abs(x-mid)<dw*.5+.57)continue
    box(x,.13,.015,.368,height-.921,.367,pearl,T.precast)
    box(x,.313,.066,.293,dy-.404,.093,colours[i%6],T.enamel)
    if(height>dy+1.26&&i%2===0){
      box(x,.218,dy+.078,.269,height-dy-.94,.472,jade,T.seam)
      box(x,.455,dy+.085,.083,height-dy-.982,.079,brass,T.brass)
    }
  }
  if(!front)return
  const width=Math.min(10.2,len-.33),x=clamp(mid,.5*width+.14,len-.5*width-.14)
  const span=Math.min(1.79,dy*.494)
  box(len*.5,span*.5,2.664,len,.145,span,iron)
  for(let i=0;i<cols;i++){
    const a=len*(i+.5)/cols
    box(a,span,2.575,len/cols-.034,.402,.184,colours[i%6])
    n.box(q(a,span*.5),y+2.601,len/cols-.21,.053,.215,0xffefc8,T.shopLamp,u)
  }
  box(x,span+.1,2.578,width,.929,.313,jade)
  box(x,span+.164,2.519,width+.069,.101,.352,brass,T.brass)
  tile.label(q(x,span+.268),u,y+2.675,width-.438,.73,name,jade,flip,{ink:pearl})
  for(const sign of [-1,1]){
    box(mid+sign*(dw*.5+.2),.187,.012,.36,2.677,.441,jade,T.metal)
    const a=x+sign*width*.463
    m.beam(pt(a,.04,4.18),pt(a,span,3.379),.069,brass,T.brass,7)
  }
  // A fan of glass over the entrance, framed by radial bronze ribs.
  const rx=width*.483,ry=Math.min(2.132,height*.267)
  for(let i=0;i<12;i++){
    const arc=j=>pt(x+Math.cos(j*Math.PI/12)*rx,span,3.496+Math.sin(j*Math.PI/12)*ry)
    const a=arc(i),b=arc(i+1),p=pt(x,span,3.496)
    m.tri(a,p,b,i%2?glass:0x517988,T.curtain)
    n.beam(a,p,.042,brass,T.brass,6)
    m.beam(a,b,.119,jade,T.metal,6)
  }
  ring(n,q,x,span+.153,y+3.865,.526,.526,.054,brass,T.brass)
  n.beam(pt(x,span+.154,3.865),pt(x,span+.154,4.219),.039,pearl,T.enamel,6)
  n.beam(pt(x,span+.154,3.865),pt(x+.267,span+.154,3.716),.039,pearl,T.enamel,6)
  if(door){
    door.awning={p:q(len*.5,span),y:y+2.52,depth:span,span:len,left:tile.h(q(0,span)),right:tile.h(q(len,span))}
    door.shopLamp={kind:'fascia',p:q(x,span*.5),y:y+2.6,out:door.out,gap:width*.26}
  }
}
