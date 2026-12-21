import {Vector4} from 'three'

const limit=4,edgeLines=60
const bank=()=>({value:Array.from({length:limit},()=>new Vector4())})

// Rank the actual cloth edge, not the doorway. This also works when an
// off-centre door belongs to a shop across the adjoining sector seam.
export class Awnings{
  constructor(){
    this.uniforms={edgeCount:{value:0},eave:bank(),apron:bank()}
    this.nearest=Array(limit)
    this.distance=new Float64Array(limit)
  }
  begin(lines,quality){
    this.count=0
    // Keep at least three quarters of even a light drizzle in the air.
    this.limit=Math.min(1<<quality,Math.floor(lines/(edgeLines*4)))
  }
  offer(door,p){
    const {awning:a,out}=door
    const x=p[0]-a.p[0],z=p[1]-a.p[1]
    const dx=Math.max(0,Math.abs(x*out[1]-z*out[0])-a.span*.5)
    const d=dx*dx+(x*out[0]+z*out[1])**2
    if(d>=13**2)return
    let i=this.count
    while(i&&this.distance[i-1]>d)i--
    if(i>=this.limit)return
    if(this.count<this.limit)this.count++
    for(let j=this.count-1;j>i;j--){
      this.nearest[j]=this.nearest[j-1]
      this.distance[j]=this.distance[j-1]
    }
    this.nearest[i]=door
    this.distance[i]=d
  }
  write(origin){
    const {edgeCount,eave,apron}=this.uniforms
    edgeCount.value=this.count
    for(let i=0;i<this.count;i++){
      const {awning:a,out,u}=this.nearest[i]
      const right=out[1]*u[0]-out[0]*u[1]>0
      eave.value[i].set(a.p[0]-origin[0],a.y,a.p[1]-origin[1],a.span*.5)
      apron.value[i].set(out[0]*a.depth,out[1]*a.depth,right?a.left:a.right,right?a.right:a.left)
      this.nearest[i]=null
    }
  }
}

// Below the lip, ordinary rain stops against the overhang. Each nearby
// awning borrows 60 existing line segments from the dense local shower.
// A broken stream gathers along a seam, accelerates, then splashes at
// the sloping pavement. Phases are local to each seam, never to its slot.
export const runoff=`
uniform int edgeCount;
const int edgeLines=${edgeLines};
uniform vec4 eave[${limit}],apron[${limit}];
bool sheltered(vec3 p){
 for(int i=0;i<${limit};i++){
   if(i>=edgeCount)break;
   vec3 delta=p-eave[i].xyz;
   if(delta.y>.13||delta.y< -3.)continue;
   vec2 outDir=apron[i].xy;
   float depth=dot(delta.xz,outDir);
   if(depth<=0.&&depth>=-dot(outDir,outDir)&&
     abs(dot(delta.xz,vec2(outDir.y,-outDir.x)))<=eave[i].w*length(outDir))return true;
 }
 return false;
}
void runoff(int stream,float tail){
 int i=stream/edgeLines,slot=stream%edgeLines;
 vec4 edge=eave[i],base=apron[i];
 vec2 outDir=normalize(base.xy);
 vec2 axis=vec2(outDir.y,-outDir.x);
 float k=float(slot/5),part=float(slot%5);
 float seed=fract(k*.61803+edge.y*.391+edge.w*.663);
 float period=.841+.31*seed;
 float t=mod(time+seed*3.77,period);
 float across=(k+.061+.864*seed)/12.;
 vec3 p=edge.xyz;
 p.xz+=axis*((2.*across-1.)*edge.w)+outDir*.006;
 float ground=mix(base.z,base.w,across)+.038;
 float hit=sqrt(max(.01,(edge.y-.036-ground)/4.905));
 float start=t-.053*(part-1.);
 float end=hit;
 if(part==0.){
   // A bright bead collects at the lip before breaking free.
   start=0.;
   p.y-=tail*.036*smoothstep(.0,.83,t/period);
 }else if(part>=3.){
   // Split on contact. Both sprays leave from the impact point.
   start=t-hit;
   end=.112+.068*fract(seed+part*.57);
   float a=clamp(start-tail*.033,0.,end);
   p.y=ground+4.905*a*(end-a);
   p.xz+=windVelocity*(.035*hit*hit)+a*(axis*(part-3.5)*(1.61-seed)+outDir*.41);
 }else{
   float a=clamp(start-tail*(.052-.016*part),0.,hit);
   p.y-=.036+4.905*a*a;
   p.xz+=windVelocity*(.035*a*a)+axis*(start*.014*(part-1.));
 }
 float d=distance(p,cameraPosition);
 float fade=(1.-smoothstep(6.,12.,d))*smoothstep(.19,.72,d);
 float alpha=step(0.,start)*step(start,end)*fade*(.98-.42*tail)*max(0.,rain-snow)*exposed(p);
 vec3 tint=vec3(.73,.841,.917)*(.63+.37*day+.43*flash);
 if(day<.92&&alpha>.0)tint+=1.46*litRain(p);
 if(part==0.)tint*=1.32;
 color=vec4(tint,alpha);
 gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}
`
