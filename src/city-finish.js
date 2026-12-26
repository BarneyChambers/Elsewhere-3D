// The same openings are cut in the main and shadow passes. These thin
// pieces sit above the lintel or on a balcony, clear of the actual glazing.
export const reliefCuts=`
bool frondGap(vec2 uv){
  float side=abs(uv.x-.5)*2.;
  float station=uv.y*26.-side*.72;
  float stagger=fract(sin(floor(station)*145.34+step(.5,uv.x)*5.37)*5367.532);
  float fade=1.-smoothstep(.23,.93,fwidth(station));
  return side>.073&&((fract(station)<(.044+side*.225)*fade)||side>1.-stagger*.323*fade);
}
bool reliefGap(int id,vec2 uv){
  vec2 q=abs(fract(uv)-.5);
  if(id==84){
    float r=length(vec2(uv.x*2.-1.,uv.y));
    return r>1.||r<.675;
  }
  if(id==87){
    float fret=min(abs(q.x-q.y),abs(q.x+q.y-.5));
    return fret>.062&&max(q.x,q.y)<.466&&length(q)>.106;
  }
  float twist=abs(q.x-.204-.145*cos(uv.y*6.28318));
  return twist>.048&&q.x>.037&&uv.y>.117&&uv.y<.918;
}
`

