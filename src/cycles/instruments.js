import {M,black,chrome,iron,delta} from '../coach/mesh.js'
import {strut} from './parts.js'

// A plane facing the rider, with local x to their right and y upwards.
// Needles, digits and the rev bar are drawn in its UVs in the paint pass.
// They turn with the bars and never allocate individual draw calls.
const front=(pt,x,y,d=0)=>delta(pt,y*.6-d*.8,y*.8+d*.6,x)
function panel(m,c,w,h,d,colour,material){
  const a=front(c,-w,-h,d),b=front(c,w,-h,d),u=front(c,w,h,d),v=front(c,-w,h,d)
  m.quad(a,b,u,v,colour,material)
  return [a,b,u,v]
}
export function instruments(m,p,cross){
  if(p.pedal&&(!p.road&&!p.mtb||p.vintage)||p.old&&!p.has('army'))return
  const computer=p.pedal||p.electric||p.era>=2007&&(p.sport||p.offroad||p.form==='road'||p.form==='tour')
  const centre=delta(cross,p.pedal?.041:p.cruiser?.079:.049,
    p.pedal?.049:p.step?.093:.081)
  if(computer){
    const a=p.pedal?.048:.094,b=p.pedal?.029:.047
    strut(m,delta(cross,.021,0),front(centre,0,0,-b*.761),p.pedal?.008:.013,iron)
    const top=panel(m,centre,a,b,0,0x2e3739,M.matte)
    const back=panel(m,centre,a*.89,b*.84,-b*.8,black,M.steel)
    for(let i=0;i<4;i++){
      const j=(i+1)%4
      m.quad(top[i],top[j],back[j],back[i],black,M.steel)
    }
    panel(m,centre,a*.904,b*.839,.001,0x172024,M.lcd)
    if(m.fine)for(let j=-1;j<=1;j++)m.beam(front(centre,a*j*.32,-b*.925),front(centre,a*j*.32,-b*.925,.002),
      b*.049,j===1?0xb85526:iron,M.matte,6)
    return
  }
  const twin=p.cruiser||p.form==='classic'||p.sport&&!p.step||p.form==='tour'
  const radius=twin?.059:.069
  for(let j=0;j<(twin?2:1);j++){
    const c=delta(centre,0,0,twin?(j-.5)*radius*2.1:0)
    const mount=front(c,0,0,-.054)
    strut(m,cross,mount,.013,iron)
    m.beam(front(c,0,0,-.069),c,radius*.82,black,M.steel,12,radius)
    m.beam(c,front(c,0,0,.004),radius*.976,p.vintage||p.cruiser?chrome:iron,M.chrome,16)
    panel(m,c,radius*.871,radius*.871,.005,p.vintage?0xe9d9b1:0x233037,j?M.revCounter:M.speedo)
  }
}

// The bit patterns run clockwise round a seven-segment display from the
// top bar. One shader serves the atlas renderer, the studio and GLB baking.
export const dialShader=`
float segmentGlyph(int digit,vec2 q){
  const int codes[10]=int[10](63,6,91,79,102,109,125,7,127,111);
  int bits=codes[clamp(digit,0,9)];
  vec2 d=abs(q);
  bool mid=d.y<.17;
  int bit=mid?6:d.y>.831?(q.y>0.?0:3):q.x>0.?(q.y>0.?1:2):(q.y>0.?5:4);
  float edge=mid?max(d.x-.427,d.y-.128):d.y>.831?max(d.x-.427,abs(d.y-.921)-.117):
    max(abs(d.x-.463)-.122,abs(d.y-.481)-.327);
  return ((bits>>bit)&1)==1?1.-smoothstep(-.021,.026,edge):0.;
}
float readout(float k,vec2 p){
  int speed=int(clamp(k,0.,999.)+.5);
  p.x+=speed<10?1.51:speed<100?.755:0.;
  float ink=segmentGlyph(speed%10,p-vec2(1.51,0.));
  if(speed>=10)ink+=segmentGlyph((speed/10)%10,p);
  if(speed>=100)ink+=segmentGlyph(speed/100,p+vec2(1.51,0.));
  return ink;
}
void instrumentFace(int id,vec2 uv,inout vec3 tone,vec4 info,bool on){
  vec2 q=uv*2.-1.;
  vec3 glow=vec3(.89,.966,1.),red=vec3(1.,.241,.064);
  if(id==142){
    vec3 ink=vec3(.065,.106,.115);
    if(!on){tone=ink;return;}
    if(q.y>.61){
      float t=uv.x;
      tone=(t<=info.y&&fract(t*21.)>.13)?(t>.82?red:vec3(.38,.862,.698)):vec3(.183,.226,.215);
      return;
    }
    if(q.x>.477){
      vec2 p=(q-vec2(.736,-.214))*vec2(5.93,2.76);
      tone=mix(vec3(.126,.191,.206),vec3(1.,.719,.265),segmentGlyph(int(info.z)%10,p));
      return;
    }
    tone=mix(ink,glow,readout(info.x,(q+vec2(.221,.196))*vec2(3.37,1.66)));
    return;
  }
  float r=length(q);
  vec3 ink=tone.r>.7?vec3(.122,.118,.113):glow;
  if(r>.951){tone=ink*.684;return;}
  float a=atan(q.x,q.y);
  float t=(a+2.37)/4.74;
  if(r>.648&&t>=0.&&t<=1.){
    float tick=abs(fract(t*10.+.5)-.5);
    if((tick<.075&&r<.914)||(tick>.449&&r>.79&&r<.914)){
      tone=t>.81?red:ink;
      return;
    }
  }
  if(id==141&&q.y<-.236&&q.y>-.553&&abs(q.x)<.369)
    tone=mix(vec3(.073,.076,.075),glow,readout(info.x,vec2(q.x*6.,(q.y+.389)*7.6)));
  float value=id==141?info.x/info.w:info.y;
  float needle=clamp(value,0.,1.)*4.74-2.37;
  float x=dot(q,vec2(cos(needle),-sin(needle)));
  float y=dot(q,vec2(sin(needle),cos(needle)));
  if(r<.118)tone=vec3(.412,.425,.451);
  else if(y>-.214&&y<.854&&abs(x)<.043-y*.019)tone=red;
}
`
