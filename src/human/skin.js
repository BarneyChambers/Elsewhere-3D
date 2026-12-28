import {Color,DataTexture,LinearFilter,LinearMipmapLinearFilter,MathUtils,MeshStandardMaterial,RepeatWrapping,Vector4} from 'three'
import {canGrowBeard} from './wardrobe.js'

// A single tiny mipmapped tile feeds all close characters. Sampling several
// scales is cheaper than evaluating independent 3D noise fields per pixel.
// It stores independent neutral values. All colour stays in the material.
let tile,users=0
function detailTile(material){
  if(!tile){
    const pixels=new Uint8Array(128*128*4)
    let seed=33491
    for(let i=0;i<pixels.length;i++){
      seed=Math.imul(seed,1664525)+1013904223>>>0
      pixels[i]=seed>>>24
    }
    tile=new DataTexture(pixels,128,128)
    tile.name='HM08 surface detail'
    tile.wrapS=tile.wrapT=RepeatWrapping
    tile.magFilter=LinearFilter
    tile.minFilter=LinearMipmapLinearFilter
    tile.generateMipmaps=tile.needsUpdate=true
  }
  users++
  function release(){
    material.removeEventListener('dispose',release)
    if(!--users){tile.dispose();tile=null}
  }
  material.addEventListener('dispose',release)
  return {value:tile}
}

// Blend the four registered skin maps in linear light. Each factor is
// constant across a draw. Skip unused reads and bind the active texture to
// any idle slot so a single endpoint needs only its own GPU upload.
const surfaceMaps=`
  #ifdef USE_MAP
    vec4 portrait=vec4(0.);
    if(hmBlend.x>0.)portrait+=hmBlend.x*texture2D(map,vMapUv);
    if(hmBlend.y>0.)portrait+=hmBlend.y*texture2D(hmYoungMale,vMapUv);
    if(hmBlend.z>0.)portrait+=hmBlend.z*texture2D(hmOldFemale,vMapUv);
    if(hmBlend.w>0.)portrait+=hmBlend.w*texture2D(hmOldMale,vMapUv);
    diffuseColor*=portrait;
  #endif
`

function blendMaps(mat,m,maps){
  const u=mat.userData
  const age=MathUtils.smoothstep(m.age??35,34,84)
  const shape=MathUtils.smoothstep(m.gender??.5,.18,.82)
  const w=u.hmBlend.value.set((1-age)*(1-shape),(1-age)*shape,age*(1-shape),age*shape)
  const active=w.x?maps.youngFemale:w.y?maps.youngMale:w.z?maps.oldFemale:maps.oldMale
  mat.map=active
  u.hmYoungMale.value=w.y?maps.youngMale:active
  u.hmOldFemale.value=w.z?maps.oldFemale:active
  u.hmOldMale.value=w.w?maps.oldMale:active
}

// Authored marks follow the neutral skin through every facial expression,
// including across UV seams. Coordinates are metres in the HM08 bind pose.
const common=`
uniform sampler2D hmYoungMale,hmOldFemale,hmOldMale;
uniform vec4 hmBlend;
varying vec3 vHuman;
uniform vec4 hmDetail,hmMarks,hmAge,hmWeather,hmDamage,hmComplexion;
uniform vec4 hmBeard;
uniform vec3 hmRootTint;
#ifdef HM_CLOSE
  uniform sampler2D hmGrain;
#endif
float hmSpot(vec3 p,vec3 center,vec3 extent){
  vec3 d=(p-center)/extent;
  return 1.-smoothstep(.025,1.,dot(d,d));
}
float hmFold(float x,float width){
  return 1.-smoothstep(.08,1.,abs(x)/width);
}
`

