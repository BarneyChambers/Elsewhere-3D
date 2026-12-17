import {classics} from './classics.js'
import {lever} from './gearbox.js'
import {wheelSteer} from './tyres.js'
import {wiperAngle} from './vehicle-electrics.js'
import {DynamicDrawUsage,InstancedBufferAttribute,Vector4} from 'three'

// Preserve instancing. Four bytes per car, in bonnet/right/boot/left order,
// drive the same deformation on body, glazing, lamps, hinges and plates.
export function installDamage(geo,capacity,coat=false){
  if(coat){
    const film=new InstancedBufferAttribute(new Uint8Array(capacity*4),4,true)
    film.setUsage(DynamicDrawUsage)
    geo.setAttribute('panelDirt',film)
  }
  const tyres=new InstancedBufferAttribute(new Uint8Array(capacity*4),4,true)
  tyres.setUsage(DynamicDrawUsage)
  geo.setAttribute('tyreState',tyres)
  const attr=new InstancedBufferAttribute(new Uint8Array(capacity*4),4,true)
  attr.setUsage(DynamicDrawUsage)
  geo.setAttribute('damageZones',attr)
}
export function setDamage(mesh,i,v){
  const a=mesh.geometry.attributes.damageZones
  if(!a)return
  const state=mesh.geometry.attributes.tyreState
  // Six bits for the pressure lost per corner, two flags for finish
  // and winter gear. Parked cars use their own pressure, never the
  // deflection or wheel rotation of another car in the same batch.
  const flags=(v.chains?128:0)+(v.wax>0?64:0),f=v.flats
  for(let j=0;j<4;j++)state.array[i*4+j]=flags+(f?Math.round(f[j]*63):0)
  const d=v.dents
  if(d)a.setXYZW(i,d[0],d[1],d[2],d[3])
  else a.setXYZW(i,0,0,0,0)
  const film=mesh.geometry.attributes.panelDirt
  if(film){
    const s=v.dirt
    if(s)film.setXYZW(i,s[0],s[1],s[2],s[3])
    else film.setXYZW(i,0,0,0,0)
  }
}
// Use the spare fraction below the next lamp threshold. Each car keeps
// its own motion even when the player's model shares the same GPU batch.
export function trafficWheels(v,fit){
  const turns=(v.travel||0)/(fit.hub*2*Math.PI)
  const phase=Math.min(.99975,turns-Math.floor(turns))
  return (256+Math.round((v.wheelAngle||0)*256)+phase)/1024
}

export function springUniforms(){
  return {glassState:{value:new Vector4()},deflection:{value:new Vector4()},tyrePhases:{value:new Vector4()},wheelMotion:{value:new Vector4()}}
}
export function springPose(mat,v,fit){
  const f=v.flex||[0,0,0,0]
  mat.uniforms.glassState.value.set(wiperAngle(v),v.dents?.[0]||0,0,0)
  mat.uniforms.deflection.value.set(f[0],f[1],f[2],f[3])
  const angle=v.wheelAngle||0
  mat.uniforms.wheelMotion.value.set(wheelSteer(angle,fit,-1),wheelSteer(angle,fit,1),v.steer||0,.311*lever(v))
  if(v.wheelPhases)mat.uniforms.tyrePhases.value.fromArray(v.wheelPhases)
  else mat.uniforms.tyrePhases.value.setScalar((v.travel||0)/fit.hub)
}

