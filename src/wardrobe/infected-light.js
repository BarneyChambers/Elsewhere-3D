// The two rows of the dermis atlas share their anatomical landmarks.
// Keep the cornea and teeth in the light model, even at night. All
// variation is attached to the actor's bind pose, independent of view.
export const infectedLight=`
#ifdef TAILORED_HORDE
float infectedGloss=.095;
#endif
#ifndef DISTANT_OUTFIT
vec3 infectedPortrait(vec3 col,vec2 pixel,float u,vec2 offset,bool female){
  float seed=clothPoint.w;
  float code=threadUV.x*24.;
  float hair=fract(code);
  bool blood=surfaceFinish.x< -13.5;
  float loss=clamp((-surfaceFinish.x-(blood?14.:12.))*1.25,0.,1.);
  // Separate the atlas at the dark line between the incisors. Give
  // each row of teeth its own rigid attachment rather than stretching
  // the enamel across a moving mouth.
  float x=u/(female?140.:147.);
  float corner=1.-smoothstep(.43,.99,abs(x));
  float d=pixel.y-(female?646.:642.)-3.*x*x;
  float gap=threadUV.y*122.*corner;
  float pull=clamp(d,0.,gap);
  pixel.y-=pull;
  vec2 atlas=vec2(pixel.x,887.+clamp(pixel.y,2.,885.))/1774.;
  vec3 texel=texture2D(dermis,atlas).rgb;
  float detail=1.-smoothstep(2.,11.,length(fwidth(pixel)));
  vec3 tone=clamp(col/vec3(.637,.537,.449),.39,1.59);
  vec3 skin=texel*mix(vec3(1.),tone,.89);
  float grey=dot(texel,vec3(.34,.54,.12));
  float age=fract(27.46*seed);
  float side=seed<.5?-1.:1.;
  float eye=0.;
  float wet=0.;
  // Fixed roots in the brow, an iris behind the eyelid, and an
  // irregular veil over the pupil. The two eyes cloud independently.
  if(abs(offset.y)<151.&&abs(offset.x)<159.){
    float arm=sign(u);
    float t=offset.x*arm/82.;
    float hi=(female?-21.:-14.)+27.*t*t-5.*t;
    float lo=(female?28.:25.)-15.*t*t-5.*t;
    eye=smoothstep(-3.,4.,min(offset.y-hi,lo-offset.y))*(1.-smoothstep(.78,1.07,abs(t)));
    float brow=1.-smoothstep(14.,42.,abs(offset.y+83.-9.*t*t));
    skin+=vec3(.18,.154,.112)*hair*brow*(1.-smoothstep(.16,.36,grey));
    vec2 iris=offset+vec2(arm*6.8+7.*(age-.5),3.5-5.*seed);
    float radius=length(iris);
    float cloud=clamp(.13+.69*loss+.29*side*arm+.29*(age-.5),.08,.94);
    float film=1.-smoothstep(25.,35.,radius);
    float pupil=1.-smoothstep(8.,14.,radius);
    float glint=1.-smoothstep(1.5,6.,length(iris+vec2(6.,9.)));
    float pigment=mod(floor(code),8.);
    vec3 irisDye=pigment<3.||pigment==5.?vec3(.48,.365,.258):vec3(.303,.441,.453);
    vec3 white=vec3(.694,.672,.577)+.59*(grey-.379);
    vec3 centre=mix(irisDye,vec3(.625,.702,.65),cloud)+.52*(grey-.331);
    centre*=1.-(.83-.59*cloud)*pupil;
    vec3 orb=mix(white,centre,film);
    orb*=1.-.32*(1.-smoothstep(0.,18.,offset.y-hi));
    skin=mix(skin,mix(texel,orb,.8)+.25*glint,eye);
  }
  if(abs(x)<1.08&&abs(d)<98.+gap){
    float cavity=smoothstep(-.7,2.6,min(d,gap-d))*smoothstep(.2,5.,gap);
    float tooth=(1.-smoothstep(29.,51.,abs(d-pull)))*corner;
    // Brighten the exposed arc and chip one edge at a seeded position.
    float chip=(1.-smoothstep(.08,.14,abs(x-side*(.18+.43*age))))*
      smoothstep(-24.,2.,d+5.*sin(67.*x))*(1.-step(.1,d))*loss;
    wet=tooth*(1.-cavity);
    float enamel=1.+.43*smoothstep(-2.,5.,d-gap);
    skin=mix(skin,texel*vec3(1.36,1.39,1.41)*enamel,tooth);
    float tongue=smoothstep(.34,.88,d/max(1.,gap))*(1.-smoothstep(.19,.87,abs(x)));
    vec3 inside=vec3(.082,.043,.038)+vec3(.114,.061,.061)*tongue;
    skin=mix(skin,inside+.066*texel,max(cavity,chip));
  }
  float lateral=smoothstep(278.,347.,abs(u));
  float edge=max(1.-smoothstep(12.,86.,pixel.y),lateral);
  vec3 temple=complexion(col,true);
  float coverage=(1.-edge)*surfaceFinish.y;
  vec2 p=vec2(u*side,pixel.y);
  // Broad bruises on the temple or cheek, with a smaller trail below.
  // The blood preference changes the pigment, never the anatomy.
  vec2 q=p-vec2(239.+37.*age,age<.26?102.:419.+146.*fract(18.7*seed));
  float grain=fleck(p*.126+seed*73.);
  float wash=fleck(p*.035-seed*41.);
  float stain=1.-smoothstep(.1,1.,length((q+vec2(.21*q.y,0.))/vec2(82.,126.)));
  float sore=stain*smoothstep(.39,.975,wash+.39*grain)*(.41+.82*loss);
  float streak=abs(p.x+.152*pixel.y-237.+19.*(wash-.5));
  float mark=(1.-smoothstep(1.,12.+9.*wash,streak))*smoothstep(602.,659.,pixel.y)*
    (1.-smoothstep(688.,806.+53.*age,pixel.y));
  float weathered=clamp(sore+.78*mark*grain,0.,1.);
  skin*=mix(vec3(1.),blood?vec3(.65,.206,.178):vec3(.59,.53,.55),weathered);
  if(code>8.){
    // Stubble or a patchier beard, following both sides of the lip.
    float chin=smoothstep(633.,729.,pixel.y+.96*abs(u));
    float lip=smoothstep(.81,1.22,length(vec2(x,(pixel.y-640.)/81.)));
    float moustache=(1.-smoothstep(4.,26.,abs(pixel.y-554.-39.*x*x)))*
      (1.-smoothstep(.81,1.04,abs(x)))*smoothstep(.02,.17,abs(x));
    float growth=max(lip*chin,moustache*.84)*smoothstep(323.,470.,pixel.y);
    float bristle=clamp(.57+.52*wash+detail*(.76*grain-.39),0.,1.);
    vec3 pigment=vec3(.071,.052,.041)+hair*vec3(.56,.47,.39);
    skin=mix(skin,pigment,growth*bristle*(code>16.?.76:.39));
  }
  #ifndef STATIC_PORTRAIT
    clothHeight=coverage*detail*((grey-.46)*.00075-weathered*.00039)*(1.-eye);
    #ifdef TAILORED_HORDE
      infectedGloss=.052+.043*grey+coverage*(.39*eye+.106*wet+.056*weathered);
    #endif
  #endif
  return mix(temple,skin,coverage);
}
#endif
`
