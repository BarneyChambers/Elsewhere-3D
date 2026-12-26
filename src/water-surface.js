import {surveyTag} from './water-columns.js'
import {waveCount,waveSharpness} from './waves.js'
import {stageDepth} from '../Elsewhere/src/water-current.js'

// Ground is a two-metre grid with the same samples at both sides of a
// sector seam. Each sounding carries the actual water column in metres.
// Match sampleWaves at each vertex, including at the edge of the grid.
export const waveVertex=`
uniform float drawLimit;
uniform vec4 trains[${waveCount}];
uniform vec2 bankRate;
varying vec4 breaker;
void displaceWater(inout vec4 p,inout vec3 n,float depth,float fetch){
  float h=0.,curl=0.;
  vec2 gradient=vec2(0.);
  for(int i=0;i<${waveCount};i++){
    vec4 train=trains[i];
    float phase=dot(train.xy,p.xz)+train.w;
    float s=sin(phase),c=cos(phase);
    h+=train.z*(s+${waveSharpness}*(2.*s*s-1.));
    gradient+=train.xy*(train.z*c*(1.+${4*waveSharpness}*s));
    curl+=train.z*s*length(train.xy);
  }
  float gain=fetch*min(.25*depth,1.-1.6/(1.6+depth));
  // The distant survey is rendered at the mean elevation. Bring the
  // amplitude down before the two detail levels share a dithered edge.
  float limit=1.-smoothstep(drawLimit*.424,drawLimit*.673,length(p.xz-cameraPosition.xz));
  breaker.xy=vec2(h*gain*limit,curl*fetch);
  p.y+=breaker.x;
  n=vec3(-gradient.x*gain,1.,-gradient.y*gain);
}
`
export const moveWater=`
  breaker=vec4(0.);
  if(matID==31)displaceWater(p,vn,max(.0,vc.r*8.25-1.5),vc.g+vc.b>.04?.064:.204);
  else if(matID>${surveyTag}&&matID<=${surveyTag+3}){
    float fetch=matID==${surveyTag+1}?1.:matID==${surveyTag+2}?.204:.064;
    float column=fract(surfaceData.x)*819.2;
    if(column>.0)displaceWater(p,vn,column,fetch);
    // A mixed triangle can end on a dry vertex. Interpolate the signed
    // column so the whole triangle keeps its water type up to the bank.
    riverBank.z=matID==${surveyTag+1}?column:-column;
    // The two spare components carry signed metres per second. Anchored
    // vertices remain at zero, so a stream tapers out toward the shallows.
    if(matID!=${surveyTag+2}&&vc.g+vc.b>.01&&vc.g+vc.b<1.99)
      breaker.zw=(vc.gb*255.-128.)*(matID==${surveyTag+1}?bankRate.y:bankRate.x);
  }else if(riverBank.z>.0&&abs(p.y)<.07)displaceWater(p,vn,riverBank.z,1.);
`

// The final few metres of the streamed surface and the much coarser
// chart share this grazing-angle colour through the screen-door overlap.
export const distantWater=`
float grazingWater(vec3 ray){
  return 1.-smoothstep(.058,.204,abs(ray.y));
}
vec3 farSea(vec3 ray,vec2 p,float d){
  float movement=(noise2(p*vec2(.25,.5)+time*vec2(.035,.071))-.5)*(1.-smoothstep(436.,1140.,d));
  vec3 rd=reflect(ray,normalize(vec3(.037*movement,1.,-.055*movement)));
  vec3 basin=mix(vec3(.016,.047,.078),vec3(.055,.211,.261),day);
  vec3 sky=skyBase(rd)*.86;
  float band=pow(sat(dot(rd,sun)),89.)*directSun;
  vec3 light=tintSun*band*.234+vec3(.157,.218,.304)*pow(sat(dot(rd,moon)),92.)*moonlight;
  return mix(basin,sky,sat(.926-abs(rd.y)))+light*mix(1.,.23,steadyLights);
}
`

