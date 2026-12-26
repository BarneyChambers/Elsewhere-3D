// One pair of projectors shared by the world and grass programs. The
// projection follows the actual lamp plane, including a bank or fork turn.
export const dippedRange=44,highRange=80
export const lampField=`
uniform vec4 beams,beamSide,sideLamp,rearLamps,turnFit,reverseFit;
uniform vec3 beamDirection,rearOrigin,rearPair;
uniform mat3 rearFrame,reverseFrame;
uniform float reverseReach;
float beamReach(){return beams.w>1.5?${highRange}.:${dippedRange}.;}
vec2 beamProfile(vec3 delta,float along){
  float side=dot(delta,beamSide.xyz);
  float lift=dot(delta,cross(beamSide.xyz,beamDirection));
  return vec2((abs(side)-beamSide.w)/(.33+along*.41),lift/(.18+along*.24));
}
#ifdef TERRAIN
float lampGlint(vec3 delta,vec3 bounce){
  float facing=-dot(delta,bounce)*inversesqrt(max(.001,dot(delta,delta)));
  float image=smoothstep(.952,.999,facing);
  return image*image+.17*smoothstep(.857,.988,facing);
}
#endif
// Coordinates relative to the nearest emitting lens. In particular, the
// reversing lamps on a coach can be half a metre below the red ones.
vec3 lensWash(vec3 delta,float reach,vec3 base,vec3 bounce,float gloss){
  float depth=-delta.x;
  if(depth<=.0||depth>=reach)return vec3(0.);
  vec2 spread=vec2(delta.z/(.32+depth*.453),(delta.y+.39*depth)/(.417+depth*.336));
  float extent=dot(spread,spread);
  if(extent>5.)return vec3(0.);
  float fade=smoothstep(.0,.277,depth)*(1.-smoothstep(.46,reach,depth))*(1.-smoothstep(2.,5.,extent));
  vec3 light=base*exp2(-1.792*extent);
  #ifdef TERRAIN
    if(gloss>.002)light+=gloss*lampGlint(delta,bounce);
  #endif
  return light*fade;
}
// The brightest reflected lens need not be the closest one. Evaluate
// each emitter on a wide pair; a single strip needs just one lobe.
vec3 pairWash(vec3 p,vec3 halfGap,float reach,vec3 base,vec3 bounce,float gloss){
  if(halfGap.z<.115)return lensWash(p,reach,base,bounce,gloss);
  vec3 a=lensWash(p-halfGap,reach,base,bounce,gloss);
  vec3 b=lensWash(p+halfGap,reach,base,bounce,gloss);
  return max(a,b)+.099*min(a,b);
}
vec3 markerWash(vec3 off,vec3 base,vec3 bounce,float gloss){
  vec3 p=rearFrame*off;
  vec3 ray=rearFrame*bounce;
  p.x=-p.x;ray.x=-ray.x;
  return vec3(1.,.923,.715)*(.437-.237*day)*lensWash(p,4.19,base,ray,gloss);
}
vec3 rearWash(vec3 point,vec3 base,vec3 bounce,float gloss){
  vec3 off=point-rearOrigin;
  vec3 wash=vec3(0.);
  if(dot(off,off)<21.){
    vec3 p=rearFrame*off;
    vec3 shine=rearFrame*bounce;
    if(rearLamps.z>0.){
      wash=vec3(1.,.049,.018)*rearLamps.z*pairWash(p,rearPair,3.51,base,shine,gloss);
    }
    if(rearLamps.x+rearLamps.y>0.){
      vec3 gap=p-turnFit.xyz;
      float span=turnFit.w;
      if(rearLamps.x*rearLamps.y<=.0){
        gap.z+=rearLamps.x>0.?span:-span;
        span=0.;
      }
      float amber=max(rearLamps.x,rearLamps.y);
      wash+=vec3(1.,.396,.031)*amber*.96*pairWash(gap,vec3(0.,0.,span),3.21,base,shine,gloss);
    }
  }
  if(rearLamps.w>0.){
    vec3 delta=point-reverseFit.xyz;
    if(dot(delta,delta)<83.){
      vec3 gap=reverseFrame*delta;
      wash+=vec3(.689,.8,.927)*rearLamps.w*pairWash(gap,vec3(0.,0.,reverseFit.w),reverseReach,base,reverseFrame*bounce,gloss);
    }
  }
  return wash*(.158+.96*(1.-day));
}
`

// Only the existing rain, snow and spray vertices evaluate this. Keep
// exposure, drop count, alpha, trajectories and sprite sizes unchanged.
export const airborneLight=lampField+`
uniform float steadyLights;
vec3 vehicleScatter(vec3 point){
  vec3 light=vec3(.0);
  if(beams.w>.5){
    vec3 delta=point-beams.xyz;
    float along=dot(delta,beamDirection);
    if(along>.0&&along<9.){
      vec2 span=beamProfile(delta,along);
      float focus=1.-smoothstep(.0,1.1,dot(span,span));
      light=vec3(1.,.923,.715)*focus*(.49+.16*beams.w)*(1.-smoothstep(3.,9.,along));
    }
  }
  if(sideLamp.w>.5){
    vec3 delta=point-sideLamp.xyz;
    if(dot(delta,delta)<25.)light+=markerWash(delta,vec3(.65),vec3(0.),.0);
  }
  if(any(greaterThan(rearLamps,vec4(.0)))){
    light+=rearWash(point,vec3(.68),vec3(0.),.0);
  }
  return min(light,vec3(.77))*(1.-smoothstep(.08,.92,day))*(1.-.59*steadyLights);
}
`
