import {irisTones} from './portrait-palette.js'

// Reuse the editor palette. The grey iris in the photograph contributes
// detail and reflections while the survivor code supplies the pigment.
const dyes=irisTones.map(rgb=>'vec3('+[16,8,0].map(k=>((rgb>>k&255)/255).toFixed(4)).join(',')+')')

// Follow the same landmarks as the fragment stage. Lift the brow ridge
// under an arch and compress the cheek on a squint or one-sided smile.
// Fade before the moving eyelids, the lip seam and the hairline.
export const portraitPose=`
#if defined(SURVIVOR_FACE) && defined(USE_SKINNING)
void portraitPose(inout vec3 p,inout vec3 n,float blink){
  bool female=surfaceFinish.z<.5;
  vec2 pixel=surfaceFinish.zw*vec2(1774.,887.)-(female?vec2(450.,254.):vec2(1342.,232.));
  float x=abs(pixel.x);
  if(pixel.y< -24.){
    float wing=(x-180.)/134.;
    float y=(pixel.y+87.)/64.;
    float arch=1.-smoothstep(.12,1.,length(vec2(wing,y)));
    float lift=.48*speechPose.w+.48*speechPose.z-.29*blink+.14*speechPose.y*sign(pixel.x);
    #ifdef SURVIVOR_REACTION
      lift+=reaction.x*(.42-wing)+.97*reaction.z*sign(pixel.x);
    #endif
    p.y+=.0016*arch*lift;
    p.z+=.00037*arch*abs(lift);
    n.y-=.071*arch*y*lift;
  }else if(pixel.y>40.&&pixel.y<258.){
    float y=(pixel.y-149.)/108.;
    float cheek=1.-smoothstep(.11,1.,length(vec2((x-217.)/112.,y)));
    float lift=.43*blink-.21*speechPose.w;
    #ifdef SURVIVOR_REACTION
      lift+=reaction.y+.43*reaction.z*sign(pixel.x);
    #endif
    p.yz+=vec2(.00195,.00134)*cheek*lift;
    n.y-=.14*cheek*y*lift;
  }
}
#endif
`