// UVs on solid walls are in 2.55 m units, continuous over the reveals.
// Leave uncovered cutouts, lit rooms and breakable panes to the window pass.
export const cityFinish=`
 if(m==131){
   vec2 blade=st-.5;
   float radius=length(blade);
   float theta=atan(blade.y,blade.x+.0001);
   float fin=smoothstep(-.2,.2,sin(theta*5.+radius*8.));
   float aa=max(.004,min(.22,.64*fwidth(radius)));
   float rim=1.-smoothstep(.019-aa,.019+aa,abs(radius-.459));
   float mask=1.-smoothstep(.458-aa,.458+aa,radius);
   float spindle=1.-smoothstep(.087-aa,.087+aa,radius);
   vec2 cage=abs(fract(st*vec2(14.,8.))-.5);
   float mesh=smoothstep(.395,.453,max(cage.x,cage.y))*(1.-smoothstep(.009,.047,aa));
   albedo=mix(vec3(.719,.728,.678),vc*(.396+.81*fin),mask);
   albedo=mix(albedo,vec3(.473,.472,.45),max(max(rim,spindle),mesh*mask));
   ao=.854;
   shine=.043;
 }
 if(m==91){
   if(frondGap(st))discard;
   float rib=abs(st.x-.5);
   float fibre=sin((st.y*26.-rib*1.44)*6.283);
   albedo=mix(vc*(.88+.159*fibre+.09*st.y),vec3(.425,.422,.167),1.-smoothstep(.002,.034,rib));
   n=normalize(vec3(n.x,abs(n.y)+.293,n.z));
   foliage=true;
   ao=.68+.376*st.y;
   shine=.281;spec=.333;
 }
 if(m==113){
   // Fine straight grain beneath satin paint. The opening, not the noise
   // on its moulding, should be the strongest line across a facade.
   vec2 q=st*vec2(1.07,.297);
   float grain=tex(6,q).g;
   float chips=tex(2,st*1.195).g;
   float wear=smoothstep(.536,.767,.56*grain+.624*chips);
   albedo=vc*(.789+.347*grain+.151*chips);
   albedo=mix(albedo,vec3(.524,.453,.362),wear*.469);
   spec=.066+wet*.085;
   shine=.017;
 }
 if(m==80||m==81){
   bool stone=m==81;
   // Oxide courses use a shorter fired module than dressed limestone.
   // Differentiate the joints before offsetting every other course.
   bool fired=stone&&vc.r>vc.g*1.43;
   vec2 courses=st*(fired?vec2(8.7,21.):stone?vec2(3.41,7.86):vec2(.855,.795));
   vec2 f=clamp(fwidth(courses),.0001,.5);
   float rolloff=1.-smoothstep(.044,.318,max(f.x,f.y));
   float grit=tex(2,st*1.53).g;
   float rainwash=tex(13,st*vec2(.93,.33)).g;
   if(stone){
     courses+=vec2(.034,.069)*(grit-.41);
     courses.x+=.5*mod(floor(courses.y),2.);
   }
   vec2 uv=fract(courses),gap=min(uv,1.-uv);
   float seed=hash2(floor(courses)+vec2(.31,.45));
   vec2 s=fired?vec2(.019,.043):stone?vec2(.009,.019):vec2(.0045);
   vec2 mortar=smoothstep(s-.42*f,s+.58*f,gap);
   float joint=min(mortar.x,mortar.y);
   float bevel=(1.-smoothstep(s.y,s.y+.048,1.-uv.y))*.114;
   // The bevel follows the same mortar mask as the colour. Turn its
   // normal towards the joint so the sun and torch catch opposite edges
   // from opposite directions. Fade before a course reaches a few pixels.
   if(stone&&quality>0&&rolloff>.0){
     vec2 rim=1.-smoothstep(s,s*2.8+f*.5,gap);
     vec2 slope=sign(uv-.5)*rim*(joint*rolloff);
     n=normalize(n+.286*(slope.x*vec3(n.z,0.,-n.x)+vec3(0.,slope.y,0.)));
     bevel*=.33;
   }
   float stain=(1.-smoothstep(.0,.19,gap.x))*(1.-uv.y);
   vec3 paint=vc;
   if(fired){
     paint=mix(vc,vec3(.465,.327,.242),.213);
     paint+=vec3(.116,.067,.029)*(seed-.5)*rolloff;
     paint=mix(paint,vec3(.446,.377,.306),.539*(1.-joint)*rolloff);
   }
   // Rain softens the exposed face while the recessed joints hold
   // a dark vertical wash. It follows the masonry UVs through openings.
   float grime=.581*grit+.419*rainwash;
   float drain=smoothstep(.452,.752,.57*rainwash+.57*grit);
   if(stone&&!fired)grime=mix(.458,grime,.776);
   paint*=.987-.216*drain;
   albedo=paint*(.659+.607*grime+.135*(seed-.379)*rolloff);
   albedo*=1.+(bevel-(stone?.041:.162)*stain)*rolloff;
   ao*=1.-(fired?.225:.357)*(1.-joint)*rolloff;
   float damp=wet*smoothstep(.22,.636,grime+.083*seed);
   albedo*=1.-.102*damp;
   spec=.035+.075*damp;
 }
 if(m==82){
   // A second skin of glass around the clear opening. Tinted by the
   // reflected sky with mullions and spandrels at a finer spacing.
   vec2 uv=st*vec2(1.89,1.586);
   vec2 q=abs(fract(uv)-.5);
   float seed=hash2(floor(uv));
   float edge=max(q.x,q.y);
   float frame=smoothstep(.476,.496,edge)*(1.-smoothstep(.053,.267,fwidth(uv.x)));
   vec3 r=reflect(ray,n);
   float facings=noise2(vec2(r.x+r.z*3.4,r.y*.17)*12.);
   vec3 blue=mix(vec3(.117,.151,.167)*(.49+.62*facings),skyBase(r),smoothstep(-.31,.09,r.y+facings*.115));
   reflections=blue*(vc*.85+.48)*(.769+seed*.287);
   reflectivity=(.57+.26*pow(1.-sat(dot(-ray,n)),2.))*(1.-frame*.85);
   albedo=mix(vc*(.42+seed*.31),vec3(.106,.132,.158),frame);
   spec=.69;shine=.21;
 }
 if(m==83){
   vec2 q=abs(fract(st)-.5)*2.;
   float r=length(q),daisy=abs(length(q-vec2(.453))-.382);
   float ink=min(min(abs(r-.77),daisy),abs(r-.227));
   float edge=max(q.x,q.y);
   float drawing=1.-smoothstep(.05,.084,ink);
   drawing=max(drawing,step(.876,edge));
   float detail=1.-smoothstep(.088,.51,fwidth(st.x));
   albedo=mix(vec3(.923,.877,.767),vc,mix(.55,drawing,detail));
   if(r<.15)albedo=vec3(.89,.583,.221);
   albedo*=.76+.41*tex(13,st*.179).g;
   ao*=1.-.28*smoothstep(.955,.997,edge)*detail;
   spec=.36;
 }
 if(m==84||m==87||m==89){
   if(reliefGap(m,st))discard;
   if(m==84){
     vec2 q=vec2(st.x*2.-1.,st.y);
     float r=length(q),edge=abs(fract(atan(q.y,q.x)*3.50141)-.5);
     albedo*=.847+.329*tex(2,st*vec2(.74,.31)).r;
     ao*=.75+.25*smoothstep(.67,.733,r)-.19*smoothstep(.449,.493,edge);
   }else{
     albedo*=.84+.39*tex(6,st*.17).r;
     spec=.28;
   }
 }
 if(m==86){
   emissive=1.08+.71*(1.-day);spec=.18;
 }
 if(m==88){
   albedo*=.73+.56*tex(2,st*.29).g;
   reflections=skyBase(reflect(ray,n))*vc;
   reflectivity=.232;spec=.735;shine=.37;
 }
`