export const chassisVertex=`
#ifdef SALVAGE
 attribute vec2 burn;
#endif
#if defined(CABIN) || defined(COACH)
 attribute vec4 damageZones,tyreState;
 uniform vec4 wheelMotion,deflection,tyrePhases;
 varying float crease;
 #ifdef CABIN
 uniform vec4 axleData;
 attribute vec4 panelDirt,coachAccent;
 varying vec4 residue,accent;
 varying vec2 accessory;
 #endif
 void bendBody(inout vec3 p){
   float edge=mix(damageZones.z,damageZones.x,step(0.,p.x))*smoothstep(1.314,2.26,abs(p.x));
   float flank=mix(damageZones.w,damageZones.y,step(0.,p.z))*smoothstep(.396,.833,abs(p.z));
   flank*=smoothstep(.131,.593,p.y)*(1.-smoothstep(.73,1.625,p.y));
   float fold=sin(p.z*13.83+p.x*6.31+p.y*17.6);
   crease=edge+flank;
   p.x-=sign(p.x)*edge*(.365+.04*fold);
   p.z-=sign(p.z)*flank*(.112+.043*fold);
   p.y+=edge*(.042+.058*fold)+flank*.026*fold;
 }
 float cornerField(vec4 values,vec3 hub){
   return hub.x<0.?(hub.z<0.?values.x:values.y):(hub.z<0.?values.z:values.w);
 }
 void articulatedWheel(inout vec3 p,inout vec3 n,vec3 hub,float influence,bool rotateDisc,bool driven){
   vec3 delta=p-hub;
   float motion=fract(instanceMatrix[1].w)*1024.;
   bool traffic=motion>1.;
   if(driven&&rotateDisc){
     vec2 pair=hub.x>0.?tyrePhases.zw:tyrePhases.xy;
     float a=traffic?fract(motion)*6.2831853:(hub.z<0.?pair.x:pair.y);
     float c=cos(a),s=sin(a);
     mat2 spin=mat2(c,-s,s,c);
     delta.xy=spin*delta.xy;n.xy=spin*n.xy;
   }
   if(driven&&hub.x>0.){
     float a=(traffic?(floor(motion)-256.)/256.:(hub.z<0.?wheelMotion.x:wheelMotion.y))*influence;
     mat2 steer=mat2(cos(a),sin(a),-sin(a),cos(a));
     delta.xz=steer*delta.xz;n.xz=steer*n.xz;
   }
   vec4 loss=mod(floor(tyreState*255.+.5),64.)/63.;
   float puncture=cornerField(loss,hub);
   float compression=driven&&!traffic?cornerField(deflection,hub):
     -.25*hub.y*.211*sign(hub.z*hub.x)*(loss.x-loss.y-loss.z+loss.w);
   if(puncture>0.){
     float squash=puncture*influence;
     float fold=smoothstep(.56,.93,-delta.y/hub.y)*squash;
     delta.z*=1.+.22*fold;
     delta.y=max(delta.y,-hub.y*(1.-.211*squash));
     n.z+=sign(delta.z)*fold*.23;
   }
   p=hub+delta+vec3(0.,compression*influence,0.);
 }
#endif
`