// Integrate a compact triangular response at the light terminator. Red
// travels furthest in skin. The correction keeps the original incident
// colour, shadow attenuation and Three's separate GGX specular term.
const wrap=`
#include <lights_physical_pars_fragment>
#ifdef HM_CLOSE
  void hmDirect(const in IncidentLight light, const in vec3 pos,
      const in vec3 n, const in vec3 viewDir, const in vec3 coatN,
      const in PhysicalMaterial tissue, inout ReflectedLight reflected){
    RE_Direct_Physical(light,pos,n,viewDir,coatN,tissue,reflected);
    float cosine=dot(n,light.direction);
    vec3 width=vec3(.59,.34,.22);
    vec3 shoulder=max(width-abs(cosine),vec3(0.));
    // The integrated kernel adds width squared / 6 to the diffuse lobe.
    vec3 extra=shoulder*shoulder/(4.*width)-max(cosine,0.)*width*width/6.;
    float through=hmSpot(abs(vHuman),vec3(.076,.706,.06),vec3(.025,.046,.047));
    extra+=vec3(.18,.039,.012)*through*max(-cosine,0.);
    float life=1.-.7*hmWeather.w;
    reflected.directDiffuse+=BRDF_Lambert(tissue.diffuseColor)*light.color*extra*life;
  }
  #undef RE_Direct
  #define RE_Direct hmDirect
#endif
`

const detail=`
  // A second frequency breaks the lattice of the tile. Very fine features
  // fade with the screen-space footprint rather than flickering at distance.
  float footprint=length(fwidth(hp));
  float micro=1.-smoothstep(.00066,.0024,footprint);
  float broad=1.-smoothstep(.0012,.005,footprint);
  vec4 pits=texture2D(hmGrain,plane*7.63);
  vec4 dots=texture2D(hmGrain,plane*2.83);
  float pore=(pits.x-.5)+.42*(dots.y-.5);
  // One jittered centre per cell avoids pulling freckles into streaks
  // when a large colour patch crosses them. Fade edges by the pixel size.
  vec2 cell=vec2(hp.x*(1.+78.*hp.x*hp.x),hp.y-.12*hp.z)*258.+hmAge.w*41.;
  vec3 seed=fract(floor(cell.xyx)*vec3(.1031,.103,.0973));
  seed+=dot(seed,seed.yzx+33.33);
  vec3 scatter=fract((seed.xxy+seed.yzz)*seed.zyx);
  vec2 spotOffset=fract(cell)-.5-.5*(scatter.xy-.5);
  float radius=.062+.15*detailNoise.b;
  float aa=clamp(112.*footprint,.024,.152);
  float freckles=1.-smoothstep(radius-aa,radius+aa,length(spotOffset));
  freckles*=smoothstep(.96-.54*hmDetail.x,.995-.43*hmDetail.x,scatter.z);
  float exposureMask=clamp(.072+.81*cheek+.64*nose+.23*forehead,0.,1.);
  skin*=1.-freckles*hmDetail.x*exposureMask*(.36+.27*dots.x)*micro;
  float mole=hmSpot(hp,vec3(-.041,.68,.13),vec3(.0021,.0023,.021));
  skin*=1.-hmDetail.y*.78*mole;
  float whiskers=chin*(1.-lip)*hmDetail.z;
  float bodyHair=smoothstep(.19,.27,abs(hp.x))*hmDetail.w;
  skin*=1.-max(whiskers,bodyHair*.67)*(.27+.67*(pits.g-.33)*micro);
  // Interrupted arcs on the forehead, radiating folds beside the eyes,
  // the lower eyelid and the groove running down from the nose.
  float browArc=hp.y+1.85*hp.x*hp.x;
  float wave=.00071*sin(157.*hp.x+4.3*hmAge.w)+.00073*(detailNoise.r-.5);
  float creases=hmFold(browArc-.758+wave,.00134)*.56+
                hmFold(browArc-.7657-wave*.78+.036*hp.x,.00106)+
                hmFold(browArc-.773+wave*.74-.022*hp.x,.00116)*.77+
                hmFold(browArc-.782-wave,.00098)*.32;
  creases*=forehead*(.13+.98*detailNoise.y);
  vec2 edge=hpAbs.xy-vec2(.045,.728);
  float fan=hmFold(edge.y+.145*edge.x,.0011)+hmFold(edge.y-.28*edge.x,.00086)+
            hmFold(edge.y+.53*edge.x,.00114);
  fan*=hmSpot(hpAbs,vec3(.056,.727,.119),vec3(.0135,.013,.047));
  float under=hmFold(eyeY+.0119-14.*eyeX*eyeX,.00145)*socket;
  float mouthFold=hpAbs.x-.016+.51*(hp.y-.686)+28.*max(.668-hp.y,0.)*max(.668-hp.y,0.);
  float smile=hmFold(mouthFold+.0012*(detailNoise.y-.5),.0022)*
              hmSpot(hpAbs,vec3(.024,.674,.15),vec3(.02,.028,.041));
  float folds=(.77*creases+.68*fan+.55*under+.68*smile)*hmAge.y*broad;
  float stretch=hmSpot(hpAbs,vec3(.118,.135,.075),vec3(.075,.11,.095))*
    pow(.5+.5*sin(hp.x*525.+hp.y*100.+stain*7.),11.)*hmMarks.w;
  skin*=1.+.17*stretch*micro-.265*folds;
  float ageSpots=smoothstep(.55,.92,hmComplexion.y)*smoothstep(.72,.94,detailNoise.w);
  skin*=1.-.24*ageSpots;
  float textureStrength=(.75+.51*cheek+.69*nose)*hmAge.x;
  hmPore=pore*textureStrength*micro;
  float ridge=lip*micro*(.5+(.5*sin(3710.*hp.x+7.*dots.b+82.*hp.y)));
  skin*=1.+hmPore*.133-.043*ridge;
  hmRelief=.000085*hmPore-.000184*folds+.00014*cut+.000063*stretch-.000037*ridge;
`

