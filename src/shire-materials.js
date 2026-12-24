import {T} from './surfaces.js'
import {villageMattes} from './shire-relief.js'

// Texture origins are shared across wall cuts, storeys and verges. Only
// the low frequencies are calculated here. The broken beds, individual
// reeds and stone lips live in a filtered height and pigment survey.
export const shireMaterials=`
 if(m==${T.limestone}){
   float rock=tex(2,st*vec2(.903,1.14)).g;
   float grain=tex(12,st*1.627).r;
   float chalk=tex(13,st*.233).r;
   float pitting=tex(4,st*1.159).g;
   float vein=tex(2,st*vec2(.326,1.32)).r;
   vec2 warp=vec2(rock+grain*.718-.738,.77*rock+.693*grain-.63);
   vec2 q=st+warp*vec2(.034,.027);
   q.y+=.019*sin(2.52*st.x+st.y*.95)+.007*sin(4.73*st.x+st.y*2.5);
   q.x+=.086*st.y+.037*sin(st.y*1.98);
   vec2 block=q/vec2(5.84,3.86);
   float shape=texture(book,vec3(block,${villageMattes.stone}.0)).a;
   float face=texture(book,vec3(block,${villageMattes.face}.0)).a;
   vec2 dd=fwidth(st);
   float closeStone=1.-smoothstep(.021,.089,max(dd.x,dd.y));
   float tint=face-.5;
   vec3 chalkStone=vc*vec3(1.057,1.047,1.007);
   chalkStone*=vec3(1.)+vec3(.144,.049,-.113)*tint;
   float grainShade=.289*(grain-.52)+.378*(rock-.385)+.231*(pitting-.387)+.121*(vein-.372);
   float eroded=smoothstep(.59,.816,grain*.337+chalk*.409+.31*rock);
   vec3 light=chalkStone*(.989+(shape-.477)*1.09+grainShade+.22*(chalk-.51));
   vec2 flow=vec2(st.x+.063*warp.x,st.y+.071*warp.y);
   float wash=tex(2,flow*vec2(.382,.099)).g;
   float age=smoothstep(.481,.746,wash*.79+grain*.21);
   albedo=light*mix(vec3(1.),vec3(.702,.747,.603),age);
   albedo=mix(albedo,chalkStone*1.169,.53*eroded);
   // Slightly recessed bedding under raking light. Follow the actual
   // face in view space even on sloping, skewed or reversed gables.
   vec3 dx=dFdx(vp),dy=dFdy(vp);
   vec3 a=cross(dy,n),b=cross(n,dx);
   float det=dot(dx,a);
   float relief=(shape+.162*grain+.043*face)*.014;
   vec3 slope=a*dFdx(relief)+b*dFdy(relief);
   n=normalize(n-sign(det)*slope/max(1.e-7,abs(det))*closeStone);
   spec=.019+.061*wet;
 }
 if(m==${T.stoneTile}){
   float grit=tex(2,st*1.019).g;
   float ash=tex(12,st*.823).g;
   float gold=tex(13,st*.374).g;
   float age=tex(2,st*vec2(.097,.169)).g;
   vec2 q=st+vec2(.019*(grit-.4),.023*(ash-.56)+.005*sin(st.x*3.75+st.y));
   float scale=texture(book,vec3(q/vec2(5.67,4.009),${villageMattes.slate}.0)).a;
   float lichen=smoothstep(.544,.776,.531*gold+.319*ash+.281*grit);
   vec3 weather=vec3(.92,.992,1.035);
   float cut=.828+1.28*(scale-.422)+.379*(grit-.4)+.298*(ash-.525);
   albedo=vc*mix(weather,vec3(1.099,1.077,.774),lichen)*cut;
   albedo*=.876+.32*age;
   spec=.026+.146*wet;
 }
 if(m==${T.thatch}){
   // Comb the reed up the pitch in swathes of varying depth. At the
   // skirt the weathered cut ends are darker than the freshly laid cap.
   float x=st.x+.012*sin(st.y*3.673+st.x*1.33)+.021*sin(st.y*1.63+st.x*3.61);
   vec2 uv=vec2(x,st.y);
   float fibre=texture(book,vec3(uv*vec2(.671,.363),${villageMattes.reed}.0)).a;
   float clump=texture(book,vec3(uv*vec2(.151,.268),${villageMattes.reed}.0)).a;
   float bristle=tex(2,uv*vec2(1.227,.152)).g;
   float taper=tex(12,uv*vec2(.482,.071)).r;
   float broad=tex(2,uv*vec2(.274,.159)).g;
   float comb=tex(13,uv*vec2(.437,.529)).r;
   float bunch=.201*(taper-.527)+.676*(bristle-.399)+.693*(clump-.485)+.81*(fibre-.485);
   float stain=smoothstep(.311,.607,.55*broad+.342*comb+.187*bristle);
   float eave=1.-smoothstep(.023,.51,st.y+.11*(bristle-.43)+.059*(clump-.5));
   float shear=.035*sin(st.y*29.+bristle*2.36+comb*3.3)*(1.-smoothstep(.04,.137,fwidth(st.y)));
   vec3 rye=vc*vec3(.976,.897,.849)*(.948+bunch+.35*(broad-.394)+shear-.224*eave);
   vec3 old=vec3(.96,.882,.761)*dot(rye,vec3(.303,.506,.107));
   albedo=mix(rye,old,.63*stain);
   spec=.011+.058*wet;
 }
`