// Widths and centres follow each vehicle's original metal panels. Coordinates
// are evaluated before the damage pass, so a sign buckles with a dent.
// In model space +x points forwards and +z to the right-hand door.
export const sidePanels=[
  [.011,.642,.687,0],[-.008,.819,.829,0],[.201,.925,.766,0],[-.517,1.243,1.216,1.294],
  [.195,.629,.751,0],[.304,.643,.722,0],[-1.118,1.273,1.389,1.317],[1.076,.944,.697,0],
  ...classics.map(v=>v.panel)
]
export const tradePaint=`
#ifndef GLAZING
  float artwork=floor(fract(vehicleInfo.x)*64.+.5)-19.;
  if(artwork>=0.&&artwork<8.&&dot(vn,ray)<0.){
    float van=step(.01,paintedSide.w);
    float rear=step(rest.x,-1.941)*van;
    float upper=mix(paintedSide.y,paintedSide.w,rear);
    float wide=mix(paintedSide.z,1.116,rear);
    float side=mix(abs(rest.z),abs(rest.x),rear);
    vec2 logo=vec2(mix((rest.x-paintedSide.x)*sign(rest.z),rest.z,rear),
      (rest.y-upper)*2.)/wide;
    float area=smoothstep(.608,.695,side);
    float border=max(abs(logo.x),abs(logo.y));
    float dirt=smoothstep(.424,.862,mud);
    float weathered=vehicleInfo.x<1.?.744:.171;
    float cover=area*(1.-smoothstep(.452,.992,dirt)*weathered);
    // Fine coachlines continue along the body even through door seams.
    float band=abs(rest.y-mix(.427,.914,van));
    float ribbon=(1.-smoothstep(.023,.029,band))*(1.-smoothstep(1.82,2.03,abs(rest.x)));
    albedo=mix(albedo,vec3(.97,.796,.484),cover*ribbon*.81);
    if(border<.531&&area>.0){
      vec2 stInk=vec2(mod(artwork,2.)*.5,.75-floor(artwork*.5)*.25)+
        vec2(.009,.007)+clamp(logo+.5,0.,1.)*vec2(.482,.236);
      vec3 ink=tex(30,stInk);
      vec3 frame=mix(vec3(.144,.098,.074),vec3(.996,.867,.606),1.-smoothstep(.507,.514,border));
      ink=mix(ink,frame,smoothstep(.486,.495,border));
      float fade=smoothstep(.081,.397,max(body.r,body.g));
      // A door's stamped channels still read underneath the enamel.
      ink*=mix(.711,1.063,fade);
      albedo=mix(albedo,ink,cover*(1.-smoothstep(.513,.529,border))*.983);
      shine+=.067*cover;
    }
  }
  #ifdef SALVAGE
    // Both channels are free on unpowered shells. Keep a jagged lip of
    // old glass at the edges of the openings and blacken the inner metal.
    float opening=vehicleInfo.z+(mud-.5)*.33;
    if(opening>.537)discard;
    float soot=smoothstep(.21,.92,vehicleInfo.y+(mud-.437)*.85);
    vec3 oxide=albedo*vec3(.878,.807,.738)+vec3(.086,.043,.03)*mud;
    vec3 ash=vec3(.076,.074,.072)+oxide*(.115+.251*mud);
    albedo=mix(oxide,ash,soot);
    albedo=mix(albedo,vec3(.188,.225,.218),smoothstep(.38,.54,opening));
    if(dot(vn,ray)>0.)albedo*=.188;
    spec=.035;shine=.031;
  #endif
#endif
`

