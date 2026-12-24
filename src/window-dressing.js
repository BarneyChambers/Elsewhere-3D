import {at,clamp,hash,roll,scale} from './geo.js'
import {T} from './mesh.js'

// Match the layout salt assigned by planRoom, including the occupied
// upper floors. No extra field on a cut or draw from the household stream.
export const shadeSalt=(id,level,seed)=>hash(id+(level?'/level/'+level:'')+'/layout',seed)
export function shadeCode(salt,wall,x,tier){
  const window=hash(wall+'/'+Math.round(x*1000),salt),home=roll(salt,102)
  const pull=clamp(.68*roll(salt,105)+.57*roll(window,19)-.12,0,.999)
  const kind=home<.12||roll(window,2)<.09?0:home<.71?1+Math.floor(pull*4):5+Math.floor(pull*3)
  const weathered=roll(salt,54)<(tier>0?.043:tier<0?.441:.18)
  const gap=roll(window,77)<(weathered?.66:.073)?1+window%7:0
  return kind+8*(salt&3)+32*gap
}

// Two small, negative UV offsets distinguish household panes. The same
// four vertices still identify a pane after it shatters or streams back.
export const shadeUV=code=>[-2-2*(code&15),-2-2*(code>>4)]

export function recess(m,q,u,x,w,h,y,tone,salt){
  if(roll(salt,713)<.36)return .056
  // Seat the glass in the depth of the inner mullions. Close all four
  // returns between the real wall cut and the recessed sash at every LOD.
  const z=-.034-.029*roll(salt,714),start=x-w/2,end=x+w/2
  for(const a of [start,end])m.wall(q(a,z),q(a,.004),y,h,scale(tone,.68),T.woodwork)
  for(const b of [y,y+h])m.flat(q(x,z*.5),u,b,w,.008-z,scale(tone,b===y?.87:.52),T.woodwork)
  return z
}

// Keep both rails across a missing louvre. Split the panel in its old
// UV frame so the other 21 rows stay vertically aligned with the mate.
export function louvres(m,p,u,y,w,h,ink,side,code=0){
  const lost=code>>5
  if(!lost||((code&1)?1:-1)!==side)return m.panel(p,u,y,w,h,ink,T.louver)
  const a=(2+2*lost)/22,b=a+1/22
  m.panel(p,u,y,w,h*a,ink,T.louver,1,a)
  m.panel(p,u,y+h*b,w,h*(1-b),ink,T.louver,1,1-b,0,b)
  for(const s of [-1,1]){
    const edge=[p[0]+u[0]*s*w*.459,p[1]+u[1]*s*w*.459]
    m.panel(edge,u,y+h*a,w*.082,h/22,ink,T.louver,.082,1/22,s>0?.918:0,a)
  }
}

const linen=[0xd3bd9e,0xd3cec1,0x819785,0xb67b65]
const spread=[0,.096,.179,.293,.414]
const slats=[4,8,12]
const missing=(rows,gap)=>gap?Math.floor((gap-.5)*rows/7):-1

// Orthographic study views sample this same fabric without camera parallax.
export function shadeSample(u,v){
  const code=(Math.floor(-u*.5-.25)+16*Math.floor(-v*.5-.25))&255
  const kind=code&7,dye=linen[(code>>3)&3]
  const x=Math.abs(u-Math.round(u))
  if(kind<5){
    const w=spread[kind]
    if(x<w)return scale(dye,.72+.22*Math.cos(Math.PI*x*9/(w+.05)))
  }else{
    const row=(1-(v-Math.floor(v)))*14,rows=slats[kind-5]
    if(row<rows&&Math.floor(row)!==missing(rows,code>>5))
      return scale(dye,.72-(row-Math.floor(row)-.5)*.53)
  }
}

export function hangShade(m,q,u,cut,y,code,broken,limit){
  const kind=code&7
  if(!kind)return
  const {x,w,h,b}=cut,bar=y+b+h+.131,dye=linen[(code>>3)&3]
  const left=x-w*.5,right=x+w*.5
  const rod=m.n
  if(kind>=5){
    m.box(q(x,.176),bar-.101,w+.091,.067,.091,0x6b6359,T.metal,u,true)
    if(broken)return
    const firstSlat=m.n
    const rows=slats[kind-5],pitch=h/14,lost=code>>5
    const base=y+limit(x,w)+.097
    for(let i=0;i<rows;i++){
      const top=y+b+h-i*pitch
      if(top-pitch<base)break
      if(i===missing(rows,lost))continue
      const tip=(x,z)=>at(q(x,.158+.046*z),top-pitch*.78*z)
      m.quad(tip(left,1),tip(right,1),tip(right,0),tip(left,0),scale(dye,i%2?.89:1),T.wood,w,.054)
    }
    // A visible blind is one fitting, including its case. A bare rail is not a blind.
    if(m.n>firstSlat)m.observe?.(rod,'blinds')
    return
  }
  m.beam(at(q(left-.166,.28),bar),at(q(right+.166,.28),bar),.021,0x534334,T.metal,6)
  m.observe?.(rod,'curtainRod')
  for(const s of [-1,1]){
    const width=(broken?.059:spread[kind])*w+.075,lo=s>0?right-width+.075:left-.075
    const base=y+Math.max(.24,limit(lo+width*.5,width+.024)+.094)
    if(bar-base<.32)continue
    const first=m.n,folds=m.streetBlock?3:m.lightDetail?6:9
    const point=j=>q(lo+j*width/folds,.256+j%2*.049)
    for(let j=0;j<folds;j++)m.wall(point(j),point(j+1),base,bar-.01-base,
      scale(dye,j%2?.77:1.18),T.cloth,1.8/folds,1.7)
    m.observe?.(first,'curtain')
  }
}

// The facade pass uses the same dye, pull and missing slat as the room.
// Interpolate across the existing distance fade when its interior loads.
const rgb=c=>'vec3('+[16,8,0].map(n=>(((c>>n)&255)/255).toFixed(4)).join(',')+')'
export const shadeFinish=`
     int pattern=int(mod(dress,8.));
     const vec3 dyes[4]=vec3[4](${linen.map(rgb).join(',')});
     vec3 cloth=dyes[int(mod(floor(dress*.125),4.))];
     if(pattern>0&&pattern<5){
       const float widths[5]=float[5](${spread.map(n=>n.toFixed(3)).join(',')});
       float w=widths[pattern];
       float x=min(roomUV.x,1.-roomUV.x);
       float fold=.72+.22*cos(3.14159*x*9./(w+.05));
       room=mix(room,cloth*fold,1.-smoothstep(w-.012-aa,w+.012+aa,x));
     }else if(pattern>=5){
       float rows=float((pattern-4)*4);
       float gap=floor(dress/32.);
       float row=(1.-value)*14.;
       float cover=1.-smoothstep(rows-.08-aa*14.,rows+.08+aa*14.,row);
       if(gap>0.&&floor(row)==floor((gap-.5)*rows/7.))cover=0.;
       float slat=(fract(row)-.5)*(1.-smoothstep(.004,.027,aa));
       room=mix(room,cloth*(.72-slat*.53),cover);
     }`
