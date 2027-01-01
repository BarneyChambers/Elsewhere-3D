import {lancetGlass} from './shire-church-glass.js'
import {doorGlass} from './door-view/aperture.js'
import {shireMaterials} from './shire-materials.js'
import {clothVertex,clothFragment} from './wardrobe/weave.js'
import {stairFinishes} from './stair-finishes.js'
import {shadeFinish,roomDepthFinish} from './window-dressing.js'
import {stairOcclusion} from './stair-shade.js'
import {daylightFinish} from './daylight/finish.js'
import {motorVertex,motorFragment} from './coach/shader.js'
import {lampField} from './lamp-field.js'
import {needlework} from './upholstery.js'
import {canyonStone,T} from './mesh.js'
import {signWidth} from './label-atlas.js'
import {signalGlass} from './signals.js'
import {fasciaBeam,fasciaSpill} from './shop-light.js'
import {porchGround} from './awning.js'
import {groundJoint,villageTarBlue} from './road-profile.js'
import {grimeFinish} from './road-dirt.js'
import {styleVertex} from './body-style.js'
import {windshieldFunctions,chassisVertex,chassisDeform,enamelFinish,tradePaint} from './vehicle-finish.js'
import {dashFragment} from './fascia.js'
import {towerSky,towerVertex,towerDistance} from './tower-glass.js'
import {windowVertex,windowDistance} from './horizon-windows.js'
import {cityFinish,officeReflection,reliefCuts,shopReflections,localPavers,clockFace} from './city-finish.js'
import {wakeShader,causticLight} from './wake.js'
import {belowSurface,underwaterColour,underwaterLight} from './underwater.js'
import {waveVertex,moveWater,waterFragment,distantWater} from './water-surface.js'
import {frostField} from './frost.js'
import {fieldProfile} from './furrows.js'
import {atmosphere,dome} from './sky.js'
import {uniformCloth} from './infected-designs.js'
// Everything up to the display pass is in a shared, art-directed colour space.
// Unlit albedos, film response, twilight and fog are tuned together.
const bedPalette=`
vec3 bedPigment(int k){
 const vec3 host[8]=vec3[8](vec3(.722,.667,.58),vec3(.835,.478,.275),vec3(.40,.349,.341),
   vec3(.60,.52,.485),vec3(.457,.422,.413),vec3(.644,.561,.474),vec3(.62,.497,.386),vec3(.818,.649,.451));
 return host[clamp(k,0,7)];
}
`
const globals=`
${bedPalette}
uniform highp sampler2DArray book;
uniform sampler2D cloud;
uniform float time, dialTime, steadyLights, day, rain, snow, wet, fog, lightOn, burial, drawLimit, powder, flight, inPack;
uniform vec2 waterStage;
uniform vec3 sun, tintSun, horizon, zenith, lampOrigin, lampAxis, groundFill, skyFill;
uniform vec2 shift;
uniform int loadedSectors;
uniform float detailFade;
uniform vec4 pools[6],paintLight[6],lampBounds[6];
uniform vec4 soles[12];
uniform vec4 wakes[9];
uniform vec4 blastLight;
uniform mat4 lightMatrix;
uniform highp sampler2DShadow shadowDepth;
uniform mat4 roomMatrix;
uniform highp sampler2DShadow roomDepth;
uniform vec4 roomLamp,roomExtent,roomSpan;
uniform vec2 shadowStep;
uniform int quality;
uniform vec4 walkOrigin,walkAxis,walkBranch;
// Open-sided decks use one local basis, even across a sector rebase.
float walkDry(vec3 p){
 vec2 delta=p.xz-walkOrigin.xz;
 vec2 local=vec2(dot(delta,walkAxis.xy),dot(delta,vec2(-walkAxis.y,walkAxis.x)));
 vec2 margin=walkAxis.zw-abs(local);
 float dry=smoothstep(-.035,.143,min(margin.x,margin.y));
 // A cloister leaves its centre open. A cross bore adds a second arm.
 if(walkOrigin.w>1.5){
   vec2 overlap=min(p.xz-walkBranch.xy,walkBranch.zw-p.xz);
   float second=smoothstep(-.035,.143,min(overlap.x,overlap.y));
   dry=walkOrigin.w>2.5?max(dry,second):dry*(1.-second);
 }
 return dry;
}
float sat(float v){return clamp(v,0.,1.);}
float detailWeight(float range){
 return 1.-smoothstep(drawLimit*.68,drawLimit*.98,range);
}
float detailRange(vec3 rel){
 // A steep look down from flight should hand the whole distant slope
 // to the horizon mesh. The compressed vertical range belongs to ground
 // cameras, where we want the detailed roofs of nearby tall buildings.
 return flight>.5?length(rel):length(vec3(rel.x,rel.y*.36,rel.z));
}
bool nearCoverage(vec3 rel){
 float coverage=detailWeight(detailRange(rel));
 // The threshold is in [0,1). Only the transition band needs a hash.
 if(coverage==1.)return true;
 if(coverage==0.)return false;
 float threshold=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
 return coverage>threshold;
}
// Both flight passes use the same screen-door pattern. Keep one coverage
// bit per 128 m sector, so the distance mesh also covers worker latency.
bool fullDetail(vec3 p){
 ivec2 c=ivec2(floor(p.xz/128.+.5))+ivec2(2);
 if(any(lessThan(c,ivec2(0)))||any(greaterThan(c,ivec2(4))))return false;
 if((loadedSectors&(1<<(c.x+c.y*5)))==0)return false;
 return nearCoverage(p-cameraPosition);
}
// During a flight the distant handoff is well outside the 48 m AO pass.
// Store the layer and its contribution in the opaque colour buffer's
// unused intermediate alpha values. Preserve the land and water flags
// everywhere else, including before the aerial chart is ready.
float flightLayer(vec3 offset,bool fine,float alpha){
 if(detailFade<=0.)return alpha;
 float w=detailWeight(detailRange(offset));
 if(w<=0.||w>=1.)return alpha;
 return (fine?.55:.05)+.40*w;
}
float hash2(vec2 p){
 vec3 a=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
 a+=dot(a,a.yzx+33.33);
 return fract((a.x+a.y)*a.z);
}
float noise2(vec2 p){
 vec2 f=fract(p);
 return textureLod(cloud,(floor(p)+f*f*(3.-2.*f)+.5)/256.,0.).r;
}
float fbm(vec2 p){
 float n=noise2(p)*.5;
 p=mat2(1.72,1.28,-1.28,1.72)*p;
 n+=noise2(p)*.25;
 p=mat2(1.72,1.28,-1.28,1.72)*p;
 n+=noise2(p)*.125;
 n+=noise2(p*2.17)*.0625;
 return n;
}
${frostField}
${atmosphere}
${towerSky}
${distantWater}
vec3 escarpment(vec3 p,vec3 n){
 // Project across the wall of a cliff instead of stretching its topsoil.
 vec2 wall=vec2(p.x+p.z*.798,p.y+.102*p.z-.063*p.x);
 vec2 ledge=wall*vec2(.03125,.0625);
 float rocks=noise2(ledge)*.48+noise2(wall*.192)*.27+noise2(p.xz*.777)*.16;
 float crack=smoothstep(.41,.52,noise2(ledge*vec2(3.,12.)+rocks*.96));
 float splinter=texture(book,vec3(wall*.085,2.)).g;
 vec3 stone=mix(vec3(.207,.189,.198),vec3(.67,.563,.482),sat(rocks*.72+crack*.158+splinter*.37));
 stone*=.774+.215*noise2(wall*vec2(.053,.998))+.21*noise2(p.yz*.246);
 return stone*(.73+.31*abs(n.y)+.15*rocks);
}
// Coordinates repeat over the renderer's 1024 m origin shift. The same
// bedding crosses detailed walls, the underlying grid and the horizon.
vec3 strata(vec3 p,vec3 n,vec3 rock,float gorge,float range){
 vec2 phase=p.xz*.00613592315;
 float warp=.7*sin(dot(phase,vec2(7.,-3.)))+.12*sin(dot(phase,vec2(26.,17.)));
 float h=(p.y+warp)/mix(1.,4.,gorge);
 float bed=h*.2+.04*sin(h*1.61);
 float cap=smoothstep(.57,.81,noise2(vec2(bed*1.71,7.)));
 float clay=smoothstep(.42,.76,noise2(vec2(bed*1.18,22.)));
 float course=fract(.7142857*h+.03*sin(bed*8.1));
 float seam=1.-smoothstep(.015,.084,abs(course-.18));
 float fade=1.-smoothstep(112.,640.,range/mix(1.,4.,gorge));
 vec3 c=mix(rock,rock*vec3(.81,.69,.61),clay*.85);
 c=mix(c,vec3(.86,.736,.561),cap*.63);
 c*=.87+.26*noise2(vec2(bed*3.,89.))+fade*(.12*course-.21*seam);
 if(range<660.){
   // Mineral seepage darkens vertical joints. Project the grain across
   // each face, including the very steep reaches of a slot canyon.
   vec2 wall=vec2(p.x*.5+p.z*.25,p.y);
   float wetSeam=noise2(wall*vec2(2.,.061));
   float grain=texture(book,vec3(p.zy*vec2(.25,.47),2.)).g;
   float grit=texture(book,vec3(p.xy*vec2(.25,.47),2.)).g;
   float detail=mix(grain,grit,abs(n.z));
   float ribs=noise2(vec2(wall.x,h*6.31+detail));
   float varnish=smoothstep(.58,.85,wetSeam)*(.35+.65*noise2(wall*vec2(.5,.17)));
   c*=1.+(1.-smoothstep(48.,650.,range))*(.29*(ribs-.5)+.62*(detail-.34)-.37*varnish);
 }
 return c;
}
// Folded seams, leaching and pitting share the same world coordinates
// above the entrance, under the cap and down the exposed wall.
vec3 passageStone(vec3 p,inout vec3 n,vec3 host,float d,bool crystal){
 vec2 wall=vec2(p.x*.5+p.z*.75,p.y);
 float flatness=smoothstep(.45,.92,abs(n.y));
 // Blending projected coordinates would race through the texture where
 // the normal turns. Project onto a continuous oblique plane instead.
 vec2 uv=p.xz+vec2(.625,-.375)*p.y;
 float patchRock=noise2(uv*vec2(.25,.125))*.58+noise2(uv*.5)*.27+noise2(uv*2.)*.15;
 float t=noise2(uv*vec2(2.,.125)+patchRock*2.);
 float joint=smoothstep(.38,.48,t)*(1.-smoothstep(.49,.55,t));
 float fissure=(1.-.81*flatness)*(1.-smoothstep(.008,.078,abs(fract(.72*p.y+patchRock*.615)-.34)));
 float rough=texture(book,vec3(uv*.5,2.)).g;
 float pit=noise2(uv*8.+t)*.56+noise2(uv*16.)*.44;
 vec3 base=strata(p,n,host,.18,d);
 vec3 dust=mix(host*vec3(.51,.487,.453),host*1.12,smoothstep(.14,.85,patchRock));
 base=mix(base,dust,flatness*.8);
 if(crystal){
   float growth=smoothstep(.43,.66,noise2(wall*vec2(9.,.31)+pit*.27));
   base=mix(host*vec3(.63,.49,.396),vec3(.99,.923,.782),growth);
 }else if(host.r<.45){
   base=mix(host*vec3(.59,.66,.792),vec3(.411,.319,.293),patchRock);
   base*=.68+.46*smoothstep(.175,.45,pit);
 }else{
   base*=.8+.385*patchRock+.18*rough;
   base=mix(base,host*vec3(.42,.43,.46),joint*.33);
 }
 float emergence=1.-smoothstep(44.,175.,d);
 float micro=rough*.68+pit*.32;
 float height=(micro*.012-.014*fissure-.009*joint+.165*patchRock)*emergence;
 vec3 dx=dFdx(p),dy=dFdy(p);
 vec3 u=cross(dy,n),v=cross(n,dx);
 float det=dot(dx,u);
 vec3 grad=sign(det)*(dFdx(height)*u+dFdy(height)*v);
 n=normalize(n-grad/max(abs(det),.000001));
 return base*mix(1.,.59+micro*.91+.23*t-fissure*(crystal?.05:.18),emergence);
}
// Bed boundaries are sampled *relative to* the displaced horizon.
// Interpolate sine and cosine to avoid a ghost contact at phase wrap.
// Close fractures use world-space projection so the pattern does not
// restart at a sector edge. Unresolved contacts fade into the host.
vec3 foldedSurface(vec3 p,inout vec3 n,vec3 rock,float loose,float range,vec2 phase){
 vec2 xy=p.xy*.125,zy=p.zy*.125,plan=p.xz*.125;
 vec3 axis=pow(abs(n),vec3(3.));
 axis/=max(.001,axis.x+axis.y+axis.z);
 float chips=dot(axis,vec3(texture(book,vec3(zy,2.)).g,texture(book,vec3(plan,4.)).g,texture(book,vec3(xy,2.)).g));
 vec2 uv=p.xz+vec2(.375,-.625)*p.y;
 float wear=.54*noise2(uv*.0625)+.32*noise2(uv*.25)+.14*noise2(uv);
 float speck=noise2(uv*2.);
 float joint=noise2(vec2(p.x*.0625+p.z*.125,p.y*.015625)+wear*.27);
 float split=1.-smoothstep(.009,.066,abs(joint-.506));
 float strength=smoothstep(.26,.94,length(phase));
 float cycle=atan(phase.y,phase.x+.00001)/6.2831853+.067*(wear-.5)+.018*(speck-.5);
 float edge=abs(fract(cycle+.5)-.5);
 float seam=(1.-smoothstep(.01,.087,edge))*strength;
 float grain=.08*cos(cycle*18.849555)+.04*cos(cycle*43.982297);
 float slab=1.-smoothstep(.35,.85,abs(n.y));
 float tilted=(1.-loose)*(.12+.88*slab);
 float pigment=.775+.35*wear+.39*(chips-.33)+.066*speck;
 float mark=tilted*(strength*grain-.24*seam-.21*split);
 vec3 colour=mix(rock,vec3(.487,.423,.372),.12+.137*wear);
 colour=mix(colour,rock*vec3(1.09,.913,.816),.39*smoothstep(.45,.73,wear));
 colour*=pigment+mark;
 if(range<336.){
   float height=.035*chips+.018*speck+.276*wear-tilted*(.039*split+.084*seam);
   vec3 dx=dFdx(p),dy=dFdy(p);
   vec3 u=cross(dy,n),v=cross(n,dx);
   float det=dot(dx,u);
   vec3 grad=sign(det)*(dFdx(height)*u+dFdy(height)*v);
   n=normalize(n-grad/max(abs(det),.000001)*(1.-smoothstep(32.,336.,range)));
 }
 return colour;
}
vec3 outcrop(vec3 p,inout vec3 n,vec3 rock,float loose,float range){
 // Exposed substrate follows the same seams through the height grid,
 // arch and soffit. Only loose deposits break the continuity of beds.
 if(loose<.001)return passageStone(p,n,rock,range,false);
 vec2 uv=p.xz+vec2(.75,-.625)*p.y;
 float region=noise2(uv*.0625)+.5*noise2(uv*.25);
 float grain=texture(book,vec3(uv*.25,4.)).g;
 float shadow=1.-smoothstep(.025,.084,abs(fract(p.y*.245+.09*region)-.1));
 vec3 colour=strata(p,n,rock,.47,range);
 vec3 shards=mix(rock*.62,rock*1.14,smoothstep(.19,.61,grain));
 shards*=.79+.21*region+.09*noise2(uv*3.);
 float flatness=smoothstep(.56,.955,abs(n.y));
 float talus=sat(loose*.94+flatness*.93);
 vec3 surface=mix(colour*(1.-.16*shadow),shards,talus);
 if(range<125.){
   float rise=.025*grain+.011*noise2(uv*3.)+.14*region-.014*shadow*(1.-flatness);
   vec3 dx=dFdx(p),dy=dFdy(p);
   vec3 u=cross(dy,n),v=cross(n,dx);
   float det=dot(dx,u);
   vec3 grad=sign(det)*(dFdx(rise)*u+dFdy(rise)*v);
   n=normalize(n-grad/max(abs(det),.000001)*(1.-smoothstep(43.,125.,range)));
 }
 return surface;
}
// The wind scours the active slopes. Snow settles into the flatter,
// thinner apron, breaking up its edge with the same stationary drift
// field on both sides of the flight handoff.
float windScour(vec2 p,vec3 face,float amount){
 // A full deposit stays exposed right across the crest, even where
 // opposing slope normals cancel.
 float exposure=max(smoothstep(.028,.173,length(face.xz)),smoothstep(.73,1.,amount));
 float supply=amount+.26*(noise2(p*.0625)-.5)+.14*(noise2(p*.25)-.5);
 return smoothstep(.39,.96,supply)*(.085+.83*exposure);
}
// Near and distant sand share wind, grain colours, slip-face contrast and
// wave phase. Integer frequencies wrap exactly on the floating origin.
vec3 driftSurface(vec3 p,inout vec3 n,vec2 wind,float amount,float material,float d){
 vec2 uv=p.xz;
 float drift=dot(n.xz,wind);
 float gritWind=noise2(uv*2.);
 float dust=noise2(uv*.03125+vec2(.22,.04)*gritWind);
 float mottling=.25*noise2(uv*.0625)+.75*dust;
 vec3 lag=mix(vec3(.463,.383,.289),vec3(.667,.588,.437),mottling);
 vec3 result=lag;
 if(material<.5){
   vec2 freq=round(wind*3064.)*(6.2831853/1024.);
   float phase=dot(uv,freq)+5.1*noise2(uv*.25)+1.64*noise2(uv);
   float ridges=.71*sin(phase)+.29*sin(2.*phase+.6);
   float closeRipples=(1.-smoothstep(.55,3.6,length(fwidth(uv))*18.))*(1.-smoothstep(9.,46.,d));
   float lee=smoothstep(.015,.41,drift);
   vec3 ochre=mix(vec3(.854,.571,.308),vec3(.947,.74,.419),mottling);
   vec3 slip=mix(ochre,vec3(.585,.30,.145),lee*.69);
   n=normalize(n+vec3(wind.x,0.,wind.y)*(.13*cos(phase)*closeRipples));
   result=mix(lag,slip,amount)*(.883+.152*gritWind+.08*noise2(uv*.25)+.086*ridges*closeRipples);
 }else if(material<1.5){
   result=mix(lag,vec3(.52,.47,.242),amount)*(.61+.64*gritWind);
 }else{
   vec3 rubble=texture(book,vec3(uv*.5,4.)).rgb;
   if(material<2.5){
     result=mix(lag,rubble*vec3(1.14,.952,.791),.76*amount)*(.89+.22*gritWind);
   }else{
     vec3 bedding=strata(p,n,vec3(.751,.482,.256),.5,d);
     float flutes=sin(dot(uv,round(vec2(-wind.y,wind.x)*136.)*(6.2831853/1024.))+gritWind*1.6);
     vec3 rock=mix(bedding,rubble*vec3(.91,.76,.59),smoothstep(.77,.995,n.y)*.63);
     result=mix(lag,rock,amount)*(.86+.2*gritWind+.057*flutes);
   }
 }
 return result;
}
`
// The UV is the original displacement in the rotor plane. Rotating this
// vector around the hub works for the distant, playable and shadow passes.
const rotorMotion=`
vec3 rotorOffset(vec2 radius,vec2 right,float t){
  float angle=t*1.41+.119*sin(t*.67);
  float c=cos(angle),s=sin(angle);
  vec2 delta=mat2(c,s,-s,c)*radius-radius;
  return vec3(right.x*delta.x,delta.y,right.y*delta.x);
}
`
// Retain a margin for filtering around every elevation and its mirror.
// The side crop applies equally to the projected width and sampled UVs.
export const crownSpan={broad:.84,fir:.60}
export const horizonVertex=`
${bedPalette}
${rotorMotion}
attribute vec4 tone;
attribute vec4 slope;
uniform vec2 waterStage;
varying vec3 groundColor;
varying vec3 worldPos;
varying vec2 coverage;
varying vec2 chartUV;
varying vec4 treeUV;
varying vec4 driftSurvey;
varying vec3 depositMix;
varying vec4 lakeSurvey;
varying vec4 hillside;
uniform float sheetSpan,detailFade,drawLimit,time;
void main(){
  worldPos=(modelMatrix*vec4(position,1.)).xyz;
  hillside=slope;
  groundColor=tone.rgb;
  float k=floor(tone.a*255.+.5);
  coverage=vec2(k==1.?1.:0.,max(0.,k-1.));
  chartUV=position.xz/sheetSpan+.5;
  treeUV=vec4(0.);
  driftSurvey=vec4(0.);
  depositMix=vec3(0.);
  lakeSurvey=vec4(0.);
  if(k>=254.){
    coverage=vec2(0.);
    treeUV.z=k-253.;
    k=0.;
  }else if(k>=252.){
    float heading=tone.b*6.2831853;
    worldPos+=rotorOffset(tone.rg*31.875-16.,vec2(cos(heading),sin(heading)),time);
    groundColor=k>252.5?vec3(.85,.36,.20):vec3(.89,.89,.855);
    coverage=vec2(0.,3.);
  }else if(k==251.){
    float material=round(tone.g*255.);
    float rock=material<128.?material/127.:material<255.?.2:0.;
    float salt=max(.0,(material-128.)/127.);
    lakeSurvey=vec4(vec3(tone.r*16.-8.,salt,rock)*tone.b,tone.b);
    groundColor=mix(vec3(.413,.442,.285),vec3(.521,.451,.342),tone.b);
    coverage=vec2(0.);
    k=0.;
  }else if(k>=187.&&k<=250.){
    int rock=int(floor((k-187.)/8.));
    depositMix=bedPigment(rock);
    float code=dot(mod(round(tone.rgb*255.),4.),vec3(16.,4.,1.));
    if(code<63.){
      float a=(code+.5)*6.2831853/63.;
      treeUV=vec4(cos(a),sin(a),0.,1.);
    }
    driftSurvey=vec4(rock>=5?1.:0.,0.,mod(k-187.,8.)/7.,-1.);
    coverage=vec2(0.);
    k=0.;
  }else if(k==185.||k==186.){
    coverage=vec2(0.,3.);
    groundColor*=k==186.?.38:1.;
  }else if(k>=181.&&k<=184.){
    float ink=round(tone.b*255.);
    float theta=floor(ink/8.)*(6.2831853/32.);
    driftSurvey=vec4(cos(theta),sin(theta),mod(ink,8.)/7.,1.);
    depositMix=vec3(k==182.?1.:0.,k==183.?1.:0.,k==184.?1.:0.);
    treeUV.xy=(round(tone.rg*255.)-128.)/127.;
    treeUV.w=1.;
    coverage=vec2(0.);
    groundColor=vec3(.722,.653,.492);
    k=0.;
  }else if(k>=80.){
    float stage=mod(floor(tone.b*255.+.5),2.)>.5?waterStage.y:waterStage.x;
    k=step(k-80.,100.*stage);
    coverage=vec2(k,-k);
  }else if(k>=75.){
    ${towerVertex}
  }else if(k==73.||k==74.){
    coverage=vec2(-1.,k==73.?7.:3.);
  }else if(k>=8.){
    int kind=int(k)-8,corner=kind&3;
    // Nine metres per signed byte step. Test all four corners at the
    // trunk, before fetching any crown texels for the survey halo.
    float limit=hillside.w*(127.*9.);
    float treeRange=length(worldPos.xz-cameraPosition.xz);
    if(treeRange>=limit){
      gl_Position=vec4(2.,2.,2.,1.);
      return;
    }
    hillside.w=smoothstep(limit-146.,limit,treeRange);
    float height=round(tone.r*255.)*.125;
    int rgb=int(round(tone.g*255.))*256+int(round(tone.b*255.));
    groundColor=vec3(float(rgb>>11)/31.,float((rgb>>5)&63)/63.,float(rgb&31)/31.);
    vec2 uv=vec2(corner==1||corner==2?1.:0.,corner>=2?1.:0.);
    int species=((kind>>2)&3)+((kind>>3)&4);
    float span=species<2?${crownSpan.broad}:species<4?${crownSpan.fir}:1.;
    uv.x=.5+span*(uv.x-.5);
    vec3 center=worldPos+vec3(0.,height*.5,0.);
    vec3 toward=normalize(cameraPosition-center);
    vec3 right=normalize(vec3(toward.z+.00001,0.,-toward.x));
    vec3 up=cross(toward,right);
    worldPos=center+(right*(uv.x-.5)+up*(uv.y-.5))*height*1.25;
    if((kind&16)!=0)uv.x=1.-uv.x;
    treeUV=vec4(uv,float(species),asin(clamp(toward.y,0.,1.))*1.9098593);
    coverage=vec2(0.,2.);
  }
  ${windowVertex}
  gl_Position=projectionMatrix*viewMatrix*vec4(worldPos,1.);
  if(detailFade>.0&&k<1.5&&gl_Position.w>0.){
    // Keep the horizon beneath the fine mesh while their slopes diverge.
    // Use one distance along the view ray for both the taper and the
    // projection. The half slope keeps distance + bias increasing even
    // where one ridge hides another near the edge of a wide frame.
    float distanceToEye=length(worldPos-cameraPosition);
    float bias=clamp(.5*(drawLimit-distanceToEye),0.,38.);
    gl_Position.z+=(-projectionMatrix[3][2])*bias/(bias+distanceToEye);
  }
}
`
// One palette for the low-resolution survey and the playable mesh.
// The survey samples 16 m nodes while the terrain interpolates them on
// the two-metre grid. Break the contours up with world-locked grain.
const weatheredSurface=`
vec3 sedimentColour(vec4 q,float fleck){
 float s=q.g*2.-1.;
 float crest=smoothstep(.04,.79,-s+fleck*.19);
 float ridge=smoothstep(.08,.91,s+fleck*.33);
 float wash=smoothstep(.11,.74,q.r+fleck*.29);
 float runnel=smoothstep(.63,.99,q.r+fleck*.31);
 float mottling=smoothstep(.13,.91,q.b+fleck*.29);
 vec3 ochre=mix(vec3(.513,.351,.276),vec3(.66,.482,.378),mottling);
 vec3 stone=mix(vec3(.46,.282,.233),vec3(.318,.276,.264),mottling);
 vec3 bank=mix(vec3(.401,.322,.221),vec3(.322,.282,.173),mottling);
 vec3 pigment=mix(ochre,vec3(.712,.556,.431),crest);
 pigment=mix(pigment,stone,ridge);
 pigment=mix(pigment,bank,wash);
 return mix(pigment,vec3(.582,.476,.342),runnel);
}
vec3 soilMoisture(vec4 q){
 float deposit=q.r*(.46+.54*q.b);
 float withered=q.a*(1.-deposit)*(.83-.35*q.b);
 return vec3(1.)+vec3(.108,.087,.058)*(q.b-.5)-vec3(.142,.087,.07)*deposit
        +withered*vec3(.196,.043,-.136);
}
`
export const horizonFragment=globals+weatheredSurface+`
uniform float backdrop,sheetSpan;
uniform vec2 surveyPhase;
uniform sampler2D chart,soilMap;
varying vec2 chartUV;
varying vec4 treeUV;
varying vec4 driftSurvey;
varying vec3 depositMix;
varying vec4 lakeSurvey;
varying vec4 hillside;
varying vec3 groundColor,worldPos;
varying vec2 coverage;
// Retain the same extinction through the last sector. Behind that,
// clear air and the mist layer have different optical depths. Avoid
// lifting fog on local objects while bringing back the distant ridges.
float ridgeVisibility(float range,float d,float slope){
 if(flight>.5){
   float outer=max(range-258.,0.);
   return airVisibility(range-outer,d)*exp(-outer*(.00038+.00071*rain+.00072*mistLevel));
 }
 float nearPath=min(d,258.);
 // Above the low rain sheet, distant slopes still catch the last
 // light. Preserve the full local extinction through the loaded cells.
 float loss=.00052+max(0.,fog-.00273)*.43;
 float lift=smoothstep(.0,.077,slope)*twilight*rain*(1.-storm);
 loss=mix(loss,.00048+.0021*mistLevel,sat(1.39*lift));
 return worldVisibility(range,nearPath,slope*nearPath)*exp(-(d-nearPath)*loss);
}
void main(){
 vec3 v=worldPos-cameraPosition;
 float d=length(v),range=length(v.xz);
 vec3 ray=v/max(.001,d);
 vec3 n=normalize(cross(dFdx(worldPos),dFdy(worldPos)));
 float footprint=max(length(dFdx(worldPos)),length(dFdy(worldPos)));
 bool canopy=coverage.y>1.5&&coverage.y<2.5;
 bool roof=coverage.y>2.5&&coverage.y<3.5;
 if(roof&&hillside.w<-.1){
   float limit=-hillside.w*(127.*9.);
   if(range>=limit||hash2(gl_FragCoord.xy)<smoothstep(limit-146.,limit,range))discard;
 }
 vec3 mirror=vec3(0.);
 bool built=coverage.y>.5&&!canopy;
 if(detailFade>.0){
   // A coarse triangle can straddle the eye after a large foundation
   // lowered the playable ground. Its rear vertices have negative W, so
   // interpolating a depth offset alone leaves a band across the camera.
   // In the fully resolved inner area, trust only the loaded fine surface.
   // From above, retain the depth-biased terrain under the fade. The
   // two slope samples can disagree on range and both discard a pixel.
   if((built||canopy||d<drawLimit*.46||(flight<1.5&&abs(driftSurvey.w)>0.))&&fullDetail(worldPos))discard;
 }else if(range<drawLimit*(built?.88:.68)&&(flight<.5||built))discard;
 vec3 air=mistColour(ray,d);
 vec2 p=worldPos.xz+shift;
 float brightness=sat(dot(n,sun));
 vec3 base=groundColor;
 float water=coverage.x;
 float sandCover=0.;
 if(canopy){
   // Blend neighbouring elevation bakes rather than turning a flat
   // side-on silhouette edge-on in a flyover. Read coverage separately.
   float row=min(2.,floor(treeUV.w));
   float layer=treeUV.z>3.5?31.:29.;
   vec2 uv=(treeUV.xy+vec2(mod(floor(treeUV.z+.5),4.),row))*.25;
   vec4 a=texture(book,vec3(uv,layer));
   vec4 b=texture(book,vec3(uv+vec2(0.,.25),layer));
   vec4 crown=mix(a,b,smoothstep(.06,.94,treeUV.w-row));
   if(crown.a<.27+.74*hillside.w)discard;
   vec3 leaf=crown.rgb/max(.32,crown.a);
   float light=sat(leaf.r);
   // Shaded inner branches are visible through gaps in the needles.
   if(treeUV.z>1.5&&treeUV.z<3.5)light*=.66+.22*sat(leaf.b);
   float foliage=smoothstep(.26,.75,leaf.g);
   base=mix(vec3(.24,.193,.143),base,foliage)*(.39+light*.94);
   float side=dot(normalize(vec3(-ray.z,.001,ray.x)),sun);
   brightness=sat(.068+light*.47+.24*sun.y+side*(treeUV.x-.5)*.85);
   if(powder>.023)base=mix(base,vec3(.719,.774,.824)*(.48+.67*light),settled(powder,snowDrift(p),0.)*foliage*sat(.47+.57*leaf.b));
 }else if(treeUV.z<-.5){
   ${towerDistance}
 }else if(coverage.y>6.5){
   // Match the lighthouse lens after tone compression.
   mirror=vec3(.970,.930,.731);
   base=vec3(0.);
 }else if(roof){
   base*=.82+.34*noise2(p*.38);
   if(powder>.023)base=mix(base,vec3(.8,.83,.85),settled(powder,snowDrift(p),0.)*.93);
 }else if(built){
   if(abs(n.y)>.66)base*=vec3(.61,.547,.435);
   else if(hillside.w< -1.){
     ${windowDistance}
   }else{
     // Keep the skyline legible as individual buildings while the detailed
     // meshes stream. The material channel comes from the same city plan.
     bool office=coverage.y>3.5&&coverage.y<4.5;
     bool concrete=coverage.y>4.5&&coverage.y<5.5;
     bool signs=coverage.y>5.5;
     float along=dot(p,vec2(n.z,-n.x));
     vec2 bay=vec2(along*(office?.61:.333),worldPos.y*.322);
     float seed=hash2(floor(bay));
     vec2 grid=abs(fract(bay)-.5);
     float detail=1.-smoothstep(490.,1040.,range);
     if(office){
       vec3 ref=reflect(ray,n);
       float sky=smoothstep(-.34,.04,ref.y+.065*noise2(ref.xz*14.));
       vec3 face=mix(vec3(.124,.152,.176),skyBase(ref),sky);
       float belt=smoothstep(.354,.445,grid.y);
       float frame=max(belt,.7*smoothstep(.399,.496,grid.x))*detail;
       mirror=face*(.536+.776*base)*(.735+.18*seed)*(.71-.58*frame);
       float lit=step(.806,seed)*(1.-smoothstep(.08,.73,day))*(1.-frame);
       vec3 room=mix(vec3(.86,.555,.234),vec3(.685,.896,1.),step(.92,seed));
       mirror+=room*lit*.318;
       base=mix(base,vec3(.080,.116,.152),frame)*.41;
       brightness*=.57;
     }else{
       float band=(concrete?.393:.319);
       float openings=(1.-smoothstep(.239,band,grid.y))*(1.-smoothstep(.193,band,grid.x));
       float scatter=concrete?.144:signs?.073:.034;
       mirror+=vec3(1.,.566,.248)*(.32+.67*seed)*openings*step(1.-scatter,seed)*(1.-smoothstep(.1,.71,day));
       base*=1.-openings*(.497+.142*seed);
       if(concrete)base*=1.-detail*.316*smoothstep(.403,.483,grid.y);
       if(signs){
         float run=hash2(floor(vec2(along*.18,dot(p,n.xz)*.26)));
         vec3 colour=run>.671?vec3(1.,.115,.371):vec3(.049,.701,1.);
         mirror+=colour*step(.59,run)*(1.-smoothstep(.035,.107,grid.x))*sat(1.-day)*.67*detail;
       }
     }
   }
 }else{
   // Preserve sheer faces and breaklines, but smooth the highlights
   // over the triangulated shoulders of ordinary hills.
   float slopeWeight=smoothstep(.53,.92,n.y)*smoothstep(.18,.8,hillside.y);
   n=normalize(mix(n,hillside.xyz,.96*slopeWeight));
   brightness=sat(dot(n,sun));
   float high=smoothstep(2640.,3460.,worldPos.y);
   float stone=smoothstep(.14,.5,1.-n.y);
   // Whole texture periods per 65536 metres keep a field still across
   // both the renderer's origin shift and a new worker survey.
   vec2 fieldUV=((chartUV-.5)*sheetSpan+surveyPhase)/256.;
   float field=.51*noise2(fieldUV*2.)+.32*noise2(mat2(4.,-3.,3.,4.)*fieldUV)+.17*noise2(fieldUV*13.);
   float stand=smoothstep(.035,.073,base.g-base.r)*(1.-water);
   base=mix(base,vec3(.472,.428,.386),stone);
   base=mix(base,vec3(.78,.81,.826),high*(1.-stone*.77));
   if(detailFade>.0){
     vec4 ink=texture(chart,chartUV);
     // Keep the static chart from drying a newly flooded band.
     float amount=ink.a*(1.-smoothstep(.08,.65,-coverage.y))*(1.-smoothstep(.395,.495,max(abs(chartUV.x-.5),abs(chartUV.y-.5))));
     base=mix(base,ink.rgb*.87,amount);
     water=mix(water,step(ink.r+.096,ink.b),amount);
     float grain=(noise2(fieldUV*79.)-.5)*(1.-smoothstep(1.1,6.,footprint));
     float patchwork=(noise2(fieldUV*31.)-.5)*.16+(noise2(fieldUV*13.)-.5)*.17+grain*.14;
     base*=.936+patchwork;
     base*=1.+stand*(.33*grain-.085);
     // Paint the same mineral bands all the way through the mesh fade.
     // Ink is the existing survey palette. Keep roads, water and fixed
     // sites distinct, including the linework over natural parcels.
     float edge=max(abs(chartUV.x-.5),abs(chartUV.y-.5));
     if(edge<.5&&water<.99){
       float nodes=sheetSpan/16.;
       vec4 q=texture(soilMap,(chartUV*nodes+.5)/(nodes+1.));
       float fade=(1.-smoothstep(.435,.5,edge))*(1.-water);
       float sand=1.-smoothstep(.057,.157,length(ink.rgb-vec3(.82,.729,.576)));
       float rock=1.-smoothstep(.028,.077,length(ink.rgb-vec3(.533,.529,.502)));
       float raw=sat(sand*(.41+.59*q.a)+rock*q.a);
       float weight=mix(q.a,raw,ink.a)*fade;
       vec3 bed=sedimentColour(q,patchwork*3.);
       bed*=.963+patchwork-.18*rock*q.a*(.23+.77*smoothstep(.28,.88,q.g));
       base=mix(base*mix(vec3(1.),soilMoisture(q),fade*stand),bed,weight);
     }
     if(powder>.023){
       float clear=(1.-smoothstep(.028,.091,max(abs(ink.r-ink.b),abs(ink.g-ink.b))))*ink.a;
       base=mix(base,vec3(.77,.809,.852),settled(powder,snowDrift(p),clear*.39)*(1.-water));
     }
   }
   float shelter=hillside.w*(1.-water)*slopeWeight;
   float valley=max(shelter,0.);
   base*=vec3(1.)-valley*vec3(.23,.16,.09)-min(shelter,0.)*vec3(.095,.081,.057);
   base*=.841+field*.318;
   float cliff=smoothstep(.094,.411,1.-abs(n.y))*(1.-water);
   if(treeUV.z>.01){
     float gorge=smoothstep(1.,2.,treeUV.z);
     vec3 stone=strata(vec3(p.x,worldPos.y,p.y),n,groundColor,gorge,d);
     base=mix(base,stone,sat(treeUV.z)*(.74+.26*cliff));
   }else if(cliff>.01)base=mix(base,escarpment(vec3(p.x,worldPos.y,p.y),n),cliff);
   if(water>.0)base=mix(base,vec3(.105,.268,.294)*(.82+.28*field),water);
   // Keep the surveyed dry pan, island and shallow shelves above the
   // coarse regional pigment. Neither the elevation nor the shoreline
   // depends on lighting. Only the fine surface colour varies here.
   if(lakeSurvey.w>.001){
     float coat=smoothstep(.0,.9,lakeSurvey.w);
     vec3 bed=lakeSurvey.xyz/lakeSurvey.w;
     float ripples=noise2(fieldUV*vec2(45.,85.)+time*vec2(.054,-.083))-.5;
     float mineral=noise2(fieldUV*26.)-.5;
     float edge=smoothstep(-.13,.18,bed.x+.045*mineral);
     vec3 mud=mix(vec3(.586,.482,.336),vec3(.362,.328,.313),bed.z);
     vec3 crust=vec3(.787,.755,.68)*(.93+.12*mineral+.11*field);
     float wind=noise2(fieldUV*vec2(82.,42.))-.5;
     float coarse=bed.z*(.18*wind+.31*mineral);
     vec3 shore=mix(mud*(.73+.43*field+.16*mineral+coarse),crust,sat(bed.y+bed.y*(1.-bed.y)*wind));
     shore=mix(shore,escarpment(vec3(p.x,worldPos.y,p.y),n),bed.z*.55);
     shore=mix(shore,vec3(.772,.803,.84),settled(powder,snowDrift(p),.23));
     vec3 lake=mix(vec3(.133,.304,.332),vec3(.045,.143,.177),smoothstep(.15,5.7,bed.x));
     lake*=.836+.235*field+.12*ripples;
     lake=mix(vec3(.42,.393,.317),lake,smoothstep(-.07,.93,bed.x));
     base=mix(base,mix(shore,lake,edge),coat);
     water=mix(water,edge,coat);
   }
   if(driftSurvey.w<-.001){
     float edge=-driftSurvey.w;
     float coat=sat(driftSurvey.z+.61*cliff*edge);
     vec3 host=depositMix/max(.001,edge);
     vec3 point=vec3(p.x,worldPos.y,p.y);
     vec3 mineral;
     if(treeUV.w>.001)mineral=foldedSurface(point,n,host,driftSurvey.x,d,treeUV.xy);
     else mineral=outcrop(point,n,host,driftSurvey.x,d);
     base=mix(base,min(mineral,vec3(.81)),coat);
     brightness=sat(dot(n,sun));
   }else if(driftSurvey.w>0.){
     vec3 face=vec3(treeUV.x,sqrt(max(.001,1.-dot(treeUV.xy,treeUV.xy))),treeUV.y);
     sandCover=smoothstep(.02,.90,treeUV.w)*smoothstep(.0,.56,driftSurvey.z);
     if(powder>.023){
       float frost=settled(powder,snowDrift(p),0.);
       sandCover*=mix(1.,windScour(p,face,driftSurvey.z),frost);
     }
     n=normalize(mix(n,face,sandCover));
     vec3 materialPoint=vec3(p.x,worldPos.y,p.y);
     float solid=max(depositMix.x,max(depositMix.y,depositMix.z));
     float type=depositMix.z>.0?3.:depositMix.y>.0?2.:1.;
     vec3 sediment=vec3(0.);
     if(solid<1.)sediment=driftSurface(materialPoint,n,driftSurvey.xy,driftSurvey.z,0.,d);
     if(solid>0.){
       vec3 exposed=driftSurface(materialPoint,n,driftSurvey.xy,driftSurvey.z,type,d);
       sediment=mix(sediment,exposed,smoothstep(.08,.90,solid));
     }
     brightness=sat(dot(n,sun));
     base=mix(base,sediment,sandCover);
   }
 }
 float sunlit=brightness*cloudShadow(worldPos)*directSun;
 vec3 col=mirror+base*(vec3(.17,.261,.34)+day*vec3(.401,.409,.4)+sunlit*tintSun*.79+vec3(.19,.36,.53)*flash);
 if(driftSurvey.w>0.){
   vec3 lit=base*(mix(vec3(.205,.281,.39),vec3(.602,.69,.777),day)+tintSun*sunlit*.977);
   vec3 over=max(vec3(0.),lit-.74);
   col=mix(col,min(lit,vec3(.74))+over/(1.+3.85*over),sandCover);
 }
 if(water>.32&&!built&&!canopy){
   float seam=smoothstep(.61,.93,water)*(1.-smoothstep(.03,.24,lakeSurvey.w))*grazingWater(ray);
   if(seam<1.){
     float shimmer=noise2(p*vec2(.25,.5)+time*vec2(.035,.071))-.5;
     shimmer*=mix(.43,1.,lakeSurvey.w)*(1.-smoothstep(436.,1140.,range));
     vec3 rd=reflect(ray,normalize(vec3(.052*shimmer,1.,-.081*shimmer)));
     float glitter=pow(sat(dot(rd,sun)),97.);
     col=mix(col,skyBase(rd)*.81,sat(.77-abs(rd.y)))+glitter*directSun*vec3(.52,.37,.18);
   }
   if(seam>.0)col=mix(col,farSea(ray,p,d),seam);
 }
 float visibility=ridgeVisibility(range,d,ray.y)*(1.-smoothstep(3750.,5000.,range));
 // Let distant roofs reveal the hillside behind them instead of
 // turning opaque sky-coloured rectangles in front of it.
 if(built&&range>958.&&hash2(gl_FragCoord.xy)<smoothstep(958.,1435.,range))discard;
 // The detailed beacon starts handing pixels to the chart as soon
 // as it arrives. Keep its complement opaque through the handover.
 float appear=coverage.x<-.5?mix(1.,backdrop,smoothstep(drawLimit*.97,drawLimit*1.31,range)):backdrop;
 if(treeUV.z<-.5){
   // Above the street the upper floors rise out of the ground haze.
   // Keep the loss from weather and the handover at the draw boundary.
   float upper=smoothstep(.008,.163,ray.y);
   float clear=(1.-clamp(mistLevel+rain*.75,0.,1.))*smoothstep(97.,268.,range);
   float strength=(.207+.267*upper+.108*(1.-day))*clear;
   visibility=pow(sat(visibility),1.-strength);
 }
 if(coverage.y>6.5)visibility=pow(sat(visibility),mix(.61,1.,day));
 col=mix(air,col,visibility*appear);
 gl_FragColor=vec4(aerialClouds(col,worldPos),flightLayer(v,false,1.));
}
`
export const skyVertex=`
varying vec3 vRay;
void main(){
 vRay=position;
 gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;
}
`
export const skyFragment=globals+dome

