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
// A tall cabinet can lift the hem or leave one side completely bare.
// Share the exact clearance test with the light cast by this opening.
export function curtainPanel(cut,s,y,limit,kind,broken,draw){
  const {x,w,b,h}=cut,lap=draw?.09:.075
  const width=draw?draw(.13,.35)*w:(broken?.059:spread[kind])*w+.075
  const lo=s>0?x+w*.5-width+lap:x-w*.5-lap
  const top=limit(lo+width*.5,width+.024)
  const base=y+Math.max(draw?draw(.18,.64):.24,top+.094)
  if(y+b+h+.131-base<.32)return
  return {lo,width,base,cover:Math.max(0,width-lap)}
}

function blindLength(kind,cut,limit,y){
  const {w,h,b,x}=cut,pitch=h/14
  const base=y+limit(x,w)+.097,rows=slats[kind-5]
  let n=0
  while(n<rows&&y+b+h-n*pitch-pitch>=base)n++
  return n
}

// Horizontal and vertical clearances in metres. Raised hems can clear a
// cabinet and the lower slats must stop short of its top.
export function shadeOpening(code,cut,broken,limit,y=0,draw){
  const kind=code&7,{w,h}=cut
  if(!kind&&!draw)return {w,h}
  if(kind<5){
    const left=curtainPanel(cut,-1,y,limit,kind,broken,draw)
    const right=curtainPanel(cut,1,y,limit,kind,broken,draw)
    const l=left?.cover||0,r=right?.cover||0
    const sill=y+cut.b
    const hems=(l?l*Math.max(0,left.base-sill):0)+(r?r*Math.max(0,right.base-sill):0)
    return {w:w-l-r,h,offset:(l-r)*.5,hems}
  }
  if(broken)return {w,h}
  const pitch=h/14,n=blindLength(kind,cut,limit,y)
  const gap=missing(slats[kind-5],code>>5)
  return {w,h:h-n*pitch,gap:gap>=0&&gap<n?pitch:0,rows:n}
}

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
    const n=blindLength(kind,cut,limit,y)
    for(let i=0;i<n;i++){
      const top=y+b+h-i*pitch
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
    const panel=curtainPanel(cut,s,y,limit,kind,broken)
    if(!panel)continue
    const {lo,width,base}=panel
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

// Panes use normalised coordinates from bottom left to top right. Intersect
// the transmitted ray with the nearest wall, ceiling or floor of a finite
// room. This layer sits behind real curtain patterns and shop decoration.
// The existing room fade keeps nearby playable rooms unobstructed.
export const roomDepthFinish=`
   if(quality>0&&aa<.03&&(!openRoom||d>12.)&&facing>.12){
     vec2 side=step(vec2(0.),stepIn);
     vec2 bounds=mix(vec2(-.39,-.48),vec2(1.39,1.22),side);
     vec2 hit=abs(bounds-paneUV)/max(abs(stepIn),vec2(.0001));
     float back=.94+.62*type;
     float depth=min(min(hit.x,hit.y),back);
     vec2 wall=paneUV+stepIn*depth;
     float rear=smoothstep(back-.09,back,depth);
     float ceiling=smoothstep(1.12,1.22,wall.y);
     float base=1.-smoothstep(-.47,-.39,wall.y);
     // Light from the window grazes the returns and catches the top of a
     // recessed cabinet. The dark door on the far wall changes sides by unit.
     float jamb=1.-smoothstep(.19-aa,.224+aa,abs(wall.x-mix(.016,.989,step(.5,type))));
     float door=rear*jamb*(1.-smoothstep(.83-aa,.86+aa,wall.y));
     float shelf=1.-smoothstep(.006,.024+aa,abs(wall.y-(shop?.26:.087)));
     vec3 inside=mix(vec3(.112,.148,.174),vec3(.39,.318,.219),type);
     inside*=.86-.326*depth/back+.26*ceiling-.33*base-.34*door;
     inside+=vec3(.108,.083,.054)*shelf*(1.-door);
     room=mix(room,inside,(1.-smoothstep(.013,.03,aa))*.81);
   }`
