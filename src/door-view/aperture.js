// Radius as a fraction of the shorter side. The camera computes a
// matching projection for landscape, portrait and adaptive resolution.
export const radius=.417
export const halfAngle=52*Math.PI/180
export function viewerFov(aspect){
  return Math.atan(Math.tan(halfAngle)/(2*radius*Math.min(1,aspect)))*360/Math.PI
}

// One live colour pass. The convex glass magnifies the centre and bends
// the edge towards a black seal. No scene sample outside the circular
// field is exposed, even if the player turns off the entire HUD.
export const doorGlass=`
vec3 viewerGlass(){
  float unit=max(pixel.x,pixel.y)/${radius};
  vec2 p=(st-.5)/pixel*unit;
  float r=length(p);
  vec3 black=vec3(.011,.015,.018);
  if(r>1.149)return black;
  float grain=hash(gl_FragCoord.xy)-.5;
  if(r>1.){
    vec3 metal=lensPower< -1.5?vec3(.59,.65,.68):vec3(.77,.526,.253);
    float crest=max(0.,dot(p,vec2(-.63,.776))/r);
    float lip=.67*smoothstep(1.021,1.037,r)*(1.-smoothstep(1.037,1.053,r));
    float edge=.42*smoothstep(1.061,1.073,r)*(1.-smoothstep(1.116,1.134,r));
    float light=.25+.46*crest+.46*pow(crest,19.);
    if(quality>0){
      float ribs=.055*cos(164.*atan(p.y,p.x));
      edge*=1.+grain*.22+cos(916.*r)*.14+ribs;
      lip+=.025*cos(671.*r);
    }
    float slot=length((abs(p)-vec2(1.091,0.))*vec2(1.,2.3));
    vec3 ring=black+metal*max(.0,lip+edge)*light;
    return mix(black,ring,smoothstep(.013,.016,slot));
  }
  vec2 uv=.5+(st-.5)*(.655+.345*r*r);
  vec3 c=textureLod(frame,uv,0.).rgb;
  if(quality>0){
    vec2 fringe=p*pixel*r*r*.69;
    c.r=textureLod(frame,uv+fringe,0.).r;
    c.b=textureLod(frame,uv-fringe,0.).b;
  }
  float shade=1.-smoothstep(.06,.47,luma(c));
  c=(c-.37)*1.045+.366+vec3(.022,.032,.046)*shade;
  c=clamp(c*boost,0.,1.);
  c*=vec3(.98,1.,.993)*(1.-.226*r*r);
  c+=vec3(.026,.094,.112)*smoothstep(.77,1.,r)*(.62+.37*p.y);
  return mix(c,black,smoothstep(.953,1.,r));
}
`