export const shopReflections=`
         // Project the vertical shop sign onto the wet surface. The
         // reflection narrows across the street and breaks on dry spots.
         if(paintLight[j].w>.0&&reflectivity>.02&&reflected.y>.025&&v.y>0.){
           vec2 end=normalize(v.xz+vec2(.0001));
           float side=dot(reflected.xz,vec2(end.y,-end.x));
           float back=dot(reflected.xz,end);
           float diff=abs(v.y*back-length(v.xz)*reflected.y);
           float jitter=noise2(worldXZ*vec2(8.3,9.7));
           float band=sat(1.-(diff+jitter*.24)/2.79)*sat(1.-abs(side+(jitter-.5)*.084)*7.1);
           col+=paintLight[j].xyz*(band*band*reflectivity*wet*max(.0,back)*paintLight[j].w);
         }
`

// Frequencies divide the 1024 m floating-origin repeat. All cuts are
// antialiased. Keep the enamel already painted by the plaza and stall plan.
export const localPavers=`
     if(pavement>0){
       vec2 courses=uv*vec2(1.,2.);
       vec3 pigment=vec3(.61,.598,.557);
       float width=.014;
       float sizeFade=1.-smoothstep(.053,.288,length(fwidth(uv)));
       float grain=tex(2,uv*.63).r;
       float cut=0.;
       if(pavement==1){
         // Limestone mosaic with a basalt wave running down the street.
         vec2 rotated=vec2(uv.x+uv.y,uv.y-uv.x);
         courses=rotated*6.;
         vec2 stone=floor(courses)/6.;
         float crest=sin(stone.x*1.570796)*.41;
         float strip=abs(fract((stone.y+crest)*.375)-.5);
         float pattern=(1.-smoothstep(.076,.134,strip))*.96+.47*(1.-smoothstep(.014,.052,abs(strip-.228)));
         pigment=mix(vec3(.758,.715,.612),vec3(.184,.235,.276),mix(.22,pattern,sizeFade));
         width=.042;
       }else if(pavement==2||pavement==9){
         courses=uv*vec2(1.25,2.);
         courses.x+=mod(floor(courses.y),2.)*.5;
         pigment=pavement==2?vec3(.624,.588,.51):vec3(.46,.493,.49);
       }else if(pavement==3){
         courses=uv*.5;
         pigment=vec3(.5,.494,.479);
         cut=.127*smoothstep(.361,.84,noise2(uv*1.25));
         width=.005;
       }else if(pavement==4){
         // Staggered clinker, with alternate rows in a cooler firing.
         courses=uv*vec2(3.,6.);
         courses.x+=.5*mod(floor(courses.y),2.);
         pigment=mix(vec3(.53,.327,.238),vec3(.425,.384,.343),hash2(floor(courses)));
         width=.041;
       }else if(pavement==5){
         courses=uv*2.5;
         pigment=mix(vec3(.30,.329,.37),vec3(.456,.453,.475),.57+.37*cos(floor(courses.x)*1.570796));
         reflectivity+=wet*.26;
         spec+=.16*wet;
       }else if(pavement==6){
         courses=vec2(uv.x+uv.y,uv.y-uv.x)*2.;
         float red=mod(floor(courses.x)+floor(courses.y),4.);
         pigment=mix(vec3(.667,.536,.382),vec3(.552,.305,.217),.64*step(2.5,red)*sizeFade);
       }else if(pavement==7){
         courses=uv*1.25;
         pigment=mix(vec3(.72,.709,.642),vec3(.354,.356,.36),.41*step(3.5,mod(floor(courses.x),5.)));
         reflectivity+=wet*.138;spec+=.084;
       }else{
         courses=uv*1.5;
         vec2 pq=abs(fract(courses)-.5);
         float edge=max(max(pq.x,pq.y),.7071*(pq.x+pq.y));
         float band=1.-smoothstep(.009,.024,abs(.411-edge));
         pigment=mix(vec3(.674,.547,.393),vec3(.323,.353,.318),sizeFade*band);
       }
       vec2 blur=min(vec2(.21),fwidth(courses));
       vec2 seam=abs(fract(courses+.5)-.5);
       vec2 rim=1.-smoothstep(-blur,width+blur,seam);
       float strength=1.-smoothstep(.108,.53,max(blur.x,blur.y));
       // Use the existing stone grain to vary worn edges. Fade the
       // small chips with the joint so they do not shimmer at range.
       float edgeMask=max(rim.x,rim.y)*strength;
       float chip=(1.-smoothstep(.365,.407,grain))*edgeMask*(1.-edgeMask);
       float joint=.474*edgeMask+.39*chip;
       stoneFace=1.-clamp(edgeMask+chip,0.,1.);
       float chips=.697+grain*.419+tex(3,uv*.434).g*.275+.102*(hash2(floor(courses))-.5)*strength;
       albedo=mix(pigment*chips*(1.-cut-joint),albedo,smoothstep(.02,.35,abs(enamel)));
     }
`