// Match the upper lip, cheek and sideburn curves of the compiled beard.
// This soft root layer stays with the skin between sparse, animated fibres.
const roots=`
  float fuzz=0.;
  if(dot(hmBeard,vec4(1.))>0.&&hp.y>.59&&hp.y<.78&&hp.z>.06){
    float x=hpAbs.x,y=hp.y+.0021*(detailNoise.g-.5),z=hp.z;
    float corner=smoothstep(.01,.033,x);
    float top=.6787-.0091*corner;
    float low=.669-.0117*corner;
    float whisker=smoothstep(.127,.135,z)*(1.-smoothstep(.028,.036,x))*
      smoothstep(low-.005,low+.001,y)*(1.-smoothstep(top-.002,top+.003,y))*
      (.78+.22*smoothstep(.0,.007,x));
    float lower=.6429+.012*smoothstep(.012,.03,x)+.0058*(1.-smoothstep(.0,.010,x));
    float upper=.6574+.0359*smoothstep(.026,.0747,x);
    float line=mix(lower,upper,smoothstep(.019,.032,x));
    float jaw=(1.-smoothstep(line-.003,line+.006,y))*smoothstep(.111-.68*x,.126-.66*x,z);
    float goatee=jaw*(1.-smoothstep(.025,.031,x+.006*(1.-smoothstep(.617,.648,y))));
    float earEdge=.009*(1.-smoothstep(.691,.712,y));
    float side=smoothstep(.054,.063,x)*(1.-smoothstep(.069,.076,x))*smoothstep(.066,.076,z)*
      (1.-smoothstep(.089+earEdge,.103+earEdge,z))*smoothstep(.668,.684,y)*(1.-smoothstep(.736,.77,y));
    vec4 mask=hmBeard*vec4(side,whisker,goatee,jaw);
    fuzz=max(max(mask.x,mask.y),max(mask.z,mask.w))*(1.-lip);
    #ifdef HM_CLOSE
      fuzz*=1.+(.38*(pits.g-.5)+.22*(dots.x-.5))*micro;
      hmRelief+=.00013*fuzz*(pits.g-.5)*micro;
    #endif
    fuzz=min(fuzz,.96);
    skin=mix(skin,min(hmRootTint,1.35*skin+.048),fuzz);
  }
`

