import {Vector4} from 'three'
import {clamp,decay} from './geo.js'
import {landmarks} from './portraits.js'
import {ConversationPose} from './conversation-pose.js'

const smooth=x=>clamp(x)**2*(3-2*clamp(x))
const times=[.21,3.81,8.61,11.42,11.74,16.34,20.06]
export function blink(t){
  const a=t%24.39
  let v=0
  for(const n of times){
    const d=a-n
    if(d>0&&d<.209)v=smooth(d/.057)*smooth((.209-d)/.127)
  }
  return v
}
// Envelope for short phrases separated by natural breathing pauses. It
// drives speech gestures. There is no recorded dialogue to synchronise.
function speech(t){
  const a=t%8.84
  const phrase=(start,end)=>smooth((a-start)*11)*smooth((end-a)*12)
  const measure=phrase(.11,1.44)+phrase(1.71,3.69)+phrase(4.03,5.17)+phrase(5.96,7.622)
  const pulse=.58+.31*Math.sin(t*20.21+.87*Math.cos(t*7))+.247*Math.sin(t*31.6+.68)+.18*Math.cos(t*14.5)
  return measure*clamp(pulse)
}
const uniform=value=>({value})
export class Expression{
  constructor(name,patch){
    const {lips,eyes,phase}=landmarks[name]
    this.offset=phase
    this.state=new Vector4()
    this.intent=new Vector4()
    this.uniforms={eyes:uniform(new Vector4(...eyes)),lips:uniform(new Vector4(...lips)),
      expression:uniform(this.state),facePatch:uniform(patch)}
    this.reset()
  }
  reset(){
    this.state.set(0,0,0,0)
    this.intent.set(0,0,0,0)
    this.conversation=null
    this.chat=this.listening=0
  }
  // Lids, horizontal and vertical saccades in millimetres and jaw opening.
  animate(t,dt,frame={},actor={}){
    const s=this.state
    const p=t+this.offset,stress=frame.driving||frame.board?0:actor.exertion||0
    const crew=frame.post&&frame.home?frame:frame.partner
    if(actor.mesh&&crew?.id&&(this.conversation||frame.talking||frame.prompt?.action==='partner'||frame.post&&frame.gesture)){
      const listener=crew!==frame
      if(this.conversation?.id!==crew.id||this.conversation.listener!==listener){
        this.conversation=new ConversationPose(actor,crew,listener)
      }
      const c=this.conversation
      c.observe(frame,crew,actor)
      if(!dt)return
      if(c.sample(this,t,dt,frame,actor,crew,blink(p)))return
    }else this.conversation=null
    if(!dt)return
    if(this.intent.lengthSq()>.00001)this.intent.multiplyScalar(Math.exp(-18*dt))
    else this.intent.set(0,0,0,0)
    const pain=frame.stagger?clamp(frame.stagger/.46):0
    const dead=frame.dead?smooth((frame.time-frame.deathTime)*1.25):0
    if(frame.talking)this.chat+=dt
    else this.chat=0
    const beat=this.chat%8.84
    this.listening=frame.talking?smooth((beat-5.23)/.23)*smooth((5.93-beat)/.22)+
      smooth((beat-7.69)/.24)*smooth((8.81-beat)/.31):0
    const calm=frame.focus?.12:frame.talking?.43:1
    const x=calm*(Math.sin(Math.floor(p*.81)*7.731)*1.29+.24*Math.cos(t*4.31))
    const y=calm*(Math.cos(Math.floor(p*1.26)*5.12)*.45+.091*Math.sin(t*3.2))
    const scan=actor.balance?.scan||0
    const look=frame.talking?-.61:(actor.look||0)*-1.85-.42*scan
    const effort=frame.down?.6:stress*(.29+.15*Math.sin(actor.breath||0))
    const strike=frame.melee?.active
    const effortPeak=strike?Math.max(0,1-Math.abs(strike.age-strike.move.hit)*6):0
    const jaw=frame.talking?speech(this.chat):Math.max(effort,pain*.93,effortPeak*.7)
    const wet=frame.room||frame.driving||frame.talking?0:clamp((frame.rain||0)*1.36)
    const squint=wet*(.164+.043*Math.sin(t*3.67))*(1-(actor.balance?.shield||0))
    s.set(Math.max(blink(p),pain*.65,dead,squint),
      decay(s.y,clamp(x+look,-2.21,2.21),35,dt),
      decay(s.z,y+(frame.talking?.28:0),34,dt),
      decay(s.w,jaw,28,dt))
  }
}