// Coordinates are measured on the glass, so turning the camera never
// dislodges a droplet. The two arcs also define where water gets swept.
export const windshieldFunctions=`
#ifdef GLAZING
 #ifndef MOTOR_GLASS
 uniform vec4 glassState;
 #endif
 float bead(vec2 p,float speed,out float glint){
   vec2 grid=floor(p);
   float seed=hash2(grid);
   float life=fract(time*speed*(.235+.381*seed)+seed*47.19);
   vec2 q=fract(p)-mix(vec2(.204),vec2(.796),vec2(seed,hash2(grid+vec2(15.7,69.))));
   q.y+=(life-.47)*.359;
   float r=mix(.036,.173,seed*seed)*smoothstep(.0,.235,life)*(1.-smoothstep(.79,.99,life));
   float s=length(q*vec2(1.28,.928));
   glint=(1.-smoothstep(.01,.069,length(q+vec2(.031,.054))))*step(.092,r);
   return (1.-smoothstep(r*.7,r+.036,s))*smoothstep(.005,.061,r);
 }
 void onGlass(inout vec3 paint,inout float glow,inout float alpha,inout float gloss,float grime){
   #ifdef MOTOR_GLASS
   vec3 rest=coachLocal;
   vec4 sideWindows=station(10);
   vec2 rails=sideWindows.xy;
   vec4 glassStops=vec4(0.,0.,rails.x,0.);
   vec4 glassState=vec4(station(12).w,station(2).x,0.,0.);
   bool wind=matID==131;
   #else
   float h=rest.y-rails.x;
   float f=clamp(h/(rails.y-rails.x),0.,1.);
   bool wind=rest.x>mix(sideWindows.z,sideWindows.w,f)-.048;
   #endif
   #ifdef MOTOR_GLASS
   float h=rest.y-rails.x;
   #endif
   float rainFilm=max(0.,rain-snow*.63);
   float sparkle=0.,drop=0.,clear=0.,blade=0.,rim=0.;
   vec2 glass=vec2(rest.z,h);
   if(wind){
     float foot=max(rails.x,glassStops.z);
     glass.y=max(0.,rest.y-foot)*length(vec2(1.,(sideWindows.z-sideWindows.w)/(rails.y-rails.x)));
     float angle=glassState.x;
     vec2 along=vec2(-cos(angle),sin(angle));
     float height=(rails.y-foot)*length(vec2(1.,(sideWindows.z-sideWindows.w)/(rails.y-rails.x)));
     for(int i=0;i<2;i++){
       vec2 p=glass-vec2(i==0?-.061:.516,-.018);
       // Circular swept area and the split metal arm, including its hinge.
       float r=length(p);
       float reach=min(.588,height*.951);
       float ang=atan(p.y,-p.x),u=dot(along,p),v=dot(along.yx*vec2(1.,-1.),p);
       float track=smoothstep(.04,.103,r)*(1.-smoothstep(reach-.009,reach+.004,r))*
         (1.-smoothstep(1.683,1.721,ang));
       clear=max(clear,track*(.55+.44*(1.-smoothstep(.0,1.24,abs(ang-angle)))));
       float arm=1.-smoothstep(.003,.006,abs(v-.038*u));
       float band=1.-smoothstep(.0025,.005,abs(v));
       float rubber=band*step(.069,u)*step(u,reach);
       arm*=step(0.,u)*step(u,.308);
       float joint=1.-smoothstep(.009,.013,length(vec2(u-.289,v-.007)));
       blade=max(blade,max(rubber,max(arm,joint)));
       rim=max(rim,.13*arm*(1.-smoothstep(.0,.004,abs(v-.038*u-.002)))+.05*joint);
     }
   }else glass.x=rest.x;
   if(rainFilm>.008){
     float light;
     drop=bead(glass*35.,.696,light);sparkle+=light;
     if(quality>0){
       drop+=bead(glass*88.+.14,.989,light)*.79;sparkle+=light*.74;
     }
     float water=rainFilm*(1.-clear*.969);
     drop*=water;sparkle*=water;
   }
   float wiped=1.-.9*clear;
   alpha=clamp(.04+.161*grime*wiped+.124*rainFilm*wiped+.43*drop+.45*sparkle,.0,.84);
   paint=mix(vec3(.21,.309,.378),horizon,.163+.664*drop);
   gloss=.119+.22*drop;
   float crack=0.;
   if(wind&&glassState.y>.23){
     vec2 p=glass-vec2(-.164,.175);
     float a=atan(p.y,p.x);
     float ring=length(p)*16.;
     float edge=abs(fract(a*2.069+noise2(floor(p*48.))*.03)-.5);
     float radial=abs(fract(ring+.206*sin(a*6.)+.081*sin(a*19.))-.5);
     crack=(1.-smoothstep(.001,.013,min(edge*max(.62,ring),radial*1.23)))*
       (1.-smoothstep(.33,glassState.y*4.25,ring));
     alpha=max(alpha,crack*.762);
     sparkle+=crack*.68;
   }
   if(sparkle>.014){glow=.51+sparkle*.72;paint=mix(paint,vec3(.93,.98,1.),sparkle);}
   if(blade>.0){
     paint=mix(paint,vec3(.023+rim),blade);
     glow=0.;gloss*=1.-blade;
     alpha=max(alpha,blade);
   }
 }
#endif
`