// Enamel dials share their tick marks and hands with the inspection lens.
export const clockFace=`
   vec2 q=(st-.5)*2.;
   float r=length(q);
   if(r>1.)discard;
   float feather=clamp(.58*fwidth(r),.003,.12);
   float angle=atan(q.x,q.y);
   vec2 a=dialTime*vec2(.1047197551,.00872664626);
   vec2 H=sin(a)*q.x+cos(a)*q.y;
   vec2 W=cos(a)*q.x-sin(a)*q.y;
   vec2 arm=max(abs(W)-vec2(.028,.047),max(-.14-H,H-vec2(.81,.55)));
   float hands=min(min(arm.x,arm.y),r-.082);
   vec2 phase=abs(fract(angle*vec2(1.909859,9.549297)+.5)-.5);
   float numerals=max(phase.x-.074,.72-r);
   float ticks=max(phase.y*.2-.021,.836-r);
   float rim=min(abs(r-.936)-.018,abs(r-.665)-.007);
   float detail=mix(min(ticks,numerals),.25,smoothstep(.012,.046,feather));
   float ink=1.-smoothstep(-feather,feather,min(hands,min(rim,detail)));
`

// The glass pass runs once per real opening. Two panes share a rail and a
// warm ceiling behind it. The reflection moves across neighbouring rooms
// continuously. Dirt, blinds and the night shift stay fixed to each room.
export const officeReflection=`
   if(!gl_FrontFacing)discard;
   vec2 key=floor(-st*.5-.25);
   vec2 pane=st+2.*(key+1.);
   vec2 bay=mod(key,vec2(32.,64.));
   vec2 item=floor(key/vec2(32.,64.));
   float wall=dot(mod(item,16.),vec2(1.,16.));
   float opposite=dot(floor(item/16.),vec2(1.,16.));
   vec2 hand=vec2(wall>=128.?1.-pane.x:pane.x,pane.y);
   vec2 uv=hand*vec2(2.,1.);
   vec3 suite=officeSuite(bay,wall);
   vec2 cell=abs(fract(uv)-.5);
   vec2 width=max(vec2(.003),.63*fwidth(uv));
   vec2 rail=smoothstep(vec2(.479)-width,vec2(.479)+width,cell);
   float clear=1.-max(rail.x,rail.y);
   vec3 r=reflect(ray,n);
   float seed=hash2(bay*vec2(2.,1.)+vec2(floor(uv.x),wall));
   float facing=sat(-dot(n,ray));
   float skim=pow(1.-facing,3.);
   vec4 address=vec4(bay+vec2(.042,.157)+hand*vec2(.916,.707),wall,opposite);
   vec3 reflection=mirrorDistrict(vp,r,n,vc,seed,1.-smoothstep(122.,304.,d),address);
   float recessed=pane.y+.096*r.y/max(facing,.36);
   float ceiling=smoothstep(.875,.895,recessed)*(1.-smoothstep(.934,.964,recessed));
   float blind=suite.z*smoothstep(.99-suite.z*.74,1.-suite.z*.74,recessed);
   float laths=blind*(.5+.38*sin(recessed*118.))*(1.-smoothstep(.008,.05,width.y));
   float lamp=suite.x;
   vec3 inside=mix(vec3(.956,.594,.277),vec3(.688,.855,1.),suite.y);
   // A shadowed back wall and ceiling strip slide behind the specular layer.
   float drift=dot(r,vec3(n.z,0.,-n.x))*.274/max(.353,facing);
   float jamb=1.-smoothstep(.012,.068,abs(fract(pane.x+drift)-.5));
   float dark=step(.72,seed)*.118+jamb*.112;
   reflections=mix(reflection*(1.-dark),inside*(.659+.469*ceiling-.178*laths-jamb*.139),lamp*.82);
   reflectivity=clear*(.795+.130*skim-.274*laths);
   albedo=mix(vec3(.097,.118,.139),vc*(.23+.35*seed+.46*laths+.31*ceiling),clear);
   spec=.71*clear;shine=.139+.066*skim;
`
