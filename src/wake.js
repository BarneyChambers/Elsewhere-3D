import {Vector4} from 'three'
import {clamp} from './geo.js'

// One moving helm and two nearby hulls can influence a single view. All
// coordinates stay double-precision until the current origin is subtracted.
// Sampling the actual transom history leaves a bent wake after a hard turn.
export const hullCount=3
export const wakeCount=19
const life=4.1,interval=life/(wakeCount-2)
const U=value=>({value})
const vectors=count=>Array.from({length:count},()=>new Vector4(0,0,0,0))

export function wakeUniforms(){
  return {hullAxis:U(vectors(hullCount)),hullSize:U(vectors(hullCount)),
    wash:U(vectors(wakeCount)),washCount:U(0),washBounds:U(new Vector4()),washPlan:U(new Vector4())}
}

export function wakePower(b){
  if(!b||b.grounded)return 0
  const speed=Math.abs(b.v)
  // Scale the transition to planing by waterline length. A harbour
  // manoeuvre leaves a thin thread even on a larger displacement hull.
  return clamp((speed-.09)/(.73*Math.sqrt(9.81*b.plan.length)))**.78
}

export class Wake{
  constructor(){
    this.hulls=new Array(hullCount)
    this.ranges=new Float64Array(hullCount)
    this.samples=Array.from({length:wakeCount},()=>({}))
    this.clear()
  }
  clear(){
    this.hulls.fill(null)
    this.head=0;this.count=0;this.id=null;this.t=null
  }
  nearby(g,origin,u){
    this.ranges.fill(Infinity)
    this.hulls.fill(null)
    const put=b=>{
      const dx=b.p[0]-g.p[0],dz=b.p[1]-g.p[1]
      let d=b===g.helm?-1:dx*dx+dz*dz
      if(d>64**2)return
      for(let i=0;i<hullCount;i++){
        if(d>=this.ranges[i])continue
        const old=this.hulls[i],range=this.ranges[i]
        this.hulls[i]=b;this.ranges[i]=d
        if(!old)break
        d=range;b=old
      }
    }
    if(g.helm)put(g.helm)
    if(g.boats)for(const b of g.boats.values())if(b!==g.helm)put(b)
    for(let i=0;i<hullCount;i++){
      const b=this.hulls[i],shape=u.hullSize.value[i]
      if(!b){shape.set(0,0,0,0);continue}
      u.hullAxis.value[i].set(b.p[0]-origin[0],b.p[1]-origin[1],b.u[0],b.u[1])
      shape.set(b.plan.length*.5,b.plan.beam*.5,wakePower(b)*Math.sign(b.v),b.waterY)
    }
  }
  append(x,z,time,power){
    this.head=(this.head+wakeCount-1)%wakeCount
    const p=this.samples[this.head]
    p.x=x;p.z=z;p.time=time;p.power=power
    this.count=Math.min(this.count+1,wakeCount-1)
  }
  step(b,time){
    const power=wakePower(b),sign=b.v<0?-1:1
    const half=b.plan.length*.43
    const x=b.p[0]-b.u[0]*half*sign,z=b.p[1]-b.u[1]*half*sign
    const dt=time-this.t
    if(this.id!==b.id||this.t==null||dt<0||dt>.74||sign!==this.sign||
       Math.hypot(x-this.x,z-this.z)>Math.abs(b.v)*dt*2+2.8){
      this.count=0
      this.id=b.id
      this.sign=sign
      this.next=time+interval
      this.append(x,z,time,power)
    }else if(dt>0){
      while(time>=this.next){
        const f=(this.next-this.t)/dt
        this.append(this.x+(x-this.x)*f,this.z+(z-this.z)*f,this.next,this.power+(power-this.power)*f)
        this.next+=interval
      }
    }
    this.x=x;this.z=z;this.t=time;this.power=power
    this.beam=b.plan.beam
    this.level=b.waterY
    this.engines=b.plan.engines||1
    this.length=b.plan.length
  }
  update(g,origin,u,quality){
    u.washCount.value=0
    if(!g.helm&&!g.boats?.size&&this.t==null){
      if(this.hulls[0])this.hulls.fill(null)
      u.hullSize.value[0].x=0
      return
    }
    this.nearby(g,origin,u)
    const b=g.helm
    if(b&&(wakePower(b)>.005||b.id===this.id&&Math.abs(b.v)>.09))this.step(b,g.time)
    if(this.t==null)return
    if(g.time-this.t>life||g.time<this.t){this.clear();return}
    const out=u.wash.value
    let minX=this.x-origin[0],maxX=minX,minZ=this.z-origin[1],maxZ=minZ
    out[0].set(minX,minZ,g.time-this.t,this.power)
    let n=1,travel=0
    const stride=quality===0?3:quality===1?2:1
    for(let i=0;i<this.count;i+=stride){
      const p=this.samples[(this.head+i)%wakeCount]
      const age=g.time-p.time
      if(age>life+.5)break
      const x=p.x-origin[0],z=p.z-origin[1]
      const distance=Math.hypot(x-out[n-1].x,z-out[n-1].y)
      if(distance<.04)continue
      travel+=distance
      out[n++].set(x,z,age,p.power)
      minX=Math.min(x,minX);maxX=Math.max(x,maxX)
      minZ=Math.min(z,minZ);maxZ=Math.max(z,maxZ)
      if(travel>74)break
    }
    if(n<2)return
    const margin=this.beam+Math.min(24,travel*.39)+2
    u.washBounds.value.set(minX-margin,minZ-margin,maxX+margin,maxZ+margin)
    u.washPlan.value.set(this.beam,this.length,this.engines,this.level)
    u.washCount.value=n
  }
}

