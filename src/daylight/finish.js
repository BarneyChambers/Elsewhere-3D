import {rows,side,storeys} from './layout.js'

// People and carried gear share the room's incident light. Only the
// static world resolves individual panes and samples floor wear.
export const daylightFinish=`
#ifdef STAIR_SHADE
 #define ROOM_LIGHTING
#elif defined(TAILORED) || defined(CITIZEN) || defined(INFECTED) || (defined(GEAR) && !defined(STREET))
 #define ROOM_LIGHTING
#endif
#ifdef ROOM_LIGHTING
 uniform highp sampler2D daylightMap;
 uniform vec4 daylightFrame,daylightTerms,daylightLinks;
 uniform vec4 lowerFrame,lowerTerms,upperFrame,upperTerms;
 const int baySide=${side};
 const float bayRows=${rows*storeys}.;
 const float bayRatio=${side}./bayRows;

 #ifdef STAIR_SHADE
 // Resolve the actual plane of one visible opening instead of tracing
 // the view ray through a series of depth buffers. This also works when
 // the casement itself lies beyond the edge of the picture.
 float paneLight(int slot,int row,vec2 uv,float scale,float y,vec3 ray,float rough){
   if(slot==0)return 0.;
   ivec2 key=ivec2(slot%baySide,row+baySide*7+3*(slot/baySide));
   vec4 pin=texelFetch(daylightMap,key,0);
   vec4 span=texelFetch(daylightMap,key+ivec2(0,1),0)*255.;
   vec4 cut=texelFetch(daylightMap,key+ivec2(0,2),0)*255.;
   vec2 delta=((pin.xy*256.+pin.zw)/257.-uv)/scale;
   vec2 axis=normalize(span.xy-128.),perp=vec2(-axis.y,axis.x);
   float den=dot(ray.xz,perp);
   if(abs(den)<.033)return 0.;
   float travel=dot(delta,perp)/den;
   if(travel<.0||travel>11.)return 0.;
   float x=dot(ray.xz*travel-delta,axis);
   float h=y+ray.y*travel-cut.x/64.;
   float w=span.z/64.,height=span.w/64.;
   float blur=.046+rough*(.38+travel*.55);
   vec2 edge=vec2(w-abs(x),min(h,height-h));
   float fit=smoothstep(-blur,blur,edge.x)*smoothstep(-blur,blur,edge.y);
   // The transom and mullions survive a soft reflection. Once the sash
   // breaks there are no bars, only the stone or timber reveals.
   float bar=cut.z<.5?9.:cut.z<1.5?abs(x):abs(abs(x)-w*.34);
   if(cut.y>1.)bar=min(bar,abs(h-cut.y/64.));
   float rails=1.-(.037/(blur+.029))*(1.-smoothstep(.0,.023+blur,bar));
   return fit*rails*cut.w*(1./255.)*smoothstep(.041,.225,abs(den))*(1.-smoothstep(5.,10.,travel));
 }

 // Resolve two neighbouring directions at the same probe.
 vec2 bayPair(ivec2 cell,int sector){
   vec4 ids=texelFetch(daylightMap,cell+ivec2(0,baySide*(sector>>2)),0);
   float first=ids[sector&3];
   if((sector&3)==3)ids=texelFetch(daylightMap,cell+ivec2(0,baySide*(((sector+1)&15)>>2)),0);
   return vec2(first,ids[(sector+1)&3]);
 }

 // Filter visibility, never interpolate addresses. Usually all eight
 // probes agree and the plane is intersected just once. Keep at most two
 // distinct apertures even at a junction of rooms.
 float windowRay(int row,vec2 uv,float scale,float y,vec3 ray,float rough){
   float len=abs(ray.x)+abs(ray.z);
   if(len<.018)return 0.;
   float a=4.*abs(ray.z)/len;
   if(ray.x<0.)a=8.-a;
   if(ray.z<0.)a=16.-a;
   int sector=int(a)&15;
   vec2 pos=uv*float(baySide)-.5;
   ivec2 cell=ivec2(floor(pos));
   cell.y+=row+baySide*3;
   vec2 p=bayPair(cell,sector),q=bayPair(cell+ivec2(1,0),sector);
   vec2 s=bayPair(cell+ivec2(0,1),sector),t=bayPair(cell+ivec2(1,1),sector);
   vec4 left=vec4(p.x,q.x,s.x,t.x),right=vec4(p.y,q.y,s.y,t.y);
   vec4 high=max(left,right);
   float first=max(max(high.x,high.y),max(high.z,high.w));
   if(first<=0.)return 0.;
   float light=paneLight(int(first*255.+.5),row,uv,scale,y,ray,rough);
   if(all(equal(left,vec4(first)))&&all(equal(right,vec4(first))))return light;
   vec2 w=fract(pos);
   vec4 weight=vec4(1.-w.x,w.x,1.-w.x,w.x)*vec4(1.-w.y,1.-w.y,w.y,w.y);
   float angular=smoothstep(.0,1.,fract(a));
   vec4 l=vec4(equal(left,vec4(first))),r=vec4(equal(right,vec4(first)));
   light*=dot(weight,mix(l,r,angular));
   high=max(left*(1.-l),right*(1.-r));
   float next=max(max(high.x,high.y),max(high.z,high.w));
   if(next<=0.)return light;
   l=vec4(equal(left,vec4(next)));r=vec4(equal(right,vec4(next)));
   return light+dot(weight,mix(l,r,angular))*paneLight(int(next*255.+.5),row,uv,scale,y,ray,rough);
 }

 #endif
 vec3 roomLightField(vec3 p,vec3 n,vec3 reflection,float distanceToEye,int mat,
   inout vec3 fill,inout vec3 albedo,inout float shadow,inout float shine,inout vec4 exposure){
   vec4 frame=daylightFrame,terms=daylightTerms;
   float offset=daylightLinks.x;
   if(p.y<frame.z-.021-terms.y){
     frame=lowerFrame;terms=lowerTerms;offset=daylightLinks.y;
   }else if(p.y>frame.z+terms.x+.016){
     frame=upperFrame;terms=upperTerms;offset=daylightLinks.z;
   }
   float y=p.y-frame.z;
   if(frame.w<=0.||y<-.021-terms.y||y>terms.x+.016)return vec3(0.);
   vec2 local=p.xz-frame.xy;
   // Pick the air on the visible side of a wall. An exterior face
   // samples outside the footprint even on a rotated or very large plan.
   vec2 uv=local*frame.w;
   #ifdef STAIR_SHADE
   uv+=n.xz*max(.084*frame.w,.81/float(baySide));
   #endif
   if(any(lessThanEqual(uv,vec2(.0)))||any(greaterThanEqual(uv,vec2(1.))))return vec3(0.);
   vec2 sheet=uv*vec2(1.,bayRatio)+vec2(.0,offset/bayRows);
   vec4 sampleSky=textureLod(daylightMap,sheet,0.);
   if(sampleSky.a<.271)return vec3(0.);
   if(terms.z<1.)sampleSky=mix(textureLod(daylightMap,sheet+vec2(0.,bayRatio),0.),sampleSky,terms.z);
   float inside=daylightLinks.w*smoothstep(.271,.681,sampleSky.a);
   float openSky=sampleSky.r;
   if(offset==daylightLinks.x)exposure.xy=uv;
   exposure.zw=vec2(inside,openSky*inside);
   vec2 toward=(sampleSky.gb*255.-128.)/127.;
   // Cool light from the opening, a weaker warm return from the floor.
   // Faces looking into the room receive less sky than the lit jamb.
   float facing=clamp(.69+.33*n.y+.59*dot(n.xz,toward),.18,1.18);
   float roof=1.-.38*smoothstep(1.83,terms.x,y);
   float intensity=inside*(.043+.893*day+.16*moonlight);
   vec3 sky=mix(skyFill,horizon,.277)*vec3(.853,.981,1.104);
   sky=mix(sky,tintSun,.297*directSun*sat(dot(toward,sun.xz)));
   vec3 wall=vec3(.211,.147,.077)*(1.-.42*n.y);
   fill*=1.-intensity*(.311-.066*n.y);
   fill+=intensity*openSky*roof*(sky*facing*1.19+wall);
   shine*=1.-inside*(.85-.83*openSky);
   // No shadow pass on Low. Admit a soft solar patch only along a clear
   // line to an aperture, never across the entire floor under a roof.
   if(quality==0&&directSun>.012){
     #ifdef STAIR_SHADE
     float beam=.0;
     if(openSky>.013&&dot(n,sun)>.0&&y<2.88)beam=windowRay(int(offset),uv,frame.w,y,sun,.082);
     #else
     // Moving cloth takes the directional moment of the same openings
     // on Performance, without tracing a plane for every moving limb.
     float beam=openSky*sat(dot(toward,sun.xz)*1.46);
     #endif
     shadow*=mix(1.,beam*.824,inside);
   }

   #ifdef STAIR_SHADE
   bool garage=mat==2&&terms.y>.02&&abs(y+terms.y)<.016;
   bool floorFace=n.y>.84&&y<.073&&(garage||mat==41||mat==42||mat==43||mat==44||
     (mat>=92&&mat<=96)||mat==101);
   bool wallFace=abs(n.y)<.25&&y<1.19&&(mat==40||mat==97||mat==99||mat==100);
   if((!floorFace&&!wallFace)||distanceToEye>19.)return vec3(0.);
   vec4 patina=textureLod(daylightMap,sheet+vec2(0.,2.*bayRatio),0.);
   float extent=inside*(1.-smoothstep(12.,19.,distanceToEye));
   float wear=.52+.72*terms.w;
   float grain=.5;
   if(quality>0)grain=noise2(local*vec2(8.55,11.74)+vec2(.78,2.19));
   if(wallFace){
     float stain=grain;
     if(quality>0&&patina.b>.01)
       stain=noise2(vec2(dot(local,vec2(n.z,-n.x))*32.7,y*1.16));
     float tide=(1.-smoothstep(.17,.67+.38*stain,y))*patina.b;
     float kick=patina.g*(1.-smoothstep(.13,.76,y));
     albedo*=1.-extent*wear*(tide+kick)*(.326-.254*stain)*vec3(.87,1.,1.24);
     return vec3(0.);
   }
   // Settled dust at the board ends, loss of dye below an old window
   // and foot traffic on either side of a door. The wear stays with the
   // floor when the light switches, the sun moves or a pane is patched.
   float rim=patina.r*(1.-.67*patina.g);
   float scuff=wear*patina.g*(.52+.78*grain);
   float faded=wear*patina.b*(.054+.105*grain);
   albedo*=1.-extent*(rim*(.211+.118*wear)+scuff*.174);
   albedo+=extent*faded*vec3(.376,.313,.228);
   bool fabric=mat==94||mat==101;
   if(!fabric&&patina.g>.012&&quality>0){
     float radius=2.*patina.a-1.;
     float score=min(abs(radius),abs(radius+.056)*2.5);
     float scrape=1.-smoothstep(.002,.029+.0026*distanceToEye,score);
     float use=extent*wear*smoothstep(.011,.47,patina.g)*(.39+.84*grain);
     albedo*=1.-.43*scrape*use;
     albedo+=vec3(.064,.051,.034)*use*(1.-smoothstep(.002,.014,abs(radius-.023)));
   }
   // Catch the wet return from the yard only where rain can actually
   // blow in. No moving noise, screen-space mirror or extra weather pass.
   float film=.0;
   if(sampleSky.a>.754&&rain>snow+.014){
     float spray=(sampleSky.a*255.-192.)/63.;
     float beads=quality>0?noise2(local*3.76+grain*.27):.5;
     film=extent*sat(.73*wet+2.08*(rain-snow))*smoothstep(.063,.69,spray+.38*(beads-.5));
     albedo*=1.-film*vec3(.38,.34,.29);
     if(!fabric)shine+=.187*film;
   }
   if(quality==0||openSky<.028||fabric||reflection.y<.11)return vec3(0.);
   float ceramic=(mat==93?.264:mat==95?.182:mat==92?.163:garage?.021:.082)+.241*film;
   float gloss=windowRay(int(offset),uv,frame.w,y,reflection,mat==93?.119:.187);
   gloss*=extent*ceramic*(.72+.59*grain)*(1.-.45*rim)*(1.-.43*scuff);
   gloss*=smoothstep(.028,.31,openSky)*(.52+.48*(1.-reflection.y));
   return sky*gloss*(.066+day+.22*moonlight);
   #elif defined(SURVIVOR_FACE)
   // The opening is also the source of a cool night reflection on a
   // wet shoulder. Use the direction and visibility of these same panes.
   float facingBay=sat(.21+.39*n.y+1.16*dot(n.xz,toward));
   float image=sat(.14+1.23*dot(reflection.xz,toward));
   return sky*inside*openSky*roof*(.17+1.68*facingBay+1.12*image);
   #else
   return vec3(0.);
   #endif
 }
#endif
`