// The red collar extends up behind the ears. Exclude the face, hair and
// bare hands when dyeing the shell, including in the character preview.
export const jacketMask=`
 float shellZone(vec3 p){
   float face=(1.-smoothstep(.078,.108,abs(p.x)))*smoothstep(1.494,1.526,p.y)*smoothstep(-.008,.054,p.z);
   float scalp=smoothstep(1.62,1.646,p.y);
   return (1.-max(face,scalp))*(1.-smoothstep(.586,.697,abs(p.x)));
 }
`
const parameters=`
 uniform vec4 eyes,lips,expression;
`
export const deformFace=parameters+`
 void expressions(inout vec3 p){
   vec3 q=p*1000.;
   vec3 m=q-lips.xyz;
   if(m.y<20.&&m.y>-99.&&m.z>-39.){
     float jaw=(1.-smoothstep(-16.,11.,m.y))*smoothstep(-33.,3.,m.z);
     jaw*=1.-smoothstep(34.,79.,abs(m.x));
     jaw*=smoothstep(-96.,-48.,m.y)*expression.w;
     p.y-=.0071*jaw;
     p.z-=.0018*jaw;
   }
   vec3 e=q-eyes.xyz;
   if(e.z>0.&&abs(e.y)<37.){
     float dx=(abs(e.x)-eyes.w)*.049;
     float brow=1.-smoothstep(.09,1.17,length(vec2(dx,(e.y-14.)*.054)));
     p.y+=brow*(expression.w*.0016-expression.x*.0011);
   }
 }
`
export const facialDetail=parameters+`
 uniform sampler2D facePatch;
 vec3 portrait(vec2 p){
    vec2 coord=(vec2(72.,112.)+vec2(p.x,-p.y))/144.;
    return textureLod(facePatch,coord,.38).rgb;
 }
 vec3 expressionColor(vec3 dye,vec3 neutral,float distToEye){
    float detail=1.-smoothstep(3.5,8.,distToEye);
    vec3 p=neutral*1000.;
    // The hiker texture has a strong scarlet cast at the bridge of the nose.
    if(lips.y>1580.&&p.y>1591.&&p.z>156.){
      float skin=(1.-smoothstep(.24,1.,length((p.xy-vec2(-.7,1633.))/vec2(53.,36.))))*smoothstep(166.,188.,p.z);
      dye=mix(dye,vec3(dye.r*.936,dye.g*.56+dye.r*.298,dye.b*.776+dye.r*.112),skin);
    }
    // Keep the native face if the close-up portrait failed to decode.
    if(detail<.001||textureSize(facePatch,0).x==1)return dye;
    vec3 eye=p-eyes.xyz;
    vec3 m=p-lips.xyz;
    if(eye.z>0.&&abs(eye.y)<12.){
      vec2 e=vec2((abs(eye.x)-eyes.w)*sign(eye.x),eye.y);
      float skin=smoothstep(1.,6.,eye.z)*(1.-smoothstep(12.91,18.34,abs(e.x)));
      if(skin>.001){
        float arc=1.-clamp(e.x*e.x*.00395,0.,1.);
        float wink=expression.x;
        float top=1.02+arc*4.21+e.x*sign(eye.x)*.064;
        float low=-.68-4.02*arc;
        float lid=mix(top,low+.36,wink);
        float inside=(1.-smoothstep(top-.27,top+1.08,e.y))*smoothstep(low-1.2,low+.56,e.y);
        vec2 relative=e-expression.yz;
        float iris=1.-smoothstep(5.1,11.4,length(relative));
        vec3 irisColor=portrait(m.xy-expression.yz*iris);
        vec3 skinColor=portrait(m.xy+vec2(0.,top+4.1-e.y));
        float shut=smoothstep(.01,.23,wink)*smoothstep(lid-.47,lid+.56,e.y);
        vec3 surface=mix(dye,irisColor,inside*iris);
        float pupil=1.-smoothstep(1.85,3.9,length(relative));
        surface*=1.-pupil*inside*.26;
        float sparkle=1.-smoothstep(.16,1.36,length(relative-vec2(-1.67,1.28)));
        surface+=vec3(.52,.59,.68)*sparkle*inside;
        surface=mix(surface,skinColor*(.925-.151*wink),inside*shut);
        float lash=(1.-smoothstep(.23,1.29,abs(e.y-lid)))*smoothstep(.04,.39,wink);
        surface*=1.-.58*lash;
        dye=mix(dye,surface,skin*detail);
      }
    }
    float u=m.x/lips.w;
    if(expression.w>.002&&m.z>0.&&abs(u)<1.05&&abs(m.y)<15.){
      float amount=expression.w;
      float arch=1.-clamp(u*u,0.,1.);
      float hinge=smoothstep(.02,.56,arch);
      float center=m.y-u*u*(lips.w<27.?1.68:.45)+.27*cos(u*7.);
      float top=1.26*arch*amount;
      float low=-3.55*amount*arch;
      float peel=1.-smoothstep(3.,12.,abs(center));
      float skin=hinge*smoothstep(.0,6.,m.z)*detail;
      float shift=mix(low,top,smoothstep(low,top+.01,center))*peel;
      vec3 lip=portrait(m.xy-vec2(.021*m.x*amount*peel,shift));
      float opening=smoothstep(low-.45,low+.38,center)*(1.-smoothstep(top-.38,top+.44,center));
      vec3 inner=mix(vec3(.085,.023,.02),vec3(.211,.079,.062),smoothstep(0.,1.,-center*.31));
      float teeth=smoothstep(.46,.91,amount)*smoothstep(top-2.09,top-.97,center)*smoothstep(.32,.8,arch);
      inner=mix(inner,vec3(.653,.557,.487),teeth);
      dye=mix(dye,mix(lip,inner,opening),skin*peel*smoothstep(0.,.19,amount));
    }
    return dye;
 }
`

