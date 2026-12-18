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

// Pattern coordinates in the bind frame keep markings fixed when a joint
// moves. Filtering by footprint softens sub-pixel checks and thread detail.
export const clothVertex=`
#ifndef STATIC_PORTRAIT
attribute vec2 faceMotion;
#endif
#ifdef USE_SKINNING
 uniform vec4 speechPose;
#endif
attribute vec3 dye;
attribute vec4 finish;
varying vec4 clothPoint;
varying vec4 surfaceFinish;
varying float coverage;
void tailor(inout vec3 p,float clock){
  clothPoint=vec4(p,uv.y);
  surfaceFinish=finish;
  coverage=1.;
  #ifndef STATIC_PORTRAIT
  if(finish.x< -3.5)surfaceFinish.z=-finish.z;
  else if(finish.x< -2.5&&finish.z<0.)surfaceFinish.z+=2.;
  float lid=faceMotion.x*.016;
  float blink=1.-smoothstep(.004,.023,abs(fract(clock*.237+uv.y)-.5));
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
#ifndef STATIC_PORTRAIT
uniform sampler2D dermis;
#endif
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
vec3 printCloth(vec3 col){
  #ifndef STATIC_PORTRAIT
  if(surfaceFinish.x< -3.5){
    vec2 st=surfaceFinish.zw;
    vec3 texel=texture2D(dermis,st).rgb;
    bool female=st.x<.5;
    vec2 pixel=st*vec2(1774.,887.);
    float u=pixel.x-(female?450.:1342.);
    vec2 offset=vec2(u-(female?180.:181.)*sign(u),pixel.y-(female?254.:232.));
    float r=length(offset);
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
    if(palette>7.5){
      face=mix(face,vec3(dot(texel/base,vec3(.3,.6,.1)))*col,.75);
      float socket=1.-smoothstep(71.,130.,length(offset*vec2(.87,1.)));
      vec3 bruised=vec3(dot(texel,vec3(.27,.55,.18)))*vec3(.68,.68,.61);
      float cloud=1.-smoothstep(18.,31.,r);
      bruised=mix(bruised,vec3(.69,.72,.64),cloud*.79);
      face=mix(face,bruised*(.61+.42*col.g),socket);
      glint*=.38;
    }
    float bag=length((offset-vec2(0.,6.))*vec2(.58,1.));
    float crease=1.-smoothstep(1.,6.,abs(bag-49.+3.*sin(offset.x*.05)));
    face*=1.-age*.22*crease*smoothstep(18.,44.,offset.y);
    return mix(col,face+.49*glint,surfaceFinish.y);
  }
  if(surfaceFinish.x< -2.5&&dot(surfaceFinish.zw,surfaceFinish.zw)>.8){
    float t=surfaceFinish.y;
    float a=atan(surfaceFinish.z,surfaceFinish.w);
    float u=a*75.+4.*sin(4.*a+t*3.)+t*t*8.;
    float broad=fleck(vec2(u*.44,t*3.));
    float strand=fleck(vec2(u*3.7,t*6.+broad));
    float fine=fleck(vec2(u*8.,t*8.));
    float aa=1.-smoothstep(.6,3.,fwidth(u));
    return col*(.70+.59*broad+aa*(.66*(strand-.5)+.38*(fine-.5)))*(.75+.25*smoothstep(0.,.09,t));
  }
  #endif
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
  float blood=surfaceFinish.z,mud=surfaceFinish.w;
  if(mud+blood>.001){
    vec2 soiled=uv+fract(vec2(37.411,13.593)*clothPoint.w)*7.;
    float dirt=fleck(soiled*9.)+.34*fleck(soiled*46.);
    float stain=fleck(soiled*14.+1.)+.28*fleck(soiled*54.)+.14*fleck(soiled*161.);
    col=mix(col,vec3(.29,.207,.135),smoothstep(.97,.99,dirt+.55*mud-.22*clothPoint.y)*mud);
    col=mix(col,vec3(.29,.036,.026),smoothstep(1.14,1.22,stain+.49*blood)*min(1.,blood*1.77));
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
`