// Surface gradients are filtered by footprint, so distant ripples merge
// into a broad band of reflected sky. Coordinates wrap on 1024 m centres.
export const waterFragment=`
varying vec4 breaker;
// Each corner of a labelled metre cell sees 0..3 neighbouring cells on
// the other side of the margin. Interpolate their coverage in world space.
float bankCover(vec2 ink,vec2 p){
  int k=((int(round(ink.y*255.))&1)<<7)|(int(round(ink.x*255.))&127);
  vec2 f=fract(p);
  vec4 c=vec4(k&3,(k>>2)&3,(k>>4)&3,(k>>6)&3);
  return .25*mix(mix(c.x,c.y,f.x),mix(c.z,c.w,f.x),f.y);
}

// Use the same centimetre-scale onset and high stand as stageDepth.
// A dry bank stores the distance to the advancing contour instead.
float bankStand(float band){
  float level=band>=110.?waterStage.y:waterStage.x;
  float mark=band-(band>=110.?110.:3.);
  float rise=100.*level-mark;
  if(rise<.0)return rise*.01;
  return mix(${stageDepth(.5,.5)},${stageDepth(1,.5)},level>=1.?1.:rise/max(1.,100.-mark));
}

// A wading shelf retains the grass, matted stems or mud seen at low
// water. Let the surface wash out the finest ground detail as it rises.
vec3 marshFloor(int material,vec2 p,float broad){
  if(material==9)return tex(4,p*.28)*.79;
  if(material==7)return tex(13,p*.24)*vec3(1.32,1.38,1.47);
  if(material==27)return tex(4,p*.92);
  vec3 lawn=tex(10,p*.33)*vec3(.71,.87,.74),leaf=tex(4,p*.31);
  vec3 grass=mix(lawn,leaf,smoothstep(.21,.36,broad));
  return material==18?grass*vec3(.62,.75,.75):grass;
}

vec3 waterNoise(vec2 p){
  vec2 f=fract(p);
  return textureLod(cloud,(floor(p)+f*f*(3.-2.*f)+.5)/256.,0.).rgb;
}
// Each copy fades out before its phase wraps. Travel is bounded to one
// cycle, even after a long voyage or when the tidal current reverses.
vec3 flowNoise(vec2 p,vec2 span){
  vec2 phase=fract(vec2(.0,.5)+time*.173);
  float weight=smoothstep(.0,1.,abs(2.*phase.x-1.));
  vec3 a=textureLod(cloud,((p-span*phase.x)*1.5+.5)/256.,0.).rgb;
  vec3 b=textureLod(cloud,((p-span*phase.y)*1.5+.5)/256.,0.).rgb;
  return mix(a,b,weight);
}
vec3 smallWaves(inout vec3 n,vec2 p,float range,float footprint,float energy,bool channel){
  float near=1.-smoothstep(32.,101.,range);
  vec3 chop=channel?flowNoise(p*.5,breaker.zw*(.5/.173)):
    waterNoise(mat2(.75,.25,-.25,.75)*p-time*vec2(.57,.19));
  vec3 run=waterNoise(mat2(1.25,-.5,.5,2.75)*p-time*vec2(.41,-.89)+chop.rg*.85);
  vec2 slope=(chop.gb-.5)*.091+(run.rg-.5)*.183*near;
  float speckle=.5;
  if(quality>0&&near>.01){
    vec3 detail=waterNoise(mat2(4.25,1.,-2.,7.25)*p+time*vec2(.94,-1.39)+run.bg*1.62);
    float rippleMask=(1.-smoothstep(.059,.205,footprint))*near;
    slope+=(detail.gb-.5)*rippleMask*.153;
    speckle=mix(.5,detail.r,rippleMask);
    if(quality>1&&!channel&&footprint<.076){
      vec3 pore=waterNoise(mat2(13.,-7.,3.,19.)*p+time*vec2(-2.1,1.68)+detail.gb*1.9);
      // Fade foam and slope together before retiring the finest octave.
      float fine=(1.-smoothstep(.015,.076,footprint))*near;
      slope+=(pore.rg-.5)*.112*fine;
      speckle=mix(speckle,pore.b,.27*fine);
    }
  }
  slope*=energy*(1.-smoothstep(.27,1.05,footprint));
  n=normalize(n+vec3(slope.x,0.,slope.y));
  return vec3(chop.r,run.b,speckle);
}

// Sub-surface light covers a longer path at a glancing angle. Refract the
// viewing ray into water (air/water index ratio about .75) before applying
// wavelength-dependent extinction to the bed. Keep the bottom visible in
// ankle-deep water. The blue shelf gives way to a dark offshore basin.
vec3 oceanBed(float depth,vec2 p,vec3 n,vec3 ray,vec3 ripples,float d){
  float angle=sat(dot(n,-ray));
  float travel=depth*inversesqrt(.4375+.5625*angle*angle);
  vec3 scatter=mix(vec3(.056,.344,.343),vec3(.023,.194,.259),smoothstep(1.4,15.,depth));
  scatter=mix(scatter,vec3(.021,.087,.158),smoothstep(9.,123.,depth));
  scatter*=.81+.26*ripples.x+.14*ripples.y;
  float transmission=smoothstep(.0,.194,breaker.y);
  scatter+=vec3(.031,.221,.187)*transmission*(.54+.46*sat(dot(ray,sun)))*directSun;
  if(depth<18.){
    vec2 sandUV=p*.5+n.xz*min(.73,travel*.271);
    vec3 rock=waterNoise(sandUV*.5);
    float grain=tex(4,sandUV).r;
    float pool=smoothstep(.38,.85,.72*rock.r+.28*rock.g);
    vec3 sand=mix(vec3(.748,.635,.444),vec3(.387,.431,.319),pool);
    sand*=.81+.29*grain+.14*rock.b;
    if(quality>0&&depth<7.&&d<46.){
      vec3 caustic=waterNoise(sandUV*5.+(ripples.xy-.5)*1.7+time*vec2(.19,.41));
      float line=1.-smoothstep(.012,.129,abs(caustic.r-caustic.g));
      float bright=smoothstep(.03,.47,depth)*(1.-smoothstep(2.3,7.,depth));
      sand+=vec3(.114,.146,.13)*line*bright*(1.-smoothstep(19.,46.,d))*directSun;
    }
    vec3 transmittance=exp(-vec3(.595,.294,.256)*(travel+depth*.48));
    scatter=mix(scatter,sand,transmittance);
  }
  return scatter;
}

// A steep crest admits air offshore. In the shoals the moving band of
// broken water follows the actual sounding contours into each inlet.
float surfFoam(float depth,vec3 ripples,float range,vec2 uv,float footprint){
  float white=smoothstep(.084,.315,breaker.y+.095*(ripples.y-.5));
  float surf=0.;
  if(depth<4.){
    float shore=depth+.22*(ripples.x-.5)+.07*(ripples.y-.5);
    float run=sin(shore*4.7+time*1.46+1.87*ripples.x+breaker.x*4.3);
    float froth=1.-smoothstep(.04,.221,abs(shore-.103-.087*run));
    surf=froth*.72+smoothstep(.46,1.,run)*(.41+.48*storm);
    surf*=1.-smoothstep(1.05,3.7,depth);
  }
  float breaking=max(white,surf);
  if(breaking<.012||range>152.)return 0.;
  float lace=.68*ripples.z+.32*ripples.y;
  float pinholes=0.;
  if(quality>0&&footprint<.25){
    vec3 cells=waterNoise(uv*10.+ripples.xy*2.7-time*vec2(.74,.57));
    float strands=1.-smoothstep(.043,.271,abs(cells.g-cells.r));
    float focus=1.-smoothstep(.023,.25,footprint);
    pinholes=focus*smoothstep(.47,.91,cells.b)*.65;
    lace=mix(lace,.66*strands+.34*cells.b,.46*focus);
  }
  float frost=smoothstep(.29,1.03,breaking*.74+lace-.26);
  float veil=mix(.21,.91,frost)*(1.-pinholes);
  return veil*smoothstep(.012,.53,breaking)*(1.-smoothstep(55.,152.,range));
}

vec3 seaGlint(vec3 r,float footprint,float foam,float shadow){
  float rough=sat(.55*storm+.29*rain+smoothstep(.026,.32,footprint));
  float core=mix(1100.,92.,max(rough,steadyLights));
  float glare=pow(sat(dot(r,sun)),core)*mix(.94,.19,rough);
  float halo=pow(sat(dot(r,sun)),48.)*.084;
  float night=pow(sat(dot(r,moon)),.69*core);
  vec3 light=tintSun*(halo+glare)*shadow*directSun;
  light+=vec3(.371,.51,.73)*night*moonlight*.56;
  return light*(1.-foam)*mix(1.,.23,steadyLights);
}
`