export const chassisDeform=`
#ifdef SALVAGE
  vehicleInfo.yz=burn;
#endif
#ifdef CABIN
  residue=panelDirt;
  accent=coachAccent;
  // Some source models weld the wheel arch to the tyre. Blend flex at
  // that seam and leave the rotating disc to the separate hub geometry.
  float axis=position.x<0.?axleData.x:axleData.y;
  vec3 hub=vec3(axis,axleData.z,sign(position.z)*(axleData.w-.11));
  float radial=length(position.xy-hub.xy);
  float rubber=(1.-smoothstep(axleData.z*.918,axleData.z*1.209,radial))*smoothstep(.45,.60,abs(position.z));
  rubber*=1.-smoothstep(axleData.w-.021,axleData.w+.042,abs(position.z));
  bool driven=vehicleInfo.y>.5;
  float flags=floor(tyreState.x*255./64.);
  accessory=vec2(-1.,mod(flags,2.));
  if(flags>=2.)accessory.x=driven?mod(cornerField(tyrePhases,hub),6.2831853):0.;
  if(rubber>0.)articulatedWheel(transformed,objectNormal,hub,rubber,false,driven);
  vec3 body=transformed;
  bendBody(body);
  transformed=mix(body,transformed,rubber);
  crease*=1.-rubber;
#endif
`