const layers=`
  vec3 hp=vHuman;
  vec3 hpAbs=vec3(abs(hp.x),hp.yz);
  float cheek=hmSpot(hpAbs,vec3(.044,.706,.13),vec3(.039,.03,.046));
  float chin=hmSpot(hpAbs,vec3(.023,.64,.129),vec3(.059,.045,.055));
  float nose=hmSpot(hpAbs,vec3(.0,.697,.158),vec3(.022,.053,.042));
  float forehead=hmSpot(hpAbs,vec3(.013,.767,.141),vec3(.053,.031,.046));
  float eyeX=hpAbs.x-.031;
  float eyeY=hp.y-.728-.079*eyeX;
  float socket=hmSpot(hpAbs,vec3(.032,.727,.137),vec3(.027,.019,.036));
  float lowerLid=hmFold(eyeY+.0078-11.*eyeX*eyeX,.0059)*socket;
  float lid=hmFold(eyeY-.005+12.*eyeX*eyeX,.0031)*socket;
  // Follow the taper at both corners and the double peak of the upper
  // border in the unposed mesh. Expression poses carry the tint with it.
  float lipY=hp.y-.6603-1.47*hp.x*hp.x;
  float taper=saturate(1.-hp.x*hp.x*1645.);
  float bow=.00828*taper+.00216*hmFold(hpAbs.x-.0055,.0058);
  float mouth=smoothstep(.132,.151,hp.z)*(1.-smoothstep(.0202,.025,hpAbs.x));
  float lip=mouth*(1.-smoothstep(bow-.0016,bow+.0014,lipY))*
            smoothstep(-.0075*taper-.0015,.0015-.0075*taper,lipY);
  // The inner lip margin turns upward towards the rim lamp. Its tight
  // fold receives very little of that light, even when the lips are wet.
  float lipContact=(1.-smoothstep(.00072,.0026,abs(lipY+.00022)))*
    smoothstep(.127,.143,hp.z)*(1.-smoothstep(.0208,.0253,hpAbs.x));
  float vermilion=smoothstep(-.001,.002,lipY);
  float ear=hmSpot(hpAbs,vec3(.076,.704,.059),vec3(.02,.043,.032));
  float warm=cheek*.23+nose*.083+ear*.26;
  float tone=hmComplexion.x,age=hmComplexion.y;
  float stain=.5,patchiness=.5;
  vec4 detailNoise=vec4(.5);
  #ifdef HM_CLOSE
    vec2 plane=hp.xy+vec2(.42,-.29)*hp.z+vec2(hmAge.w,.84*hmAge.w);
    vec4 pigment=texture2D(hmGrain,plane*.135);
    detailNoise=texture2D(hmGrain,plane*.51);
    stain=pigment.x;
    patchiness=.54*stain+.31*detailNoise.x+.15*detailNoise.z;
  #else
    // The distant skin uses the authored UV map without any detail tiles.
    float uneven=dot(diffuseColor.rgb/max(diffuse,vec3(.003)),vec3(.21,.61,.18));
    stain=clamp(uneven*.68,.12,.91);
    patchiness=stain;
  #endif
  vec3 skin=diffuseColor.rgb;
  skin*=1.+vec3(.33,-.23,-.095)*warm;
  skin*=1.+vec3(.21,.14,.086)*(patchiness-.5)*(.42+age);
  skin*=1.-.118*socket-.182*lid;
  skin+=vec3(.011,.006,.004)*tone*hmFold(eyeY+.003-6.*eyeX*eyeX,.0021)*socket;
  skin*=1.-vec3(.086,.147,.085)*lowerLid*(.56+age);
  float nostril=hmSpot(hpAbs,vec3(.009,.684,.155),vec3(.008,.0045,.011));
  float hollow=hmSpot(hpAbs,vec3(.012,.648,.147),vec3(.028,.0066,.024));
  skin*=1.-.24*nostril-.083*hollow;
  skin*=mix(vec3(1.),vec3(.82,.66,.54),hmDamage.w*smoothstep(-.2,.6,hp.y));
  // A little capillary colour survives on lips and cheekbones, including
  // very dark complexions. The tint still responds to directional light.
  vec3 blush=mix(vec3(1.1,.71,.82),vec3(.89,.54,.68),vermilion);
  skin=mix(skin,skin*blush+vec3(.035,.011,.014)*tone,lip*.84);
  skin*=1.-.41*hmFold(lipY,.00134)*mouth-.1*lipContact;
  float blemish=hmSpot(hp,vec3(-.043,.698,.121),vec3(.034,.024,.052));
  skin*=1.-hmMarks.x*(.39*blemish*smoothstep(.21,.69,patchiness)+
    .17*smoothstep(.68,.84,patchiness));
  float scar=hp.x-.022+.24*(hp.y-.72)+.0016*(stain-.5);
  float cut=hmFold(scar,.0019)*hmSpot(hp,vec3(.022,.72,.127),vec3(.028,.056,.058));
  cut*=max(hmMarks.y,hmDamage.y);
  skin=mix(skin,skin*vec3(1.32,1.065,1.035)+.018,cut);
  float bruised=hmDamage.x*hmSpot(hp,vec3(-.045,.71,.114),vec3(.053,.046,.071))*(.48+.58*stain);
  skin=mix(skin,skin*vec3(.56,.28,.52),bruised);
  float band=abs(length((hp.xy-vec2(.266,.415))*vec2(1.,.88))-.038);
  float tattoo=(1.-smoothstep(.002,.004,band))*smoothstep(-.02,.025,hp.z);
  tattoo=max(tattoo,hmSpot(hp,vec3(.266,.416,.055),vec3(.013,.025,.05)));
  skin=mix(skin,vec3(.024,.041,.048),hmMarks.z*tattoo*.84);
  float hmPore=0.,hmRelief=0.;
  #ifdef HM_CLOSE
    ${detail}
  #endif
  ${roots}
  float decay=hmWeather.w;
  float grit=.5;
  #ifdef HM_CLOSE
    // Reuse the skin samples at three different scales. Fine grains
    // break up the edges of dried marks without an extra texture read.
    grit=.5+.45*(detailNoise.y-.5)*broad+(.36*(dots.z-.5)+.19*(pits.z-.5))*micro;
  #endif
  float grey=dot(skin,vec3(.299,.587,.114));
  // Preserve individual pigment under the waning flush. The sockets
  // deepen first. Lips cool and lose colour later in the progression.
  float drain=decay*(.63+.27*lip+.1*lowerLid);
  skin=mix(skin,vec3(.78,.84,.67)*grey,drain);
  skin*=1.-decay*(.08+.29*smoothstep(.44,.78,patchiness+.17*(grit-.5)));
  skin*=1.-decay*(vec3(.18,.31,.22)*socket+vec3(.08,.14,.085)*lowerLid);
  skin*=1.-lip*decay*vec3(.22,.17,.055);
  float soil=.74*patchiness+.26*detailNoise.w+.37*(grit-.5);
  float grime=smoothstep(.45,.77,soil+.06*hmWeather.y)*hmWeather.y;
  skin=mix(skin,skin*.43+vec3(.029,.019,.012),grime*.86);
  float wound=hmSpot(hp,vec3(.034,.7,.108),vec3(.045,.071,.065));
  float mark=patchiness+.072*hmWeather.z+.23*wound+.16*detailNoise.b+.46*(grit-.5);
  float splatter=smoothstep(.716,.887,mark);
  vec3 oxidized=mix(vec3(.04,.007,.004),vec3(.135,.01,.008),grit);
  skin=mix(skin,oxidized*(.57+stain),splatter*hmWeather.z*.94);
  diffuseColor.rgb=skin*(1.-.09*hmWeather.x);
`

