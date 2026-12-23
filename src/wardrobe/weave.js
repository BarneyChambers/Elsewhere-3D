import {TextureLoader} from 'three'

// One non-colour-managed atlas. The pattern shader works in display RGB.
// Share it across wardrobe materials and WebGL contexts, as with the rigs.
let dermis
export function skinAtlas(url=typeof GAME_FILES!=='undefined'&&GAME_FILES.images?.dermis){
  if(!dermis&&url&&typeof document!=='undefined'){
    dermis=new TextureLoader().load(url)
    dermis.flipY=false
    dermis.anisotropy=4
  }
  return {value:dermis??null}
}

let cloth
export function fabricAtlas(url=typeof GAME_FILES!=='undefined'&&GAME_FILES.images?.fabric){
  if(!cloth&&url&&typeof document!=='undefined'){
    cloth=new TextureLoader().load(url)
    cloth.flipY=false
    cloth.anisotropy=4
  }
  return {value:cloth??null}
}

// Pattern coordinates in the bind frame keep markings fixed when a joint
// moves. Filtering by footprint softens sub-pixel checks and thread detail.
export const clothVertex=`
#ifndef STATIC_PORTRAIT
attribute vec2 faceMotion;
#endif
#ifdef USE_SKINNING
 uniform vec4 speechPose;
 uniform vec2 handCurl;
#endif
attribute vec3 dye;
#ifdef FOLDED_PRINT
attribute vec3 unfolded;
#endif
attribute vec2 fabricUV;
varying vec2 threadUV;
attribute vec4 finish;
varying vec4 clothPoint;
varying vec4 surfaceFinish;
varying float coverage;
void tailor(inout vec3 p,inout vec3 n,float clock){
  #ifdef FOLDED_PRINT
    clothPoint=vec4(unfolded,uv.y);
  #else
    clothPoint=vec4(p,uv.y);
  #endif
  threadUV=fabricUV;
  surfaceFinish=finish;
  coverage=1.;
  if(finish.x< -3.5)surfaceFinish.z=-finish.z;
  #ifndef STATIC_PORTRAIT
  else if(finish.x< -2.5&&finish.z<0.)surfaceFinish.z+=2.;
  #ifdef USE_SKINNING
    // The same motion bytes encode a pivot offset below the wrist.
    // Only the fingers bend, bypassing blink, speech and fabric sway.
    if(uv.x<0.){
      float angle=uv.x*(p.x>0.?handCurl.x:-handCurl.y);
      float c=cos(angle),s=sin(angle);
      mat2 turn=mat2(c,s,-s,c);
      vec2 radius=faceMotion*.096;
      p.xy+=turn*radius-radius;
      n.xy=turn*n.xy;
      return;
    }
  #endif
  float lid=faceMotion.x*.016;
  #ifdef USE_SKINNING
    float blink=speechPose.x;
  #else
    float blink=1.-smoothstep(.004,.023,abs(fract(clock*.237+uv.y)-.5));
  #endif
  if(faceMotion.y<0.){
    float tremor=sin(clock*(3.1+uv.y*2.8)+uv.y*38.);
    p.y+=faceMotion.y*.0036*tremor;
  }
  #ifdef USE_SKINNING
    p.y-=max(0.,faceMotion.y)*.008*speechPose.w;
  #endif
  if(lid!=0.){
    p.y-=lid*blink*.96;
  }
  #endif
  float sway=.012*sin(5.6*clock+p.y*7.)+.008*sin(clock*3.1+p.x*5.);
  p.xz+=vec2(sway,sway*.64)*uv.x;
}
`
export const clothFragment=`
#ifdef SURVIVOR_FACE
 uniform vec4 speechPose;
#endif
uniform sampler2D dermis;
uniform sampler2D fabric;
varying vec2 threadUV;
varying vec4 clothPoint;
varying vec4 surfaceFinish;
varying float coverage;
float loom(vec2 p){
  vec3 h=fract(p.xyx*vec3(.1031,.103,.0973));
  h+=dot(h,h.yzx+33.33);
  return fract((h.x+h.y)*h.z);
}
float fleck(vec2 t){
  vec2 p=floor(t),f=fract(t);
  f=f*f*(3.-2.*f);
  return mix(mix(loom(p),loom(p+vec2(1,0)),f.x),mix(loom(p+vec2(0,1)),loom(p+1.),f.x),f.y);
}
// Mirror the continuous samples at their edge. The tiny inset keeps
// linear filters inside the current swatch even around the side seams.
vec3 swatch(float slot,vec2 p){
  vec2 xy=abs(fract(.5*p)*2.-1.);
  return texture2D(fabric,(vec2(slot,3.)+.045+.91*xy)*vec2(.125,.25)).rgb;
}
// Screen-space surface gradients in metres respond to the scene lights.
// Decode the height from the very same sample as the colour. This avoids
// a tangent stream and additional normal-map lookups in the crowd.
float clothHeight=0.;
vec3 fabricNormal(vec3 plane,vec3 point){
  #ifndef STATIC_PORTRAIT
  vec3 dx=dFdx(point),dy=dFdy(point);
  vec3 a=cross(dy,plane),b=cross(plane,dx);
  float det=dot(dx,a);
  vec3 slope=(a*dFdx(clothHeight)+b*dFdy(clothHeight))*sign(det)/max(abs(det),1.e-10);
  float weight=1.-smoothstep(.003,.013,max(length(dx),length(dy)));
  if(surfaceFinish.x> -1.35)return normalize(plane-clamp(slope,vec3(-.32),vec3(.32))*weight);
  #endif
  return plane;
}
// Continue the same grain over the temples, jaw and moving nape. These
// coordinates are in metres in the bind pose, independent of panel UVs.
vec3 complexion(vec3 col,bool infected){
  if(infected){
    vec3 ratio=clamp(col/vec3(.64,.55,.47),.48,1.5);
    vec2 surface=clothPoint.zy+clothPoint.xy*vec2(.32,.47);
    float variation=fleck(surface*76.+clothPoint.w*81.);
    vec3 p=clothPoint.xyz*1000.+clothPoint.w*97.;
    float pores=(fleck(p.xy*1.35)+fleck(p.zy*1.35)+fleck(p.xz*1.35))/3.-.5;
    float mottling=fleck(p.xy*.24+p.z*.13)-.5;
    vec3 temple=vec3(.64,.528,.448)*mix(vec3(1.),ratio,.63);
    return temple*(.998+.18*(variation-.5)+.125*mottling+.31*pores);
  }
  vec3 p=clothPoint.xyz*1660.;
  float grain=fleck(p.zy+.41*p.xx)+fleck(p.xy-.53*p.zz)-1.;
  return col*(vec3(.94,.913,.899)+.114*grain);
}
#ifndef STATIC_PORTRAIT
// The right lower sheet contains surface landmarks. Sample a strip of
// the original material, removing its average brightness and retaining
// only local relief. Pigmentation still comes from the seeded character.
float tissue(float u,float t,vec4 box,float mid){
  vec2 uv=mix(box.xy,box.zw,clamp(vec2(u,t),0.,1.));
  vec3 skin=texture2D(fabric,(uv+vec2(1536.,1024.))/vec2(3072.,2048.)).rgb;
  float grey=dot(skin,vec3(.31,.6,.09));
  return clamp((grey-mid)*1.65,-.59,.46);
}
float anatomy(){
  float region=10.*(threadUV.x-.5),u=(fract(region)-.04)/.92,y=threadUV.y*1600.;
  float mask=smoothstep(0.,.14,min(u,1.-u));
  float height=0.;
  if(region<2.){
    bool inside=region<1.;
    vec4 upper=inside?vec4(144.,13.,299.,475.):vec4(531.,11.,683.,468.);
    vec4 lower=inside?vec4(910.,19.,994.,451.):vec4(1322.,29.,1409.,453.);
    height=mix(tissue(u,(1116.-y)/257.,lower,inside?.638:.54),
      tissue(u,(1456.-y)/349.,upper,inside?.576:.545),smoothstep(1096.,1129.,y));
    mask*=smoothstep(857.,890.,y)*(1.-smoothstep(1393.,1450.,y));
  }else if(region<3.){
    float knee=tissue(u,(632.-y)/249.,vec4(79.,514.,296.,1012.),.574);
    float quad=tissue(u,(823.-y)/251.,vec4(865.,597.,1041.,1007.),.555);
    height=mix(knee,quad,smoothstep(573.,614.,y));
    mask*=smoothstep(384.,434.,y)*(1.-smoothstep(768.,813.,y));
  }else if(region<4.){
    float t=clamp((507.-y)/375.,0.,1.);
    float w=mix(94.,58.,smoothstep(.47,.88,t));
    height=tissue(u,t,vec4(576.-w,519.,576.+w,1011.),.562);
    mask*=smoothstep(142.,198.,y)*(1.-smoothstep(471.,504.,y));
  }else{
    float t=(1188.-y)/196.;
    height=tissue(u,t,vec4(1159.,603.,1533.,923.),.659);
    mask*=smoothstep(990.,1028.,y)*(1.-smoothstep(1149.,1188.,y));
  }
  return mask*height;
}
#endif
vec3 drape(vec3 col){
  // The pattern scan supplies fold occlusion and thread detail. Retain the
  // actual inventory dye, procedural prints and condition on every layer.
  bool fashion=threadUV.x>.5;
  vec2 tile=floor(vec2(fract(threadUV.x*2.),threadUV.y)*4.);
  float grey=texture2D(fabric,threadUV).g;
  float balance=tile.y<.5?(tile.x<.5?.56:tile.x<1.5?.615:tile.x<2.5?.415:.34):
    tile.y<1.5?(tile.x<.5?.575:tile.x<2.5?.43:.46):
    tile.x<.5?.39:tile.x<1.5?.46:tile.x<2.5?.36:.34;
  if(fashion)balance=tile.y<.5?(tile.x<.5?.304:tile.x<1.5?.51:tile.x<2.5?.366:.314):
    tile.x<.5?.412:tile.x<1.5?.483:tile.x<2.5?.439:.312;
  float relief=clamp((grey-balance)*(fashion?2.36:2.08),-.68,.91);
  clothHeight=relief*.00165;
  float fibre=max(relief,0.);
  return col*(1.+relief)+(.057+surfaceFinish.y*.18)*fibre*fibre;
}
#ifdef DISTANT_OUTFIT
// By the far band, fibres, individual stains and pores are far smaller
// than a pixel. Retain the garment dye and bind-space patches of wear.
// The distant geometry has no face atlas or printed panels.
vec3 printCloth(vec3 col){
  if(surfaceFinish.x< -1.4)return col;
  vec2 uv=clothPoint.xy+vec2(.49,-.24)*clothPoint.z+clothPoint.w;
  float blot=loom(floor(uv*5.));
  if(surfaceFinish.x>=3.5&&surfaceFinish.x<9.5)col*=.71+.51*blot;
  float mud=surfaceFinish.w*max(0.,.84-.42*clothPoint.y+.34*blot);
  float stain=surfaceFinish.z*(.2+.78*smoothstep(.32,.84,blot));
  col*=1.-.27*mud;
  return mix(col,vec3(.14,.041,.031)+.14*col,stain);
}
#else
vec3 printCloth(vec3 col){
  if(surfaceFinish.x< -3.5){
    vec2 st=surfaceFinish.zw;
    bool infected=surfaceFinish.x< -11.75;
    vec2 atlas=vec2(st.x,(clamp(st.y,.002,.998)+(infected?1.:0.))*.5);
    bool female=st.x<.5;
    vec2 pixel=st*vec2(1774.,887.);
    float u=pixel.x-(female?450.:1342.);
    vec2 offset=vec2(u-(female?180.:181.)*sign(u),pixel.y-(female?254.:232.));
    #ifdef SURVIVOR_FACE
      // Deform the original atlas sample locally. Keep lashes, tear
      // ducts and the corners of the mouth fixed to their landmarks.
      vec2 gaze=speechPose.yz*vec2(5.6,-5.6);
      gaze*=1.-smoothstep(24.,67.,length(offset*vec2(1.,1.7)));
      offset-=gaze;
      atlas-=gaze/1774.;
      float gap=0.,teeth=0.;
      if(speechPose.w>.01&&abs(u)<154.&&pixel.y>522.&&pixel.y<765.){
        float x=u/(female?140.:147.);
        float arch=max(0.,1.-x*x);
        float seam=female?644.+11.*x*x-2.*x:631.5+8.*x*x;
        float d=pixel.y-seam;
        float opening=smoothstep(.02,1.,speechPose.w)*arch;
        float upper=-11.*opening,lower=21.*opening;
        float pull=clamp(d,upper,lower)*(1.-smoothstep(16.,89.,abs(d)));
        atlas.y-=pull/1774.;
        gap=smoothstep(-1.,2.,min(d-upper,lower-d))*smoothstep(0.,.15,opening);
        // Shade the incisors below the upper lip and into the corners.
        float edge=8.-2.*abs(fract(x*3.)-.5);
        teeth=(1.-smoothstep(edge-2.,edge+2.,d-upper))*smoothstep(.26,.94,opening);
        teeth*=.5+.5*smoothstep(0.,4.,d-upper);
      }
    #endif
    vec3 texel=texture2D(dermis,atlas).rgb;
    float r=length(offset);
    if(infected){
      bool blood=surfaceFinish.x< -13.5;
      float loss=clamp((-surfaceFinish.x-(blood?14.:12.))*1.25,0.,1.);
      vec3 ratio=clamp(col/vec3(.64,.55,.47),.48,1.5);
      vec3 skin=texel*mix(vec3(1.),ratio,.63);
      float lateral=smoothstep(286.,342.,abs(u));
      float edge=max(1.-smoothstep(9.,93.,pixel.y),lateral);
      vec3 temple=complexion(col,true);
      skin=mix(skin,temple,edge*.97);
      float cloud=1.-smoothstep(19.,33.,r);
      float glint=1.-smoothstep(1.,5.,length(offset+vec2(5.,9.)));
      skin=mix(skin,texel*(1.+loss*.48)+glint*.29,cloud);
      float side=clothPoint.w<.5?-1.:1.;
      vec2 q=vec2(u*side,pixel.y)-vec2(257.,469.);
      q.y+=62.*sin(91.*clothPoint.w);
      float lesion=1.-smoothstep(.21,1.,length(q/vec2(74.,115.)));
      float scatter=fleck(q*.038+clothPoint.w*54.)+.36*fleck(q*.12);
      float sore=lesion*smoothstep(.51,1.,scatter)*loss;
      skin=mix(skin,skin*(blood?vec3(.62,.22,.21):vec3(.38,.35,.33)),sore);
      float fade=1.-smoothstep(1.2,5.,length(fwidth(pixel)));
      vec2 stepUV=vec2(1./1774.,0.);
      vec3 across=texture2D(dermis,atlas+stepUV).rgb+texture2D(dermis,atlas-stepUV).rgb;
      skin+=fade*(1.-edge)*.26*(2.*texel-across);
      return mix(temple,skin,surfaceFinish.y);
    }
    float iris=1.-smoothstep(26.,34.,r);
    float white=(1.-smoothstep(.73,1.,length(offset/vec2(85.,36.))));
    vec3 base=female?vec3(.833,.627,.52):vec3(.76,.54,.42);
    vec3 face=texel*col/base;
    float eye=max(iris,white);
    float glint=1.-smoothstep(2.,5.,length(offset-vec2(-6.,-8.)));
    // Preserve scleral brightness across complexions and tint the limbus.
    float pigment=-surfaceFinish.x-4.;
    float age=2.*fract(pigment+.0001);
    float palette=floor(pigment+.0001);
    vec3 tint=palette<2.?vec3(1.03,.72,.54):palette<3.?vec3(1.19,.9,.58):
      palette<4.?vec3(.89,1.14,.84):palette<5.?vec3(.79,1.04,1.28):
      palette<6.?vec3(.77,.59,.42):palette<7.?vec3(.86,1.22,1.41):vec3(1.24,1.06,.65);
    face=mix(face,texel*mix(vec3(1.),tint,iris),eye);
    float bag=length((offset-vec2(0.,6.))*vec2(.58,1.));
    float crease=1.-smoothstep(1.,6.,abs(bag-49.+3.*sin(offset.x*.05)));
    face*=1.-age*.22*crease*smoothstep(18.,44.,offset.y);
    #ifdef SURVIVOR_FACE
      // The compressed eyelid still spans a few pixels in close-up.
      // Close the last sliver of sclera without flattening the lash line.
      float shut=smoothstep(.62,.98,speechPose.x)*(1.-smoothstep(.8,1.1,length(offset/vec2(85.,38.))));
      face=mix(face,col*.48,shut);
      glint*=1.-shut;
      face=mix(face,mix(vec3(.16,.052,.046),vec3(.7,.58,.49),teeth),gap);
    #endif
    if(surfaceFinish.y<.99)col=complexion(col,false);
    return mix(col,face+.49*glint,surfaceFinish.y);
  }
  #ifndef STATIC_PORTRAIT
  if(surfaceFinish.x< -2.5&&threadUV.x>0.){
    // Measure along the lock's circumference in millimetres. A narrow
    // curl needs fewer fibres than a whole crown, even at close range.
    float t=surfaceFinish.y;
    float u=atan(surfaceFinish.z,surfaceFinish.w)*(1000.*clothPoint.w);
    float wave=sin(u*.19+t*7.7);
    float line=u+.85*wave;
    // Keep an intermediate grain between the broad locks and the
    // fine ends. Filter each scale across the comb so the grain
    // still reads on a tilted head at portrait distance.
    float footprint=length(vec2(dFdx(line),dFdy(line)));
    float bundle=line*.65+.27*wave;
    float tuft=mix(loom(vec2(floor(bundle),1.)),loom(vec2(floor(bundle)+1.,1.)),
      smoothstep(0.,1.,fract(bundle)))-.5;
    line+=.29*tuft;
    float strand=fleck(vec2(line*1.64,t*10.))-.5;
    float fine=(fleck(vec2(line*3.61+strand*.71,t*23.))-.5)*(1.-smoothstep(.2,.67,footprint));
    float fibre=strand*(1.-smoothstep(.43,1.48,footprint))+.6*fine;
    tuft*=1.-smoothstep(.67,2.65,footprint);
    vec3 hair=col*(.98+.32*tuft+.57*fibre)+.067*(.36+.83*tuft+fibre);
    float root=smoothstep(-.125,.097,t+.082*tuft+.165*fibre);
    // The crown and beard sit on the fitted portrait itself. Reveal the
    // actual skin behind the finest ends, especially around both ears.
    if(root<.1)discard;
    vec3 skin=threadUV.xyy*vec3(2.,1.,.78);
    return mix(skin*(1.+.09*fine),hair,root);
  }
  #endif
  bool exposed=surfaceFinish.x<-.5&&surfaceFinish.x> -1.32;
  if(exposed&&surfaceFinish.w<=-.999)return complexion(col,surfaceFinish.x< -1.01);
  int motif=int(surfaceFinish.x+.5);
  vec2 uv=clothPoint.xy+vec2(.67,-.31)*clothPoint.z;
  vec2 p=uv*17.;
  float fade=1.-smoothstep(.36,2.7,length(fwidth(p)));
  vec3 printColor=col;
  if(motif==1||motif==10){
    vec2 check=step(.52,fract(p));
    printColor*=.58+.33*(check.x+check.y);
    if(min(fract(p.x*.5),fract(p.y*.5))<.06)printColor=mix(printColor,vec3(.92,.7,.41),.6);
  }else if(motif==2)printColor*=mix(.62,1.13,step(.21,fract(p.y)));
  else if(motif==3){
    vec2 delta=fract(p*.58)-.5;
    if(length(delta)<.264+.087*cos(5.*atan(delta.y,delta.x)))printColor=length(delta)<.11?vec3(1.,.69,.2):vec3(.99,.84,.69);
  }else if(motif>=4&&motif<=9){
    vec2 q=motif==9?floor(p*3.)/3.:p;
    float n=fleck(q*.64)+.39*fleck(q*2.3);
    vec3 accent=motif==5?vec3(.76,.62,.47):motif==6?vec3(.67,.76,.79):motif==7?
      vec3(.17,.38,.17):motif==8?vec3(.4,.43,.46):vec3(.39,.31,.18);
    printColor=n<.43?col*.46:n<.63?accent:n<.91?col:mix(col,vec3(.89,.84,.57),.44);
  }else if(motif==11)printColor*=mix(.83,1.06,step(.25,fract(p.y*.47+p.x*.37)));
  // The reflective bands are sewn on as geometry. Give the backing a
  // narrow woven glint without painting extra stripes across the body.
  else if(motif==12)printColor+=.024*max(0.,sin(98.*p.x)*cos(98.*p.y));
  else if(motif==13&&abs(clothPoint.x-.102)<.037&&abs(clothPoint.y-1.3)<.022&&clothPoint.z>.045)printColor=vec3(.93,.73,.32);
  col=mix(col,printColor,fade);
  vec2 rest=clothPoint.xy+vec2(.71,.17)*clothPoint.z;
  vec2 offset=fract(vec2(37.411,13.593)*clothPoint.w);
  if(exposed){
    float loss=clamp((-surfaceFinish.x-1.)*4.,0.,1.);
    // The anatomical panels and the swatches both follow the skin.
    // Use the same surface coordinates for pores and underlying grain.
    vec2 scale=threadUV.x<.5?vec2(5.06,4.11):vec2(15.7,-5.28);
    vec2 dermal=threadUV.x>.0001?threadUV*scale:vec2(rest.x,-rest.y)*vec2(4.4,3.3);
    vec3 skin=swatch(0.,dermal+offset);
    float bruise=smoothstep(.07,.24,skin.r-skin.g)*(1.-smoothstep(.27,.45,skin.g));
    vec3 aged=skin/vec3(.63,.53,.49);
    float pores=fleck(dermal*vec2(152.,-203.)+offset);
    col*=mix(vec3(1.),clamp(aged,.34,1.58),.19+.74*loss);
    clothHeight=(skin.g-.49)*.00084+(pores-.5)*.00015;
    #ifndef STATIC_PORTRAIT
    if(threadUV.x>.5){
      float detail=anatomy();
      col*=1.+detail*.83;
      clothHeight+=detail*.00132;
    }
    #endif
    #ifdef SURVIVOR_FACE
      // Keep exposed skin at the same relief scale as the portrait.
      clothHeight*=.36;
      col*=1.+.085*(pores-.5);
    #else
      col*=1.+.13*(pores-.5);
    #endif
    col*=mix(vec3(1.),vec3(1.,.938,.957),loss);
    col*=1.-bruise*vec3(.22,.46,.29)*loss;
    #ifndef STATIC_PORTRAIT
      // Negative dirt on the upper neck blends from chest to portrait.
      if(surfaceFinish.w<0.){
        col=mix(col,complexion(printColor,loss>.01),-surfaceFinish.w);
        clothHeight*=1.+surfaceFinish.w;
      }
    #endif
  }else if(surfaceFinish.x>-.5){
    if(threadUV.x>.001)col=drape(col);
    else{
      float hide=step(.2,surfaceFinish.y);
      vec3 weave=swatch(1.+hide,rest*vec2(3.6,2.7)+offset);
      float grain=weave.g-mix(.43,.285,hide);
      clothHeight=grain*.00129;
      col*=clamp(.99+grain*1.07,.61,1.41);
      col+=.10*max(grain,0.);
    }
  }
  float blood=surfaceFinish.z,mud=max(0.,surfaceFinish.w);
  if(mud+blood>.001){
    vec2 soiled=rest+offset*7.;
    float dirt=fleck(soiled*8.)+.34*fleck(soiled*51.);
    float grit=swatch(1.,soiled*3.46).r;
    float dust=clamp((dirt-.27+.34*mud-.18*clothPoint.y+.34*grit)*mud,0.,1.);
    col=mix(col,col*.51+vec3(.15,.097,.057)*grit,dust);
    // A sparse, gravity-aligned impression under a broken crust. Sample
    // in bind space so that it follows the actor through every stride.
    vec2 ink=rest*vec2(2.56,-1.77)+offset*2.;
    float drops=1.-swatch(3.,ink).g;
    float specks=1.-swatch(3.,ink*2.7+offset.yx).g;
    float wash=fleck(18.*soiled)+.34*fleck(64.*soiled)+.28*grit;
    float mottled=smoothstep(.57,1.18,wash+.16*blood);
    float stain=mottled*(.79*drops+.38*specks)+.21*drops+.064*specks;
    float strength=min(1.,pow(stain,.77)*1.8*blood);
    clothHeight+=strength*.00031;
    vec3 pigment=mix(vec3(.33,.079,.04),vec3(.093,.023,.022),.33*grit+.61*drops);
    col=mix(col,col*vec3(.42,.25,.22)+pigment*.45,.34*blood*mottled);
    col=mix(col,pigment*(.56+.67*grit)+.18*col,strength);
  }
  #ifndef STATIC_PORTRAIT
  if(surfaceFinish.x< -1.5&&fade>.01){
    // Stable rest-space marks, filtered out as the face recedes.
    vec2 q=uv+clothPoint.w;
    if(surfaceFinish.x< -2.5){
      float lock=fleck(vec2(q.x*264.+3.*sin(q.y*21.),q.y*28.));
      col*=1.+fade*(lock-.5)*.48;
    }else{
      // Two uncorrelated projections keep spots compact across temples
      // where the cloth projection alone would stretch into stripes.
      vec3 skin=clothPoint.xyz*412.+clothPoint.w*23.;
      float spot=smoothstep(.73,.93,.55*fleck(skin.xy)+.45*fleck(skin.zy));
      float warmth=fleck(q*48.)-.5;
      col*=vec3(1.)+fade*(warmth*vec3(.075,.131,.154)-spot*vec3(.12,.19,.22));
    }
  }
  #endif
  if(surfaceFinish.x<-.5)return col;
  return col*(1.+.041*sin(1533.*uv.y)*sin(1286.*uv.x)*fade);
}
#endif
`