export const enamelFinish=`
#ifdef CABIN
 float trimID=floor(fract(vehicleInfo.x)*64.+.5);
 float inset=step(.698,abs(rest.z))*smoothstep(.39,.455,rest.y)*(1.-smoothstep(.814,.89,rest.y))*(1.-smoothstep(1.69,1.841,abs(rest.x)));
 float pin=abs(rest.y-.754);
 float faded=1.-smoothstep(.661,.82,mud);
 if(trimID>=16.){
   // A white panel and a chromed rim can have the same luminance. Cut
   // out the wheel arches, glass, bumpers, lights and recessed hardware
   // by position first, then use the baked paint only as shading.
   float axle=rest.x<0.?axleData.x:axleData.y;
   float arch=length(rest.xy-vec2(axle,axleData.z));
   float metal=smoothstep(axleData.z+.003,axleData.z+.039,arch)*smoothstep(.24,.373,rest.y);
   float nose=smoothstep(1.97,2.12,abs(rest.x))*(1.-smoothstep(.827,1.04,rest.y));
   float glassEdge=vehicleInfo.x>1.5?opening:windowOpening(rest);
   metal*=(1.-nose)*(1.-smoothstep(-.025,.0,glassEdge));
   float luma=dot(body,vec3(.299,.587,.114));
   metal*=smoothstep(.088,.222,luma);
   float shade=.506+min(.471,luma*.49)-.063*mud;
   albedo=mix(albedo,shade*vc,metal*.987);
   shine+=.133*metal;
   float pattern=floor(accent.w*255.+.5);
   if(pattern>.5){
     // Factory contrast enamel follows the panel boundaries in the
     // original mesh coordinates, even with a door open or a dent.
     float side=step(.59,abs(rest.z))*(1.-smoothstep(.44,.74,abs(n.y)));
     float upper=smoothstep(.51,.83,abs(n.y))*smoothstep(.63,.82,rest.y);
     float slope=rest.y-.51+.067*rest.x;
     float mask=0.;
     if(pattern==1.){
       mask=side*(1.-smoothstep(.009,.019,abs(abs(slope-.122)-.037)));
     }else if(pattern==2.){
       mask=smoothstep(rails.y-.125,rails.y-.103,rest.y);
     }else if(pattern==3.){
       mask=upper*(1.-smoothstep(.112,.127,abs(rest.z-.267)))+
            side*(1.-smoothstep(.014,.03,abs(slope-.054)));
     }else if(pattern==4.){
       mask=side*(1.-smoothstep(.591,.607,rest.y));
     }else if(pattern==5.){
       float slash=rest.x-rest.y*.84+1.09;
       mask=side*(1.-smoothstep(.052,.069,abs(abs(slash)-.14)))*smoothstep(.43,.52,rest.y);
       mask=max(mask,upper*(1.-smoothstep(.069,.084,abs(abs(rest.z)-.286))));
     }else if(pattern==6.){
       mask=upper*(1.-smoothstep(.109,.123,abs(abs(rest.z)-.16)));
     }else if(pattern==7.){
       mask=smoothstep(-1.36,1.62,rest.x+rest.y-.77);
     }else{
       float arc=rest.y+.13*rest.x+.041*sin(rest.x*3.)-.624;
       float foil=abs(rest.z)-.22+.074*cos(rest.x*2.113);
       if(pattern==8.){
         float line=abs(abs(arc)-.088);
         mask=max(side*(1.-smoothstep(.017,.03,line)),upper*(1.-smoothstep(.044,.057,abs(foil))));
         mask=max(mask,side*.84*(1.-smoothstep(.11,.137,abs(rest.x+.24)+abs(arc)*1.23)));
       }else{
         float ray=rest.x-.65*rest.y;
         float flare=smoothstep(-.42,1.73,ray);
         mask=max(smoothstep(.008,.037,arc)*(1.-smoothstep(.078,.095,arc))*side,
           max(.76*flare,upper*(1.-smoothstep(.102,.116,abs(foil+.16)))));
       }
       shine+=metal*.164;
       spec+=metal*.133;
     }
     albedo=mix(albedo,accent.xyz*(shade*1.227),min(1.,mask)*metal*faded);
   }
   if(trimID==17.){
     float edge=1.-smoothstep(.012,.021,abs(pin-.04));
     albedo=mix(albedo,vec3(.974,.86,.603),edge*inset*faded);
     albedo*=1.-.54*inset*(1.-smoothstep(.006,.015,pin));
   }else if(trimID==18.){
     float roof=step(.79,rest.y)*smoothstep(.51,.84,abs(n.y))*smoothstep(.1,.38,metal);
     float strip=1.-smoothstep(.081,.093,abs(abs(rest.z)-.138));
     float band=1.-smoothstep(.071,.085,abs(rest.y-.638));
     albedo=mix(albedo,vec3(.952,.849,.65),max(roof*strip,inset*band)*faded);
     albedo*=1.-.66*inset*(1.-smoothstep(.014,.023,abs(rest.y-.639)));
   }
 }else if(trimID>=3.&&trimID<8.){
   float stripe=(1.-smoothstep(.009,.019,pin))*inset*faded;
   albedo=mix(albedo,vec3(.93,.81,.584),stripe*.68);
   albedo*=1.-.45*inset*(1.-smoothstep(.004,.012,abs(pin-.025)));
 }else if(trimID>=8.&&trimID<12.){
   float sill=smoothstep(.68,.77,abs(rest.z))*(1.-smoothstep(.534,.56,rest.y))*smoothstep(.21,.34,rest.y);
   albedo=mix(albedo,vec3(.137,.15,.152),sill*.74);
 }
 if(accessory.x>=-.01&&abs(rest.z)>.52&&rest.y<axleData.z*2.){
   vec2 rim=rest.xy-vec2(rest.x<0.?axleData.x:axleData.y,axleData.z);
   float ring=length(rim)/axleData.z;
   if(ring>.69&&ring<1.05){
     float angle=atan(rim.y,rim.x)+accessory.x;
     float hook=abs(sin(angle*5.+abs(rest.z)*4.));
     float cord=1.-smoothstep(.013,.044,abs(ring-.827));
     float crosslink=1.-smoothstep(.085,.237,hook);
     float iron=max(cord,crosslink)*smoothstep(.70,.77,ring)*(1.-smoothstep(.99,1.051,ring));
     albedo=mix(albedo,vec3(.79,.768,.693)*(.82+.14*sin(angle*117.)),iron);
     shine+=.19*iron;
   }
 }
 if(accessory.y>.5&&rest.y>.44){
   spec+=.135;
   shine+=.19;
 }
 if(crease>.002){
   float scraped=smoothstep(.285,.72,crease+mud*.48+noise2(plane*vec2(37.,117.))*.39-.28);
   vec3 metal=mix(vec3(.147,.128,.101),vec3(.659,.669,.6),smoothstep(.42,.655,mud));
   albedo=mix(albedo,metal,scraped*.91);
   spec+=.18*scraped;shine+=.091*scraped;
 }
#endif
`