export const portraitLight=`
#ifdef SURVIVOR_FACE
float portraitGloss=.095;
float dermalWeight=1.;
float strandWeight=0.;
vec2 strandAcross=vec2(0.);
vec3 strandAxis=vec3(0.);

// The printed upper lid crosses the iris, particularly on the male
// sheet. Clip the colour and reflection against the stationary lashes
// even while the gaze travels underneath them.
float eyeOpening(vec2 offset,float side,bool female){
  float x=offset.x*side/78.;
  float upper=(female?-19.:-13.)+(female?35.:30.)*x*x-5.*x;
  float lower=(female?31.:29.)-8.*x*(x+1.);
  return smoothstep(-2.4,3.,min(offset.y-upper,lower-offset.y))*(1.-smoothstep(.82,1.12,abs(x)));
}
// Give the incisors individual rounded edges. Dim the gum line and the
// corners of the mouth, with a little reflected warmth below the teeth.
vec3 innerMouth(float x,float y,float upper,float lower,float opening){
  float recess=1.-smoothstep(.18,.93,abs(x));
  float tongue=smoothstep(3.,18.,y)*recess;
  vec3 cavity=vec3(.121,.036,.036)+vec3(.16,.072,.061)*tongue;
  float joint=2.*abs(fract(x*3.3)-.5);
  float edge=min((lower-upper)*.45,13.5-4.8*abs(x)-2.3*joint*joint*joint);
  float depth=y-upper;
  float teeth=(1.-smoothstep(edge-1.8,edge+1.8,depth))*smoothstep(.21,.76,opening);
  float light=(.57+.43*smoothstep(0.,6.,depth))*(.54+.46*recess);
  light*=1.-.28*smoothstep(.75,1.,joint);
  return mix(cavity,vec3(.71,.625,.55)*light,teeth);
}
// Work in the moving eye frame. Separate the broad reflected window
// in the source photograph from the coloured fibres behind it. Preserve
// a second, much smaller catchlight through filtering and a half blink.
vec3 eyeDetail(vec3 texel,float value,vec2 centre,float palette,bool female,
               float footprint,float eye,out float glint){
  const vec3 dyes[8]=vec3[8](${dyes.join(',')});
  vec2 p=centre-vec2(0.,1.8);
  float r=length(p);
  float width=clamp(.23*footprint,1.55,6.);
  float iris=1.-smoothstep(31.-width,31.+width,r);
  float pupil=11.25;
  vec2 key=vec2(-7.6,female?-7.9:-5.1);
  #ifdef TAILORED
    pupil+=2.7-3.5*day;
    vec3 direction=mat3(viewMatrix)*sun;
    key+=vec2(3.7,-2.4)*direction.xy*day;
  #endif
  float grain=(fleck(17.*p/max(r,4.))-.5)*(1.-smoothstep(3.,10.,footprint));
  vec3 pigment=dyes[clamp(int(palette),0,7)];
  vec3 colour=mix(vec3(value),pigment,.70)*min(1.34,.53+value*1.66+.23*grain);
  colour+=vec3(.078,.038,.006)*(1.-smoothstep(14.,22.,r+4.*grain));
  colour*=1.-.52*smoothstep(22.,30.,r);
  colour=mix(vec3(.026,.021,.024),colour,smoothstep(pupil-width,pupil+width,r));
  float spread=sqrt(1.+footprint*footprint*.0062);
  float spot=1.-smoothstep(2.3,6.5,length(centre-key)/spread);
  float window=smoothstep(.008,.073,texel.b-texel.r)*(1.-smoothstep(9.,17.,r));
  float rim=(1.-smoothstep(0.,4.,abs(r-25.)))*smoothstep(8.,24.,p.y);
  float bounce=1.-smoothstep(.9,4.3,length(centre+key*1.53)/spread);
  glint=eye*((1.25*spot+.19*bounce)/(spread*spread)+.43*window+.084*rim);
  // Model the small dome above the iris in the normal field already
  // used by the scene and the offline fitting room. No extra sampler.
  clothHeight+=eye*.00029*(1.-smoothstep(3.,37.,r));
  portraitGloss+=eye*(.14+.28*iris);
  return mix(texel*vec3(.977,.951,.939),colour,iris);
}
vec3 complexionDetail(vec3 base,vec3 texel,vec2 offset,bool female,float palette,
                     float age,vec2 centre,float eye,out float glint){
  float value=dot(texel,vec3(.27,.64,.09));
  dermalWeight=1.-eye;
  clothHeight=dermalWeight*surfaceFinish.y*(value-.5)*.00026;
  float footprint=length(fwidth(centre));
  glint=0.;
  if(eye>0.){
    vec3 colour=eyeDetail(texel,value,centre,palette,female,footprint,eye,glint);
    float lidShade=.78+.30*smoothstep(-15.,16.,offset.y);
    base=mix(base,colour*lidShade,eye);
  }
  float arch=length(vec2(offset.x/178.,(offset.y+(female?88.:62.))/(female?57.:47.)));
  float brow=(1.-smoothstep(.72,1.03,arch))*(1.-smoothstep(.16,.37,value));
  vec3 hair=vec3(threadUV,threadUV.y*.81);
  base=mix(base,base*.58+hair*(.13+value*1.63),brow*(.56+.16*age));
  if(!female&&offset.y>153.&&clothPoint.w<0.){
    // Short growth above the cut line, in the same bind frame as the
    // head. Thin the individual whiskers before they become subpixel.
    vec2 p=1000.*vec2(abs(clothPoint.x)-.62*clothPoint.z,clothPoint.y);
    float bed=fleck(p*vec2(.36,.28));
    float ends=fleck(p*vec2(2.8,1.1)+bed)-.5;
    float shade=.34+.32*bed+ends*(1.-smoothstep(1.2,6.,footprint));
    float amount=-clothPoint.w*clamp(shade,0.,1.)*smoothstep(153.,204.,offset.y);
    base=mix(base,.32*base+.66*hair,amount);
    clothHeight+=amount*.000065;
  }
  return base;
}

// Add the larger combed sections which are still visible at the playing
// distance. Periodic angular frequencies keep the back of the head free
// of a seam. Screen derivatives of sin/cos stay finite across that seam.
float combWidth(vec2 circle,float radius){
  vec2 turn=vec2(circle.y,-circle.x)*radius/max(dot(circle,circle),.012);
  strandAcross=vec2(dot(turn,dFdx(circle)),dot(turn,dFdy(circle)));
  return length(strandAcross);
}
// Beard hair forms short irregular groups. Give them less of the
// uninterrupted highlight that follows a long lock over the crown.
vec3 beardFinish(vec3 colour,float u,float t,float footprint,float root,float tuft,float fibre){
  float bunch=fleck(surfaceFinish.zw*18.+vec2(t*.67,-t*1.13))-.5;
  float bristle=fleck(vec2(.86*u+6.1*t+2.*bunch,t*16.))-.5;
  bristle*=1.-smoothstep(.71,2.6,footprint);
  float relief=.31*bunch+.34*bristle+.23*tuft+.36*fibre;
  clothHeight=root*(.00032*bunch+.000072*bristle+.000073*tuft+.000032*fibre);
  strandWeight=root*clamp(.36+.41*bunch+.21*bristle,.12,.76);
  portraitGloss=.052+.036*strandWeight;
  return colour*vec3(1.08,1.02,.96)*(1.02+relief)+.047*(.33+.84*bristle+.48*tuft+.66*fibre);
}
vec3 combFinish(vec3 colour,float angle,float radius,float t,float footprint,float root,float tuft,float fibre){
  vec2 circle=surfaceFinish.zw;
  float pole=smoothstep(.04,.82,dot(circle,circle));
  float bend=fleck(circle*max(1.9,radius*.061)+t*vec2(1.48,-.91))-.5;
  float group=fleck(circle*max(3.7,radius*.133)+vec2(t*1.7,-t*.88)+bend)-.5;
  float locks=(1.64*group+.82*bend)*(1.-smoothstep(6.,19.,footprint));
  float split=sin(angle*max(5.,floor(.53*radius+.5))+4.5*bend-3.7*t);
  locks+=.31*split*(1.-smoothstep(2.,7.,footprint));
  float relief=pole*(.23*locks+.31*tuft+.47*fibre);
  clothHeight=root*pole*(.00049*locks+.00011*tuft+.000039*fibre);
  strandWeight=root*pole*clamp(.71+.36*locks+.18*tuft,.21,1.15);
  portraitGloss=.065+.063*strandWeight;
  return colour*(1.02+relief)+.052*(.41+pole*(.32*locks+.79*tuft+.75*fibre));
}
// The line of constant longitude is the tangent to the lock. Rotate
// the across-strand gradient a quarter turn in the actual posed surface.
void strandFrame(vec3 plane,vec3 dx,vec3 dy){
  vec3 along=dy*strandAcross.x-dx*strandAcross.y;
  // Use the smoothed crown for the slope. The triangle plane changes
  // abruptly between courses and would leave a line across each lock.
  along-=plane*dot(plane,along);
  float square=dot(along,along);
  strandAxis=along*inversesqrt(max(square,1.e-15));
  if(square<1.e-15)strandWeight=0.;
}
float strandBand(vec3 halfVector,float power){
  float tilt=dot(strandAxis,halfVector);
  return pow(max(0.,1.-tilt*tilt/max(dot(halfVector,halfVector),.0001)),power);
}
vec3 strandLight(vec3 plane,vec3 ray,vec3 sun,vec3 fill,vec3 direct){
  float sky=smoothstep(-.48,.69,plane.y);
  float wrap=strandBand(vec3(0.,.76,0.)-ray,4.);
  float key=strandBand(sun-ray,13.);
  return strandWeight*(fill*sky*(.046+.081*wrap)+direct*key*.116);
}
#ifdef TAILORED
uniform vec3 surfaceWater;
float edgeCoverage=1.;
// The last high-water mark follows the cloth as the player walks out.
// Rain beads first on the crown, shoulders and upper sides of folds.
float surfaceFilm(vec3 n){
  float mark=surfaceWater.x;
  float splash=smoothstep(.0,.104,mark)*(1.-smoothstep(mark-.074,mark+.109,clothPoint.y));
  float drops=surfaceWater.y*sat(.39+.72*n.y);
  return max(splash,drops)*dermalWeight;
}

// Beam, spot and point sources share the same material lobe. The
// reflected patch tightens on metal, wet fabric and the exposed eye.
// Backlight only scatters around the turned edge of a cheek or lock.
float localSheen(vec3 n,vec3 reflected,vec3 dir,vec3 ray,vec3 coat){
  float image=sat((dot(reflected,dir)-.61)*2.564);
  float soft=image*image;
  float hard=soft*soft;
  float facing=dot(n,dir);
  float amount=mix(soft,hard*hard,coat.x)*sat(.37+2.2*facing);
  float through=sat(dot(ray,dir))*coat.y*sat(.76+facing);
  return amount*(.014+.23*coat.x)+through*(.096+.139*strandWeight+.081*coat.z);
}
// Let the real moon pick out upward seams and the combed crown.
// The room field replaces that key with light from the open panes.
vec3 nightFinish(vec3 colour,vec3 n,vec3 ray,vec3 reflected,vec3 coat,float film,float outside,vec3 bay){
  float night=1.-smoothstep(.0,.79,day);
  float sky=sat(.21+.85*reflected.y);
  float skyward=sat(.52+.64*n.y);
  float turn=coat.y*(.36+.64*skyward);
  float facing=dot(n,moon);
  float image=sat(dot(reflected,moon));
  float lobe=.097+.16*coat.x+.137*turn+(.117+.053*coat.x)*image*image;
  float through=sat(dot(ray,moon))*sat(.67+facing)*turn;
  float gleam=sat(facing)*lobe*(1.-.41*coat.z)+through*(.49+.13*coat.x+.16*strandWeight);
  float edge=(.064+.126*coat.x)*turn;
  vec3 soft=colour*(.028+.184*coat.z)+(.016+.076*coat.x)*sky*sky;
  vec3 dome=night*(soft+edge+moonlight*gleam)+film*sky*sky*(.104+.211*night);
  vec3 pane=night*(colour*.29+.37*turn+.153*skyward)+film*.113*sky;
  return skyFill*(surfaceWater.z*outside)*dome+bay*pane;
}
#endif
#endif
`