export const fingers=`
 attribute vec4 fingerArc;
 uniform vec3 palmAxis;
 uniform vec2 fingerBend;
 uniform float gripStrength;
 void bendFingers(inout vec3 transformed,inout vec3 objectNormal){
   float side=fingerArc.w;
   float bend=side>0.?fingerBend.x*(1.-gripStrength):fingerBend.y;
   float curve=bend*fingerArc.z;
   if(curve>.001){
     float arc=curve*fingerArc.x;
     float r=1./curve-fingerArc.y;
     vec3 a=palmAxis*vec3(side,1.,1.);
     vec3 c=normalize(cross(a,vec3(0.,0.,1.)))*side;
     float sn=sin(arc),cs=cos(arc);
     transformed+=a*(sn*r-fingerArc.x)+c*((1.-cs)*r);
     float i=dot(objectNormal,a),j=dot(objectNormal,c);
     objectNormal+=a*((cs-1.)*i-sn*j)+c*((cs-1.)*j+sn*i);
   }
 }
`
export const vertex=`
#include <batching_pars_vertex>
#ifdef CITIZEN
 flat varying vec3 townInk;
#endif
#if defined(USE_BATCHING) && defined(VEHICLE_DEPTH)
 #define MOTOR
#endif
${motorVertex}
${rotorMotion}
${chassisVertex}
${styleVertex}
attribute vec2 surfaceData;
#ifdef TAILORED
 ${clothVertex}
 #ifdef SURVIVOR_SIGHT
   uniform float sightFade;
 #endif
#endif
#ifdef EYE_SLEEVE
 attribute vec2 sleeveDrop;
#endif
varying float cutaway;
#ifdef COACH
 attribute vec3 axle;
 varying vec3 fittings;
#endif
varying vec3 vp, vn, vc;
varying vec2 st;
flat varying int matID;
#ifdef TERRAIN
 attribute vec4 alluvium;
 varying vec4 sediment;
 varying vec3 riverBank;
 ${waveVertex}
#endif
uniform float time;
uniform vec2 windVelocity,shift;
#include <skinning_pars_vertex>
#ifdef USE_INSTANCING
 #if defined(DISTANT) || defined(INFECTED)
  attribute vec3 dyed;
 #endif
 varying vec3 rest;
 #ifdef DEBRIS
  varying float crowdCoverage;
 #endif
 #ifdef VEHICLE
  varying vec3 vehicleInfo;
 #endif
 // Rigid cars never sample skeleton frames. Exclude these attributes
 // entirely to fit body, paint and wheel data in 16 vertex slots.
 #if !defined(VEHICLE) && !defined(COACH)
 uniform highp sampler2D poses;
 attribute vec4 rigJoints;
 #ifdef TAILORED_HORDE
   attribute vec4 facade, opening;
 #endif
 #if defined(INFECTED) || defined(VEHICLE_DEPTH)
  uniform highp sampler2D wardrobe;
  attribute vec4 crossPose, bodyFrame;
  int shirtJoint=0;
  float shirtWeight=0.;
  float clothMotion=1.;
 #elif !defined(TAILORED_HORDE)
  attribute vec2 crossPose;
 #endif
 #ifdef INFECTED
  flat varying int uniformRow;
  flat varying int cutPanel;
  varying vec2 cutInfo;
  varying vec2 outerwear;
  varying float identity, crowdCoverage;
  attribute vec4 facade, opening;
 #endif
 mat4 poseOf(int joint,int frame){
   int x=4*joint;
   // Infected use two logical rows per physical row. The depth pass
   // shares this program with wildlife, which keeps its original layout.
   if(instanceMatrix[2].w<-.5){
     x+=(frame&1)*(textureSize(poses,0).x/2);
     frame=frame>>1;
   }
   return mat4(texelFetch(poses,ivec2(x,frame),0),texelFetch(poses,ivec2(x+1,frame),0),texelFetch(poses,ivec2(x+2,frame),0),texelFetch(poses,ivec2(x+3,frame),0));
 }
 mat4 rig(int frame,int joint){
   mat4 a=poseOf(joint,frame);
   float w=rigJoints.z;
   int other=int(rigJoints.y);
   #if defined(INFECTED) || defined(VEHICLE_DEPTH)
     if(w<0.){w=shirtWeight;other=shirtJoint;}
     else w*=clothMotion;
   #endif
   if(w>.003)a=a*(1.-w)+poseOf(other,frame)*w;
   return a;
 }
 #endif
#endif
void main(){
 cutaway=0.;
 vec3 transformed=position;
 vec3 objectNormal=normal;
#ifdef TAILORED
 tailor(transformed,objectNormal,time);
 #ifdef USE_INSTANCING
   coverage=instanceMatrix[3].w;
 #elif defined(SURVIVOR_SIGHT)
   coverage=1.-sightFade;
 #endif
#endif
 #ifdef USE_BATCHING
   float row=getIndirectIndex(gl_DrawID);
   mat4 chassis=getBatchingMatrix(row);
   #ifdef MOTOR
     coachIndex=int(row);
     if(!coachMotion(transformed,objectNormal)){
       gl_Position=vec4(3.,3.,3.,1.);
       return;
     }
   #endif
   transformed=mat3(chassis)*transformed+chassis[3].xyz;
   objectNormal=mat3(chassis)*objectNormal;
 #endif
 #ifdef INFECTED
   float pigment=0.,garmentShade=1.;
   uniformRow=0;
 #endif
 #include <skinbase_vertex>
 #include <skinnormal_vertex>
 #include <skinning_vertex>
 #ifdef USE_INSTANCING
   rest=position;
   #ifdef DEBRIS
     crowdCoverage=1.-instanceMatrix[0].w;
   #endif
   #if !defined(VEHICLE) && !defined(COACH)
   if(instanceMatrix[3].w>2.5){gl_Position=vec4(3.,3.,3.,1.);return;}
   if(instanceMatrix[3].w>1.5){
   #endif
     #ifdef COACH
       fittings=vec3(instanceMatrix[0].w,instanceMatrix[1].w,instanceMatrix[2].w);
       if(axle.x==0.&&axle.z<0.&&(int(fittings.z)&2)==0){
         gl_Position=vec4(3.,3.,3.,1.);return;
       }
       if(axle.z>2.){
         // The short throw lever pivots around Z, the wheel around its column.
         if(fittings.y>.5&&fract(fittings.y)==0.){
           bool stick=axle.z>6.;
           vec3 pivot=axle-vec3(0.,0.,stick?8.:4.);
           vec3 axis=stick?vec3(0.,0.,1.):vec3(cos(.267),-sin(.267),0.);
           float a=stick?wheelMotion.w:wheelMotion.z*.799;
           float c=cos(a),s=sin(a);
           vec3 p=transformed-pivot;
           transformed=pivot+c*p+s*cross(axis,p)+(1.-c)*axis*dot(axis,p);
           objectNormal=c*objectNormal+s*cross(axis,objectNormal)+(1.-c)*axis*dot(axis,objectNormal);
         }
       }else if(abs(axle.x)>.1){
         vec3 hub=axle-vec3(0.,0.,sign(axle.z)*.11);
         articulatedWheel(transformed,objectNormal,hub,1.,true,fittings.y>.5);
       }
       crease=0.;
       if(abs(axle.x)<.1&&axle.z>=0.)bendBody(transformed);
     #endif
     #ifdef VEHICLE
      vehicleInfo=vec3(instanceMatrix[0].w,instanceMatrix[1].w,instanceMatrix[2].w);
      ${chassisDeform}
     #endif
     #if defined(VEHICLE) || defined(COACH) || defined(VEHICLE_DEPTH)
       // The reserved .25 flag identifies a shaped car, including a
       // separate swinging door. Other rigid meshes share the depth pass.
       if(fract(instanceMatrix[3].w)==.25)shapeBody(transformed,position);
     #endif
     transformed=mat3(instanceMatrix)*transformed+instanceMatrix[3].xyz;
     objectNormal=mat3(instanceMatrix)*objectNormal;
   #if !defined(VEHICLE) && !defined(COACH)
   }else{
     float encoded=-instanceMatrix[2].w;
     int joint=int(rigJoints.x);
     #if defined(CITIZEN) || (defined(TAILORED) && !defined(TAILORED_HORDE)) || defined(VEHICLE_DEPTH)
       // Town skins keep full pose rows. Positive masks clip the same
       // anatomical regions in clothes, their fallback and their shadow.
       if(encoded<-.5)cutaway=(int(-encoded)&int(rigJoints.w))!=0?1.:0.;
     #endif
     if(encoded>.5){
       int hidden=int(encoded)-1;
       cutaway=(hidden&int(rigJoints.w))!=0?1.:0.;
       #if defined(INFECTED) || defined(VEHICLE_DEPTH)
         // All passes share the same palette and profile selection.
         // Everyday hats and bags reuse the last three rows per rig.
         int palette=int(crossPose.w);
         int street=int(fract(crossPose.w)*16384.);
         int hemCut=(street&64)!=0?1:(street&512)!=0?65536:0;
         if(rigJoints.z<0.){
           int pieceRow=palette;
           if(street!=0){
             int profile;
             if(rigJoints.w==16.){
               profile=street&3;
               if(rigJoints.z< -40.&&(street&1024)==0)profile=0;
             }else if(rigJoints.x==0.)profile=(street&8)!=0?1:0;
             else{
               profile=(street&4)!=0?1:0;
               joint=0; // the cross-body case follows the pelvis
             }
             if(profile==0){gl_Position=vec4(3.,3.,3.,1.);return;}
             pieceRow=textureSize(wardrobe,0).y-12+(profile-1)*4+((street>>4)&3);
           }
           vec4 piece=texelFetch(wardrobe,ivec2(int(-rigJoints.z),pieceRow),0);
           if(piece.w==0.||cutaway>.5){gl_Position=vec4(3.,3.,3.,1.);return;}
           transformed=piece.xyz;
           if(street!=0)transformed.xz+=uv;
           if(piece.w<0.){
             // Match each brass clip and canvas strap to the shoulder
             // blend beneath it. A worn coat covers chest pins and a
             // carried backpack takes the place of an attached case.
             bool back=rigJoints.x==.0;
             if(back?crossPose.z<0.:crossPose.z>.5){gl_Position=vec4(3.,3.,3.,1.);return;}
             vec4 fit=texelFetch(wardrobe,ivec2(textureSize(wardrobe,0).x-1,pieceRow),0);
             float up=piece.y-fit.x;
             float level=min(up/fit.y,.58+(up-.58*fit.y)/(fit.y+.166));
             joint=int(fit.z);shirtJoint=int(fit.w);
             shirtWeight=clamp((level-.156)*1.016,.0,1.);
           }
           #ifdef INFECTED
             pigment=abs(piece.w);
             uniformRow=-pieceRow;
             if(street!=0&&(rigJoints.w!=16.||rigJoints.z>=-40.)){
               // Everyday items share the outer dye in the fitted outfit.
               // Keep their baked shading and the separate ivory details.
               vec4 dye=texelFetch(wardrobe,ivec2(0,palette),0);
               garmentShade=float(int(pigment)>>16)*(1./128.);
               pigment=dye.w==0.?dye.x:dye.z;
             }
             rest=piece.xyz;
           #endif
         }else if(uv.y>=4.){
           // Finger pads and their nail beds share one curl parameter
           // per digit. An attack opens the hand, then the grip settles.
           float energy=fract(crossPose.z);
           if(energy>.001){
             float phase=fract(encoded)*9.7+uv.x;
             float pinch=.0036*(1.-4.*abs(fract(time*.62+phase)-.5));
             float close=.0075-.043*energy+.009*(fract(phase)-.5)+pinch;
             float curl=(uv.y-4.)*(uv.y-4.)*uv.x*close;
             transformed.xy+=vec2(-sign(position.x),.19)*curl;
           }
         }else if(uv.y< -2.5){
           float energy=fract(crossPose.z);
           float seed=fract(encoded)*51.37;
           #ifdef USE_INSTANCING_COLOR
           if(uv.y> -6.5&&instanceColor.x>1.){
             // Move the proxy's lower teeth from the sculpted opening
             // to the fitted bite. Ease the hinge off at the corners.
             float jaw=fract(instanceColor.z);
             if(energy>.001){
               float loose=smoothstep(.02,.39,jaw);
               float pulse=sin(time*(3.1+fract(encoded)*2.8)+seed);
               jaw+=energy*(.61+.39*pulse)*(.117+.883*max(loose,smoothstep(.28,.41,energy)));
             }
             float drop=jaw*.02-.0134;
             transformed.yz-=vec2(1.,.33)*drop*(1.-smoothstep(.091,.371,abs(uv.x)));
           }else
           #endif
           if(energy>.001){
             if(uv.y< -6.5){
               float blink=1.-smoothstep(.003,.022,abs(fract(.189*time+seed)-.5));
               transformed.y-=(uv.y+8.)*.091*blink;
               transformed.z-=.009*blink;
             }else{
               float flex=sin(time*(3.3+energy*9.)+seed)+.33*sin(time*8.4+seed*3.);
               float shift=energy*.014*flex*(1.-smoothstep(.3,.73,abs(uv.x)));
               transformed.yz+=vec2(shift,.41*shift);
             }
           }
         }else if(uv.x>2.5){
           // Aprons and uncovered locks are sewn to the body, but only
           // submitted for jobs that wear them. Match the depth pass.
           int flags=int(texelFetch(wardrobe,ivec2(0,palette),0).w)|hemCut;
           bool covered=(flags&4194304)!=0||(street&3)!=0;
           float cut=1.;
           #ifdef USE_INSTANCING_COLOR
           if(instanceColor.x>1.)cut=floor(instanceColor.z);
           #endif
           if(uv.x>10.5&&uv.x<14.5&&covered){
             float tuck=smoothstep(.21,.694,uv.y);
             transformed.xz*=1.-.124*tuck;
             transformed.y-=max(0.,uv.y-.297)*.021;
           }else if(uv.x>12.3&&uv.x<14.5){
             float crown=smoothstep(-.38,.59,uv.y);
             transformed.x*=1.+.083*crown*max(0.,cut-1.);
             transformed.y+=(.0027+.008*max(0.,cut-1.))*max(0.,uv.y);
           }
           bool sling=(crossPose.z<0.&&crossPose.z> -1.5)||(street&4)!=0;
           bool harness=crossPose.z< -1.5||(crossPose.z>=0.&&((flags&524288)!=0||(street&8)!=0));
           bool hem=uv.x>14.5&&uv.x<18.5;
           bool longCoat=crossPose.z>1.5&&crossPose.z<2.5;
           if(hem&&(!longCoat||street!=0)){
             float raised=(flags&65536)!=0?.415:(flags&262144)!=0?.81*smoothstep(-.54,.67,normal.z):0.;
             if(longCoat||(street&64)!=0)raised=longCoat||(street&512)!=0?-.365:-1.067;
             transformed.y+=raised*.212*uv.y;
             transformed.xz*=1.-.244*max(raised,-.31)*uv.y;
             clothMotion=1.-max(raised,0.)*min(1.,uv.y*3.);
             if(raised<0.){
               // As the skirt reaches the knee, its front panels follow
               // more of the thigh rotation. Keep the rear seam anchored.
               float front=smoothstep(-.18,.51,normal.z);
               transformed.z+=.033*front*uv.y;
               clothMotion+=front*(.41+1.87*(1.-uv.y));
             }
           }
           bool hidden=false;
           if(uv.x>34.5){
             if((flags&256)!=0&&crossPose.z<1.5){
               float cuff=smoothstep(.289,.389,uv.y)-1.357*smoothstep(.396,.413,uv.y);
               transformed+=normal*.0115*cuff;
             }
           }else if(uv.x>30.5){
             int motif=int(texelFetch(wardrobe,ivec2(textureSize(wardrobe,0).x-2,palette),0).w);
             hidden=(flags&1048586)!=0||crossPose.z>.5||motif==1||motif==4;
           }else if(uv.x>22.5){
             hidden=uv.x>26.5?!sling:!harness;
             if((flags&2)!=0)transformed.z+=.016*smoothstep(.029,.086,position.z);
             if(crossPose.z>.5)transformed+=normal*.009;
             if((street&4)!=0&&uv.x>26.5)transformed+=normal*.008;
             if((street&8)!=0&&uv.x<26.5&&crossPose.z>=0.)
               transformed.yz+=vec2(.078,-.024)*(1.-smoothstep(.02,.236,uv.y));
           }else if(uv.x>18.5)hidden=(flags&2)!=0||sling||harness;
           else if(hem)hidden=!longCoat&&hemCut==0&&((flags&327681)==0||crossPose.z>.5);
           else if(uv.x<6.)hidden=(flags&2)==0||crossPose.z>.5;
           else if(uv.x<10.5){
             hidden=covered||cut<.5;
             float loose=smoothstep(.441,.933,abs(uv.x-8.))*(1.-smoothstep(.12,.891,uv.y));
             transformed.x+=loose*.019*(fract(encoded*5.23)-.49);
             transformed.y+=loose*(.023*(fract(encoded*9.11)-.5)-.051*step(2.,cut));
           }
           if(hidden){gl_Position=vec4(3.,3.,3.,1.);return;}
         }else if((street&128)!=0&&(int(rigJoints.w)&12)!=0){
           // A bare shin and a sock sit inside the trouser envelope.
           // Keep the same planted support polygon in every render pass.
           float taper=.014+.008*smoothstep(.69,.84,uv.y);
           transformed.xz-=normal.xz*taper*smoothstep(.384,.503,uv.y)*smoothstep(.054,.144,position.y);
         }
         #ifdef INFECTED
           if(pigment==0.){
             // Pass additional fabric bits above the 10-bit palette index.
             // The three available bits between shorts and tunic carry
             // the shoe dye, consumed separately by uniformDye.
             int extra=hemCut|((street&128)<<5)|((street&256)<<1);
             if(crossPose.z>=0.)extra|=(street&8)<<16;
             uniformRow=palette|(extra<<10)|((street>>11)<<23);
           }
         #endif
         if(rigJoints.w==16.)transformed.x*=.956+.083*fract(encoded*7.17);
         else if(bodyFrame.w>0.){
           // Fit the shared bands, including shadow silhouettes and gear,
           // before the common pose lookup. Keep grips, feet and heads fixed.
           float level=transformed.y*(1.43/1.25)*bodyFrame.w;
           float reach=1.-smoothstep(.213,.388,abs(transformed.x));
           float pelvis=mix(bodyFrame.z,bodyFrame.y,smoothstep(.916,1.062,level));
           float trunk=mix(pelvis,bodyFrame.x,smoothstep(1.074,1.279,level));
           float zone=smoothstep(.18,.86,level)*(1.-smoothstep(1.348,1.49,level));
           float spread=zone*trunk*reach;
           transformed.x*=1.+.91*spread;
           transformed.z*=1.+.62*spread;
           float belly=smoothstep(.835,1.041,level)*(1.-smoothstep(1.041,1.25,level));
           transformed.z+=belly*reach*bodyFrame.y*.116*smoothstep(-.035,.096,transformed.z);
         }
       #endif
     }
     #ifdef INFECTED
       cutPanel=pigment>0.?(rigJoints.w==16.?(rigJoints.z>=-16.?101:rigJoints.z>=-32.?102:rigJoints.z>=-40.?101:103):rigJoints.x==0.?105:104):int(dyed.x+.01);
       cutInfo=dyed.yz;
       identity=fract(encoded);
       crowdCoverage=instanceMatrix[3].w;
       bool shirt=cutPanel==10||cutPanel==13||cutPanel==14||cutPanel==30;
       bool arm=cutPanel==11||cutPanel==12||cutPanel==21;
       // A seasonal coat covers a jacket. A vest covers only its chest.
       float layer=crossPose.z;
       if((uniformRow&1024)!=0&&(layer>2.5||(cutPanel==30&&layer<1.5)))layer=0.;
       float coverage=shirt?1.:arm&&layer>1.5?1.:0.;
       outerwear=vec2(layer,coverage);
       if(layer>.5)transformed+=normal*coverage*.009;
     #endif
     int frame=int(instanceMatrix[0].w+.5);
     mat4 bone=rig(frame,joint);
     float f=instanceMatrix[1].w;
     if(f>.001)bone=bone*(1.-f)+rig(frame+1,joint)*f;
     if(crossPose.y>.001){
       int sourceFrame=int(crossPose.x);
       mat4 previous=rig(sourceFrame,joint);
       float subframe=fract(crossPose.x);
       if(subframe>.001)previous=previous*(1.-subframe)+rig(sourceFrame+1,joint)*subframe;
       bone=bone*(1.-crossPose.y)+previous*crossPose.y;
     }
     transformed=mat3(instanceMatrix)*(bone*vec4(transformed,1.)).xyz+instanceMatrix[3].xyz;
     objectNormal=mat3(instanceMatrix)*mat3(bone)*normal;
 #if defined(INFECTED) || defined(TAILORED_HORDE)
   // Roll the last part of a reach into the wall smoothly. Reserve
       // space for casing and diagonal boards. A broken opening admits
       // a reach only within its own sill, jambs and head.
       if(facade.w< -1.){
         // Fold the reach toward the actor, easing into contact at 80%.
         // One scale satisfies both planes even at an acute corner.
         vec2 delta=transformed.xz-instanceMatrix[3].xz;
         float reach=max(-dot(delta,facade.xy)/facade.z,-dot(delta,opening.xy)/opening.z);
         if(reach>.8){
           float limited=1.-.04/(reach-.6);
           transformed.xz=instanceMatrix[3].xz+delta*(limited/reach);
         }
       }else if(facade.z>.0){
         vec3 local=transformed-instanceMatrix[3].xyz;
         float free=facade.z+dot(local.xz,facade.xy);
         if(free<.321){
           float edge=opening.y-abs(dot(local.xz,vec2(-facade.y,facade.x))-opening.x);
           float gap=min(edge,min(local.y-opening.z,opening.w-local.y));
           float stopAt=mix(.149,facade.w,smoothstep(.0,.117,gap));
           float bend=max(.172+stopAt-free,.0);
           transformed.xz+=facade.xy*(bend*bend/(.172+bend));
         }
       }
     #endif
   }
   #endif
 #endif
 vec4 p=modelMatrix*vec4(transformed,1.);
 st=uv;
 #ifdef INFECTED
   if(uv.y< -2.5)st.y+=uv.y< -6.5?8.:4.;
   if(uv.x>6.)st.x-=uv.x>34.5?36.:uv.x>30.5?32.:uv.x>26.5?28.:uv.x>22.5?24.:uv.x>18.5?20.:uv.x>14.5?16.:uv.x>12.3?13.35:uv.x>10.5?11.4:8.;
 #endif
 #ifdef USE_SKINNING
  matID=36;
 #else
  matID=int(surfaceData.x+.001);
 #endif
 #ifdef TERRAIN
  sediment=alluvium;
  // Interpolate the height above the river and the footprint of the
  // overhead road. Natural rock, snow and grass retain all three weights.
  riverBank=matID==4||matID==5?vec3(fract(surfaceData.x)*14.-7.,float(matID-4),0.):vec3(8.,0.,0.);
  if(matID==${T.grass})riverBank.z=exp2(fract(surfaceData.x)*16.)-1.;
 #endif
 uint v=uint(surfaceData.y);
 vc=vec3(float((v>>16u)&255u),float((v>>8u)&255u),float(v&255u))*(1./255.);
 // Keep authored surface IDs for rigid Batch instances such as the
 // painted boards and valve caps. Rigged or atlas meshes supply one map.
 #if defined(USE_INSTANCING) && (defined(VEHICLE) || defined(INFECTED) || defined(WILDLIFE) || defined(CITIZEN) || defined(GEAR))
   matID=37;
   #ifdef DISTANT
     vc=dyed;
   #else
     vc=vec3(1.);
   #endif
 #endif
 #ifdef GEAR
   matID=46;
 #endif
 #ifdef CITIZEN
   townInk=vec3(0.);
   #ifdef USE_INSTANCING_COLOR
     // A conventional RGB multiplier still identifies a teammate or ally.
     townInk=instanceColor;
     if(townInk.x>2.)rest=vec3(position.y,position.z,(int(rigJoints.w)&3)!=0?1.:abs(position.x));
     else vc*=instanceColor;
   #endif
 #elif defined(USE_INSTANCING_COLOR) && !defined(INFECTED)
   vc*=instanceColor;
 #endif
 #ifdef INFECTED
   // The shared body now carries two full RGB swatches instead of a
   // model-wide tint. Gear keeps its own pigment, fragments their wash.
   vc=vec3(0.);
   #ifdef USE_INSTANCING_COLOR
   if(instanceColor.x>1.&&pigment==0.){
     uint rgb=uint(cutPanel==7?instanceColor.y:instanceColor.x);
     vc=vec3(float(rgb>>16u),float((rgb>>8u)&255u),float(rgb&255u))*(1./255.);
   }
   #endif
   if(pigment>0.){
     uint rgb=uint(pigment);
     vc=vec3(float(rgb>>16u),float((rgb>>8u)&255u),float(rgb&255u))*(garmentShade/255.);
   }
 #endif
 #ifdef TAILORED
   vc=dye;
   matID=37;
 #endif
 vn=mat3(modelMatrix)*objectNormal;
 #ifdef TERRAIN
   ${moveWater}
 #endif
 if(matID==109)p.xyz+=rotorOffset(st,vec2(vn.z,-vn.x),time);
 if(matID==105){
   // Packet UVs hold the launch bearing and the apex above the pool.
   float t=fract(time*sqrt(9.81/(8.*st.y))+st.x*17.);
   p.y+=4.*st.y*t*(1.-t);
   p.xz+=vec2(cos(st.x),sin(st.x))*st.y*t*1.35;
 }
 if(matID==14||matID==16||matID==91){
   float h=st.y*(matID==14?.089:matID==91?.128:.041);
   if(matID==14&&st.x>7.5)h*=.19;
   // Fallen foliage keeps its atlas ID and a little wind near the ground.
   h*=1.-3.6*fract(surfaceData.x);
   // Whole cycles per origin wrap keep both silhouettes and their
   // shadows continuous when the camera crosses a sector boundary.
   vec2 windPhase=(p.xz+shift)*(6.28318530718/1024.);
   float sway=sin(dot(windPhase,vec2(73.,62.))+time*1.64)+.63*sin(p.y*2.7+time*2.31);
   p.xz+=h*(vec2(sway,.65*cos(time*1.35+windPhase.y*96.))+windVelocity*(.106+.045*sway));
 }
 #ifdef EYE_SLEEVE
   p.xyz+=vec3(-.105*sleeveDrop.y,-.574,.037)*mat3(viewMatrix)*sleeveDrop.x;
 #endif
 vp=p.xyz;
 gl_Position=projectionMatrix*viewMatrix*p;
}
`
// Negative U selects the conifer sheet. The integer offset wraps away
// in the sampler, retaining the leaf material's wind, snow and fall state.
const cutoutSheet=`
float cutoutLayer(int id,vec2 uv){
 return id==14&&uv.x<-.5?23.:float(id);
}
`
const ironwork=`
${reliefCuts}
// The depth pass uses the same cutouts as the painted side. st.x runs
// away from the corner for the staggered stonework on both ends.
bool trimGap(int id,vec2 uv){
  if(id==76){
    float t=fract(uv.y);
    return uv.x>.677+.32*step(.5,t)||fract(t*2.)<.037;
  }
  if(id==77){
    vec2 q=abs(uv-.5);
    return q.y<.414&&q.x>.018&&abs(q.x-q.y)>.052;
  }
  float x=abs(fract(uv.x)-.5);
  float lift=(.5-x)*(.5-x);
  float dotwork=length(vec2((x-.268)*2.,uv.y-.446));
  return uv.y<.237-lift*.8||dotwork<.139;
}
// Two woven strands in metre UVs. Filter subpixel diamonds in the
// colour and sun passes. Only the supporting rails survive edge-on.
bool chainGap(vec2 metres){
 vec2 strand=mat2(7.5,7.5,5.5,-5.5)*metres;
 vec2 f=max(vec2(.002),fwidth(strand));
 vec2 edge=abs(fract(strand)-.5);
 vec2 cover=clamp((vec2(.038)-edge)/f+.5,0.,1.);
 cover=min(cover,.076/f);
 float ink=(cover.x+cover.y-cover.x*cover.y)*(1.-smoothstep(.49,1.37,max(f.x,f.y)));
 float threshold=fract(52.982*fract(dot(floor(gl_FragCoord.xy),vec2(.06711,.005837))));
 return ink<=threshold;
}
bool ironGap(vec2 uv){
 float x=abs(fract(uv.x)-.5);
 float rail=min(abs(uv.y-.114),abs(uv.y-.789));
 float tip=max(0.,1.-abs(uv.y-.918)*15.);
 return rail>.023 && x>.058+.116*tip;
}
`
export const shadowFragment=ironwork+cutoutSheet+`
varying float cutaway;
uniform highp sampler2DArray book;
flat varying int matID;
varying vec2 st;
void main(){
 if(cutaway>.5)discard;
 if(matID==24||matID==18||matID==29||matID==32||matID==38||matID==39||matID==41||matID==44||matID==${T.partitionGlass}||matID==${T.lancet}||matID==${T.officeGlass}||matID==${T.stairGlass})discard;
 if((matID==14||matID==16||matID==17)&&texture(book,vec3(st,cutoutLayer(matID,st))).a<.44)discard;
 if(matID==91&&frondGap(st))discard;
 if((matID==84||matID==87||matID==89)&&reliefGap(matID,st))discard;
 if(matID==63&&ironGap(st))discard;
 if(matID==${T.chainLink}&&chainGap(st))discard;
 if(matID>=76&&matID<=78&&trimGap(matID,st))discard;
 if(matID==51&&abs(fract(st.x)-.5)>.36)discard;
 if(matID==58||matID==59||matID==60||matID==104||matID==105)discard;
 gl_FragColor=vec4(1.);
}
`
// All street levels carry the same compact palette. Classify in the bind
// pose so a hand never picks up trouser dye while crossing the waist.
export const streetColour=`
#ifdef CITIZEN
flat varying vec3 townInk;
uniform vec4 townFrame,townShade;
vec3 townSwatch(uint packedRGB){
  return vec3(float((packedRGB>>8u)&15u),float((packedRGB>>4u)&15u),float(packedRGB&15u))/15.;
}
vec3 streetDye(vec3 source,vec3 bindPoint){
  if(townInk.x<=2.)return source;
  uvec3 ink=uvec3(townInk);
  float y=bindPoint.x;
  bool arm=bindPoint.z>.5;
  bool head=!arm&&y>townFrame.y&&bindPoint.z<.137;
  bool crown=head&&(y>townFrame.z-((ink.z&8u)!=0u?.016:0.)||
    (y>townFrame.y+.053&&bindPoint.y<-.037));
  bool leg=!arm&&y<townFrame.x;
  bool shoe=leg&&y<.126;
  float cuff=(ink.z&2u)!=0u?mix(townFrame.w,townFrame.y,.57):townFrame.w;
  bool skin=head||(arm&&y<cuff)||(leg&&(ink.z&4u)!=0u&&y<townFrame.x*.61);
  uint pigment=crown?ink.x:shoe?ink.z>>12u:skin?ink.x>>12u:leg?ink.y:ink.y>>12u;
  vec3 dye=townSwatch(pigment);
  float mid=crown?townShade.z:shoe?.39:skin?townShade.w:leg?townShade.y:townShade.x;
  float light=dot(source,vec3(.28,.58,.14));
  // A sleeve can end higher than the stock one. Limit its original texture
  // contrast and keep white texels from bleaching the chosen colours.
  float amount=arm||shoe?.21:head?.78:.38;
  float shade=clamp(1.+(light/mid-1.)*amount,head?.28:.58,1.13);
  if((ink.z&1u)!=0u&&!skin&&!leg){
    if(arm){
      dye=vec3(float((ink.z>>9u)&7u)/7.,float((ink.z>>6u)&7u)/7.,float((ink.z>>4u)&3u)/3.);
    }else{
      float belt=y-townFrame.x;
      float band=min(abs(belt-.093),abs(belt-.2));
      dye=mix(dye,vec3(.81,.84,.79),1.-smoothstep(.015,.026,band));
    }
  }
  // Match the darker fabric and warm skin of the fitted materials.
  vec3 finish=shoe?vec3(.76):skin?vec3(.81,.77,.74):leg?vec3(.96,.92,.84):vec3(.76,.76,.68);
  return dye*shade*finish;
}
#endif
`
export const fragment=globals+ironwork+cutoutSheet+fieldProfile+`
${streetColour}
${fasciaBeam}
uniform float shopPower;
#ifdef TAILORED
 ${clothFragment}
#endif
#if defined(TAILORED) || defined(CITIZEN)
 varying float cutaway;
#endif
${stairOcclusion}
${daylightFinish}
#ifdef ROOM_LIGHTING
 uniform highp sampler2D lampMap;
 uniform float lampMask;
#endif
varying vec3 vp, vn, vc;
varying vec2 st;
flat varying int matID;
uniform sampler2D signs;
#ifdef CAB_DASH
 uniform sampler2D dials,rearGlass;
#endif
#if defined(COACH) || defined(CABIN)
 varying float crease;
#endif
#ifdef COACH
 uniform sampler2D plates;
 varying vec3 fittings;
#endif
#ifdef VEHICLE
 varying vec3 rest,vehicleInfo;
 uniform sampler2D vehiclePaint;
 uniform vec4 paintedSide;
 #ifdef CABIN
 varying vec4 residue,accent;
 varying vec2 accessory;
 uniform vec2 rails;
 uniform vec4 glassStops,faceWindows,sideWindows,posts,carDoor,axleData;
 float windowOpening(vec3 p){
   float h=(p.y-rails.x)/(rails.y-rails.x);
   float z=abs(p.z);
   vec2 face=mix(faceWindows.xz,faceWindows.yw,h);
   vec2 side=mix(sideWindows.xz,sideWindows.yw,h);
   vec2 post=mix(posts.xz,posts.yw,h);
   float front=min(face.x-z,p.x-side.y+.042);
   float back=min(face.y-z,side.x-p.x+.046);
   front=min(front,min(glassStops.x-p.x,p.y-glassStops.z));
   back=min(back,min(p.x-glassStops.y,p.y-glassStops.w));
   float sidePane=min(min(p.x-side.x,side.y-p.x),min(abs(p.x-post.x)-.037,abs(p.x-post.y)-.048));
   // Protect the wing mirrors, which touch the lower leading corner.
   sidePane=min(sidePane,max(.776-z,min(p.y-rails.x-.123,side.y-p.x-.179)));
   float edges=max(max(front,back),sidePane);
   float vertical=min(p.y-rails.x,rails.y-p.y);
   vec2 q=vec2(edges,vertical)-.036;
   return min(max(-q.x,-q.y),0.)*-1.+.036-length(min(q,vec2(0.)));
 }
 #endif
#endif
#if defined(WILDLIFE) || defined(CITIZEN)
 uniform sampler2D coat;
#endif
#ifdef DEBRIS
 varying float crowdCoverage;
#endif
#ifdef INFECTED
 varying vec3 rest;
 flat varying int uniformRow;
 flat varying int cutPanel;
 varying vec2 cutInfo;
 uniform highp sampler2D wardrobe;
 uniform sampler2D actorDepth,actorColor;
 uniform float bloodOn;
 varying float cutaway;
 uniform vec3 reveal;
 varying float identity, crowdCoverage;
 varying vec2 outerwear;
 ${uniformCloth}
#endif
#if defined(STREET) || defined(CITIZEN)
 varying vec3 rest;
#endif
#ifdef GEAR
 uniform sampler2D gearTex;
 uniform float gearKind;
#endif
#ifdef TERRAIN
 varying vec3 riverBank;
 varying vec4 sediment;
 ${weatheredSurface}
 ${porchGround}
 uniform sampler2D splat,actorDepth,actorColor;
 uniform highp sampler2D vehicleGrid;
 uniform vec3 vehicleOrigin;
 vec4 vehicleData(int id){return texelFetch(vehicleGrid,ivec2(id&31,id>>5),0);}
 uniform vec2 terrainPhase,windRipples;
 uniform int pavement;
 uniform vec3 reveal;
 uniform float inWater;
 uniform vec4 immersion;
 uniform sampler2D mirror;
 uniform mat4 mirrorPV;
 uniform float mirrorOn;
 bool snowCleared(int m){
   return m==4||m==14||m==15||m==13||m==3||(m>=20&&m<=26);
 }
 // Pavers, asphalt, cleared fraction and neighbouring surface coverage.
 // Reuse the four pavement taps. Decode dry inks before filtering
 // so a material number can never blend into water.
 vec4 walkSample(ivec2 p,ivec2 size,uint other,out int neighbour){
   vec4 ink=texelFetch(splat,clamp(p,ivec2(0),size-1),0);
   neighbour=-1;
   if(ink.a!=1.)return vec4(0.);
   int code=int(ink.r*255.+.5),m=code>>3,k=code&7;
   if((other&(1u<<uint(m)))!=0u)neighbour=m;
   float edgeWeight=float(neighbour>=0);
   if(k!=3&&k!=4&&abs(ink.b-127./255.)<.001){
     float part=float(k<3?k+1:k-1)/12.;
     return vec4(float(m==3),float(m==4),float(snowCleared(m)),abs(edgeWeight-part));
   }
   if(m==27||(m<=19&&k!=3&&k!=4&&abs(ink.b-129./255.)<.001)){
     float offset=k<3?float(k):k>=5?float(k-2):6.;
     if(offset<6.)neighbour=-1;
     return vec4(0.,0.,1.-offset/6.,edgeWeight);
   }
   if(m==3){
     float road=float(max(0,3-k))/6.,soil=float(max(0,k-4))/6.;
     return vec4(1.-road-soil,road,1.-soil,abs(edgeWeight-soil));
   }
   float edge=k==3?0.:float((k+4)&7)/12.;
   if(m==4)return vec4(edge,1.-edge,1.,edgeWeight);
   if(m<=2||m==19)return vec4(edge,0.,edge,abs(edgeWeight-edge));
   return vec4(0.,0.,snowCleared(m)?1.:0.,edgeWeight);
 }
 vec4 walkBlend(vec2 xy,ivec2 size,uint other,out int neighbour){
   vec2 grid=xy*vec2(size)-.5;
   ivec2 p=ivec2(floor(grid));
   vec2 f=fract(grid);
   int l,r,u,v;
   vec4 a=mix(walkSample(p,size,other,l),walkSample(p+ivec2(1,0),size,other,r),f.x);
   vec4 b=mix(walkSample(p+ivec2(0,1),size,other,u),walkSample(p+ivec2(1,1),size,other,v),f.x);
   neighbour=max(max(l,r),max(u,v));
   return mix(a,b,f.y);
 }
#endif
// A continuous 1-2-1 tent in texel space. Combine adjacent taps into
// four bilinear depth comparisons so the edge can move sub-texel distances
// without blending a foreground depth into the background.
float filteredShadow(highp sampler2DShadow map,vec2 uv,float depth,vec2 stepUV){
 vec2 f=fract(uv/stepUV-.5);
 vec2 w=3.-2.*f;
 vec2 low=uv-((1.-f)/w+f)*stepUV;
 vec2 high=uv+(1.+f/(4.-w)-f)*stepUV;
 vec2 a=vec2(texture(map,vec3(low,depth)),texture(map,vec3(high.x,low.y,depth)));
 vec2 b=vec2(texture(map,vec3(low.x,high.y,depth)),texture(map,vec3(high,depth)));
 return dot(mix(b,a,w.y*.25),vec2(w.x,4.-w.x)*.25);
}
float visShadow(vec3 n) {
 if(quality<1||directSun<=.012)return 1.;
 vec4 l=lightMatrix*vec4(vp+n*.039,1.);
 vec3 p=l.xyz*.5+.5;
 float band=max(abs(p.x-.5),abs(p.y-.5))*2.;
 if(band>=.997||p.z<=0.||p.z>=1.)return .92;
 float depth=p.z-.000094-.000183*(1.-sat(dot(n,sun)));
 float s=filteredShadow(shadowDepth,p.xy,depth,shadowStep);
 return mix(s,.92,smoothstep(.72,.997,band));
}
// Mask the edge after sampling. Exiting individual invocations before
// filteredShadow made a stationary room change brightness on repeat
// draws. Clamp out-of-cone taps and guard the normal at the lamp itself.
float bulbLight(vec3 n){
 vec3 delta=roomLamp.xyz-vp;
 float d2=max(dot(delta,delta),.00001);
 vec3 toward=delta*inversesqrt(d2);
 // Let the shade soften the direct light before the circular cone
 // reaches the square shadow camera. A weak reflected return carries
 // over the shoulder of the fitting and onto the ceiling.
 float cone=smoothstep(.262,.574,toward.y),visible=1.;
 if(roomSpan.w>.5){
   vec4 p=roomMatrix*vec4(vp+n*.022,1.);
   vec3 uv=p.xyz/max(p.w,.001)*.5+.5;
   vec2 edge=abs(uv.xy-.5);
   cone*=1.-smoothstep(.419,.497,max(edge.x,edge.y));
   visible=filteredShadow(roomDepth,clamp(uv.xy,0.,1.),uv.z-.00076,vec2(1./768.));
 }
 float range=1.-smoothstep(49.,120.,d2);
 float spread=mix(.194+.022*sat(-toward.y),.11+.89*visible,cone);
 float focus=mix(6.3,4.45,smoothstep(1.72,2.7,delta.y));
 return range*spread*(.23+.77*sat(dot(n,toward)))*focus/(d2+2.6);
}
// Shared terrain, rug, tile and tread contacts. In a furnished room
// restrict the vertical reach so the stain cannot climb onto a seat.
float actorContact(float vertical){
 float contactLight=1.;
 for(int i=0;i<12;i++){
   vec4 s=soles[i];
   if(s.w==0.)continue;
   vec3 dd=vp-s.xyz;
   float exponent=dot(dd,dd)*(i<10?4.75:63.)+vertical*dd.y*dd.y;
   if(exponent<8.)contactLight*=1.-s.w*(i<10?.39:.43)*exp(-exponent);
 }
 return max(.27,contactLight);
}
#ifdef MOTOR_GLASS
 void onGlass(inout vec3 paint,inout float glow,inout float alpha,inout float gloss,float grime);
#endif
${motorFragment}
${windshieldFunctions}
vec3 tex(int id,vec2 uv){return texture(book,vec3(uv,float(id))).rgb;}
vec3 seaRock(vec3 face,vec3 n,vec3 pigment,float d,out float tide){
   // The same tilted beds continue across the arch and isolated stacks.
   // Fractures run down the face. Salt and damp follow the waterline
   // rather than the perimeter of a particular course of triangles.
   vec2 wall=vec2(abs(n.z)>.72?face.x:face.z,face.y);
   float grain=mix(tex(2,face.zy*.41).g,tex(2,face.xy*.41).g,abs(n.z));
   float chips=noise2(wall*vec2(3.9,6.4));
   float crust=noise2(wall*vec2(1.7,2.6)+chips*.36);
   float fault=noise2(wall*vec2(.81,.113)+crust*.47);
   float vein=smoothstep(.31,.69,crust)*(1.-smoothstep(.017,.12,abs(fault-.49)));
   float salt=noise2(wall*.58)*.54+grain*.32+chips*.2;
   tide=face.y-salt*1.1;
   vec3 body=strata(face,n,pigment,.54,d);
   float close=1.-smoothstep(55.,205.,d);
   body=mix(body,mix(pigment,vec3(.36,.34,.31),fault),.31);
   body*=1.+close*((crust-.5)*.34+(chips-.5)*.18-.29*vein+.27*(salt-.45));
   return body*mix(vec3(.46,.55,.55),vec3(1.),smoothstep(.25,1.68,tide));
}
#if defined(STAIR_SHADE) && !defined(TERRAIN)
 ${causticLight}
#endif
#ifdef TERRAIN
 // Keep aggregate, tar and the fractional road shoulder in the same
 // phase. Repeating sheets need whole repeats per 1024 m, whereas
 // noise2 needs whole 256-cell tiles over the larger macro period.
 vec3 asphalt(vec2 uv,vec2 macroUV,out vec3 coarse,out vec3 fine,out vec3 tar){
   coarse=tex(11,uv*(52./1024.));
   fine=tex(1,uv*(399./1024.));
   tar=tex(28,uv*(199./1024.)+coarse.gb*.057);
   return mix(vec3(.23,.241,.259),tar,.64)*(.30+1.39*coarse.r+fine.g*.85)*(.844+.265*noise2(macroUV*.59375));
 }
 ${waterFragment}
 ${wakeShader}
#endif
${lampField}
float lightCone(vec3 dv,float rr){
 float k=smoothstep(.829,.968,dot(lampAxis,-dv));
 return lightOn*k*min(1.8,21./(2.+rr*.42));
}
void main(){
 vec3 ray=vp-cameraPosition;
 float d=length(ray);
 if(detailFade>.0&&!fullDetail(vp))discard;
 #if defined(TERRAIN) || defined(STAIR_SHADE)
 // Before the distant chart arrives a cliff at the draw limit can
 // otherwise leave a rectangular patch of air colour over the clouds.
 // Retire uphill terrain and the rock faces on it together, with the
 // chart's own coverage from frame one.
 if(detailFade==.0&&flight<.5&&ray.y>.0&&d>drawLimit*.68&&!nearCoverage(ray))discard;
 #endif
 ray/=max(d,.001);
 #ifdef MOTOR
 // Moving panels change curvature under suspension load and damage.
 vec3 n=normalize(cross(dFdx(vp),dFdy(vp)));
 #else
 vec3 n=normalize(vn);
 #ifdef TAILORED
 // Skin has outward normals on both halves of the body. Flipping an
 // interpolated normal at grazing angles makes bright islands slide
 // across the throat as the camera moves. Keep cloth two-sided.
 bool skin=surfaceFinish.x< -3.5||(surfaceFinish.x<-.5&&surfaceFinish.x> -1.35);
 #ifdef SURVIVOR_FACE
 // The groom also has outward normals. Flipping them under the chin
 // exposes the sky response in a bright line along the beard.
 skin=skin||surfaceFinish.x< -2.5;
 #endif
 if(!skin&&dot(n,ray)>0.)n=-n;
 #else
 if(dot(n,ray)>0.)n=-n;
 #endif
 #endif
 vec3 albedo=vc;
 float spec=0.,shine=0.,emissive=0.,ao=1.,opacity=1.;
 bool foliage=false;
 float hedgeSnow=1.;
 vec2 worldXZ=vp.xz+shift;
 float shadow=visShadow(n)*cloudShadow(vp);
 float shelter=0.;
 float deckSnow=0.;
 vec3 reflections=vec3(0.);
 float reflectivity=0.;
#ifdef TERRAIN
 float scour=0.;
 float waterFootprint=length(fwidth(vp.xz));
 float mirrorRipple=0.;
 float bubbles=0.;
 vec4 mask=texture(splat,st);
 ivec2 size=textureSize(splat,0);
 ivec2 cell=clamp(ivec2(st*vec2(size)),ivec2(0),size-1);
 vec4 surveyInk=texelFetch(splat,cell,0);
 vec3 inkCell=surveyInk.rgb;
 int groundRed=int(inkCell.r*255.+.5),m=groundRed>>3,subcell=groundRed&7;
 float band=floor(surveyInk.a*255.+.5);
 bool shallows=band>=3.&&band<=210.;
 float stand=shallows?bankStand(band):.0;
 bool bank=abs(inkCell.b-125.5/255.)<2./255.&&inkCell.g>=127.5/255.&&
   ((m==5&&band>=211.&&band<255.)||(subcell==3&&band>=3.&&(m==1||(m>=6&&m<=9)||m==18||m==27)));
 if(m==5&&band>=211.&&band<255.&&abs(inkCell.b-129./255.)<.001&&vp.y-breaker.x>.12)m=6;
 if(shallows&&stand>.0)m=5;
 // A river's free surface carries its own interpolated sounding. Under it,
 // the sloped terrain is gravel even if the flat map painted a blue pixel.
 bool river=matID==31;
 bool underBridge=riverBank.y>.27;
 // Parcel fills stop above an exposed river slope, including industrial
 // yards surveyed only in plan. Flat roads and engineered decks stay dry.
 // Grass grows to the water's edge on a village meadow. Replacing it
 // wholesale with dirt at a slope threshold draws angular brown wedges
 // along the banks. Use the signed height to feather the silt instead.
 int meadowCode=m==1&&band==255.?int(round(inkCell.b*255.))-132:-1;
 bool riverMeadow=meadowCode>=0&&meadowCode<8;
 bool riverCut=riverBank.x<3.6&&n.y<.973&&m!=5&&!riverMeadow;
 if(river)m=5;
 else if(underBridge||riverCut||((matID==4||matID==5)&&m==5&&band==255.))m=9;
 vec2 uv=worldXZ;
 float occl=clamp(mask.g*1.31,.12,1.28);
 if(bank)occl=(groundRed>>3)==9?.873:1.;
 else if(mask.b<inkCell.b&&mask.b>124./255.&&inkCell.b<128.5/255.)occl=clamp(inkCell.g*1.31,.12,1.28);
 // Each octave crosses a whole number of 256-cell noise tiles at
 // the 8192 m wrap. Rebasing never repaints the ground underfoot.
 vec2 macroUV=vp.xz+terrainPhase;
 float broad=noise2(macroUV*.09375)*.3+noise2(macroUV*.375)*.16;
 float grit=noise2(bank&&quality==0?uv*46.25:macroUV*3.1875)*.14;
 if(bank&&quality==0)grit=mix(grit,.07,smoothstep(.007,.035,waterFootprint));
 vec2 hem=vec2(0.);
 if(canopyCount>0&&d<16.&&m!=5&&n.y>.76)hem=underHem(vp,d,grit,waterFootprint);
 if(walkAxis.w>0.&&d<18.&&abs(vp.y-walkOrigin.y)<.62)
   hem.x=max(hem.x,walkDry(vp)*(1.-smoothstep(12.,18.,d)));
 float surfaceWet=wet*(1.-hem.x);
 ao=(.735+broad+grit*.63)*occl;
 float swept=snowCleared(m)?1.:0.;
 float paved=m==3?1.:0.;
 float stoneFace=1.;
 int turfGrade=m==1?meadowCode:-1;
 bool villageTurf=m==1&&riverMeadow;
 // Antialiased wheel paths can round the same blue value up or down
 // during source-over blending. Keep the finish continuous across them.
 bool laneTar=m==21&&band==255.&&abs(inkCell.b*255.-${villageTarBlue}.)<2.5;
 const uint looseMask=${groundJoint.loose}u,sealedMask=${groundJoint.sealed}u;
 uint surfaceBit=1u<<uint(m);
 bool hardSide=(surfaceBit&sealedMask)!=0u;
 uint other=hardSide?looseMask:(surfaceBit&looseMask)!=0u?sealedMask:0u;
 bool walk=m<=4||m==19||m==27||abs(inkCell.b-129./255.)<.001;
 int original=m,earth=-1;
 float jointCoverage=1.,fracture=0.;
 if(d<42.&&band==255.&&!river&&!underBridge&&!riverCut&&
    (walk||other!=0u)&&(subcell<3||subcell>4||abs(mask.r-inkCell.r)>.0009)){
   int neighbour;
   vec4 blend=walkBlend(st,size,other,neighbour);
   float close=1.-smoothstep(29.,42.,d);
   // The loose shoulder is swept by tyres and ploughs. Let the strip
   // fade into snow over its full width where there is no raised curb.
   float cleared=blend.x>.0?smoothstep(.09,.91,blend.z):blend.z;
   if(walk)swept=mix(swept,cleared,close);
   // Keep the edge crisp. Reconstruct the fraction before deciding
   // which side needs the asphalt underneath the local paving bond.
   float stone=m==3?1.-blend.y:blend.x;
   if(walk)paved=mix(paved,smoothstep(.34,.66,stone),close);
   // A partly covered texel can be the only trace of the other ink
   // in the four taps. Look across it, never along the edge.
   if(neighbour<0&&blend.w>.12&&abs(inkCell.b-127./255.)<.001){
     ivec2 across=ivec2(sign(.5-fract(st*vec2(size))));
     vec4 tap=texelFetch(splat,clamp(cell+across,ivec2(0),size-1),0);
     int peer=int(tap.r*255.+.5)>>3;
     if(tap.a==1.&&(other&(1u<<uint(peer)))!=0u)neighbour=peer;
   }
   bool shoulder=subcell!=3&&subcell!=4&&
     (abs(inkCell.b-129./255.)<.001||(m==27&&inkCell.b>=128./255.));
   if(neighbour>=0&&blend.w*close>.024&&!bank&&!shoulder){
     // Run the actual hard finish once. Blend back to ground cover
     // after its paving bond and wet highlights, before road paint.
     earth=hardSide?neighbour:m;
     if(!hardSide)m=neighbour;
     paved=float(m==3);
     jointCoverage=mix(float(hardSide),hardSide?1.-blend.w:blend.w,close);
   }
 }
 if(m==4||m==15||m==14||(m>=20&&m<=23)||(m==3&&paved<1.)){
   vec3 coarse,fine,tar;
   albedo=asphalt(uv,macroUV,coarse,fine,tar);
   vec3 aggregate=albedo;
   if(m==15)albedo*=1.15;
   if(m==14)albedo=tex(4,uv*.64)*.76;
   if(m==20){
     // New bitumen still has a blue-black binder over its aggregate.
     albedo=mix(albedo,vec3(.127,.144,.164),.42)*.81;
   }else if(laneTar){
     // A compact base scatter and light aggregate in the wheel paths.
     // Leave the broad white scuffing for heavily worn urban asphalt.
     float chips=(fine.g-.226)*.387+(grit-.07)*.41;
     float polish=(tar.r-.257)*.438+(coarse.r-.35)*.288+(broad-.232)*.279;
     vec3 sealed=vec3(.306,.31,.311)*(.99+chips+polish);
     albedo=mix(sealed,albedo,.128);
   }else if(m==21){
     float rub=smoothstep(.31,.61,coarse.r+.49*grit+.61*broad);
     albedo=mix(albedo,vec3(.36,.348,.332),.145+.328*rub);
     albedo*=.68+tar.r*1.11+grit;
   }else if(m==22){
     // Stagger repairs across the road, leaving a worn tar seam around
     // the new binder. Break up the spacing, corners and aggregate.
     vec2 cellUV=uv*vec2(.341,.283);
     cellUV.x+=floor(cellUV.y)*.51;
     vec2 cell=floor(cellUV);
     float age=hash2(cell);
     vec2 cut=vec2(hash2(cell+17.),hash2(cell.yx-31.));
     vec2 shift=(cut-.5)*.208;
     vec2 size=vec2(.118,.094)+vec2(.186,.178)*fract(cut.yx*4.13);
     vec2 local=fract(cellUV)-.5-shift;
     local.x+=local.y*(age-.65)*.395;
     vec2 margin=abs(local)-size;
     float edge=max(max(margin.x,margin.y),dot(margin,vec2(.71))+.021);
     edge+=grit*.243+(coarse.g-.5)*.062+(tar.b-.27)*.082;
     float area=step(.632,age);
     float repair=(1.-smoothstep(-.021,.021,edge))*area;
     float seam=(1.-smoothstep(.004,.019,abs(edge)))*area;
     albedo*=1.023-repair*(.151+cut.x*.187)-seam*.146+.1*grit;
   }else if(m==23){
     vec3 chips=tex(4,uv*.93);
     albedo=mix(albedo,vec3(.52,.489,.405)*(.55+chips.r),.58);
     albedo*=.76+grit*2.2+fine.r*.43;
   }
   // At a resurfacing joint both asphalt mixes wear back towards
   // the same aggregate. Neutral road and paving codes are untouched.
   if(m>=20&&m<=23&&(subcell<3||subcell>4)&&hardSide&&abs(inkCell.b-127./255.)>.001){
     float wear=float(subcell<3?subcell+4:subcell-4)/6.;
     albedo=mix(albedo,aggregate,wear);
   }
   bool bitumen=m==4||(m>=20&&m<=23);
   if(bitumen&&!laneTar&&d<68.&&quality>0){
     // A cyclic shear and a broad weathering field break up the repeat.
     // Keep hairlines below fresh sealant faint and out of concrete.
     vec2 seams=mat2(89.,53.,-53.,89.)*(uv/1024.)+vec2(.18*broad,.041*coarse.r);
     float splits=texture(book,vec3(seams,11.)).a;
     float fade=1.-smoothstep(24.,68.,d);
     fracture=sat(1.52*splits)*fade*(m==20?.14:m==21?1.:.81)*smoothstep(.10,.29,broad);
     float gritLight=(fine.g-.23)*.91+(tar.b-.26)*.59+(grit-.07)*.84;
     albedo*=clamp(1.+fade*gritLight,.68,1.45)*(1.-.69*fracture);
   }
   float pool=noise2(macroUV*.21875)*.49+noise2(macroUV*.6875)*.21+noise2(macroUV*1.84375)*.17+grit*.5+fine.g*.12;
   float film=smoothstep(.57-surfaceWet*.11,.62-surfaceWet*.118,pool);
   float spots=m==14?.0:(film*.71+.055+.15*surfaceWet)*(m==20?1.12:m==23?.65:1.);
   if(bitumen&&!laneTar){
     // Ponded water bridges the coarse aggregate. Exposed tar between
     // pools stays rough, especially across a cracked or sloping surface.
     float level=smoothstep(.953,.998,n.y);
     float water=smoothstep(.535,.633,pool-.038+.068*surfaceWet);
     float pond=level*water*(1.-.91*fracture);
     spots=mix(spots,.045+.93*pond,surfaceWet);
     n=normalize(mix(n,vec3(0.,1.,0.),.54*surfaceWet*pond));
   }
   spec=(.1+spots)*surfaceWet;
   albedo*=1.-spots*(laneTar?.076+.254*surfaceWet:.33*surfaceWet);
   vec2 warp=(fine.rg-vec2(.25,.208))*.025+(textureLod(cloud,uv*(49./1024.),0.).xy-.5)*(.005+.009*rain);
   n=normalize(n+vec3(warp.x,0.,warp.y)*(laneTar?3.18:6.));
   float grazing=1.-sat(dot(-ray,n));
   reflectivity=spots*(.08+.92*pow(grazing,3.1))*surfaceWet;
   if(bitumen&&!laneTar)reflectivity+=spots*surfaceWet*(.093+.19*grazing)*(1.-fracture);
 }else if(m==3||m==13||m==11){
   spec=surfaceWet*.12;
   reflectivity=surfaceWet*.07;
   if(m==13){
     vec2 slab=uv*vec2(.25,.1875);
     vec2 seam=abs(fract(slab+.5)-.5);
     vec2 blur=min(fwidth(slab),vec2(.213));
     vec2 gap=1.-smoothstep(-blur,.007+blur,seam);
     float joint=max(gap.x,gap.y);
     float grain=tex(2,uv*.32).g;
     float wear=tex(13,uv*.037).r;
     float oil=smoothstep(.32,.67,wear+.57*broad);
     float crack=tex(28,uv*.137+vec2(.36,.12)).r;
     albedo=mix(vec3(.411,.412,.396),vec3(.257,.268,.267),oil);
     albedo*=.73+grain*.73+.155*crack+.171*noise2(floor(slab));
     albedo*=1.-.47*joint*(1.-smoothstep(.012,.123,max(blur.x,blur.y)));
     float slick=smoothstep(.39,.549,wear+.16*grain)*surfaceWet;
     albedo*=1.-.32*slick;
     spec+=.18*slick;reflectivity+=.25*slick;
   }else if(m==11)albedo=tex(2,uv*.41)*vec3(1.3,.64,.43);
 }else if(m>=24&&m<=26){
   // Running-bond brick, uneven granite setts and staggered pale blocks.
   vec2 courses=uv*(m==24?vec2(3.8,7.6):m==25?vec2(4.3,5.7):vec2(2.,3.));
   float fade=1.-smoothstep(.16,.82,length(fwidth(courses)));
   if(m==25)courses+=vec2(.14,.12)*vec2(noise2(uv*3.),noise2(uv.yx*4.1));
   courses.x+=mod(floor(courses.y),2.)*.5;
   vec2 pos=abs(fract(courses)-.5);
   float edge=m==25?length(max(pos-.28,vec2(0.)))+.28:max(pos.x,pos.y);
   float joint=smoothstep(m==25?.392:.429,.49,edge)*fade;
   float tone=hash2(floor(courses))-.5;
   vec3 base=m==24?vec3(.492,.254,.173):m==25?vec3(.315,.335,.346):vec3(.535,.495,.419);
   albedo=base*(.77+.48*tex(2,uv*.86).r+tone*.33*fade+grit);
   albedo=mix(albedo,vec3(.136,.121,.102),joint*.87);
   stoneFace=1.-joint;
   float crown=stoneFace*fade;
   n=normalize(n+vec3((fract(courses.x)-.5)*crown,0.,(fract(courses.y)-.5)*crown)*(m==25?.42:.11));
   spec=surfaceWet*(.11+.28*crown);
   reflectivity=surfaceWet*(m==25?.28:.095)*(1.-joint);
 }else if(m==5){
   float w,edge=0.;
   // A unit bearing always has a non-zero pair. Closed water carries
   // zero in both bytes, so wind can ripple it without a false current.
   if(shallows&&!river){
     // A thin film needs only wind ripples. As the water rises, retire
     // the separate ground samples before the crest of the flood.
     vec3 ripple=waterNoise(mat2(1.25,-.5,.5,2.75)*uv-time*vec2(.41,-.89));
     float amplitude=(.012+.31*stand+.041*rain)*(1.-smoothstep(.07,.47,waterFootprint));
     n=normalize(n+vec3(ripple.g-.5,.0,ripple.b-.5)*amplitude);
     w=ripple.x+ripple.y;
     albedo=vec3(.097,.212,.176)*(.84+w*.16);
     if(stand<.254){
       vec3 bed=marshFloor(groundRed>>3,uv+n.xz*stand,broad)*.76;
       albedo=mix(bed,albedo,smoothstep(.012,.254,stand));
     }
     edge=1.-smoothstep(.012,.27,stand);
   }else if(river&&vc.g+vc.b>.04){
     float depth=max(.0,vc.r*8.25-1.5);
     vec2 current=vc.gb*2.-1.;
     current*=inversesqrt(max(.001,dot(current,current)));
     vec2 run=flowNoise(uv,current*(3.47+.77*rain)).rg-.5;
     float close=1.-smoothstep(14.,67.,d);
     float riffle=(noise2(uv*vec2(4.5,6.75)+vec2(time*.32,-time*.71))-.5)*close;
     w=1.+run.x+.58*riffle;
     edge=1.-smoothstep(.012,.41,depth);
     vec2 slope=current*(.072*run.x+.033*riffle)+vec2(current.y,-current.x)*(.048*run.y-.052*riffle);
     n=normalize(n+vec3(slope.x,0.,slope.y)*(.84+.63*rain)*(1.-.62*edge));
     // The bottom remains legible in ankle-deep water. Lose the gravel
     // first, then the last green light over the centre of the channel.
     vec3 gravel=tex(4,macroUV*.375+n.xz*.29)*vec3(.614,.654,.596);
     vec3 channel=mix(vec3(.133,.276,.247),vec3(.047,.138,.167),smoothstep(.31,4.17,depth));
     albedo=mix(gravel,channel,smoothstep(-.08,1.35,depth))*(.968+.192*run.x+.13*riffle);
     float glint=(1.-smoothstep(.0,.074,abs(depth-.059-.122*run.x)))*close;
     albedo+=vec3(.068,.077,.074)*glint;
   }else{
     bool surveyed=band>=211.&&band<255.;
     int waterKind=surveyed?subcell:0;
     bool inland=waterKind==2||waterKind==3||riverBank.z<.0||
       (waterKind==4&&riverBank.z==.0&&inkCell.b<128.5/255.);
     float energy=river||inland?.54:waterKind==5?.66:.87;
     vec3 ripples=smallWaves(n,uv,d,waterFootprint,energy+.27*rain+.38*storm,waterKind==3||waterKind==5);
     w=ripples.x+ripples.y;
     if(!surveyed||inland)mirrorRipple=ripples.x-.5;
     albedo=vec3(.095,.191,.198)*(.84+w*.14);
     if(river){
       float depth=max(.0,vc.r*8.25-1.5);
       edge=1.-smoothstep(.012,.41,depth);
       vec3 lake=mix(vec3(.143,.326,.35),vec3(.036,.132,.161),smoothstep(.25,5.7,depth));
       vec3 margin=tex(4,macroUV*.375+n.xz*.29)*vec3(.614,.654,.596);
       albedo=mix(margin,lake,smoothstep(-.07,.93,depth))*(.87+w*.13);
     }else if(surveyed||riverBank.z!=.0){
       float depth=abs(riverBank.z);
       // The wet cells can be narrower than a grid square. In the final
       // metre use the local sounding where the anchored grid reaches zero.
       if(surveyed&&depth<1.)depth=mix(exp((band-211.)*(4./43.))-1.,depth,smoothstep(.0,1.,depth));
       if(waterKind==5||waterKind==3){
         // Silt over tidal mud, gravel under the braids. A flat ten
         // centimetre shoal does not break into white surf everywhere.
         float grain=tex(4,macroUV*.375+n.xz*min(.31,depth+.115)).r;
         vec3 bed=vec3(.237,.226,.15)*(.54+.98*grain+broad*.61);
         vec3 pool=mix(vec3(.073,.229,.202),vec3(.031,.114,.142),smoothstep(.4,4.4,depth));
         float cover=.39+.61*smoothstep(.0,waterKind==3?1.63:.82,depth);
         albedo=mix(bed,pool,cover)*(.76+.24*w);
       }else{
         albedo=oceanBed(depth,uv,n,ray,ripples,d);
         if(inland)albedo=mix(albedo,vec3(.047,.171,.149),.41);
         else bubbles=surfFoam(depth,ripples,d,uv,waterFootprint);
       }
       edge=(1.-smoothstep(.012,.41,depth))*(waterKind==5?.27:1.);
     }
   }
   float wake=0.;
   if(d<21.&&wakes[0].w>.01){
     vec2 ripple=vec2(.0);
     for(int j=0;j<9;j++){
       vec4 ring=wakes[j];
       if(ring.w<.01)break;
       vec2 delta=vp.xz-ring.xy;
       float r=length(delta);
       float dist=r-.129-ring.z*.86+.019*w;
       float fade=ring.w*(1.-smoothstep(.1,2.1,ring.z));
       float bump=exp(-dist*dist*43.)*fade;
       ripple+=delta/max(.013,r)*sin(dist*28.)*bump*.143;
       wake+=bump*(.31+.23*cos(30.*dist));
     }
     wake=sat(wake*(.23+noise2(uv*12.+time*.33)));
     n=normalize(n+vec3(ripple.x,0.,ripple.y));
     albedo=mix(albedo,vec3(.75,.87,.89),wake);
   }
   if(d<98.&&(hullSize[0].x>.0||washCount>1)){
     float churn=hullWater(vp,uv,n,albedo);
     float trail=propWash(vp,uv,n,albedo);
     bubbles=max(bubbles,max(churn,trail)*(1.-smoothstep(71.,98.,d)));
     n=normalize(n);
   }
   albedo=mix(albedo,vec3(.81,.897,.896),bubbles);
   bubbles=max(bubbles,wake);
   if(shallows&&!river)bubbles=max(bubbles,.944*(1.-smoothstep(.012,.144,stand)));
   float fres=pow(1.-sat(dot(-ray,n)),3.8);
   reflectivity=(.063+.88*fres)*(1.-edge*.67)*(1.-bubbles);
   spec=.139*(1.-bubbles);
 }
 // Evaluate the same ground cover at a joint and in the open. Preserve
 // the climate weights, wet gravel and village mowing on the edge.
 float clasts=0.;
 int finish=m;
 vec3 hardBase=albedo;
 if(earth>=0)m=earth;
 if(m>=27){
   // Gravel, compacted fines, dark earth, ferric clay and loose sand.
   vec3 grain=tex(4,uv*(m==27?.92:.35));
   vec3 tint=m==27?vec3(.429,.409,.351):m==28?vec3(.545,.457,.335):
     m==29?vec3(.351,.25,.151):m==30?vec3(.543,.257,.14):vec3(.751,.625,.419);
   clasts=m==27?1.:m==28?.26:0.;
   float rough=m==27?1.35:m==28?.47:m==31?.23:.84;
   float dust=.94+rough*(grain.g-.36+grit*1.45)+broad*.34;
   if(m==31)dust+=.055*sin(dot(uv,vec2(11.,3.))+broad*27.)*(1.-smoothstep(9.,33.,d));
   float damp=surfaceWet*smoothstep(.19,.55,broad+grit+grain.g*.32);
   albedo=tint*dust*(1.-damp*.39);
   if(earth<0){
     n=normalize(n+vec3(grain.r-.396,0.,grain.b-.2)*rough*.46);
     spec=.08*damp;
     reflectivity=(m==29||m==30)?.137*damp:.012*damp;
   }
 }else if(m==19){
   // Cover follows world coordinates across sectors. Existing fine noise
   // breaks up the transition without changing either end of the gradient.
   float zone=vc.r*255./64.,f=fract(zone);
   zone+=4.*f*(1.-f)*((broad-.23)*1.41+(grit-.07)*.84);
   if(zone<1.)albedo=tex(13,uv*.24)*vec3(1.32,1.38,1.47);
   if(zone>0.&&zone<2.)albedo=mix(albedo,tex(4,uv*.28),smoothstep(.0,1.,zone));
   if(zone>1.){
     vec3 lawn=tex(10,uv*.33)*vec3(.71,.87,.74),leaf=tex(4,uv*.31);
     vec3 turf=mix(lawn,leaf,smoothstep(.21,.36,broad));
     vec3 floorCover=mix(turf,mix(leaf,lawn,.22),smoothstep(2.,3.,zone));
     floorCover=mix(floorCover,turf*vec3(.62,.75,.75),smoothstep(3.,3.95,zone));
     albedo=mix(albedo,floorCover,smoothstep(1.,2.,zone));
   }
   if(vc.g+vc.b>.0){
     albedo*=max(.0,1.-vc.g-vc.b);
     if(vc.g>.0)albedo+=tex(2,uv*.18)*.77*vc.g;
     if(vc.b>.0)albedo+=tex(12,uv*.13)*vec3(1.14,1.24,1.36)*vc.b;
   }
 }else if(m==1||m==2||m==12||m==17||m==18){
   vec3 lawn=tex(10,uv*.33)*vec3(.71,.87,.74),leaf=tex(4,uv*.31);
   albedo=m==2?mix(leaf,lawn,.22):m==12?lawn*vec3(.72,1.,1.):mix(lawn,leaf,smoothstep(.21,.36,broad));
   if(villageTurf){
     // A faint roll to the sward on a mown strip. The surrounding
     // pasture varies in colour with longer seed heads and grazing.
     float tint=float(turfGrade&3)/3.;
     float stand=noise2(uv*.034);
     vec3 grass=turfGrade<4?mix(vec3(.357,.454,.197),vec3(.472,.523,.256),tint):
       mix(vec3(.396,.472,.213),vec3(.611,.594,.293),tint);
     float stripe=turfGrade<4?.038*sin(dot(uv,vec2(.951,2.28))):.0;
     albedo=mix(albedo,grass*(.37+.27*stand+1.11*lawn.g+stripe),.736);
   }
   if(m==18)albedo*=vec3(.62,.75,.75);
   if(m==17)albedo=mix(albedo,vec3(.52,.22,.07),grit*3.);
 }else if(m==6||m==8||m==7){
   albedo=m==8?tex(12,uv*.13)*vec3(1.14,1.24,1.36):m==7?tex(13,uv*.24)*vec3(1.32,1.38,1.47):tex(2,uv*.18)*.77;
   if(m==7&&band==255.&&abs(inkCell.b*255.-243.)<.5){
     float scald=noise2(uv*.074)+.37*noise2(uv*.53);
     float crack=1.-smoothstep(.012,.046,abs(scald-.62));
     albedo=mix(albedo,vec3(.778,.751,.695),.57+.24*scald-.34*crack);
     spec=.04+.17*wet;
   }
 }else if(m==16)albedo=tex(6,uv*.34);
 else if(m==0||m==9||m==10){
   albedo=tex(4,uv*.28);
   if(m==10){
     int code=band==255.?int(round(inkCell.b*255.)):128;
     float row=furrow(uv,code);
     float ridge=smoothstep(2.6,4.8,riverBank.x);
     if(code>=112&&code<128){
       // Ridges carry plants. Patches of bare soil show through and
       // long shadows break up the distant parallel lines.
       float crest=smoothstep(.05,.81,row+(broad-.23)*2.3+grit-.07);
       float coverage=smoothstep(.105,.337,broad+grit*.44);
       vec3 straw=code<120?vec3(.69,.54,.29):vec3(.321,.414,.196);
       float range=1.-smoothstep(42.,132.,d);
       vec3 crop=straw*(.32+albedo.g*.85+broad*.77);
       albedo=mix(albedo,crop,ridge*coverage*(.23+.39*mix(.38,crest,range)));
       albedo*=1.+ridge*(.064*row*range-.17*(1.-coverage));
     }else albedo*=.97+.21*row*ridge;
   }
   if(m==9)albedo*=.79;
 }
 // Colour the loose substrate before blending it onto the hard edge.
 // Explicit beds, salt flats, river shorelines and cut faces retain their
 // own material plans. A missing survey has no wash or mineral channels.
 if(band==255.&&!bank&&dot(sediment.rgb,vec3(1.))>0.){
   if(m==19||m==6||m==7){
     float sand=m==7?1.:m==19?(1.-smoothstep(.0,.24,vc.r))*max(.0,1.-vc.g-vc.b):0.;
     float rock=m==6?1.:m==19?vc.g:0.;
     float dryRock=rock*sediment.a;
     float coat=sand*(.41+.59*sediment.a)+dryRock;
     if(m==7&&abs(inkCell.b*255.-243.)<.5)coat=0.;
     if(coat>.005){
       float chip=(broad-.23)*2.85+(grit-.07)*2.7;
       vec3 bed=sedimentColour(sediment,chip);
       // Gravel lenses on a rock pavement, rippled fines on the lee face.
       float scarp=smoothstep(.28,.88,sediment.g+chip*.21);
       float fines=smoothstep(.0,.42,.553-sediment.g);
       bed*=1.+chip*.314-.19*dryRock*(.23+.77*scarp);
       float pavement=smoothstep(.06,.49,sediment.g+chip*.18);
       clasts=coat*sat(.21+.91*pavement+.27*sediment.r);
       if(quality>0&&d<162.){
         // Water combs the loose coloured strata into parallel rills.
         // Low-frequency survey gradients connect separate exposures.
         vec2 fan=mat2(.09375,-.15625,.0625,.3125)*macroUV;
         float fold=noise2(fan+vec2(3.17,5.31)*broad);
         float seam=smoothstep(.27,.39,fold)*(1.-smoothstep(.39,.47,fold));
         float lode=smoothstep(.37,.66,fold+chip*.27);
         float erosion=clasts*(1.-smoothstep(51.,162.,d));
         bed*=mix(vec3(1.),mix(vec3(.88,.83,.86),vec3(1.23,1.18,1.16),lode)*(.99-.21*seam),erosion);
         bed=mix(bed,vec3(.375,.305,.293),.47*erosion*smoothstep(.59,.76,fold-chip*.26));
       }
       // Drift lines, exposed fissures and pale gravel. Both repeat
       // vectors close on the same world period as the coarse material.
       if(d<80.){
         float eddy=noise2(macroUV*.71875);
         float drift=6.2831853*fract(dot(macroUV,windRipples))+34.*broad+3.5*grit+7.3*eddy;
         float wind=(sin(drift)+.29*sin(2.*drift-.79))*smoothstep(.02,.54,eddy);
         float flecks=tex(1,macroUV*.375+vec2(.14)*broad).r-.258;
         float detail=flecks*(.62+.89*scarp)+.071*wind*fines*(1.-smoothstep(4.,16.,d));
         if(quality>0){
           vec2 bedUV=mat2(.1875,.125,-.125,.1875)*macroUV+vec2(broad*.51,grit*.36);
           float crust=tex(12,bedUV).g;
           float pockets=smoothstep(.13,.67,scarp+.27*chip+.29*sediment.r);
           detail+=pockets*(1.17*(crust-.717)-.21*(1.-smoothstep(.39,.62,crust)));
         }
         bed*=1.+clamp(detail,-.47,.68)*(1.-smoothstep(12.,80.,d));
       }
       vec3 mineral=mix(bed,albedo*vec3(.8,.72,.61),.103+.14*scarp);
       albedo=mix(albedo,mineral,coat);
     }
     if(m==19)albedo*=mix(soilMoisture(sediment),vec3(1.),min(1.,coat+vc.b));
   }else if((m==1||m==2||m==18)&&!villageTurf)albedo*=soilMoisture(sediment);
 }
 if(clasts>.01&&quality>0&&d<48.&&band==255.&&!bank){
   // Two rotated repeats give a mix of coarse rubble and fine gravel.
   // Relief and occlusion use the same filtered, world-locked imprint.
   vec2 drift=vec2(.12*broad,.073*broad+.019*grit);
   vec2 stoneUV=mat2(.25,.15625,-.15625,.25)*macroUV+drift;
   float relief=texture(book,vec3(stoneUV,4.)).a-80./255.;
   float grains=texture(book,vec3(mat2(.59375,-.40625,.40625,.59375)*macroUV-drift,4.)).a-80./255.;
   float close=clasts*(1.-smoothstep(11.,48.,d));
   float bare=smoothstep(-.023,.27,relief);
   float dust=smoothstep(.12,.67,relief+.81*grit+grains*.33);
   float shade=1.+min(relief,0.)*.97+min(grains,0.)*.91;
   vec3 broken=mix(vec3(.56,.61,.68),vec3(1.26,1.34,1.4),dust);
   vec3 chips=mix(vec3(1.),broken,bare)*max(.47,shade+grains*.37);
   albedo*=mix(vec3(1.),chips,close);
   if(earth<0){
     vec3 dx=dFdx(vp),dy=dFdy(vp),a=cross(dy,n),b=cross(n,dx);
     float det=dot(dx,a),lift=relief*.017+grains*.006+grit*.032;
     vec3 face=normalize(max(abs(det),.0000007)*n-sign(det)*(a*dFdx(lift)+b*dFdy(lift)));
     n=normalize(mix(n,face,close*.79));
     spec+=surfaceWet*bare*.16*close;
   }
 }
 vec3 looseBase=albedo;
 if(earth>=0){albedo=hardBase;m=finish;}
 // Wet turf and exposed stone share a narrow band of dark, saturated
 // soil. Keep the true metre cell for footing, wakes and occlusion.
 if(shallows&&m!=5){
   float damp=smoothstep(-.17,.0,stand);
   albedo*=1.-.24*damp;
   if(quality>0)spec+=.042*damp;
 }
 // Retire the narrow lip before a pixel spans most of a metre.
 // Otherwise the far edge of a flooded flat appears as a jagged ridge.
 if(bank&&!river&&waterFootprint<.62){
   // A diagonal cell counts one neighbour at a convex corner and
   // three at a concave one. Both need the same contact colour.
   float outside=bankCover(inkCell.gb,uv);
   float shore=smoothstep(.0,.246,outside)*(1.-smoothstep(.13,.62,waterFootprint));
   bool inside=(groundRed>>3)==5||(shallows&&inkCell.b<125.5/255.);
   float waterSide=(inside?1.-outside:outside)+(broad-.23)*.53;
   float chips=.0;
   if(quality==0)chips=(grit-.07)*3.6;
   else if(d<30.)chips=(tex(4,uv*.625).r-.39)*(1.-smoothstep(11.,30.,d))*1.61;
   waterSide+=chips*.167;
   float lip=inkCell.b<125.5/255.?.0:smoothstep(.443,.584,waterSide);
   vec3 shingle=mix(vec3(.323,.318,.226),vec3(.188,.174,.122),smoothstep(.17,.424,waterSide));
   vec3 pool=mix(shingle,vec3(.137,.229,.207),lip);
   pool*=.71+1.46*broad+chips*(1.14-.51*lip);
   albedo=mix(albedo,pool,shore);
   if(quality>0){
     float skim=1.-sat(abs(ray.y));
     reflectivity=mix(reflectivity,.019+(.043+.67*skim*skim*skim)*lip,shore);
     spec=mix(spec,.058+.091*lip,shore);
   }else if(m==5){
     reflectivity*=1.-shore*(1.-lip);
     spec*=1.-shore;
   }
 }
 // Continue the last centimetres of bitumen over loose aggregate.
 // A hard change in the underlying colour reveals the pixel grid even
 // after the snow itself has been filtered.
 if(swept>.54&&band==255.&&m!=5&&
    (m==27||(subcell!=3&&subcell!=4&&abs(inkCell.b-129./255.)<.001))){
   vec3 coarse,fine,tar;
   vec3 shoulder=asphalt(uv,macroUV,coarse,fine,tar);
   albedo=mix(albedo,shoulder,smoothstep(.54,.89,swept+grit-.07));
 }
 bool rockTint=band==1.&&inkCell.b<.04;
 bool canyon=(m==6||m==7)&&inkCell.b>.63;
 bool rockSection=band==1.&&inkCell.b>.10;
 // The same alpha range stores either dip or depth. An island sea
 // cell can expose a dry cliff above its waterline. The original
 // material still identifies the sounding, even after m becomes rock.
 bool inclined=band>=211.&&band<255.&&(groundRed>>3)!=5&&m!=5&&!river;
 if(band==0.||inclined){
   int rock=int(mod(round(inkCell.r*255.),8.));
   // Interpolate exposure alone. Fetching the three RGB channels
   // together would bleed neutral blue or a cave's occlusion into it.
   float amount=0.;
   vec2 phase=vec2(0.);
   float span=min(float(size.x),128.);
   vec2 lattice=st*span-.5;
   vec2 f=fract(lattice);
   for(int j=-1;j<=2;j++)for(int i=-1;i<=2;i++){
     vec2 offset=vec2(i,j);
     ivec2 xy=ivec2((floor(lattice)+.5+offset)*float(size.x)/span);
     vec4 tap=texelFetch(splat,clamp(xy,ivec2(0),size-1),0);
     float a=round(tap.a*255.);
     vec2 ker=max(vec2(0.),vec2(1.)-abs(f-offset)*.5)*.5;
     float weight=ker.x*ker.y;
     if(a>=211.&&a<255.&&floor(tap.r*255./8.)!=5.){
       float angle=(a-210.5)*6.2831853/44.;
       phase+=vec2(cos(angle),sin(angle))*weight;
       amount+=tap.b*weight;
     }else amount+=(a==0.?tap.b:a==1.?1.:0.)*weight;
   }
   float cliff=smoothstep(.15,.55,1.-abs(n.y));
   vec3 before=n;
   vec3 point=vec3(worldXZ.x,vp.y,worldXZ.y);
   vec3 stone;
   if(inclined)stone=foldedSurface(point,n,bedPigment(rock),rock>=5?1.:0.,d,phase);
   else stone=outcrop(point,n,bedPigment(rock),rock>=5?1.:0.,d);
   float coat=amount+(1.-amount)*cliff*smoothstep(.02,.52,amount);
   float debris=.65*(noise2(uv*.25)-.5)+.35*(noise2(uv*1.5)-.5);
   float cover=smoothstep(.012,1.,coat+1.9*coat*(1.-coat)*debris);
   n=normalize(mix(before,n,cover));
   albedo=mix(albedo,stone,cover);
   spec=.064+.08*wet;
 }else if(rockSection){
   int pigment=int(mod(round(inkCell.r*255.),8.))-4;
   vec3 host=bedPigment(pigment);
   float openSky=sat((mask.b*255.-35.)/212.);
   shelter=1.-openSky;
   vec3 bedding=passageStone(vec3(worldXZ.x,vp.y,worldXZ.y),n,host,d,false);
   float fill=m==6?.12:m==7?.59:.71;
   vec3 rubble=tex(4,uv*.5).rgb*.92+tex(4,uv*1.47).rgb*.36;
   if(m==7)albedo=mix(rubble*host*1.29,albedo,pigment==1?.47:.12);
   albedo=mix(bedding,albedo,smoothstep(.61,.985,n.y)*fill);
   ao*=.83+.18*openSky;
   spec=.06+.09*shelter;
 }else if(band==2.){
   float ink=round(inkCell.b*255.);
   float theta=floor(ink/8.)*(6.2831853/32.);
   // Filter exposure, not categorical paint numbers. A rock/sand
   // contact must not become a terraced strip of grass and gravel.
   float span=min(float(size.x),128.);
   vec2 lattice=st*span-.5;
   vec2 f=fract(lattice);
   float amount=0.;
   vec3 exposure=vec3(0.);
   for(int j=-1;j<=2;j++)for(int i=-1;i<=2;i++){
     vec2 offset=vec2(i,j);
     ivec2 xy=ivec2((floor(lattice)+.5+offset)*float(size.x)/span);
     vec4 tap=round(texelFetch(splat,clamp(xy,ivec2(0),size-1),0)*255.);
     if(tap.a!=2.)continue;
     vec2 diff=abs(f-offset);
     vec2 kernel=max(vec2(0.),vec2(1.)-diff*.5)*.5;
     float value=kernel.x*kernel.y;
     float code=mod(tap.r,8.);
     amount+=mod(tap.b,8.)*value/7.;
     exposure+=vec3(code==1.?1.:0.,code==2.?1.:0.,code==3.?1.:0.)*value;
   }
   vec3 pos=vec3(uv.x,vp.y,uv.y);
   vec2 direction=vec2(cos(theta),sin(theta));
   float solid=max(exposure.x,max(exposure.y,exposure.z));
   float kind=exposure.z>0.?3.:exposure.y>0.?2.:1.;
   vec3 deposit=vec3(0.);
   if(solid<.999)deposit=driftSurface(pos,n,direction,amount,0.,d);
   if(solid>.001){
     vec3 exposed=driftSurface(pos,n,direction,amount,kind,d);
     deposit=mix(deposit,exposed,smoothstep(.08,.90,solid));
   }
   albedo=mix(albedo,deposit,smoothstep(.0,.56,amount));
   if(powder>.023)scour=windScour(uv,n,amount);
   spec=.056;
 }else if(rockTint){
   int pigment=int(inkCell.b*255.+.5);
   float cracks=noise2(uv*.27+vec2(.12,.57)*noise2(uv*1.4));
   if(pigment==1){
     float fold=sin(uv.x*.64+sin(uv.y*.093)*2.4+cracks*2.);
     float fracture=1.-smoothstep(.015,.09,abs(.47-cracks-.053*fold));
     vec3 basalt=mix(vec3(.137,.116,.14),vec3(.37,.284,.225),smoothstep(.36,.91,cracks));
     albedo=basalt*(.39+.29*cracks+grit+fold*.18+tex(2,uv*.36).r*.81)*(1.-.53*fracture);
     spec=.19+.41*wet;
   }else if(pigment==2){
     albedo=mix(vec3(.92,.878,.716),vec3(.74,.44,.183),smoothstep(.58,.96,cracks))*(.78+grit*1.7);
   }else if(pigment==3){
     float veins=smoothstep(.41,.49,abs(cracks-.5)+.41*(1.-abs(n.y)));
     vec3 ice=mix(vec3(.336,.51,.617),vec3(.61,.697,.716),.5*cracks+broad);
     albedo=mix(ice,vec3(.155,.397,.523),veins*.91)*(.87+grit);
     spec=.31;
   }else if(pigment==4){
     // Edges where the two closest frost centres compete. Wrap the
     // lattice on the renderer's 1024 m floating origin.
     vec2 q=uv*.125+vec2(noise2(uv*.0625),noise2(uv*.0625+vec2(38.,77.)))*.52;
     q+=(cracks-.5)*.128;
     float nearest=6.,second=6.;
     for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
       vec2 offset=vec2(i,j);
       vec2 key=mod(floor(q)+offset,128.);
       vec2 seed=.14+.72*vec2(hash2(key),hash2(key+vec2(23.2,79.3)));
       vec2 delta=offset+seed-fract(q);
       float r=dot(delta,delta);
       second=min(second,max(nearest,r));nearest=min(nearest,r);
     }
     float seam=1.-smoothstep(.01,.114,sqrt(second)-sqrt(nearest));
     float peat=noise2(uv*.03125)*.74+.26*cracks;
     vec3 heath=mix(vec3(.32,.346,.195),vec3(.52,.397,.248),smoothstep(.28,.76,peat));
     albedo=mix(heath,vec3(.217,.202,.15),seam*(.76-.37*cracks))*(.59+broad+grit*1.93+.18*cracks);
     albedo=mix(albedo,escarpment(vec3(uv.x,vp.y,uv.y),n)*.78,smoothstep(.11,.47,1.-abs(n.y)));
   }else if(pigment==5){
     float sand=sin(uv.x*12.+sin(uv.y*1.7)*2.1+3.*cracks);
     float crest=smoothstep(-.37,.41,n.x);
     vec3 dune=mix(vec3(.854,.641,.392),vec3(.619,.349,.198),crest);
     albedo=dune*(.73+grit+.26*cracks+.09*sand*(1.-smoothstep(8.,46.,d)));
   }else if(pigment==8||pigment==9){
     vec3 scree=tex(2,uv*.56);
     float streak=fbm(vec2(uv.x*.35+uv.y*.44,vp.y*.06)+cracks*.55);
     vec3 rubble=mix(vec3(.406,.356,.331),vec3(.775,.713,.621),smoothstep(.25,.69,streak));
     albedo=rubble*(.41+.55*scree+.43*cracks+grit*1.5)*(pigment==8?1.09:.81);
   }else{
     vec3 rock=pigment==6?vec3(.788,.42,.24):vec3(.461,.472,.51);
     vec3 face=vec3(worldXZ.x,vp.y,worldXZ.y);
     float vein=fbm(vec2(uv.x+.57*uv.y,vp.y)*.039);
     vec3 strataInk=strata(face+vec3(0.,vein*5.,0.),n,rock,0.,d);
     vec3 exposed=escarpment(face,n)*(pigment==6?vec3(1.34,.91,.62):vec3(.81,.87,.94));
     albedo=mix(exposed,strataInk,pigment==6?.54:.28)*(.65+.25*vein);
   }
 }
 else if(canyon&&m==6){
   const vec3 stone[5]=vec3[5](${Object.values(canyonStone).map(c=>'vec3('+(c>>16)+'.,'+((c>>8)&255)+'.,'+(c&255)+'.)/255.').join(',')});
   int rock=clamp(int(floor((inkCell.b*255.-162.)/8.)),0,9);
   vec3 pigment=stone[rock%5];
   vec3 wall=strata(vec3(worldXZ.x,vp.y,worldXZ.y),n,pigment,step(5.,float(rock)),d);
   vec3 dust=mix(pigment,vec3(.83,.69,.506),.31)*(.66+.87*tex(4,uv*.5).r);
   albedo=mix(wall,dust,smoothstep(.56,.96,abs(n.y)));
 }else if(canyon){
   vec3 dust=inkCell.b>.81?vec3(.823,.664,.478):vec3(.582,.436,.308);
   albedo=dust*(.56+.68*tex(4,uv*.5).r+.44*noise2(uv*2.));
 }else if(m==0||m==1||m==2||m==6||m==7||m==10||m==18||m==19){
   float cliff=smoothstep(.094,.411,1.-abs(n.y));
   if(cliff>.01){
     vec3 face=vec3(uv.x,vp.y,uv.y);
     if(m==6&&abs(inkCell.b-129./255.)<.001){
       float tide;
       vec3 ledge=seaRock(face,n,vec3(.44,.412,.39),d,tide);
       albedo=mix(albedo,ledge,cliff);
       spec+=.22*cliff*(1.-smoothstep(.1,1.32,tide));
     }else albedo=mix(albedo,escarpment(face,n),cliff);
   }
 }
 // Water leaves a dark stain on gravel below tufts of bank grass. Break
 // the edge at two scales so furrows and urban paving stop above the river.
 if(riverBank.x<3.9&&(m==0||m==1||m==2||m==9||m==10||m==18||m==19)){
   float rise=riverBank.x;
   float wetSilt=1.-smoothstep(.08,.77,rise+.13-broad*.76+grit*.51);
   float beach=1.-smoothstep(.54,3.29,rise+.46-broad*2.39+grit);
   vec3 gravel=tex(4,uv*.47)*vec3(.93,.842,.732);
   vec3 soil=mix(gravel,vec3(.139,.116,.083),wetSilt*.67);
   vec3 sod=tex(10,uv*.52)*vec3(.66,.71,.57);
   soil=mix(soil,sod,smoothstep(.66,2.29,rise+broad*2.58+grit-.44));
   if(villageTurf){
     float damp=rise+.171-broad*1.335+grit*.731;
     beach=1.-smoothstep(.183,1.28,damp);
     vec3 fringe=vec3(.794,.903,.87)+(.145*broad+.11*grit);
     albedo*=mix(fringe,vec3(1.),smoothstep(.42,2.78,damp));
   }
   albedo=mix(albedo,soil,beach);
   spec+=.079*wetSilt;
 }
 // Use one local stone pattern on both sides of a fractional
 // texel. Mixing a generic tile here revealed a second, smaller grid
 // at every slanted joint in cities with their own bond.
 if(paved>0.){
   vec3 ground=albedo;
   float roadSpec=spec,roadReflection=reflectivity;
   float enamel=(mask.b-128./255.)*2.;
   vec3 tint=enamel>0.?vec3(1.12,.684,.478):vec3(.443,.647,.626);
   albedo=tex(3,uv*.34)*mix(vec3(.94,.989,1.05),tint,abs(enamel));
   spec=surfaceWet*(.12+.21*abs(enamel));
   reflectivity=surfaceWet*.07;
   ${localPavers}
   albedo=mix(ground,albedo,paved);
   spec=mix(roadSpec,spec,paved);
   reflectivity=mix(roadReflection,reflectivity,paved);
 }
 // A thin film darkens porous paving before low patches start to
 // reflect the sky. Reuse the world-locked grain and the current
 // mirror, including its sky-only fallback on lower presets.
 if(surfaceWet>0.&&(paved>0.||(m>=24&&m<=26))){
   float exposed=m>=24&&m<=26?1.:paved;
   float damp=surfaceWet*exposed*smoothstep(.78,.97,n.y);
   float film=damp*smoothstep(.394-.19*surfaceWet,.47-.19*surfaceWet,broad+grit*.43);
   float grazing=1.-sat(dot(-ray,n));
   // Dark mortar takes up moisture but lacks a flat reflecting face.
   // Schlick weight for a thin water layer, scaled by film coverage.
   float square=grazing*grazing;
   float waterFresnel=.02+.98*square*square*grazing;
   float sheen=film*stoneFace;
   albedo*=1.-.17*damp-.22*film;
   spec+=.23*sheen;
   reflectivity+=sheen*(.052+.71*waterFresnel);
   n=normalize(mix(n,vec3(0.,1.,0.),sheen*.55));
 }
 if(earth>=0){
   // A few centimetres of fine soil settle between stones. Texture
   // variation follows the world, even while the sector origin moves.
   vec3 soil=tex(4,uv*(317./1024.));
   float edge=jointCoverage*(1.-jointCoverage)*4.;
   float weight=smoothstep(.08,.92,jointCoverage+edge*((soil.g-.31)*.48+(grit-.07)*.79));
   albedo=mix(looseBase,albedo,weight);
   albedo=mix(albedo,soil*(1.-surfaceWet*.26),.18*edge);
   spec*=weight;
   reflectivity*=weight;
   m=original;
 }
 if(hem.y>.0){
   albedo+=vec3(.28,.339,.374)*hem.y;
   spec+=.37*hem.y;
 }
 // A nearby geological mask stores exposure in blue. Sampling it as
 // road paint would draw a dotted line around the last dry texel.
 float marking=((band==255.&&mask.a<.999?inkCell.b:mask.b)-128./255.)*2.;
 float footprint=max(fwidth(st.x),fwidth(st.y))*float(size.x);
 if(!river&&!underBridge&&!riverCut&&!canyon&&!rockTint&&!rockSection&&!inclined&&band!=0.&&band!=2.&&m!=3&&m!=5&&m!=10&&!bank&&!villageTurf&&!laneTar&&abs(marking)>.012){
   float chip=noise2(uv*7.8)*.673+noise2(uv*32.)*.327;
   // Reconstruct the painted edge when a mask texel spans several
   // pixels. Keep fractional coverage on distant or fast-moving lines.
   float close=1.-smoothstep(.3,1.36,footprint);
   float line=mix(abs(marking),smoothstep(.218,.56,abs(marking)),close);
   float paint=line*(.818+close*(.44*smoothstep(.268,.493,chip)-.353));
   vec3 ink=marking>0.?vec3(.932,.682,.225):vec3(.925,.89,.766);
   paint*=1.-.81*fracture;
   albedo=mix(albedo,ink,paint);
   reflectivity*=1.-paint*.39;
 }
 if(reflectivity>.006){
   // Impact rings only disturb puddles and open water. The field is
   // world-locked, even when the renderer origin moves by a sector.
   if(quality>0&&d<32.&&rain>snow+.028){
     vec2 cell=mat2(2.75,1.,-1.,2.75)*uv;
     vec3 id=waterNoise(floor(cell));
     float phase=fract(time*(1.9+.84*id.z)+id.x);
     vec2 local=fract(cell)-(.238+.524*id.yz);
     float radius=length(local);
     float ring=1.-smoothstep(.0,.053,abs(radius-.195*phase));
     float amplitude=ring*(1.-phase)*(rain-snow)*(1.-smoothstep(6.,24.,d))*step(.417,id.x);
     n=normalize(n+vec3(local.x,.0,local.y)*amplitude*.69);
     albedo+=vec3(.087,.123,.129)*amplitude;
   }
   vec3 rr=reflect(ray,n);
   reflections=skyBase(rr)*.84;
   if(mirrorOn>.5){
     // Project a short distance along the reflected ray. A ripple then
     // moves the reflected image in camera space even when sailing west.
     // Cap the reach so piers stay attached to their feet at distance.
     float reach=m==5?min(d*(river?.29:.193),9.):.0;
     vec4 p=mirrorPV*vec4(vp+rr*reach,1.);
     if(p.w>.064){
       vec2 ru=p.xy/p.w*.5+.5;
       if(m!=5)ru+=n.xz*.82;
       // When fine normals filter out, keep a little of the broad chop
       // in the reflected outline. Drop it before the horizon aliases.
       else ru.y+=.012*mirrorRipple*smoothstep(.37,1.05,waterFootprint)*(1.-smoothstep(3.,7.,waterFootprint));
       float inImage=smoothstep(.0,.075,min(min(ru.x,ru.y),min(1.-ru.x,1.-ru.y)));
       // Rough paving elongates highlights vertically. Two bilinear
       // taps soften stair steps without an additional blur pass.
       vec3 reflectedScene;
       if(paved>0.||(m>=24&&m<=26)){
         vec2 spread=vec2(0.,.68/float(textureSize(mirror,0).y));
         reflectedScene=.5*(textureLod(mirror,ru-spread,0.).rgb+textureLod(mirror,ru+spread,0.).rgb);
       }else reflectedScene=textureLod(mirror,clamp(ru,0.,1.),0.).rgb;
       reflections=mix(reflections,reflectedScene,inImage*.92);
     }
   }
 }
 // The grid contains only nearby vehicle footprints. Reject other levels
 // of stacked roads and fade the patch when a car lifts away from the road.
 vec2 block=vp.xz-vehicleOrigin.xy;
 if(vehicleOrigin.z>0.&&d<114.&&max(abs(block.x),abs(block.y))<128.){
   ivec2 cell=ivec2(floor(block*.125))+16;
   ivec4 ids=ivec4(texelFetch(vehicleGrid,cell,0));
   float shade=0.;
   for(int i=0;i<4;i++){
     int id=ids[i];
     if(id==0)break;
     vec4 car=vehicleData(id);
     vec2 delta=vp.xz-car.xy;
     vec4 axles=vehicleData(id+2);
     float reach=max(3.625,axles.z+1.804);
     if(dot(delta,delta)>reach*reach)continue;
     vec4 plane=vehicleData(id+1);
     vec2 pos=vec2(dot(delta,car.zw),dot(delta,vec2(-car.w,car.z)));
     bool tipped=axles.w<0.&&plane.w>0.&&plane.z!=0.;
     float gap=abs(vp.y-plane.x-dot(pos,vec2(plane.y,tipped?0.:-plane.z)));
     if(gap>.79)continue;
     // Negative half-width marks a single-track vehicle. Keep the
     // contact patches on the centre line, including while leaning.
     if(axles.w<0.){
       vec2 tyre=vec2(min(abs(pos.x-axles.x),abs(pos.x-axles.y)),pos.y);
       vec2 frame=max(abs(pos)-vec2(axles.z*.56,-axles.w*.52),vec2(0.));
       float bike=(-1.25*axles.w+.078)*exp(-dot(frame,frame)*8.);
       bike+=.593*exp(-dot(tyre,tyre*vec2(35.,54.)));
       if(tipped){
         vec2 offset=pos-vec2(0.,sign(plane.z)*(plane.w+axles.w)*.51);
         vec2 body=max(abs(offset)-vec2(axles.z*.674,plane.w*.304),vec2(0.));
         bike=.719*exp(-dot(body,body)*11.);
         vec2 rubber=vec2(tyre.x,offset.y*.86+.117*sign(plane.z));
         bike+=.472*exp(-dot(rubber,rubber)*9.2);
       }else if(plane.w<0.){
         vec2 carEdge=max(abs(pos-vec2(-.193,1.014))-vec2(.493,.246),vec2(0.));
         bike+=.454*exp(-dot(carEdge,carEdge)*6.1);
         vec2 extra=pos-vec2(axles.x+.308,1.41);
         bike+=.514*exp(-dot(extra,extra)*32.);
       }
       shade=max(shade,bike*(1.-smoothstep(.146,.412,gap)));
       continue;
     }
     vec2 edge=max(abs(pos)-axles.zw,vec2(0.));
     float track=plane.w<0.&&pos.x>0.?0.:abs(plane.w);
     vec2 wheel=vec2(min(abs(pos.x-axles.x),abs(pos.x-axles.y)),abs(pos.y)-track);
     float local=.685*exp(-dot(edge,edge)*2.15)+.41*exp(-dot(wheel,wheel)*13.);
     shade=max(shade,local*(1.-smoothstep(.24,.79,gap)));
   }
   float cover=1.-min(.94,shade)*(1.-smoothstep(68.,114.,d));
   ao*=cover;
   reflections*=cover;
   spec*=cover;
 }
#else
 // Rigged characters, car bodies and props have a single material family.
 // Leave the entire static world surface library out of those programs.
 #if defined(MOTOR)
 const int m=37;
 finishCoach(matID,st,n,ray,albedo,shine,spec,emissive,opacity,ao);
 #elif defined(GEAR)
 const int m=46;
 #elif defined(VEHICLE) || defined(INFECTED) || defined(WILDLIFE) || defined(CITIZEN) || defined(TAILORED)
 const int m=37;
 #else
 int m=matID;
 // Rigid accessories use the same finishes as the street, but only
 // wood, fabric and metal. Avoid compiling the whole city for them.
 #if defined(COACH) || defined(DEBRIS) || defined(CAB_DASH)
  #define RIGID_TRIM
 #endif
 #if defined(CAB_DASH)
 // The dashboard uses cloth for hanging ornaments. Its other finishes
 // are metal, solid colours and the local channels in dashFragment.
 if(m==9){vec3 base=tex(9,st);albedo*=mix(vec3(dot(base,vec3(.3,.59,.11))),base,.49)/.692;}
 #elif !defined(WINDOW_PASS)
 if(m<14){
   vec3 base=tex(m,st);
   float v=dot(base,vec3(.3,.59,.11));
   float avg=m==0?.562:m==2?.38:m==5?.272:m==6?.387:m==7?.48:m==8?.526:m==9?.692:m==12?.69:m==13?.45:.41;
   albedo*=mix(vec3(v),base,.49)/avg;
   if(m==0||m==2||m==13||m==12||m==6){
     vec2 wall=vec2(dot(vec2(vn.z,-vn.x),worldXZ),vp.y);
     float w=fbm(wall*vec2(.175,.29));
     float stain=tex(12,wall*vec2(.185,.083)).r;
     float runoff=tex(2,wall*vec2(.36,.087)).g;
     if(m==0){
       // Lose some of the mortar contrast at distance. Add relief to the
       // illuminated edge of each course without changing the silhouette.
       albedo=mix(vc,albedo,.62-smoothstep(13.,94.,d)*.23);
       if(d<37.&&quality>0){
         float stepUV=1./float(textureSize(book,0).x);
         vec2 slope=vec2(tex(0,st+vec2(stepUV,0.)).g-v,tex(0,st+vec2(0.,stepUV)).g-v);
         n=normalize(n+(vec3(vn.z,0.,-vn.x)*slope.x+vec3(0.,slope.y,0.))*(1.-smoothstep(19.,37.,d))*.76);
       }
     }
     if(m==12||m==6){
       // Small pale reveals and painted thresholds used to inherit the
       // contrast of a whole weathered wall in a few centimetres.
       float finish=smoothstep(.123,.78,max(vc.r,max(vc.g,vc.b)));
       albedo=mix(albedo,vc,m==12?.27+.414*finish:.25+.326*finish);
     }
     if(m==13){
       float peel=smoothstep(.395,.69,1.06-stain*.62-w*.58);
       albedo=vc*(.71+stain*.37)*mix(vec3(1.),vec3(.89,.82,.72)*albedo/max(vc,vec3(.12)),peel*.45);
     }
     float damp=.59+w*.38+stain*.198+runoff*.24;
     if(m==0||m==13){
       // Vertical washes and pale repairs collect on the masonry.
       float streak=smoothstep(.464,.741,.81*w+.643*runoff-.193*stain);
       float salt=smoothstep(.618,.83,.69*stain+.415*runoff-.227*w);
       albedo=mix(albedo,vec3(.612,.557,.479),.215*salt);
       damp*=.972-.224*streak;
     }
     albedo*=m==12||m==6?mix(1.,damp,.632):damp;
   }
   if(m==5)spec=.11;
   if(m==7){
     float chalk=tex(12,worldXZ*.063).g;
     albedo=mix(albedo,vc,.181)*(.751+.34*chalk);
     spec=.064+.154*wet;
   }
 }
 #endif
 #if !defined(WINDOW_PASS) && !defined(RIGID_TRIM)
 if(m==14||m==16||m==17||m==18||m==24){
   vec4 a=texture(book,vec3(st,cutoutLayer(m,st)));
   if(a.a<.38)discard;
   if(m==24){
     vec2 uv=worldXZ*vec2(1.4,.96)+vp.y;
     float moss=fbm(uv*5.3)*.63+noise2(uv*32.)*.37;
     if(st.y>moss*.93||moss<.48)discard;
     albedo=vec3(.25,.256,.175)*(.54+moss);
   }
   albedo*=m==14?(.27+a.r*.89):(.38+a.g*.85);
   if(m==14||m==16||m==17){
     foliage=true;
     n=normalize(vec3(n.x,abs(n.y)+.26,n.z));
     ao=.677+.378*st.y;
     if(m==14){
       // The outward branch normal applies to both faces of a spray.
       // Flipping it with the camera swaps the lit side halfway through a turn.
       n=normalize(vec3(vn.x,abs(vn.y)+.119,vn.z));
       if(powder>.023&&st.x>7.5){
         // Fresh snow sits in clusters on the upper leaves. Sample in
         // world space across overlapping sprays and cut ends.
         float tuft=noise2(worldXZ*13.+vp.y*2.7);
         hedgeSnow=smoothstep(.33,.79,tuft*.64+a.r*.36+a.a*.16);
       }
       albedo*=mix(vec3(.71,.794,.846),vec3(1.075,1.039,.955),smoothstep(.04,.91,st.y));
     }
   }
 }
 ${cityFinish}
 if(m==${T.chainLink}){
   if(chainGap(st))discard;
   albedo=mix(albedo,vec3(.412,.265,.164),smoothstep(.48,.84,noise2(st*.86)));
   ao*=.69+.31*smoothstep(.0,1.3,st.y);
   spec=.32;
 }
 if(m==63){
   if(ironGap(st))discard;
   float rust=smoothstep(.55,.79,noise2(st*vec2(.29,3.3)));
   albedo=mix(albedo,vec3(.429,.246,.159),rust);
   ao*=.61+.39*st.y;
   spec=.29;
 }
 if(m==51){
   float x=abs(fract(st.x)-.5);
   float slat=hash2(vec2(floor(st.x),floor(vp.y*.14)));
   float point=1.-abs(fract(st.x)-.5)*.22;
   if(x>.357||st.y>point-slat*.034)discard;
   float chip=tex(13,st*vec2(.27,1.3)).g;
   vec3 timber=tex(6,vec2(st.y,st.x*.19));
   float flake=smoothstep(.35,.61,chip+slat*.24);
   albedo=mix(timber*vec3(.83,.692,.48),albedo*(.92+slat*.15),flake)*(.59+timber.g*.78);
   albedo*=.74+.25*smoothstep(-.23,.03,fract(st.x)-.39);
   ao*=.58+.42*smoothstep(.05,.49,st.y);
 }
 if(m==52||m==${T.fieldHedge}){
   vec2 coords=vec2(worldXZ.x+worldXZ.y*.57,vp.y-worldXZ.x*.13+worldXZ.y*.23);
   vec4 hedge=texture(book,vec3(coords*vec2(1.67,1.87),14.));
   float leaf=noise2(coords*11.)*.31+noise2(coords*24.)*.24+.45*hedge.r*hedge.a;
   // The dark interior remains behind the open leafy sprays.
   // Cutting through the core lets bright slits show along a lane.
   leaf=max(.074,leaf);
   hedgeSnow=smoothstep(.16,.73,leaf*.78+hedge.a*.27);
   albedo*=.52+leaf*1.13;
   if(m==${T.fieldHedge}){
     vec2 cell=vec2(dot(worldXZ,vec2(.34,.931)),vp.y+dot(worldXZ,vec2(.72,-.39)));
     float clump=noise2(cell*vec2(2.98,3.54));
     vec4 tips=texture(book,vec3(cell*vec2(1.84,2.015),14.));
     float leafy=tips.r*tips.a;
     albedo*=mix(vec3(.665,.761,.755),vec3(1.073,1.091,.899),clump)*(.875+.433*leafy);
     float relief=(clump-.5)*.44+.26*(leafy-.374);
     n=normalize(vec3(n.x+relief,abs(n.y)*.74+.39,n.z-relief));
   }
   ao*=.71+max(n.y,0.)*.33;
   foliage=true;
 }
 if(m==71){
   vec3 ink=tex(30,st);
   float dust=tex(13,st*vec2(1.62,4.31)).g;
   albedo*=ink*(.73+dust*.56);
   emissive=.22+.41*day+.148*shadow;
   spec=.085;
 }
 if(m==74){
   // Painted aluminium. Age accumulates in fine horizontal seams and
   // around the rivet heads. Distant shells filter down to their paint.
   vec2 q=st*vec2(1.121,4.2);
   vec2 cell=fract(q);
   float aa=min(.34,max(fwidth(q.x),fwidth(q.y)));
   float line=1.-smoothstep(.008,.021+aa,min(cell.y,1.-cell.y));
   vec2 h=vec2(min(cell.x,1.-cell.x),abs(cell.y-.136)*.293);
   float bolt=1.-smoothstep(.006,.012+aa*.087,length(h));
   float detail=1.-smoothstep(.073,.326,aa);
   float patina=tex(5,st*vec2(.38,.225)).g;
   float stain=tex(12,st*vec2(.57,.26)).b;
   albedo*=.722+.319*patina+.174*stain+detail*(.184*bolt-line*.236);
   reflectivity=.028+.134*pow(1.-sat(dot(-ray,n)),3.)+.091*wet;
   reflections=skyBase(reflect(ray,n));
   spec=.267+wet*.314;shine=.133;
 }
 if(m==76||m==77||m==78){
   if(trimGap(m,st))discard;
   if(m==76){
     float edge=fract(st.y*2.);
     float weather=tex(2,st*vec2(.251,.419)).g;
     float variation=hash2(vec2(.217,floor(st.y*2.)));
     albedo*=.539+.617*weather+.16*variation;
     albedo*=.84+.16*smoothstep(.032,.069,edge)+.071*smoothstep(.969,.99,edge);
   }else{
     float patina=tex(6,st*vec2(.431,.21)).g;
     albedo*=.721+.515*patina;
     ao*=.718+.282*(1.-st.y);
   }
 }
 if(m==75){
   float a=abs(fract(st.x)-.5);
   float bleed=min(.229,fwidth(st.x)*.32);
   albedo=mix(albedo,vec3(.938,.816,.572),smoothstep(.26-bleed,.276+bleed,a));
   albedo*=.584+.492*tex(9,st*.361).r+.09*sin(st.x*6.283);
 }
 if(m==73){
   // Bitumen felt in offset rolls, streaked by rain and patched with
   // mismatched tar. Suppress the seam frequency at long range.
   vec2 course=st*vec2(1.69,.339);
   float seed=noise2(vec2(floor(course.x),.74));
   vec2 edge=abs(fract(course+vec2(.5,seed+.5))-.5);
   vec2 w=min(fwidth(course),vec2(.21));
   vec2 seam=1.-smoothstep(-w,vec2(.024,.009)+w,edge);
   float blot=tex(13,st*.146).r;
   float grit=tex(1,st*.731).r;
   float mark=tex(5,st*vec2(.41,.133)).g;
   albedo=mix(albedo,vec3(.207,.219,.226),.61);
   albedo*=.759+.22*seed+.42*grit+.137*blot+.21*mark;
   albedo*=1.-.317*max(seam.x,seam.y)*(1.-smoothstep(.067,.21,w.x));
   float pool=wet*smoothstep(.338,.498,blot+.057*mark);
   albedo*=1.-.213*pool;
   spec=.067+.21*pool;
   float skim=1.-sat(dot(-ray,n));
   reflectivity=pool*(.054+.31*skim*skim*skim);
   if(pool>0.)reflections=skyBase(reflect(ray,n))*.84;
 }
 if(m==72){
   float seam=fract(st.y);
   float grain=tex(2,st*vec2(.88,.068)).g;
   float dirt=tex(13,st*vec2(.4,.033)).r;
   albedo*=.56+.35*grain+dirt*.49;
   albedo*=mix(1.,mix(.28,1.23,smoothstep(.04,.18,seam))-.39*smoothstep(.38,1.,seam),1.-smoothstep(.37,.94,fwidth(st.y)));
   spec=.24;
 }
 if(m==53){
   // Portrait sheets share a single 2x2 print plate, including the posters
   // inside rooms. Keep the letters readable even in shadow.
   vec3 ink=tex(25,st);
   albedo*=ink;
   emissive=.62+.51*day+.131*shadow;
 }
 ${shireMaterials}
 if(m==${T.greyTile}){
   // Paired cover and pan tiles. Each course drains straight down the
   // roof. Fade the relief before it aliases on the distant pitch.
   vec2 run=st*vec2(14.,11.);
   vec2 blur=fwidth(run);
   vec2 tile=fract(run);
   float endCap=smoothstep(.732,.99,tile.y)*(1.-smoothstep(.12,.66,blur.y));
   float side=sin((tile.x+.15)*6.2831853);
   float roll=cos(tile.x*6.2831853);
   float close=1.-smoothstep(.12,.83,blur.x);
   float rib=(.24*roll+.19*side)*close;
   float shade=tex(12,worldXZ*.066).g;
   float wear=tex(2,worldXZ*.474).g;
   albedo=vc*vec3(.95,1.,1.056)*(.81+.27*shade+.24*wear+rib-endCap*.381);
   spec=(.079+.34*wet)*(.782+rib);
 }
 if(m==55){
   vec3 tile=tex(26,st);
   float shade=tex(12,worldXZ*.061).g;
   vec3 fired=vc*tile*vec3(1.264,2.39,3.14);
   float grey=dot(fired,vec3(.33,.54,.13));
   float bloom=smoothstep(.456,.822,shade);
   albedo=mix(fired,grey*vec3(1.103,.995,.887),.25+.295*bloom)*(.726+shade*.347);
   spec=.069+wet*.29;
 }
 if(m==56){
   vec3 plank=tex(27,st*.786);
   float wear=tex(13,st*vec2(.263,.518)).r;
   float knots=smoothstep(.143,.36,plank.r-plank.b);
   albedo=mix(albedo,vec3(.732,.457,.271),knots*.55);
   albedo*=(.658+.573*wear)*(.135+plank.g*1.03);
   albedo=mix(albedo,vec3(.511,.465,.398),.29*smoothstep(.574,.821,wear));
 }
 if(m==57){
   float t=st.x*7.7,seam=abs(fract(t)-.5);
   float w=min(.237,fwidth(t)*.33);
   float fold=1.-smoothstep(.014-w,.042+w,seam);
   float rib=(1.-smoothstep(.084-w,.091+w,seam))*(1.-fold);
   float oil=tex(5,st*vec2(.828,.176)).r;
   float streak=tex(12,st*vec2(1.62,.211)).g;
   albedo*=.451+.743*oil+streak*.514+fold*.47-rib*.33;
   spec=.139+.18*wet;shine=.092;
 }
 if(m==58||m==59||m==60){
   vec2 q=st-.5;
   float grit=tex(5,st).r;
   if(m==58){
     vec2 uv=abs(q);
     float frame=max(uv.x,uv.y);
     float slots=abs(fract(st.x*10.)-.5);
     float gap=(1.-smoothstep(.274,.326,slots))*step(frame,.429)*step(.054,uv.y);
     albedo*=mix(.51+grit*1.52,.14,gap);
     albedo+=vec3(.113)*step(.139,slots)*step(slots,.226);
   }else if(m==59){
     float len=length(q);
     if(len>.496)discard;
     vec2 s=vec2(q.x+q.y,q.x-q.y)*13.;
     vec2 diamond=abs(fract(s)-.5);
     float dimple=smoothstep(.302,.488,max(diamond.x,diamond.y));
     float rings=step(.351,len)*(1.-step(.366,len))+step(.439,len)*(1.-step(.46,len));
     albedo*=.736+grit*1.02-.45*dimple*step(len,.406)-rings*.704;
     albedo+=vec3(.069)*step(.4,len)*step(len,.417);
   }else{
     if(max(abs(q.x),abs(q.y))>.453+grit*.14)discard;
     albedo*=.409+.89*tex(28,st).g+.367*grit;
   }
   spec=.23+.22*wet;shine=.064+.15*wet;
 }
 if(m==54){
   float edge=min(st.x,1.-st.x);
   float board=smoothstep(.074,.093,edge)*smoothstep(.044,.052,min(st.y,1.-st.y));
   float lip=smoothstep(.1,.98,fract(st.y*22.));
   albedo*=mix(1.,.41+lip*.61,board)*(.73+.68*tex(6,st).g);
 }
 if(m==50){
   vec3 a=abs(n);
   vec3 blend=pow(a,vec3(3.2));
   blend/=dot(blend,vec3(1.));
   vec3 q=vec3(worldXZ.x,vp.y,worldXZ.y);
   vec2 planeUV=vec2(q.x*.716+q.z*.548,q.y+q.z*.035-q.x*.132);
   vec3 pat=tex(2,q.yz*.46)*blend.x+tex(2,q.xz*.46)*blend.y+tex(2,q.xy*.46)*blend.z;
   float gravel=tex(4,planeUV*vec2(.63,1.91)).r;
   float strata=fbm(planeUV*vec2(.85,4.21)+pat.g*.31);
   float vein=smoothstep(.68,.78,strata);
   float crack=1.-smoothstep(.009,.033,abs(strata-.295));
   float detail=pat.g*.81+gravel*.56;
   float lichen=smoothstep(.43,.76,noise2(q.xz*3.6)+gravel*.65-.3)*sat(n.y-.16);
   albedo*=.29+detail*1.24+strata*.46+vein*.33-crack*.31;
   albedo=mix(albedo,vec3(.46,.435,.222)*(.47+detail),lichen*.74);
   ao=.49+.51*smoothstep(-.052,.78,st.y);
   spec=wet*.13;
   if(quality>0&&d<42.){
     // Screen derivatives of the rock height are projected onto its tangent plane.
     vec3 dx=dFdx(vp),dy=dFdy(vp);
     vec3 r1=cross(dy,n),r2=cross(n,dx);
     float signDet=dot(dx,r1);
     float dz=detail*.006+strata*.011-crack*.002;
     vec3 slope=sign(signDet)*(r1*dFdx(dz)+r2*dFdy(dz));
     n=normalize(max(abs(signDet),.0000007)*n-slope*(1.-smoothstep(14.,42.,d)));
   }
 }
 if(m==92||m==96){
   // Parquet blocks alternate their grain direction. Planks stagger their
   // end joints along the longer axis of each board.
   // Differentiate the continuous floor before rotating blocks and
   // randomising each board. A colour offset isn't a texture footprint.
   vec2 uv=st,dx=dFdx(st),dy=dFdy(st);
   if(m==92){
     vec2 square=floor(st/.54);
     if(mod(square.x+square.y,2.)>.5){uv=st.yx;dx=dx.yx;dy=dy.yx;}
     uv/=vec2(.54,.135);
   }else{
     uv/=vec2(1.83,.174);
     uv.x+=hash2(vec2(floor(uv.y),.43));
   }
   vec2 edge=min(fract(uv),1.-fract(uv))*vec2(m==92?.54:1.83,m==92?.135:.174);
   float aa=min(.04,.0008+.26*length(fwidth(st)));
   float seam=1.-smoothstep(.001,.003+aa,min(edge.x,edge.y));
   float board=hash2(floor(uv)+vec2(6.71,3.61));
   vec2 grainScale=vec2(.17,.4)/(m==92?vec2(.135,.54):vec2(.174,1.83));
   float oak=textureGrad(book,vec3(uv.yx*vec2(.17,.4)+board,6.),dx.yx*grainScale,dy.yx*grainScale).g;
   albedo*=mix(.74,1.07,board)*(.82+.48*oak)*(1.-.33*seam);
   spec=m==92?.143:.086;shine=.027;
 }
 if(m==93||m==95||m==97){
   // Glazed tiles, larger terrazzo slabs and the smaller bathroom tiles
   // share joint widths in metres. Walls have their own vertical UVs.
   vec2 grid=st/(m==97?vec2(.263,.174):m==95?vec2(.88):vec2(.431));
   vec2 edge=min(fract(grid),1.-fract(grid));
   float aa=min(.115,.001+.4*length(fwidth(grid)));
   float grout=1.-smoothstep(.006,.013+aa,min(edge.x,edge.y));
   float tile=hash2(floor(grid)+vec2(.15,.71));
   vec2 seed=st*vec2(3.,3.7);
   float chip=textureGrad(book,vec3(seed+tile,4.),dFdx(seed),dFdy(seed)).r;
   if(m==95){
     albedo*=(.726+.128*tile+.348*chip+.067*tex(2,st*.5))*(1.-.19*grout);
   }else{
     float check=mod(floor(grid.x)+floor(grid.y),2.);
     albedo*=.891+.094*tile+.123*chip;
     if(m==93){
       albedo*=mix(vec3(1.),vec3(.672,.747,.759),check);
       float inlay=1.-smoothstep(.124,.137+aa,edge.x+edge.y);
       albedo=mix(albedo,albedo*vec3(.27,.39,.443),inlay);
     }
     albedo*=1.-(m==97?.263:.32)*grout;
   }
   spec=.176;shine=.051;
 }
 if(m==94){
   vec2 block=floor(st/.572);
   float nap=tex(9,mod(block.x+block.y,2.)<.5?st:st.yx).g;
   albedo*=.71+.276*nap+.148*hash2(block);
 }
 if(m==98){
   albedo*=.966+.051*tex(13,st*.81).g;
   spec=.356;shine=.136;
 }
 if(m==99||m==100){
   float plaster=tex(13,st*1.51).r;
   albedo*=.876+.226*plaster;
   if(m==99&&st.y<.333){
     vec2 p=vec2(st.x*4.,st.y*3.);
     vec2 edge=min(fract(p),1.-fract(p));
     float bevel=min(edge.x,edge.y*1.63);
     float rib=smoothstep(.071,.094,bevel)-smoothstep(.098,.127,bevel);
     float inset=smoothstep(.137,.15,bevel);
     albedo*=vec3(.553,.518,.461)*(.999+.29*rib-.18*inset);
   }
   ao*=.55+.45*smoothstep(0.,.088,min(st.y,1.-st.y));
 }
 if(m==101){
   vec2 edge=min(st,1.-st);
   float trim=min(edge.x,edge.y);
   vec2 rep=abs(fract(st*vec2(7.,5.))-.5);
   float motif=abs(rep.x+rep.y-.296);
   vec2 centre=abs(st-.5);
   float diamond=centre.x+centre.y;
   float ridge=abs(diamond-.269);
   float thread=tex(9,st*vec2(3.,2.)).r;
   float pattern=trim<.083?step(.44,fract(trim*56.)):
      max(1.-smoothstep(.023,.041,motif),1.-smoothstep(.009,.016,ridge));
   vec3 dye=mix(albedo,vec3(.657,.306,.157),1.-smoothstep(.161,.173,diamond));
   albedo=mix(dye,vec3(.854,.68,.427),pattern*.78)*(.49+.62*thread);
 }
 if(m==${T.partitionGlass}){
   // Thin internal glass shares the opaque room batch. Retain a sparse
   // ordered sample of highlights, without drawing the whole room twice.
   float pane=mod(floor(gl_FragCoord.x)+3.*floor(gl_FragCoord.y),9.);
   if(pane>0.)discard;
   albedo*=.83+.16*cos(st.x*4.5+st.y*4.);
   spec=.68;shine=.29;
 }
 if(m==102){
   albedo*=.83+.15*tex(13,st*.997)+.088*sin(st.x*149.37);
   spec=.25;shine=.1;
 }
 if(m==40){
   vec3 paper=tex(13,st);
   float band=abs(fract(st.x*16.)-.5);
   float trim=smoothstep(.273,.284,st.y);
   float stain=fbm(vec2(st.x*3.,st.y*1.4)+worldXZ*.17);
   albedo*=(.55+.28*paper)*(.99-.081*step(.388,band))*mix(vec3(.39,.47,.43),vec3(1.),trim);
   albedo*=.72+.36*smoothstep(.15,.66,stain);
   ao*=.48+.52*smoothstep(0.,.147,min(st.y,1.-st.y));
 }
 if(m==45){
   float wear=fbm(worldXZ*.45);
   albedo*=.76+.147*wear+.104*tex(2,worldXZ*.25);
 }
 if(m==41||m==42||m==43||m==44){
   bool shop=m==43||m==44;
   vec3 tile=shop?tex(3,worldXZ*.25)*1.45:tex(6,worldXZ*.25)*1.89;
   albedo*=.24+tile;
   if(m==41||m==44){
     vec2 end=min(st,1.-st);
     float zone=smoothstep(.0,.19,min(end.x,end.y));
     ao*=1.-zone*.52;
   }
   spec=.08;
 }
 #endif
 #ifndef RIGID_TRIM
 // Both ordinary and damaged panes use the transparent window pass.
 vec2 paneUV=st;
 float dress=-1.;
 if((m==15||m==23||m==38||m==39||m==61)&&st.x<-.5&&st.y<-.5){
   vec2 tag=floor(-st*.5-.25);
   dress=dot(tag,vec2(1.,16.));
   paneUV+=2.*(tag+1.);
 }
 if(m==61){
   // Thin triangular splinters cling to the edges of the damaged sash.
   vec2 nearEdge=min(paneUV,1.-paneUV);
   float slot=min(nearEdge.x,nearEdge.y);
   float edge=nearEdge.x<nearEdge.y?paneUV.y:paneUV.x;
   float n0=edge*17.+vc.b*11.;
   float jag=(.04+.15*hash2(vec2(floor(n0),vc.b)))*abs(fract(n0)-.63);
   float depth=.009+jag;
   if(slot>depth)discard;
   vec3 ref=reflect(ray,n);
   float glint=1.-smoothstep(.0,.008,depth-slot);
   albedo=vec3(.263,.394,.439)+glint*vec3(.62,.7,.74);
   reflections=skyBase(ref);reflectivity=.37;spec=.62;shine=.54;opacity=.61+glint*.39;
 }
 if(m==15||m==23||m==38||m==39){
   if(!gl_FrontFacing&&(m==38||m==39||m==15))discard;
   bool openRoom=m==38||m==39;
   float patternId=max(0.,floor(dress/256.));
   dress-=patternId*256.;
   bool shop=m==23||m==39;
   float edge=min(min(paneUV.x,1.-paneUV.x),min(paneUV.y,1.-paneUV.y));
   // Each frame has a constant tint. A second layer slides behind the
   // glazing, so the curtains and reflections move at different depths.
   float seed=hash2(floor(vc.xy*255.+.5))+vc.b*3.239;
   seed=fract(seed);
   vec2 quadrant=vec2(step(.44,seed),shop?0.:1.);
   vec3 old=tex(15,clamp(paneUV,.013,.987)*.5+quadrant*.5);
   vec3 rr=reflect(ray,n);
   vec2 away=vec2(dot(rr,vec3(n.z,0.,-n.x)),rr.y);
   // Project the view through the reveal, then a little further onto
   // the curtains. Both depths stay attached to the sash in motion.
   float facing=sat(-dot(n,ray));
   vec2 stepIn=away/max(.32,facing);
   vec2 recess=paneUV+stepIn*(shop?.027:.071);
   vec2 roomUV=recess+stepIn*(.034+.057*seed);
   float dirt=tex(2,paneUV*vec2(1.86,.4)+seed).r;
   float aa=min(.031,.5*max(fwidth(paneUV.x),fwidth(paneUV.y)));
   float frame=1.-smoothstep(.02-aa,.032+aa,edge);
   float sash=shop?.008:.013;
   float crossbar=min(abs(paneUV.x-.5),abs(paneUV.y-.61));
   if(shop&&dress>0.){
     // The etched salon light, jewellery display and café transom
     // share a single window quad. A broken pane loses all three.
     if(dress==1.)crossbar=abs(paneUV.y-.794);
     else if(dress==2.)crossbar=min(abs(paneUV.y-.835),abs(abs(paneUV.x-.5)-.387));
     else{
       crossbar=abs(paneUV.y-.741);
       if(paneUV.y>.741)crossbar=min(crossbar,abs(fract(paneUV.x*6.+.5)-.5)/6.);
     }
   }
   if(!shop&&seed<.42)crossbar=min(crossbar,abs(abs(paneUV.x-.5)-.25)*1.64);
   float casement=0.;
   if(patternId>0.){
     // Keep the sash visible after the room mesh streams out. Leading,
     // glazing bars and transom all release with the broken light.
     float panes=mod(patternId-1.,3.)+2.;
     vec2 section=paneUV*vec2(panes*2.,shop?5.:4.);
     vec2 strips=patternId<4.?vec2(section.x+section.y,section.x-section.y):section;
     vec2 lead=abs(fract(strips+.5)-.5);
     float resolve=1.-smoothstep(.009,.029,aa);
     sash=(patternId<4.?.0047:.0068)*resolve;
     crossbar=min(lead.x,lead.y)/max(4.,panes*2.)+.092*(1.-resolve);
     float mullion=abs(fract(paneUV.x*panes+.5)-.5)/panes;
     float joint=min(mullion*panes*.44,abs(paneUV.y-(shop?.77:.671)));
     casement=1.-smoothstep(.014-aa,.022+aa,joint);
   }
   float clear=(1.-frame)*(1.-casement)*smoothstep(sash*.64-aa,sash+aa,crossbar);
   float value=roomUV.y;
   float type=fract(seed*8.91);
   vec3 room=mix(vec3(.044,.058,.069),vec3(.257,.228,.195),type);
   room*=.37+.68*smoothstep(.01,.73,1.-value);
   ${roomDepthFinish}
   if(!shop&&dress>=0.){
     ${shadeFinish}
   }else if(!shop&&seed>.276&&seed<.71){
     float w=.13+type*.27+.31*abs(value-.41);
     float x=min(roomUV.x,1.-roomUV.x)+(.5-seed)*.198*(roomUV.x-.5);
     float fold=.73+.214*sin(53.*roomUV.x+seed*9.+value*.94);
     vec3 cloth=mix(vec3(.55,.422,.302),vec3(.727,.696,.621),step(.472,seed));
     room=mix(room,cloth*fold,1.-smoothstep(w-.019-aa,w+.019+aa,x));
   }else if(seed>=.71){
     float bands=fract(value*22.);
     float slat=(bands-.5)*(1.-smoothstep(.004,.023,aa));
     vec3 blind=mix(vec3(.461,.427,.321),vec3(.595,.591,.56),type);
     float end=.092+type*.726;
     room=mix(room,blind*(.744+slat*.537),smoothstep(end-aa,end+.016+aa,value));
   }
   vec2 reveal=min(recess,1.-recess);
   float opening=min(reveal.x,reveal.y);
   float jamb=smoothstep(.014-aa,.026+aa,opening);
   float contact=smoothstep(.017,.144,min(edge,opening));
   vec3 lining=mix(vec3(.109,.093,.078),vec3(.461,.429,.364),1.-smoothstep(-.012,.031,recess.y));
   vec3 glass=mix(lining,mix(room,old,shop?.29:.116),jamb)*(.51+.49*contact);
   float glancing=1.-facing;
   float tint=clamp(.061+glancing*glancing*.663+paneUV.y*.079+wet*.047+.079*type,.08,.79);
   float reflectedEdge=noise2(away*vec2(9.,2.))+(.5-type)*.15;
   vec3 groundTint=vec3(.147,.154,.153)*(.4+.6*day);
   vec3 glow=mix(groundTint,skyBase(rr),smoothstep(.025,.37,rr.y+reflectedEdge*.22));
   glow*=(.61+.35*reflectedEdge)*(.82+.18*contact);
   float dirtEdge=(1.-smoothstep(.0,.14,edge))*.28+dirt*.169;
   float fade=1.;
   if(openRoom){
     fade=quality==0?smoothstep(7.,12.,d):smoothstep(12.,19.5,d);
     opacity=mix(.093+dirtEdge+tint*.79,1.,fade);
     opacity=mix(1.,min(opacity,1.),clear);
     glass=mix(vec3(.192,.263,.283)+dirt*.12,glass,fade);
   }
   vec3 casing=mix(vec3(.589,.483,.369),vec3(.819,.78,.702),type)*(.62+dirt*.48);
   if(patternId>0.)casing=mix(patternId<4.?vec3(.146,.145,.131):casing*.752,casing,casement);
   albedo=mix(casing,glass*(.78+vc.r*.354),clear);
   reflectivity=clear*tint;
   reflections=glow;
   if(vc.g<.43&&vc.r<.35){
     albedo=mix(vec3(.126,.159,.164),vec3(.099,.28,.324)*(.81+seed*.24),clear);
     reflectivity=clear*(.595+tint*.30);reflections*=vec3(.64,.81,.915);
   }
   if(shop&&dress>0.){
     // Use distance to the printed lines so both fine bands fade
     // cleanly down the street. Keep sightlines open at eye height.
     float bar=.0;
     vec3 enamel=vec3(.894,.815,.61);
     if(dress==1.){
       float edgeY=abs(paneUV.y-.376);
       float frost=(1.-smoothstep(.341-aa,.355+aa,paneUV.y))*clear;
       albedo=mix(albedo,vec3(.545,.668,.622),frost*.31);
       opacity=mix(opacity,.65,frost*(1.-fade));
       bar=abs(edgeY-.013);
     }else if(dress==2.){
       float jewel=abs(abs(paneUV.x-.5)*1.35+abs(paneUV.y-.844)-.096);
       bar=min(jewel,abs(paneUV.y-.164));
       enamel=vec3(.819,.601,.333);
     }else{
       bar=abs(paneUV.y-.274);
       enamel=vec3(.73,.498,.291);
     }
     float line=(1.-smoothstep(.002-aa,.009+aa,bar))*clear;
     albedo=mix(albedo,enamel,line);
     opacity=mix(opacity,1.,line);
   }
   spec=.49*clear;shine=(.05+paneUV.y*.093)*clear;
   if(seed>(vc.r>.917?.69:.882)&&clear>.01){
     float lamp=(1.-day)*fade*clear;
     reflectivity+=lamp*.422;
     reflections=mix(reflections,vec3(1.,.471,.124)*(.51+room.r),lamp);
   }
 }
 #endif
 #ifdef WINDOW_PASS
 if(m==${T.lancet}){${lancetGlass}}
 if(m==${T.officeGlass}){
   ${officeReflection}
 }
 if(m==${T.stairGlass}){
   // Light grazes the polished plane more strongly as it turns away.
   // Reuse the existing room and sky lighting. No extra scene capture.
   vec3 r=reflect(ray,n);
   float skim=pow(1.-clamp(abs(dot(n,ray)),0.,1.),3.);
   float glint=1.-smoothstep(.0,.074,abs(r.x*.39+r.y*.668+r.z*.415-.389));
   opacity=.086+.253*skim+.066*glint;
   reflections=mix(vc*.68,skyBase(r),.42);
   reflectivity=.174+.421*skim+.106*glint;
   spec=.51;shine=.39;
 }
 if(m==104){
   // The same spray resolves into a wake on the water and mist above it.
   float r=length(st);
   if(r>1.)discard;
   bool mist=abs(n.y)<.5;
   vec2 drift=mist?vec2(0.,time*.86):vec2(0.);
   float plume=noise2(st*3.1-drift+time*.23);
   float fleck=noise2(st*11.-drift*2.1+plume*2.2+time*.39);
   float ring=sin(r*24.-time*4.7+plume*5.);
   float edge=1.-smoothstep(.19,1.,r+.19*(.5-plume));
   opacity=edge*(mist?.44:.86)*sat(.13+fleck*.87+plume*.41+.21*ring);
   if(opacity<.026)discard;
   albedo*=.84+.23*fleck;
   spec=.18;
 }
 #endif
 #ifndef WINDOW_PASS
 if(m==19){
   albedo*=tex(m,gl_FrontFacing?st:vec2(1.-st.x,st.y));
 }
 if(m==22||m==21||m==20){
   albedo*=tex(m,st)*(m==22?1.8:1.96);
 }
 if(m==${T.needlework}){
   ${needlework}
 }
 // Planed oak has no mortar lines or repeated plank seams. Across the
 // tread uv.x follows the grain. Darken the sheltered joint at the back.
 ${stairFinishes}
 if(m==26){
   spec=.6;shine=.22;
   albedo*=.56+tex(2,st*.65).r;
 }
 if(m==27||m==${T.harbourLamp})emissive=1.15;
 // Electronics have vertex-painted displays. Neon advertisements sample
 // the sign atlas and architectural screens use cut-out geometry.
 if(m==${T.display})emissive=.984+.187*(1.-day);
 if(m==28){
   spec=.36;
   albedo*=.7+.64*tex(2,st*.41).r;
   shine=.055;
 }
 if(m==29)albedo*=.28;
 #ifndef RIGID_TRIM
 ${signalGlass}
 if(m==30)emissive=steadyLights>.5?.92:.4+.96*smoothstep(.23,.5,sin(time*3.6));
 if(m==31){shine=.45;spec=.38;}
 if(m==35){
   // Sample continuously over the entire deck. Local ribbon coordinates
   // restart at each mitre and would repeat the same wear every few metres.
   vec2 road=worldXZ*.1953125;
   vec3 chips=tex(1,road*2.);
   vec3 coarse=tex(11,road*.25);
   vec3 tar=tex(28,road+coarse.gb*.057);
   float grain=.37+coarse.r*1.13+chips.g*.86;
   albedo=mix(vc*.8,tar,.53)*grain*(.88+.215*noise2(road*3.));
   n=normalize(n+vec3(chips.r-.274,0.,chips.b-.182)*.114);
   spec=.068+wet*.12;
 }
 if(walkOrigin.w>.5&&(m==3||m==35)&&n.y>.82&&d<18.&&abs(vp.y-walkOrigin.y)<.57){
   float dry=walkAxis.w>.0?walkDry(vp):0.;
   float visible=1.-smoothstep(12.,18.,d);
   float exposed=(1.-dry)*visible;
   albedo*=1.-.254*wet*exposed;
   spec+=wet*visible*(m==3?.169*(1.-dry):-.12*dry);
   deckSnow=powder*exposed;
 }
 if(m==114||m==115){
   shelter=1.-st.x;
   albedo=passageStone(vec3(worldXZ.x,vp.y,worldXZ.y),n,vc,d,m==115);
   ao=m==115?.89:.76+.22*st.y;
   spec=m==115?.59:.048+.09*shelter;
 }else if(m==${T.seaCliff}){
   float tide;
   albedo=seaRock(vec3(worldXZ.x,vp.y,worldXZ.y),n,vc,d,tide);
   spec=.038+.21*wet+.32*(1.-smoothstep(.1,1.32,tide));
 }else if(m==107||m==108){
   albedo=strata(vec3(worldXZ.x,vp.y,worldXZ.y),n,vc,m==108?1.:0.,d);
   ao*=.64+.36*smoothstep(0.,.19,st.y);
   spec=.032+wet*.21;
 }
 if(m==105){shine=.38;spec=.57;}
 if(m==109){shine=.14;spec=.21;}
 if(m==111){
   // Four-metre pours in quay space. Fade subpixel joints rather than
   // sharpening their edges as the camera approaches the horizon.
   vec2 aa=max(fwidth(st),vec2(.0003));
   vec2 edge=abs(fract(st+.5)-.5);
   vec2 seam=(1.-smoothstep(vec2(.001),.002+aa,edge))*min(.006/aa,1.);
   float joint=max(seam.x,seam.y);
   float grain=tex(12,st).r-.69;
   float wash=tex(2,st*.24).r-.38;
   float pour=hash2(floor(st))-.5;
   albedo=vc*(1.+.54*grain+.42*wash+.092*pour-.39*joint);
   spec=.035+.17*wet;
 }
 if(m==112){
   // Plate courses and wash from the scuppers. The U offset follows
   // the uncut ship edge beyond the current streamed sector.
   vec2 plate=st*vec2(.143,.5);
   vec2 aa=max(fwidth(plate),vec2(.0001));
   vec2 lines=(1.-smoothstep(vec2(.001),.003+aa,abs(fract(plate+.5)-.5)))*min(.01/aa,1.);
   float salt=tex(12,st*.15).r;
   float run=tex(5,st*vec2(.6,.046)).r;
   float foot=1.-smoothstep(.0,1.32,st.y-.75*salt);
   float drip=smoothstep(.44,.78,run)*(.26+.74*foot);
   albedo=vc*(.93+.14*salt+.086*(hash2(floor(plate))-.5)-.17*max(lines.x,lines.y));
   albedo=mix(albedo,vec3(.42,.23,.14),.6*drip+.17*foot);
   spec=.17;shine=.046;
 }
 if(m==110){
   vec2 cell=st*vec2(6.,12.),aa=max(fwidth(cell),vec2(.001));
   vec2 edge=abs(fract(cell+.5)-.5);
   vec2 wire=1.-smoothstep(vec2(.006),.008+aa,edge);
   float grid=max(wire.x,wire.y)*(1.-smoothstep(.33,.95,max(aa.x,aa.y)));
   albedo=vc*(.87+.19*hash2(floor(cell)))+grid*vec3(.19,.22,.24);
   reflections=skyBase(reflect(ray,n));
   reflectivity=.12+.53*pow(1.-sat(dot(-ray,n)),3.);
   spec=.61;shine=.49;
 }
 if(m==103){
   // UVs run across the crest in metres and downhill in travel time.
   // A parcel stretches into a streak as the sheet gathers speed.
   vec2 flow=vec2(st.x,st.y-time);
   float curl=noise2(flow*vec2(1.6,2.9));
   float flute=noise2(vec2(flow.x*8.+curl,flow.y*4.5));
   float spray=noise2(flow*vec2(17.,12.)+flute);
   float froth=smoothstep(.31,.98,.63*flute+.24*curl+.35*spray);
   albedo=mix(vc*.76,vec3(.93,.98,.98),froth);
   n=normalize(n+vec3(curl-.5,spray-.5,flute-.5)*.25);
   reflections=skyBase(reflect(ray,n));
   reflectivity=.24*(1.-froth);
   spec=.48;shine=.33;
 }
 if(m==62||m==106){
   vec2 w=m==106?st*4.3:worldXZ*.74;
   vec2 ripple=vec2(noise2(w*3.7+time*.53),noise2(w.yx*4.12-time*.44))-.5;
   float wind=sin(19.36*w.x+7.4*w.y-time*1.64+ripple.y*3.4);
   n=normalize(n+vec3(ripple.x+.34*wind,0.,ripple.y)*(.14+.13*rain));
   albedo*=.72+.21*wind+.43*noise2(w*8.+ripple*.81);
   reflections=skyBase(reflect(ray,n));
   reflectivity=.19+.62*pow(1.-sat(dot(-ray,n)),2.4);
   shine=.56;spec=.56;
   if(m==106){
     // Refracted gravel at the bank. Spread broken rings from the
     // impact point, which always maps to the upstream edge (0,-1).
     vec2 bed=st+ripple*.041;
     float rim=smoothstep(.49,1.07,length(bed));
     vec3 gravel=tex(4,bed*2.45)*vec3(.64,.78,.67);
     albedo=mix(albedo,gravel,rim*.69);
     float radius=length(bed+vec2(0.,1.));
     float eddy=sin(radius*42.-time*4.8+noise2(st*12.)*3.2);
     float spray=noise2(st*27.+time*.59+ripple);
     float foam=(1.-smoothstep(.02,.88,radius))*sat(.27+.24*eddy+.61*spray);
     albedo=mix(albedo,vec3(.79,.91,.92),foam);
     reflectivity*=1.-foam;
   }
 }
 #endif
 #ifndef RIGID_TRIM
 if(m==79){
   // Enamel public clocks run on the same minutes as the sky and HUD.
   ${clockFace}
   albedo=mix(vec3(.997,.846,.601),vec3(.086,.145,.15),ink);
   emissive=(1.-ink)*(.42+.36*(1.-day));
   spec=.23;
 }
 #endif
 #ifndef RIGID_TRIM
 if(m==33||m==85){
   float rows=float(textureSize(signs,0).y);
   vec2 uv=vec2(st.x,1.-(1.-st.y)*(${signWidth}./rows));
   albedo=texture(signs,uv).rgb;
   if(m==85)emissive=.984+.205*(1.-day);
 }
 if(m==34)albedo*=tex(9,st)*1.27;
 #endif
 #endif
 #endif
 ${dashFragment}
 #ifdef COACH
 if(m==47){
   vec2 cell=vec2(mod(fittings.x,8.),15.-floor(fittings.x/8.));
   albedo=texture(plates,(cell+clamp(st,.016,.984))/vec2(8.,16.)).rgb;
   albedo*=.71+.64*tex(2,st*.53).r;
 }else if(m==48){
   float brake=mod(fittings.z,2.);
   albedo=vec3(1.,.101,.045)*(.84+.16*step(.5,fract(st.y*8.)));
   emissive=(.29+.19*step(1.5,fittings.y)+brake*1.18)*(1.-smoothstep(.41,.74,crease));
   albedo*=1.-.81*smoothstep(.41,.79,crease);
 }else if(m==49){
   if(fittings.y>1.5){albedo=vec3(1.,.94,.75);emissive=1.39;}
   else spec=.39;
 }else if(m>=68&&m<=70){
   int bit=m==68?4:m==69?8:16;
   if((int(fittings.z)&bit)!=0){
     albedo=m==70?vec3(.928,.968,1.):vec3(1.,.536,.064);
     emissive=1.426;
   }
 }
 #endif
 #ifdef VEHICLE
   float vehicle=step(1.,vehicleInfo.x);
   #ifdef CABIN
    if(abs(vehicleInfo.z)>1.5){
      float t=sat((rest.y-rails.x)/(rails.y-rails.x));
      float leading=mix(carDoor.y,sideWindows.w+.047,t);
      float trailing=mix(carDoor.x,max(sideWindows.y-.057,carDoor.x-.062),t);
      float edge=min(min(rest.y-carDoor.z,rails.y+.035-rest.y),min(rest.x-trailing,leading-rest.x));
      bool both=vehicleInfo.z>3.5;
      bool door=(both?abs(rest.z):rest.z*sign(vehicleInfo.z))>.54&&edge>0.;
      if(door!=(!both&&abs(vehicleInfo.z)>2.5))discard;
    }
    float opening=vehicleInfo.x>1.5?windowOpening(rest):-1.;
    #ifdef GLAZING
      if(opening<=0.)discard;
    #else
      if(opening>0.)discard;
    #endif
   #endif
   #ifndef DISTANT
    vec3 body=texture(vehiclePaint,st).rgb;
    // Leave glass and chrome highlights intact. Preserve rust while
    // making faded enamel and intact paint distinct between cars.
    float enamel=smoothstep(.158,.49,max(body.g,body.r))*(1.-smoothstep(.68,.9,min(body.b,body.r)));
    vec3 lacquer=mix(body,vec3(dot(body,vec3(.34,.51,.15))),enamel*.36);
    albedo=lacquer*mix(vec3(1.),vc,.39+enamel*(.493+vehicle*.096));
   #endif
   float glass=smoothstep(.82,1.07,rest.y)*(1.-smoothstep(.23,.49,albedo.r))*step(.7,1.-abs(n.y)*.5);
   spec=.08+.31*glass+.13*vehicle;
   shine=.042+.26*glass+.061*vehicle;
   ao=.56+.46*smoothstep(.0,.62,rest.y);
   #ifndef DISTANT
    vec2 plane=vec2(rest.x*.49+rest.z*.54,rest.y);
    float mud=fbm(plane*6.)*.72+noise2(plane*75.)*.28;
    float dust=(1.-smoothstep(.16,.87,rest.y))*.49;
    albedo=mix(albedo,vec3(.31,.218,.152),smoothstep(.55,.92,mud+.28*dust)*.58+dust*.26);
    ${enamelFinish}
    ${tradePaint}
    ${grimeFinish}
    #ifdef CABIN
     #ifdef GLAZING
       float edge=1.-smoothstep(0.,.055,opening);
       float grazing=pow(1.-sat(dot(n,-ray)),3.);
       float grime=smoothstep(.55,.88,mud+.21*edge);
       albedo=mix(vec3(.144,.229,.258),vec3(.455,.401,.302),grime);
       shine=.39;spec=.73;
       opacity=.135+grazing*.49+grime*.44+edge*.095;
       if(vehicleInfo.y>.5&&fract(vehicleInfo.y)==0.&&d<1.632)onGlass(albedo,emissive,opacity,shine,grime);
     #else
       albedo=mix(albedo,vec3(.087,.088,.091),smoothstep(-.029,-.018,opening));
       if(abs(vehicleInfo.z)>2.5&&vehicleInfo.z<3.5&&rest.y<rails.x&&dot(vn,ray)>0.){
         float line=rails.x-rest.y;
         float trim=smoothstep(.084,.095,line)*(1.-smoothstep(.253,.268,line));
         float grab=smoothstep(.124,.131,line)*(1.-smoothstep(.171,.178,line))
                    *step(carDoor.x+.224,rest.x)*step(rest.x,carDoor.y-.147);
         albedo=mix(vec3(.123,.132,.129)+vec3(.126*trim),vec3(.474,.467,.45),grab);
         spec=.034+.21*grab;
       }
     #endif
    #endif
   #endif
 #endif
 #ifdef TAILORED
   if(cutaway>.5||d<.104)discard;
   if(coverage<1.&&fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))>=coverage)discard;
   albedo=printCloth(vc);
   #ifdef SURVIVOR_FACE
   float angle=dot(ray,n);
   float roll=1.-sat(abs(angle));
   float bevel=1.-.87*smoothstep(.13,.46,fwidth(angle));
   #endif
   n=fabricNormal(n,vp);
   // The upper neck shares the portrait finish, including its
   // response to grazing sunlight and the sky wrap below.
   float neck=surfaceFinish.x> -1.35?max(0.,-surfaceFinish.w):0.;
   float gloss=surfaceFinish.x< -2.5?.095:mix(surfaceFinish.y,.095,neck);
   #ifdef SURVIVOR_FACE
   if(surfaceFinish.x< -2.5)gloss=portraitGloss;
   float film=surfaceFilm(n);
   float skinWeight=skin&&(surfaceFinish.x> -1.35||surfaceFinish.x< -3.5)?dermalWeight:.0;
   // A wet dye is already darker. Let the thin film on top change
   // chiefly the highlight, keeping individual buckles and stitches.
   albedo*=1.-film*(1.-gloss)*(.116-.074*skinWeight);
   gloss+=film*(1.-gloss)*.412;
   vec3 coat=vec3(gloss,roll*(.26+.74*roll)*edgeCoverage*bevel,skinWeight);
   // The tight beam splits between reflected and diffuse light.
   // Preserve colour in wet yellow oilskins and polished hardware.
   vec3 beamDye=albedo*(1.-.53*gloss);
   vec3 lampSheen=vec3(0.);
   #elif defined(TAILORED_HORDE)
   if(surfaceFinish.x< -11.75)gloss=infectedGloss;
   #endif
   spec=.016+.315*gloss;
   shine=.009+.12*gloss;
 #endif
 #ifdef CITIZEN
   if(cutaway>.5)discard;
 #endif
 #if defined(WILDLIFE) || defined(CITIZEN)
   #ifndef DISTANT
    albedo*=texture(coat,st).rgb;
   #endif
   #ifdef CITIZEN
    albedo=streetDye(albedo,rest);
   #endif
   spec=.021;
 #endif
 #if defined(INFECTED) || defined(DEBRIS)
   if(crowdCoverage<1.){
     // Stable screen-space coverage retains the opaque depth and fog passes.
     float grain=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
     if(grain>=crowdCoverage)discard;
   }
 #endif
 #ifdef INFECTED
   if(d<.104||cutaway>.5)discard;
   if(uniformRow<0){
     float grey=dot(albedo,vec3(.28,.64,.08));
     albedo=mix(albedo,grey*vec3(1.05,1.,.902),.093+.161*fract(identity*13.13));
     albedo*=.889+.118*fract(identity*51.71);
     #ifndef DISTANT
       vec3 planes=cross(dFdx(vp),dFdy(vp));
       if(dot(planes,planes)>1.e-18){
         planes=normalize(planes);
         if(dot(planes,n)<0.)planes=-planes;
         n=normalize(mix(n,planes,cutPanel<=102?.404:.74));
       }
       float wear=noise2(vec2(rest.x-rest.z*.61,rest.y+rest.z*.29)*115.);
       if(cutPanel<=102){
         vec4 meta=texelFetch(wardrobe,ivec2(textureSize(wardrobe,0).x-2,-uniformRow),0);
         float h=rest.y-meta.x;
         float angle=atan(rest.x,rest.z-meta.y);
         if(meta.z==1.){
           float stitches=sin(angle*73.+.21*sin(h*940.));
           albedo*=.992+.103*stitches+.058*sin(h*1492.)-.339*welt(h-.065,.004);
           if(cutPanel==102)albedo*=.72+.249*welt(h-.057,.008);
         }else if(meta.z==2.){
           albedo*=1.-.42*welt(h-.054,.005);
           spec=.184;
         }else{
           albedo*=1.-.259*welt(h-.054,.004);
         }
       }
       albedo*=.889+.222*wear;
     #endif
   }else{
   albedo=uniformDye();
   #ifndef DISTANT
     vec3 facet=cross(dFdx(vp),dFdy(vp));
     if(dot(facet,facet)>1.e-18){
       facet=normalize(facet);
       if(dot(facet,n)<0.)facet=-facet;
       n=normalize(mix(n,facet,cutPanel<10?.058:.357));
     }
   #endif
   albedo*=.824+.176*smoothstep(.0,.461,rest.y);
   if(cutaway>.001){
     float edge=smoothstep(.005,.27,cutaway+.069*noise2(rest.zy*138.));
     vec3 seam=mix(vec3(.074,.062,.054),vec3(.39,.019,.012),bloodOn);
     albedo=mix(albedo,seam,edge);
     spec+=.19*edge;
   }
   }
 #endif
 #ifdef GEAR
   albedo=texture(gearTex,st).rgb;
   if(gearKind==1.){
     float accent=smoothstep(.07,.36,albedo.r-albedo.g);
     float grey=dot(albedo,vec3(.36,.53,.11));
     albedo=mix(albedo,mix(vec3(.78,.82,.63)*grey,albedo,.32),accent*.81);
   }
   #ifdef STREET
     vec2 pattern=(rest.xy+vec2(rest.z*.42,-rest.z*.55))*7.6;
     float dust=fbm(pattern)*.77+noise2(pattern*6.3)*.23;
     float stain=smoothstep(.395,.773,dust+.14*(1.-smoothstep(0.,.29,rest.y)));
     albedo=mix(albedo,vec3(dot(albedo,vec3(.32,.56,.12))),.037);
     albedo=mix(albedo*vc,albedo*vec3(.46,.39,.31)+vec3(.073,.051,.031),stain*.68);
     ao=.58+.42*smoothstep(.0,.38,rest.y);
   #endif
   if(gearKind==3.){
     vec3 weave=tex(9,st*6.5);
     albedo*=mix(vec3(1.),vec3(.59,1.29,1.01),smoothstep(.1,.39,albedo.r-albedo.g))*(.81+.62*weave);
   }
   spec=gearKind==2.?.25:.07;
   shine=gearKind==2.?.13:.014;
 #endif
#endif
 #ifdef TERRAIN
  bool canSettle=m!=5;
  float icy=m==8&&!rockTint?1.:powder*(1.-hem.x);
  float gritCleared=swept>=1.?.42:0.;
 #else
  bool canSettle=m==74||m==75||m==73||m==50||m==55||m==${T.greyTile}||m==${T.thatch}||m==${T.stoneTile}||m==${T.limestone}||m==${T.fieldHedge}||m==57||m==7||m==14||m==16||m==8||m==18||m==52||m==58||m==59||m==60;
  float icy=powder;
  if(deckSnow>.023){canSettle=true;icy=deckSnow;}
  float gritCleared=m==58||m==59||m==60?.42:0.;
 #endif
 #if defined(MOTOR) && !defined(MOTOR_GLASS)
   canSettle=inPack<.5&&station(9).x<.5&&coachLocal.y>.665;
 #elif defined(VEHICLE) && !defined(GLAZING)
   // Fresh drifts collect on abandoned roofs. The warm vehicle that
   // is currently being driven sheds them from the bonnet.
   canSettle=inPack<.5&&vehicleInfo.y<.5&&rest.y>.665;
 #endif
 if(icy>.023&&canSettle&&shelter<.1){
   float drift=snowDrift(worldXZ);
   float coverage=settled(icy,drift,gritCleared)*smoothstep(.35,.91,n.y);
   #ifdef TERRAIN
    coverage*=1.-scour;
    if(swept>0.&&swept<1.){
      float edge=smoothstep(.41,.93,swept+1.72*(grit-.07)+.42*(drift-.5));
      coverage=mix(settled(icy,drift,0.),settled(icy,drift,.42),edge)*smoothstep(.35,.91,n.y);
    }
   #else
    if(m==52||m==${T.fieldHedge})coverage*=hedgeSnow;
    if(m==16||m==14){
      float cap=m==16?.69+.28*st.y:.61+.34*st.y;
      // Trimmed sprays use an integral U offset. Let snow lodge on
      // upward growth while the sides retain their evergreen colour.
      if(m==14&&st.x>7.5)cap*=.045+.88*hedgeSnow*smoothstep(.39,.93,n.y);
      coverage=settled(icy,drift,0.)*cap;
    }
   #endif
   vec3 frost=vec3(.78,.841,.903)*(.763+.39*drift);
   albedo=mix(albedo,frost,coverage);
   spec=mix(spec,.05,coverage);
   reflectivity*=1.-coverage;
   ao=mix(ao,min(1.,ao*1.13),coverage);
 }
 vec3 reflected=reflect(ray,n);
 float fresnel=pow(1.-sat(dot(-ray,n)),3.);
 float diffuse=sat(dot(n,sun));
 float hemi=sat(n.y*.46+.55);
 vec3 light=mix(groundFill,skyFill,hemi);
 light+=vec3(.083,.126,.191)*moonlight*(.38+.62*sat(dot(n,moon)));
 light+=vec3(.318,.492,.642)*flash*(.28+.72*hemi);
 // Broad shapes of warm key light over a blue fill, with a narrower
 // painted transition on a turning cheek or fold of fabric.
 float keyLight=mix(diffuse,smoothstep(.03,.59,diffuse)*(.61+.39*diffuse),.39);
 #if !defined(INFECTED) && !defined(GEAR) && !defined(CITIZEN)
   // Open sky fills exposed ground. Vertical recesses and covered
   // pavements receive less of that fill in clear direct sunlight.
   light*=1.-day*directSun*(.116+.168*(1.-hemi));
 #endif
 // Weak reflected skylight plus close-range light from the visitor.
 // Shadow maps already provide the direct component at a portal.
 if(shelter>.001){
   float bounce=.76*sat(dot(n,-ray))+.24;
   vec3 local=vec3(1.,.795,.573)*bounce*1.39/(1.+.0046*d*d);
   light=mix(light,vec3(.09,.122,.162)+local,shelter);
   shadow*=1.-shelter;
 }
 #ifdef ROOM_LIGHTING
   vec4 roomAir=vec4(0.),firstLamps=vec4(1.),lastLamps=vec4(1.);
   vec3 baySheen=vec3(0.);
   if(daylightFrame.w>0.&&inPack<.5&&emissive<.001){
     baySheen=roomLightField(vp,n,reflected,d,matID,light,albedo,shadow,shine,roomAir);
     if(lampMask>.5){
       // An exterior fragment uses the empty border. Inactive channels
       // stay white, including fixtures belonging to a neighbouring room.
       vec2 uv=max(roomAir.xy,vec2(.5/float(baySide)))*vec2(1.,.5);
       firstLamps=mix(firstLamps,textureLod(lampMap,uv,0.),daylightLinks.w);
       lastLamps=mix(lastLamps,textureLod(lampMap,uv+vec2(.0,.5),0.),daylightLinks.w);
     }
   }
 #endif
 vec3 incident=tintSun*keyLight*shadow*.967*directSun;
 #ifndef TERRAIN
 if(roomLamp.w>.5&&vp.y>roomSpan.x-.11&&vp.y<roomSpan.x+roomSpan.y+.11){
   vec2 inside=min(vp.xz-roomExtent.xy,roomExtent.zw-vp.xz);
   float height=vp.y-roomSpan.x+.046*n.y;
   float room=roomSpan.z*smoothstep(-.067,.052,min(min(inside.x,inside.y),min(height,roomSpan.y-height)));
   #ifdef ROOM_LIGHTING
     room*=lastLamps.z;
   #endif
   light*=1.-room*.239;
   vec3 bulb=roomLamp.w>1.5?vec3(.866,.935,1.):vec3(1.,.792,.527);
   // Low reflected fill from the ceiling reaches the side of a tall
   // cabinet even when its direct cone lies in the next aisle.
   // A warm return from the lit floor reaches collars and the backs
   // of chairs even with the lamp in front of them.
   light+=room*(vec3(.076,.067,.051)+bulb*(1.-.39*day)*(.313-.082*hemi));
   vec3 key=bulb*bulbLight(n)*(1.08-day*.216)*room;
   incident+=key;
   #ifdef SURVIVOR_FACE
     vec3 toBulb=roomLamp.xyz-vp;
     toBulb*=inversesqrt(max(.001,dot(toBulb,toBulb)));
     lampSheen=key*localSheen(n,reflected,toBulb,ray,coat);
   #endif
 }
 #endif
 #ifdef INFECTED
   // Cool skylight can turn a shaded face blue. Let warm pavement and
   // walls bounce some of the daylight back under brows and collars.
   float lowerSky=1.-.64*hemi;
   float bounce=day*lowerSky*(1.-.74*shadow*diffuse);
   light+=vec3(.177,.111,.055)*bounce;
   light+=vec3(.048,.043,.036)*(.51+.49*hemi)*(1.-day);
   incident*=vec3(.839,.857,.916);
 #endif
 if(foliage&&directSun!=0.)incident+=tintSun*shadow*pow(sat(dot(ray,sun)),3.)*directSun*.581;
 #ifdef STAIR_SHADE
   ao*=stairContact(vp,n);
 #endif
 #ifdef TAILORED
   #ifndef STATIC_PORTRAIT
   // A soft terminator and warm transmission through exposed skin.
   // Use existing sunlight visibility and mask the corneas below.
   bool bare=surfaceFinish.x<-.5&&surfaceFinish.x> -1.32;
   #ifdef SURVIVOR_FACE
   bare=bare||surfaceFinish.x< -3.5;
   if(bare)light+=vec3(.087,.061,.045)*day*(1.-shelter)*(.71+.29*hemi);
   #endif
   if(bare&&directSun>.0&&quality>0){
     float ns=dot(n,sun);
     float wrap=sat(.5+.5*ns);
     float rim=1.-sat(dot(n,-ray));
     float through=sat(dot(ray,sun))*sat(-ns);
     vec3 scatter=vec3(.246,.104,.064)*max(.0,wrap*wrap-diffuse);
     scatter+=vec3(.418,.134,.063)*rim*rim*through;
     #ifdef SURVIVOR_FACE
     scatter*=dermalWeight;
     #endif
     incident+=scatter*tintSun*(shadow*directSun*(1.-smoothstep(5.,12.,d)));
   }
   #endif
   // The survivor's head uses the portrait atlas. Keep cloth rim
   // lighting off adjacent bare skin so they share the same light.
   #ifdef SURVIVOR_FACE
   if(surfaceFinish.x>-.5){
   #else
   if(surfaceFinish.x> -1.35){
   #endif
     // Soft sky wrap and broad cloth sheen, strongest on the exposed
     // silks and weathered leathers. Suppress outside light indoors.
     float clothDay=day*(1.-neck)*(1.-.42*(roomAir.z-roomAir.w));
     float wrap=clothDay*(1.-shelter)*(.43+.57*hemi);
     light+=vec3(.146,.149,.151)*wrap;
     light+=vec3(.061,.043,.029)*(1.-hemi)*clothDay;
     float grazing=pow(1.-abs(clamp(dot(n,ray),-1.,1.)),3.);
     incident+=wrap*grazing*vec3(.31,.39,.46);
     incident+=gloss*clothDay*vec3(.18,.17,.16)*pow(sat(dot(n,normalize(vec3(-.65,.5,.17)-ray))),9.);
   }
 #endif
 vec3 col=albedo*(light+incident)*ao;
 #if defined(TAILORED) && defined(SURVIVOR_FACE)
   if(strandWeight>0.)col+=strandLight(n,ray,sun,light,incident)*ao;
   col+=nightFinish(albedo,n,ray,reflected,coat,film,(1.-roomAir.z)*(1.-shelter),baySheen)+lampSheen;
 #endif
 #ifdef STAIR_SHADE
   col+=baySheen*ao;
 #endif
 // Full burial replaces this colour below. Keep the normal derivatives,
 // local lighting and wet lining outside the reflection work.
 if(burial!=1.&&emissive<=0.){
   if(spec!=0.){
     if(directSun!=0.)col+=tintSun*pow(sat(dot(reflected,sun)),mix(22.,94.,spec))*shadow*spec*directSun;
     if(moonlight!=0.)col+=vec3(.271,.414,.62)*pow(sat(dot(reflected,moon)),44.)*spec*moonlight;
   }
   if(shine!=0.&&reflected.y>-.46)col+=skyBase(reflected)*shine*(.24+fresnel*.7)*sat(reflected.y+.46);
   col=mix(col,reflections,clamp(reflectivity,.0,.94));
   #ifdef TERRAIN
   if(m==5&&(directSun!=0.||moonlight!=0.))col+=seaGlint(reflected,waterFootprint,bubbles,shadow);
   #endif
   #if defined(STAIR_SHADE) && !defined(TERRAIN)
   if(d<37.&&hullSize[0].x>.0)waterBounce(vp,worldXZ,n,col);
   #endif
 }
 if(emissive>0.)col=albedo*emissive;
 #ifndef TERRAIN
 if(m==${T.shopLamp})col=mix(col,albedo*1.35,shopPower);
 #endif
 #if defined(INFECTED) || defined(GEAR)
 // A cloth normal map can face away from the camera inside a fold.
 // Only real silhouette edges should have the warm backlight.
 float grazing=pow(1.-abs(clamp(dot(n,-ray),-1.,1.)),3.05);
 #ifdef INFECTED
   // Keep the distant silhouette while allowing close hair, sleeves
   // and fingers to hold the colour of their own material.
   grazing*=mix(.116,.73,smoothstep(1.07,14.,d))*(.494+.506*shadow);
 #endif
 vec3 edgeLight=mix(vec3(.056,.194,.227),tintSun*.51,day*sat(dot(n,sun)+.42));
 col+=grazing*edgeLight;
 #endif
 // Fade the surface sky and reflections down the entry flight. Keep signs,
 // emergency pools, muzzle flashes and the player's torch independent.
 float damp=0.;
 if(burial>.0&&emissive<=.0){
   #ifndef TERRAIN
   // Seepage streaks down the lining, breaks up on the ballast and catches
   // the actual local lamps. No screen reflection or extra render pass.
   bool lining=m==0||m==2||m==5||m==12||m==50||m==80||m==97;
   if(d<44.&&(lining||m==4||m==62||m==121||m==93||m==95)){
     vec2 seam=worldXZ+vec2(.53,-.44)*vp.y;
     float dampPatch=noise2(seam*.54)+.32*noise2(seam*3.16);
     float run=noise2(worldXZ*3.7+vp.y*.135);
     float stain=smoothstep(.61,1.08,dampPatch*.72+.38*run);
     float age=lining?.53:.22;
     albedo*=mix(vec3(1.),vec3(.4,.29,.17),age*stain*burial);
     damp=burial*(m==62?.93:(.07+.49*stain))*(1.-smoothstep(28.,44.,d));
   }
   #endif
   col=mix(col,albedo*ao*vec3(.094,.124,.155)*(.46+.54*hemi),burial);
 }
 if(beams.w>.5&&d<99.){
   vec3 ahead=vp-beams.xyz;
   float range=dot(ahead,beamDirection);
   float full=beams.w-1.;
   float throwLength=beamReach();
   if(range>.031&&range<throwLength){
     vec2 spread=beamProfile(ahead,range);
     float cone=1.-smoothstep(.031,1.15,dot(spread,spread));
     float ramp=cone*smoothstep(.0,1.45,range)*(1.-smoothstep(throwLength*.42,throwLength,range));
     float spot=1.-smoothstep(.0,.234,dot(spread,spread));
     ramp*=.69+.47*spot+.24*full;
     if(ramp>.005&&quality>0&&roomLamp.w<.5){
       vec4 p=roomMatrix*vec4(vp+n*.038,1.);
       vec3 uv=p.xyz/max(p.w,.001)*.5+.5;
       if(all(lessThan(abs(uv.xy-.5),vec2(.497)))){
         float vis=filteredShadow(roomDepth,uv.xy,uv.z-.00019,vec2(1./768.));
         ramp*=.096+.904*vis;
       }
     }
     #ifdef SURVIVOR_FACE
       vec3 dir=-ahead*inversesqrt(max(.001,dot(ahead,ahead)));
       vec3 coatLight=beamDye*(.32+.66*sat(dot(n,dir)))+localSheen(n,reflected,dir,ray,coat);
       col+=coatLight*vec3(1.,.923,.715)*ramp*(.59+.75*(1.-day));
     #else
       col+=albedo*vec3(1.,.923,.715)*ramp*(.57+.46*sat(dot(n,-beamDirection)))*(.59+.75*(1.-day));
     #endif
     #ifdef TERRAIN
       if(quality>0&&reflectivity>.002&&range<18.&&ramp>.01){
         vec3 lens=beamSide.w*beamSide.xyz;
         float glint=lampGlint(ahead-lens,reflected);
         if(beamSide.w>.082)glint=max(glint,lampGlint(ahead+lens,reflected));
         col+=vec3(1.,.923,.715)*glint*reflectivity*ramp*(1.-smoothstep(6.,18.,range));
       }
     #endif
   }
 }
 if(sideLamp.w>.5&&d<19.){
   vec3 off=vp-sideLamp.xyz;
   if(dot(off,off)<33.){
     #ifdef TERRAIN
       col+=markerWash(off,albedo*.79+surfaceWet*.069,reflected,quality>0?reflectivity:0.);
     #else
       col+=markerWash(off,albedo*.79,vec3(0.),0.);
     #endif
   }
 }
 if(d<24.&&any(greaterThan(rearLamps,vec4(.0)))){
   float fall=1.-smoothstep(17.,24.,d);
   #ifdef TERRAIN
     col+=fall*rearWash(vp,albedo*.79+surfaceWet*.069,reflected,quality>0?reflectivity:0.);
   #else
     col+=fall*rearWash(vp,albedo*.79,vec3(0.),0.);
   #endif
 }
 if(blastLight.w>.001){
   vec3 v=blastLight.xyz-vp;
   float rr=dot(v,v);
   float glow=blastLight.w*(1.-smoothstep(6.,115.,rr))/(1.+rr*.17);
   float bounce=.32+.68*sat(dot(n,v*inversesqrt(max(.001,rr))));
   col+=vec3(1.,.437,.119)*glow*bounce*(albedo+.16);
 }
 if(lightOn>0.&&d<32.){
   vec3 v=lampOrigin-vp;
   float rr=max(.00001,dot(v,v));
   vec3 dir=v*inversesqrt(rr);
   float beam=lightCone(dir,rr)*smoothstep(.11,.81,d)*(1.-.29*burial);
   #ifdef SURVIVOR_FACE
     vec3 coatLight=beamDye*(.125+.774*sat(dot(n,dir)))+localSheen(n,reflected,dir,ray,coat);
     col+=coatLight*vec3(1.,.93,.74)*beam;
   #else
     col+=albedo*vec3(1.,.93,.74)*(.25+.75*sat(dot(n,dir)))*beam;
   #endif
 }
 if(d<67.&&emissive<.95){
   for(int j=0;j<6;j++){
     if(pools[j].w<=.0)continue;
     vec3 v=pools[j].xyz-vp;
     float fall=sat(1.-dot(v,v)*.0094);
     if(fall>0.){
       #ifdef ROOM_LIGHTING
         float transmission=paintLight[j].w<0.?(j<4?firstLamps[j&3]:lastLamps[j&3]):1.-roomAir.z+.63*roomAir.w;
         fall*=sqrt(transmission);
       #endif
       ${fasciaSpill}
       if(paintLight[j].w<0.){
         #ifdef TERRAIN
           continue;
         #else
           // Keep the secondary bulbs within the ceiling and floor of
           // their own storey, even where two apartments share a wall.
           vec4 box=lampBounds[j];
           vec2 gap=min(vp.xz-box.xy,box.zw-vp.xz);
           // The same six slots serve floor lamps, media lights and
           // stairwells. Allow a high lamp to light both sides of its
           // opening. Fade out softly above the fixture and at the floor.
           bool lantern=paintLight[j].w< -24.;
           bool stair=!lantern&&paintLight[j].w< -16.;
           bool accent=!lantern&&paintLight[j].w< -8.;
           float above=-v.y-paintLight[j].w-(lantern?24.:stair?16.:accent?8.:0.);
           float ceiling=2.92;
           #ifdef ROOM_LIGHTING
             if(daylightFrame.w>0.&&abs(vp.y-above-daylightFrame.z)<.01)ceiling=daylightTerms.x;
           #endif
           // Sample the air just above the floor or below the ceiling.
           // Centring the fade on the slab itself discarded most of the
           // light on horizontal surfaces while overlighting the walls.
           if(!stair)above+=.082*n.y;
           float volume=min(min(gap.x,gap.y),min(above,stair?v.y+1.32:ceiling-.03-above));
           fall*=smoothstep(-.045,stair?.416:.082,volume);
           if(stair){
             fall*=sat(1.-dot(v,v)*.068)/(1.+.338*dot(v,v));
           }else if(accent){
             fall*=sat(1.-dot(v,v)*.369);
           }else if(!lantern){
             if(paintLight[j].w> -1.65){
               // Table lamps and the strip beneath a cupboard cast
               // short pools, with a soft spill above the shade.
               fall*=sat(1.-dot(v,v)*.134)*(.38+1.021*smoothstep(-.47,.073,v.y));
             }else{
               // A broad diffuser keeps a bright key on a nearby
               // shoulder. Its light spreads over a larger area by the
               // time it reaches the floor.
               float pool=smoothstep(1.72,2.73,v.y);
               float shade=1.-.433*sat(-n.y)*(1.-smoothstep(.03,.91,v.y));
               fall*=shade*mix(1.206,.589,pool)*inversesqrt(1.+.057*dot(v,v));
             }
           }
         #endif
       }
       vec3 dir=v*inversesqrt(max(.00001,dot(v,v)));
       vec3 bulb=paintLight[j].xyz;
       col+=albedo*bulb*(fall*fall*pools[j].w)*(.35+.65*sat(dot(n,dir)));
       #ifdef SURVIVOR_FACE
         col+=bulb*(fall*fall*pools[j].w*localSheen(n,reflected,dir,ray,coat));
       #endif
       if(damp>.0){
         float reflectedLamp=smoothstep(.926,.999,dot(reflected,dir));
         col+=bulb*(damp*reflectedLamp*reflectedLamp*(.46+fresnel)*fall*pools[j].w);
       }
       #ifdef TERRAIN
         ${shopReflections}
         float wetGlint=smoothstep(.893,.998,dot(reflected,dir));
         col+=bulb*.619*(fall*pools[j].w*wetGlint*wetGlint*reflectivity);
       #endif
     }
   }
 }
 #ifdef TERRAIN
 // A nearby shop lamp or torch must not erase planted feet. Bound
 // overlap for tightly packed actors, including on dark pavement.
 col*=actorContact(0.);
 #elif defined(STAIR_SHADE)
 if(d<22.&&n.y>.65&&(m==41||m==42||m==43||m==44||m==21||m==101||
     (m>=92&&m<=96)||m==${T.stairCarpet}||m==${T.oakTread}||m==${T.treadPlate}||
     m==${T.dressedStone}||m==${T.slab}||m==${T.concrete}))col*=actorContact(37.);
 #endif
 // Keep the brightest sunlit surfaces separable before the byte target.
 vec3 over=max(vec3(0.),col-.74);
 col=min(col,vec3(.74))+over/(1.+3.85*over);
 #ifdef TERRAIN
 if(m==5){
   // The opaque colour target has an unused alpha channel. Flag water
   // so the screen pass skips its solid-surface occlusion estimator.
   opacity=0.;
   if(riverBank.z>.0&&detailFade>.0&&d>drawLimit*.475){
     float seam=smoothstep(drawLimit*.475,drawLimit*.673,d)*grazingWater(ray);
     if(seam>.0)col=mix(col,farSea(ray,worldXZ,d),seam);
   }
 }
 #endif
 if(burial!=1.){
   float horizontal=length(vp.xz-cameraPosition.xz);
   float depthFog=1.-worldVisibility(horizontal,d,vp.y-cameraPosition.y);
   if(m==${T.harbourLamp})depthFog=1.-pow(sat(1.-depthFog),mix(.61,1.,day));
   vec3 air=mistColour(ray,d);
   float haze=flight>.5?0.:(1.-detailFade)*smoothstep(drawLimit*.67,drawLimit,d);
   col=mix(col,air,max(depthFog,haze)*(1.-burial));
 }
 if(burial>.0)col=mix(col,vec3(.038,.055,.066),burial*smoothstep(9.,79.,d));
 col=aerialClouds(col,vp);
 #ifdef TERRAIN
 ${belowSurface}
 if(inWater>.5&&m==5&&d<18.){
   vec2 xy=gl_FragCoord.xy*reveal.xy;
   float surface=.065/(1.0000079-gl_FragCoord.z);
   vec2 wobble=(n.xz*.027+vec2(wakes[0].w*.00046*sin(21.*time+vp.z),.0011));
   xy+=wobble*clamp(4.32/d,.12,2.2);
   float z=texture(actorDepth,xy).r;
   float path=.065/(1.0000079-z)-surface;
   if(z<.9996&&path>-.025){
     vec3 submerged=texture(actorColor,xy).rgb;
     float depth=abs(ray.y)*max(.0,path);
     vec3 absorption=exp(-vec3(3.1,1.84,1.28)*depth);
     float clarity=1.-smoothstep(.055,.94,depth+.21*max(path,0.));
     float meniscus=1.-smoothstep(.0,.044,abs(path));
     vec3 tint=submerged*absorption+vec3(.075,.145,.162)*(1.-absorption);
     col=mix(col,tint,.88*clarity*(1.-fresnel*.57));
     col+=vec3(.64,.794,.84)*meniscus*(.079+day*.12);
   }
 }
 #endif
 #ifdef INFECTED
 if(d<6.&&reveal.z>.001){
   vec2 uv=gl_FragCoord.xy*reveal.xy;
   float z=texture(actorDepth,uv).r;
   if(z<.9998&&z>gl_FragCoord.z){
     vec2 px=2.25*reveal.xy;
     float border=max(max(texture(actorDepth,uv+vec2(px.x,0.)).r,texture(actorDepth,uv-vec2(px.x,0.)).r),
                      max(texture(actorDepth,uv+vec2(0.,px.y)).r,texture(actorDepth,uv-vec2(0.,px.y)).r));
     vec3 body=texture(actorColor,uv).rgb;
     vec3 hot=vec3(.98,.72,.4);
     body+=hot*(.051+.51*step(.9998,border));
     col=mix(col,body,reveal.z*.79);
   }
 }
 #endif
 if(inPack>.5){
   vec3 studio=normalize(mat3(viewMatrix)*n);
   float key=max(0.,dot(studio,normalize(vec3(-.74,1.,.66))));
   float rim=pow(1.-max(0.,studio.z),3.)*max(0.,studio.x);
   col=albedo*(vec3(.57,.65,.71)+key*vec3(.87,.77,.58))+rim*vec3(.71,.46,.23);
 }
 // Mark opaque geometry as well as terrain. Otherwise the checker
 // pattern on a wall has no near samples for the screen pass to resolve.
 #if defined(TERRAIN) || defined(STAIR_SHADE)
 opacity=flightLayer(vp-cameraPosition,true,opacity);
 #endif
 gl_FragColor=vec4(col,opacity);
}
`
export const screenVertex=`
varying vec2 st;
void main(){
 st=uv;
 gl_Position=vec4(position.xy,0.,1.);
}
`
export const screenFragment=`
uniform sampler2D frame;
uniform sampler2D zBuffer;
uniform vec2 pixel;
uniform float flight,detailFade;
uniform vec2 sunScreen,portraitLens;
uniform vec4 immersion;
uniform float sunFacing,boost,damage,lowLife,wetLens,focus,lensPower;
uniform int quality;
${underwaterLight}
varying vec2 st;
float hash(vec2 p){
 vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float z(vec2 uv){return .065/(1.0000079-texture(zBuffer,uv).x);}
float luma(vec3 c){return dot(c,vec3(.299,.587,.114));}
// Filter only high-contrast edges. Samples parallel to the edge retain
// detail in textured surfaces and lettering at oblique angles.
vec3 smoothEdge(vec3 c){
 float a=luma(textureLod(frame,st+pixel*vec2(-1.,1.),0.).rgb);
 float b=luma(textureLod(frame,st+pixel,0.).rgb);
 float e=luma(textureLod(frame,st-pixel,0.).rgb);
 float f=luma(textureLod(frame,st+pixel*vec2(1.,-1.),0.).rgb);
 float center=luma(c);
 float lo=min(center,min(min(a,b),min(e,f)));
 float hi=max(center,max(max(a,b),max(e,f)));
 // Preserve thin strokes and fabric grain. Luminance-only contrast is
 // bounded to avoid a pale outline around a dark edge or a moving hand.
 float mean=(a+b+e+f)*.25;
 float contrast=clamp((center-mean)*.183,-.013,.013);
 if(hi-lo<max(.067,hi*.139))return c+contrast;
 vec2 edge=vec2(e+f-a-b,b+f-a-e);
 float bias=max(.011,(a+b+e+f)*.03125);
 vec2 slope=clamp(edge/(min(abs(edge.x),abs(edge.y))+bias),-4.5,4.5)*pixel;
 vec3 inner=.5*(textureLod(frame,st+slope/6.,0.).rgb+textureLod(frame,st-slope/6.,0.).rgb);
 vec3 wide=inner*.5+.25*(textureLod(frame,st+slope*.5,0.).rgb+textureLod(frame,st-slope*.5,0.).rgb);
 float light=luma(wide);
 float slopeStrength=max(abs(edge.x),abs(edge.y));
 float weight=smoothstep(.134,.927,slopeStrength/(hi-lo));
 vec3 smoothed=light>hi||light<lo?inner:wide;
 return mix(c,smoothed,.263+.49*weight)+contrast*(1.-weight);
}
// Depth-aware lens blur is restricted to dialogue and the still camera.
// Reject foreground taps behind a silhouette to keep the subject in focus.
vec3 lens(vec3 c,float center,float turn){
 float focusZ=portraitLens.x;
 float defocus=max(0.,abs(1.-focusZ/max(.12,center))-.086);
 float radius=min(16.,defocus*portraitLens.y*16.);
 if(radius<.65)return c;
 vec2 scale=pixel*radius*(.64+.36/1080./pixel.y);
 vec2 v=vec2(cos(turn*6.283),sin(turn*6.283));
 vec3 sum=c;
 float weight=1.;
 for(int i=0;i<28;i++){
   v=mat2(-.73737,.67549,-.67549,-.73737)*v;
   vec2 uv=st+v*sqrt((float(i)+.5)/28.)*scale;
   vec3 color=textureLod(frame,uv,0.).rgb;
   float depth=.065/(1.0000079-textureLod(zBuffer,uv,0.).x);
   float contribution=smoothstep(.071,.22,abs(1.-focusZ/max(.1,depth)));
   if(center>focusZ)contribution*=smoothstep(focusZ,focusZ+.15,depth);
   if(center<focusZ)contribution*=1.-smoothstep(focusZ-.17,focusZ,depth);
   contribution*=1.+smoothstep(.56,.94,luma(color))*1.83;
   sum+=color*contribution;
   weight+=contribution;
 }
 return mix(c,sum/weight,smoothstep(.65,1.81,radius));
}
// The ocular and the sight share an optical centre with the camera.
// Work in square pixels so ultrawide and portrait views stay circular.
${doorGlass}
vec3 sightGlass(vec3 c,float grain){
 float unit=max(pixel.x,pixel.y)/.441;
 vec2 p=(st-.5)/pixel*unit;
 float r=length(p);
 if(r>1.088)return vec3(.009,.011,.014);
 float fresnel=smoothstep(.45,1.,r);
 vec3 glass=c*vec3(.975,1.,.993)*(1.-fresnel*.235);
 glass+=vec3(.025,.071,.084)*smoothstep(.85,1.,r)*(.5+.45*p.y);
 glass*=1.-.86*smoothstep(.955,1.006,r);
 // The long glass carries a fine ladder. The short glass uses heavy
 // duplex posts and a small open circle for tracking moving subjects.
 vec2 a=abs(p);
 float hair=max(unit*.52,.00115);
 float line=min(a.x,a.y);
 float along=max(a.x,a.y);
 float width=hair+smoothstep(.37,.46,along)*(lensPower>6.?.004:.008);
 float mark=max(line-width,.016-along);
 if(lensPower>6.){
   float bar=abs(fract(along*20.+.5)-.5)/20.;
   float major=1.-step(.025,abs(fract(along*10.+.5)-.5)/10.);
   float len=.012+major*.012;
   if(p.y<0.&&a.y>a.x)len+=major*along*.14;
   if(along>.026&&along<.366)mark=min(mark,max(bar-hair,line-len));
 }else{
   if(min(a.x,a.y)>.018)mark=min(mark,abs(r-.083)-hair*1.65);
   if(p.y<-.098&&p.y>-.39)mark=min(mark,max(abs(fract(p.y*8.+.5)-.5)/8.-hair,a.x-.022));
 }
 float ink=1.-smoothstep(-unit*.65,unit*.65,mark);
 glass=mix(glass,vec3(.019,.016,.015),ink);
 if(r<.988)return glass;
 // Recessed glass, blued stepped retaining rings and brushed highlights.
 float glint=pow(max(.0,dot(p,vec2(-.64,.65))),8.);
 float rings=.12+.48*smoothstep(1.,1.014,r)-.47*smoothstep(1.014,1.022,r)
   +.20*smoothstep(1.023,1.039,r)-.14*smoothstep(1.039,1.044,r);
 float ridge=1.-smoothstep(.001,.004,abs(r-1.053));
 rings+=ridge*.32+.043*cos(840.*r)+grain*.068;
 vec3 rim=vec3(.009,.011,.014)+vec3(.27,.31,.34)*rings*(.33+glint+.16*p.y)*(1.-smoothstep(1.054,1.081,r));
 return mix(glass,rim,smoothstep(.99,1.003,r));
}
// A tree and the slope visible through it can be at different ranges.
// Estimate both layers and their common blend from the same footprint.
// Keep foreground characters and unmarked sky out of the estimate.
vec3 flightResolve(vec4 center){
 vec4 nearSum=vec4(0.),farSum=vec4(0.);
 float phase=0.;
 for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
   bool origin=i==0&&j==0;
   vec4 tap=origin?center:textureLod(frame,st+vec2(i,j)*pixel,0.);
   if(tap.a<=.04||tap.a>=.96)continue;
   float weight=origin?3.:i*j==0?2.:1.;
   bool fine=tap.a>.5;
   phase+=clamp((tap.a-(fine?.55:.05))*2.5,0.,1.)*weight;
   vec4 sampleWeight=vec4(tap.rgb,1.)*weight;
   if(fine)nearSum+=sampleWeight;
   else farSum+=sampleWeight;
 }
 if(nearSum.w==0.||farSum.w==0.)return center.rgb;
 float t=smoothstep(.0,1.,phase/(nearSum.w+farSum.w));
 vec3 nearColor=nearSum.rgb/nearSum.w,farColor=farSum.rgb/farSum.w;
 // Retain high-frequency detail as the dominant layer takes over.
 float detail=smoothstep(.68,1.,center.a>.5?t:1.-t);
 return mix(mix(farColor,nearColor,t),center.rgb,detail);
}
void main(){
 if(lensPower<0.){gl_FragColor=vec4(viewerGlass(),1.);return;}
 vec4 sampleFrame=texture(frame,st);
 vec3 c=sampleFrame.rgb;
 float center=z(st);
 if(detailFade>.0&&center>48.&&sampleFrame.a>.04&&sampleFrame.a<.96)c=flightResolve(sampleFrame);
 else if(quality>0)c=smoothEdge(c);
 float j=hash(gl_FragCoord.xy);
 if(quality>0&&center<48.&&sampleFrame.a>.9){
   // Compare opposite samples at each radius. Subtract the local slope
   // so that a sloping sleeve or paved street does not shadow itself.
   float occlusion=0.;
   float radius=clamp(84./center,2.1,21.);
   float angle=j*.865;
   vec2 r=vec2(cos(angle),sin(angle));
   for(int k=0;k<4;k++){
     r=mat2(.383,.924,-.924,.383)*r;
     vec2 offset=r*pixel*radius*(.234+.241*float(k));
     vec2 dz=center-vec2(z(st+offset),z(st-offset));
     vec2 raised=dz+max(min(dz.yx,0.),vec2(-.063));
     vec2 influence=smoothstep(.008,.139,raised)*(1.-smoothstep(.109,.844,dz));
     occlusion+=dot(influence,vec2(1.));
   }
   c*=1.-.041*occlusion*(1.-smoothstep(34.,48.,center));
 }
 if(quality>0&&sunFacing>.01){
   vec2 delta=sunScreen-st;
   // A low sun can project far beyond the viewport. Outside its radial
   // falloff the twelve depth samples have zero weight.
   float weight=max(0.,1.-length(delta)*1.27);
   if(weight>0.){
     float shaft=0.;
     for(int k=0;k<12;k++){
       vec2 uv=st+delta*.044*(float(k)+j);
       shaft+=step(.99991,textureLod(zBuffer,uv,0.).r);
     }
     c+=vec3(1.,.726,.402)*shaft*.009*sunFacing*weight;
   }
 }
 vec2 offset=st-.5;
 float vignette=dot(offset,offset);
 if(portraitLens.y>.001)c=lens(c,center,j);
 ${underwaterColour}
 float mono=luma(c);
 // A cool toe and restrained warm sun. Keep material detail anchored
 // to the world and let the scene's own edges describe its facets.
 float shadow=1.-smoothstep(.06,.47,mono);
 float sun=smoothstep(.48,.9,mono);
 c=mix(vec3(mono),c,.91-.08*sun);
 c=(c-.37)*1.045+.366;
 c+=vec3(.022,.032,.046)*shadow+vec3(.018,.009,-.005)*sun;
 c*=1.-vignette*(.31+focus*.72);
 c=clamp(c*boost,0.,1.);
 if(lensPower>1.)c=sightGlass(c,j);
 c+=vec3(.58,.039,.014)*vignette*(damage*2.+lowLife*.62);
 c+=(j-.5)*.0019;
 gl_FragColor=vec4(c,1.);
}
`
