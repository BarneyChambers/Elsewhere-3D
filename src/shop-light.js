import {clamp} from './geo.js'
import {mains} from './room-power.js'

export function shopPower(g,day,cover){
  const dark=clamp((.91-day)/.67)
  return dark>0&&mains(g)?dark*dark*(3-2*dark)*(1-cover):0
}

// The sign and the wet road share the two real shades above the shop.
// Project the beam from the closer bulb, opening it out as it falls.
// The wall clips the rear half. An awning blocks the direct beam below
// its lip but still receives some bounce from the sign and paving.
export const fasciaBeam=`
float fasciaBeam(inout vec3 v,vec4 fixture){
 vec2 side=vec2(fixture.y,-fixture.x);
 float x=dot(v.xz,side);
 float front=-dot(v.xz,fixture.xy);
 float down=v.y;
 if(fixture.z==.0){
   // The post beside a front door carries one lantern. The cap keeps
   // light off the upstairs windows and the wall clips the rear half.
   float forward=smoothstep(-.339,-.249,front);
   float hood=smoothstep(-.32,.15,down);
   float height=max(.0,down);
   vec2 offset=vec2(x,front-.21*height)/(.847+.99*height);
   float pool=1./(1.+dot(offset,offset));
   return forward*hood*pool*pool/(1.+.136*height*height);
 }
 v.xz-=side*(sign(x)*fixture.z);
 float surface=smoothstep(-.655,-.569,front)*smoothstep(-.05,.12,down);
 float width=.706+max(0.,down)*.844;
 vec2 delta=vec2(abs(x)-fixture.z,front+.21)/width;
 float pool=1./(1.+1.18*dot(delta,delta));
 if(fixture.w>.0){
   float shadow=(fixture.w-.63)*down-front*1.14;
   surface*=1.-.83*smoothstep(1.02,1.31,down)*smoothstep(-.42,.33,shadow);
 }
 float board=(1.-smoothstep(.72,1.13,down))*(1.-smoothstep(-.23,.39,front));
 float fill=.325*board*(1.-smoothstep(fixture.z,1.41*fixture.z,abs(x)));
 return surface*(pool*pool/(1.+.17*down*down)+fill);
}
`

export const fasciaSpill=`
       if(paintLight[j].w>3.){
         vec3 source=v;
         float beam=fasciaBeam(v,lampBounds[j]);
         vec3 lamp=paintLight[j].xyz*pools[j].w;
         vec3 dir=v*inversesqrt(max(.001,dot(v,v)));
         float incidence=.52+.48*max(0.,dot(n,dir));
         col+=albedo*lamp*(1.71*incidence*beam*fall);
         #ifdef SURVIVOR_FACE
           col+=lamp*(1.71*beam*fall*localSheen(n,reflected,dir,ray,coat));
         #endif
         #ifdef TERRAIN
           if(beam>.001&&reflectivity>.01&&reflected.y>.0&&wet>.02){
             // Project both shades into the reflected ray, even at a
             // shallow angle where one may line up behind its neighbour.
             // A broken film streaks along the road more than across it.
             vec2 toward=normalize(reflected.xz+vec2(.0001));
             vec2 crossRay=vec2(toward.y,-toward.x);
             vec2 offset=lampBounds[j].z*vec2(lampBounds[j].y,-lampBounds[j].x);
             vec2 pair=vec2(-1.,1.);
             vec2 sideways=dot(source.xz,crossRay)+dot(offset,crossRay)*pair;
             vec2 along=dot(source.xz,toward)+dot(offset,toward)*pair;
             float film=noise2(worldXZ*20.);
             vec2 dx=(sideways+.31*(film-.5))/(.121+.055*max(along,0.));
             vec2 dy=.76*(along*reflected.y-source.y*length(reflected.xz));
             vec2 streak=max(vec2(0.),1.-.46*dy*dy)/(1.+dx*dx);
             float glint=dot(streak,streak)*smoothstep(.22,.73,film);
             if(lampBounds[j].z==.0)glint*=.5;
             float coating=wet*smoothstep(.01,.115,reflectivity)*smoothstep(.002,.039,beam);
             col+=lamp*(glint*coating*fall*1.31);
           }
         #endif
         continue;
       }
`

// A drop is smaller than a pixel across. Colour the falling streak at
// its vertices using the same six active lamps as the lit scene.
export const litRain=`
uniform vec4 pools[6],paintLight[6],lampBounds[6];
${fasciaBeam}
vec3 litRain(vec3 p){
 vec3 wash=vec3(0.);
 for(int j=0;j<6;j++){
   if(pools[j].w<=.0||paintLight[j].w<.0)continue;
   vec3 v=pools[j].xyz-p;
   float fall=max(.0,1.-dot(v,v)*.018);
   if(fall==.0||v.y<-.28)continue;
   float beam=paintLight[j].w>3.?1.37*fasciaBeam(v,lampBounds[j]):.54*fall;
   wash+=paintLight[j].xyz*(beam*fall*pools[j].w);
 }
 return wash;
}
`