const relief=`
  #include <normal_fragment_maps>
  #ifdef HM_CLOSE
    // Convert a height differential in metres to the two actual surface
    // directions. The bump follows head rotation, zoom and eyelid motion.
    vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
    vec3 across=cross(dy,normal),down=cross(normal,dx);
    float hmDet=dot(dx,across);
    vec3 slope=across*dFdx(hmRelief)+down*dFdy(hmRelief);
    normal=normalize(normal-slope*sign(hmDet)/max(abs(hmDet),.000000008));
  #endif
`

const stops=[0xf1cdbb,0xdfaa90,0xc38769,0x9f654a,0x724334,0x503129].map(c=>new Color(c))
const tint=new Color()
const silver=new Color(0xa19789)
export function skinMaterial(map,close=true){
  const mat=new MeshStandardMaterial({map,roughness:.59,name:'HM08 skin'})
  const params={hmRootTint:{value:new Color()},hmBeard:{value:new Vector4(0,0,0,0)},
    hmBlend:{value:new Vector4(1,0,0,0)},hmYoungMale:{value:map},hmOldFemale:{value:map},hmOldMale:{value:map}}
  if(close){
    mat.defines.HM_CLOSE=1
    params.hmGrain=detailTile(mat)
  }
  for(const key of ['hmDetail','hmMarks','hmAge','hmWeather','hmDamage','hmComplexion'])
    params[key]={value:new Vector4()}
  Object.assign(mat.userData,params)
  mat.customProgramCacheKey=()=>close?'hm-skin-3':'hm-skin-3-mid'
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,params)
    shader.vertexShader='attribute vec3 hmRest; varying vec3 vHuman;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\n vHuman=hmRest;')
    shader.fragmentShader=common+shader.fragmentShader
      .replace('#include <lights_physical_pars_fragment>',wrap)
      .replace('#include <map_fragment>',surfaceMaps)
      .replace('#include <color_fragment>','#include <color_fragment>\n'+layers)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        float tZone=saturate(.86*nose+.73*forehead+.45*cheek);
        float moisture=max(hmComplexion.w,hmComplexion.z*(.36+.64*tZone));
        float shine=moisture*(.183+.086*(grit-.5)+.052*(detailNoise.x-.5));
        roughnessFactor=clamp(roughnessFactor-shine-.055*tZone-lip*(.119-.048*vermilion)
          -.038*tone+.034*age+.16*hmPore+.11*fuzz+.19*lipContact,.324,.87);`)
      .replace('#include <normal_fragment_maps>',relief)
      .replace('#include <lights_physical_fragment>',`#include <lights_physical_fragment>
        material.specularColor*=(.67+.14*tone+.09*moisture)*(1.-.95*lipContact);
        material.specularF90*=(.77+.13*moisture)*(1.-.95*lipContact);`)
  }
  return mat
}

export function skinAppearance(mat,{style:s,morphs:m,seed,state},visibleBeard=true,maps){
  if(maps)blendMaps(mat,m,maps)
  const u=mat.userData,f=s.tone*(stops.length-1),i=Math.min(stops.length-2,Math.floor(f))
  mat.color.copy(stops[i]).lerp(stops[i+1],f-i).multiply(tint.setHex(s.skinTint))
  mat.color.r*=.929+.142*s.undertone
  mat.color.b*=1.179-.358*s.undertone
  u.hmDetail.value.set(s.freckles,s.moles,s.stubble,s.bodyHair)
  u.growsBeard=visibleBeard&&canGrowBeard(s)
  const cut=visibleBeard?s.beard:'none',whole=cut==='full'||cut==='stubble'
  const density=cut==='stubble'?.26:.6+.41*(s.beardLength??.5)
  u.hmBeard.value.set(whole||cut==='sideburns'?density:0,
    whole||cut==='moustache'||cut==='goatee'?density:0,cut==='goatee'?density:0,whole?density:0)
  u.hmRootTint.value.setHex(s.beardColor??0).lerp(silver,Math.pow(s.grey||0,2.55)).multiplyScalar(.68)
  u.hmMarks.value.set(s.birthmarks,s.scars,s.tattoos,s.stretchMarks)
  const age=Math.min(1,Math.max(0,((m.age??35)-18)/72))
  const crease=Math.max(0,(age-.2)*.94)
  u.hmAge.value.set(s.pores,Math.min(1,s.wrinkles+crease),s.stubble,((seed??0)%4093)/8191)
  u.hmComplexion.value.set(s.tone,age,0,0)
  exposeSkin(mat,state,true)
}
export function exposeSkin(mat,state,blood){
  const u=mat.userData
  u.hmWeather.value.set(Math.max(state.wetness,state.sweat*.76),state.dirt,blood?state.blood:0,(state.infection+1)/6)
  u.hmDamage.value.set(state.bruising,state.scarring,state.wear,state.sun)
  u.hmDetail.value.z=u.growsBeard?Math.max(u.hmAge.value.z,state.beardGrowth):0
  u.hmComplexion.value.z=state.sweat
  u.hmComplexion.value.w=state.wetness
}