// The global broad phase is a single rectangle. Only potentially wet
// fragments in it trace a short polyline, with fewer segments at low detail.
export const wakeShader=`
uniform vec4 hullAxis[${hullCount}],hullSize[${hullCount}];
uniform vec4 wash[${wakeCount}],washBounds,washPlan;
uniform int washCount;

float hullWater(vec3 p,vec2 uv,inout vec3 n,inout vec3 albedo){
  float foam=0.;
  for(int i=0;i<${hullCount};i++){
    vec4 size=hullSize[i];
    if(size.x==.0)break;
    vec4 b=hullAxis[i];
    vec2 dp=p.xz-b.xy;
    if(abs(p.y-size.w)>2.1||dot(dp,dp)>size.x*size.x*5.+6.)continue;
    float along=dot(dp,b.zw)/size.x;
    vec2 lateral=vec2(-b.w,b.z);
    float side=dot(dp,lateral);
    float width=size.y*(1.-.85*smoothstep(.29,1.04,along)-.18*smoothstep(.26,1.03,-along));
    float gap=length(vec2(max(.0,abs(side)-width),max(.0,abs(along)-.91)*size.x));
    float contact=1.-smoothstep(.0,.237+.47*size.y,gap);
    albedo*=1.-.54*contact;
    if(abs(size.z)<.018){
      foam=max(foam,contact*.039);
      continue;
    }
    float power=abs(size.z);
    float forward=along*sign(size.z);
    vec3 bubble=waterNoise(uv*6.5+time*.63);
    float shore=.16*(bubble.g-.5);
    float widening=(1.-smoothstep(-.96,.97,forward))*size.y*.44*power;
    float outside=abs(side)-width-widening+shore;
    float front=smoothstep(-1.39,-.8,forward)*(1.-smoothstep(.81,1.08,forward));
    float sheet=front*(1.-smoothstep(.0,.28+.44*power,abs(outside)));
    float film=(1.-smoothstep(.0,max(.04,.41*power+widening),gap))*front;
    float boil=power*max(sheet,film*.53)*(.32+.63*bubble.r+.12*bubble.b);
    n.xz+=lateral*sign(side)*(.24*power*sheet*sign(outside)+boil*(bubble.b-.5));
    foam=max(foam,boil);
  }
  return sat(foam);
}

float propWash(vec3 p,vec2 uv,inout vec3 n,inout vec3 albedo){
  if(washCount<2||p.x<washBounds.x||p.z<washBounds.y||p.x>washBounds.z||p.z>washBounds.w||
     abs(p.y-washPlan.w)>2.4)return .0;
  float nearest=1e7,travel=.0,arc=.0,power=.0,age=.0;
  vec2 offset=vec2(0.);
  vec4 a=wash[0];
  for(int i=1;i<${wakeCount};i++){
    if(i>=washCount)break;
    vec4 b=wash[i];
    vec2 segment=b.xy-a.xy;
    float length2=dot(segment,segment);
    float t=sat(dot(p.xz-a.xy,segment)/max(.0001,length2));
    vec2 delta=p.xz-(a.xy+t*segment);
    float d2=dot(delta,delta);
    float len=sqrt(length2);
    if(d2<nearest){
      nearest=d2;
      offset=delta;
      arc=travel+len*t;
      age=mix(a.z,b.z,t);
      power=mix(a.w,b.w,t);
    }
    travel+=len;
    a=b;
  }
  float spread=sqrt(nearest);
  float beam=washPlan.x;
  float centre=beam*.58+arc*(.312-.131*power);
  float width=.118+beam*.167+arc*.053;
  if(spread>centre+width*2.34)return .0;
  float fade=power*(1.-smoothstep(.31,${life},age))*(1.-smoothstep(42.,73.,arc));
  fade*=smoothstep(.0,min(1.4,.51*travel),travel-arc);
  fade*=1.-smoothstep(.93,2.34,(spread-centre)/width);
  // Cut the rounded cap at the head of the trail. The hull field
  // supplies the bow wave and meets this trail below the transom.
  vec2 lead=wash[0].xy-wash[1].xy;
  float atHead=dot(lead,p.xz-wash[0].xy)/max(.01,length(lead));
  if(arc<.001&&atHead>.0)return .0;
  fade*=smoothstep(.0,.132*beam,arc);
  if(fade<.008)return .0;
  vec3 swell=waterNoise(uv*.75+time*vec2(.176,-.31));
  vec3 bubbles=waterNoise(uv*4.+swell.rg*1.8-time*.37);
  vec3 lace=quality>0?waterNoise(uv*12.+bubbles.gb*1.71+time*.87):bubbles;
  float grains=smoothstep(.03,.39,abs(lace.b-lace.r));
  float broken=.17+.29*bubbles.g+.35*(1.-grains)+.16*lace.g;
  float fold=.57*(swell.r-.5)+.16*(bubbles.r-.5);
  float local=spread-centre+width*(fold*2.1+.27*sin(.81*arc-1.86*age+4.*swell.g));
  float crest=1.-smoothstep(.031,1.07,abs(local/width)+(bubbles.r-.5)*.56);
  float eddy=sin(arc*2.8+spread*3.3-time*3.8+4.1*swell.g);
  float line=smoothstep(.09,.82,crest)*broken*(.64+.36*eddy)*(.38+.82*swell.b);
  float secondary=(1.-smoothstep(.0,.46,abs(local/width-1.165)))*swell.b*.42;
  float outwash=(1.-smoothstep(.0,1.32,abs(local/width)))*smoothstep(.38,.84,bubbles.g)*.43;
  float shoulders=line+secondary*broken+outwash;
  float churn=1.-smoothstep(.0,.472*beam+.097*arc,spread);
  // One central propeller, or the actual pair/triple spacing from the
  // boat plan. The engines comb narrower lines through the central silt.
  float gap=washPlan.z>1.5?abs(spread-.241*beam):spread;
  if(washPlan.z>2.5)gap=min(gap,spread);
  gap+=.17*beam*(swell.g-.5)*smoothstep(.0,7.,arc)+.033*(bubbles.r-.5);
  float screws=1.-smoothstep(.015,.096+.078*beam+.034*arc,abs(gap));
  float exhaust=.53+.32*eddy+.31*swell.b;
  float jets=(.22*churn+.91*screws*exhaust)*(.36+.73*bubbles.b)*broken;
  float white=sat(max(shoulders,jets)*fade);
  float blue=fade*(.67*churn+.18*crest+.17*smoothstep(.0,.45,centre-spread));
  albedo=mix(albedo,vec3(.099,.387,.403)*(.67+.53*swell.b),sat(blue));
  vec2 flank=offset/max(.075,spread);
  n.xz+=(.188*crest*sign(local)+.124*secondary)*flank*fade+(lace.rg-.5)*white*.51;
  return white;
}
`
// Live hulls use the game's opaque surface library. Restrict bounced
// water light to the immediate vicinity of the three visible hulls.
export const causticLight=`
uniform vec4 hullAxis[${hullCount}],hullSize[${hullCount}];
void waterBounce(vec3 p,vec2 uv,vec3 n,inout vec3 c){
  for(int i=0;i<${hullCount};i++){
    vec4 size=hullSize[i];
    if(size.x==.0)break;
    vec4 axis=hullAxis[i];
    float y=p.y-size.w;
    if(y>1.31||y< -1.65)continue;
    vec2 q=p.xz-axis.xy;
    float axial=dot(q,axis.zw),side=dot(q,vec2(-axis.w,axis.z));
    if(abs(axial)>size.x+.36||abs(side)>size.y+.21)continue;
    float line=y+.075*(noise2(uv*1.5+.27*time)-.5);
    float wet=1.-smoothstep(.023,.244,line);
    c*=1.-wet*.271;
    if(quality>0){
      vec2 flow=uv*1.25+vec2(.18,.357)*time+y*vec2(.41,.74);
      float r=noise2(flow)*2.05;
      float a=noise2(uv*4.5+y*2.27+vec2(.74,.23)*time+r);
      float b=noise2(uv*3.75+y*1.72+vec2(-.47,.28)*time+.78*r);
      float caustic=1.-smoothstep(.01,.32,abs(a-b));
      float strength=(1.-smoothstep(.071,1.17,abs(y)))*directSun;
      strength*=1.-.69*max(.0,n.y);
      c+=vec3(.063,.167,.141)*strength*(.14+.86*caustic);
    }
    break;
  }
}
`
