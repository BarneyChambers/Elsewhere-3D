import {dialShader} from '../cycles/instruments.js'

// Shared by the studio and the world renderer. Morph only moving components,
// preserving their coordinates in the rest frame for paint and weathering.
export const motorVertex=`
#ifdef MOTOR
attribute vec4 jointData;
uniform highp sampler2D coachData;
flat varying int coachIndex;
varying vec3 coachLocal;
varying vec3 coachNormal;
varying float coachCrease;
vec4 station(int index){return texelFetch(coachData,ivec2(index,coachIndex),0);}
mat2 swivel(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
float cornerValue(vec4 values,vec3 hub){
  return hub.x<0.?(hub.z<0.?values.x:values.y):(hub.z<0.?values.z:values.w);
}
bool coachMotion(inout vec3 p,inout vec3 n){
  coachLocal=position;coachNormal=normal;coachCrease=0.;
  int joint=int(jointData.w+.5);
  vec3 hub=jointData.xyz;
  vec4 doors=station(8);
  if((joint==5&&doors.w<.5)||(joint==6&&doors.z<.5))return false;
  if(joint==7&&station(13).w>1.5)return false;
  if(joint>=8){
    if(joint==13)return doors.x<.5;
    vec4 pose=station(5),axle=station(6);
    vec3 q=p-hub;
    if(joint==9||joint==10||joint==11||joint==14){
      mat2 spin=swivel(-(joint==9?pose.y:joint==11?pose.w:pose.z));
      q.xy=spin*q.xy;n.xy=spin*n.xy;
      p=hub+q;
    }
    if(joint==12){
      p.xy+=(swivel(-pose.w)*vec2(1.,0.)-vec2(1.,0.))*sign(hub.z)*axle.z;
    }
    if(joint==8||joint==9){
      vec3 axis=station(15).xyz;
      float c=cos(pose.x),s=-sin(pose.x);
      vec3 pivot=vec3(axle.xy,0.);
      q=p-pivot;
      p=pivot+c*q+s*cross(axis,q)+(1.-c)*axis*dot(axis,q);
      n=c*n+s*cross(axis,n)+(1.-c)*axis*dot(axis,n);
    }else if(joint==15){
      q.xz=swivel(pose.x)*q.xz;n.xz=swivel(pose.x)*n.xz;
      p=hub+q;
    }
    return true;
  }
  if(joint==1){
    vec3 q=p-hub;
    mat2 spin=swivel(-cornerValue(station(6),hub));
    q.xy=spin*q.xy;n.xy=spin*n.xy;
    if(hub.x>0.){
      vec4 wheels=station(5);
      mat2 steer=swivel(hub.z<0.?wheels.x:wheels.y);
      q.xz=steer*q.xz;n.xz=steer*n.xz;
    }
    float loss=cornerValue(station(4),hub);
    float fold=smoothstep(.56,.93,-q.y/hub.y)*loss;
    q.z*=1.+.22*fold;
    q.y=max(q.y,-hub.y*(1.-.211*loss));
    n.z+=sign(q.z)*fold*.23;
    p=hub+q+vec3(0.,cornerValue(station(7),hub),0.);
  }else if(joint==3||joint==4){
    bool shift=joint==4;
    vec3 axis=shift?vec3(0.,0.,1.):vec3(cos(.267),-sin(.267),0.);
    float a=shift?station(5).w:station(5).z*.799;
    float c=cos(a),s=sin(a);
    vec3 v=p-hub;
    p=hub+c*v+s*cross(axis,v)+(1.-c)*axis*dot(axis,v);
    n=c*n+s*cross(axis,n)+(1.-c)*axis*dot(axis,n);
  }else{
    vec4 dents=station(2);
    float end=abs(p.x)/(abs(p.x>0.?station(11).y:station(11).x)+.798);
    float edge=mix(dents.z,dents.x,step(0.,p.x))*smoothstep(.616,1.05,end);
    float flank=mix(dents.w,dents.y,step(0.,p.z))*smoothstep(.396,.833,abs(p.z));
    flank*=smoothstep(.131,.593,p.y)*(1.-smoothstep(.73,1.625,p.y));
    float fold=sin(p.z*13.83+p.x*6.31+p.y*17.6);
    coachCrease=edge+flank;
    p.x-=sign(p.x)*edge*(.365+.04*fold);
    p.z-=sign(p.z)*flank*(.112+.043*fold);
    p.y+=edge*(.042+.058*fold)+flank*.026*fold;
    if(joint==2){
      float angle=hub.z<0.?doors.x:doors.y;
      if(angle!=0.){
        vec4 hinge=station(15);
        float side=sign(hub.z),theta=angle*side*hinge.w;
        vec3 axis=hinge.xyz*vec3(side,side,1.);
        float c=cos(theta),s=sin(theta);
        vec3 v=p-hub;
        p=hub+c*v+s*cross(axis,v)+(1.-c)*axis*dot(axis,v);
        n=c*n+s*cross(axis,n)+(1.-c)*axis*dot(axis,n);
      }
    }
  }
  return true;
}
#endif
`
export const motorFragment=`
#ifdef MOTOR
uniform highp sampler2D coachData;
uniform sampler2D coachTransfers,coachPatina;
flat varying int coachIndex;
varying vec3 coachLocal;
varying vec3 coachNormal;
varying float coachCrease;
vec4 station(int index){return texelFetch(coachData,ivec2(index,coachIndex),0);}
vec4 legend(float row,vec2 st,float sheet){
  vec2 panel=vec2(mod(sheet,2.),floor(sheet*.5));
  vec2 cell=vec2(mod(row,4.),floor(row*.25));
  vec2 remap=vec2(clamp(st.x,.008,.992),1.-clamp(st.y,.032,.968));
  return texture(coachTransfers,vec2(0.,1.)+panel*vec2(.5,-.375)+(cell+remap)*vec2(.125,-.0234375));
}
vec2 fleetPrint(vec3 p,vec3 panel){
  return vec2((p.x-panel.x)*sign(p.z),(p.y-panel.y)*4.)/panel.z+.5;
}
float bandEdge(float x,float w){return 1.-smoothstep(w,w+.009,abs(x));}
float factoryStripe(float key,vec3 p,float side,float deck,float top){
  float along=p.y-.54+.071*p.x;
  if(key<.5)return 0.;
  if(key<1.5)return side*bandEdge(abs(along-.122)-.037,.009);
  if(key<2.5)return smoothstep(top-.066,top-.044,p.y);
  if(key<3.5)return deck*bandEdge(p.z-.267,.121)+side*bandEdge(along-.041,.02);
  if(key<4.5)return side*(1.-smoothstep(.571,.601,p.y));
  if(key<5.5)return max(side*bandEdge(abs(p.x-p.y*.84+1.09)-.14,.057)*smoothstep(.43,.52,p.y),
    deck*bandEdge(abs(p.z)-.286,.071));
  if(key<6.5)return deck*bandEdge(abs(p.z)-.164,.112);
  if(key<7.5)return smoothstep(-1.36,1.62,p.x+p.y-.77);
  float arc=p.y+.13*p.x+.041*sin(p.x*3.)-.624;
  float foil=abs(p.z)-.22+.074*cos(p.x*2.113);
  if(key<8.5)return max(side*bandEdge(abs(arc)-.088,.021),deck*bandEdge(foil,.046));
  return max(side*bandEdge(arc-.061,.021),max(.76*smoothstep(-.42,1.73,p.x-.65*p.y),deck*bandEdge(foil+.16,.111)));
}
${dialShader}
// Droplets in the wheel's rest space turn with its spokes. Taper the
// spots before they become subpixel highlights on a distant dirty bike.
float slingDots(vec2 st,float depth){
  vec3 a=fract(floor(st).xyx*vec3(.1031,.1019,.0973));
  a+=dot(a,a.yzx+33.33);
  vec3 h=fract((a.xxy+a.yzz)*a.zyx);
  vec2 d=fract(st)-.5+(h.xy-.5)*.61;
  float radius=depth*(.041+.218*h.z*h.z);
  float aa=clamp(fwidth(st.x)+fwidth(st.y),.026,.57);
  return (1.-smoothstep(radius-aa*.32,radius+aa*.54,length(d)))*(1.-smoothstep(.159,.57,aa));
}
// Painted metal, etched glass, tyres, lens flutes and die-cut decals. The
// body coordinate projection is continuous across the wing/door joints.
void finishCoach(int id,vec2 uv,vec3 n,vec3 ray,inout vec3 base,inout float gloss,
                 inout float spec,inout float emission,inout float opacity,inout float ao){
  vec3 p=coachLocal;
  vec3 sn=abs(coachNormal);
  vec4 body=station(0),trim=station(1),lights=station(9),cab=station(10),fit=station(11),extra=station(12);
  float sheet=floor(lights.z/128.);
  lights.z-=sheet*128.;
  bool pane=id==123||id==131;
  bool metal=id==120||id==121;
  bool rubber=id==124||id==136;
  bool lens=id==49||id==48||(id>=68&&id<=70)||id==126||id==132||id==133||id==134;
  bool bike=station(15).w<0.;
  if(id>=141&&id<=143){
    instrumentFace(id,uv,base,station(7),lights.x>.5);
    if(id!=142&&length(uv*2.-1.)>1.)discard;
    emission=lights.x>.5?.79:0.;gloss=.083;spec=.176;
    return;
  }
  float side=step(.63,sn.z)*step(bike?.024:.51,abs(p.z));
  float deck=smoothstep(.46,.765,sn.y)*step(.565,p.y);
  vec2 plane=vec2(p.x+p.z*.719,p.y+p.z*.137-p.x*.046);
  if(sn.y>.76)plane=vec2(p.x,p.z);
  vec2 loc=plane*.512+vec2(lights.z*.037,lights.z*.017);
  vec4 wear=texture(coachPatina,loc);
  vec4 detail=texture(coachPatina,loc*2.37);
  float grain=wear.g*.324+detail.a*.214+wear.r*.462;
  float shade=.32*wear.b+.42*wear.r+.26*detail.r;
  float age=trim.a;
  float dry=1.-smoothstep(.21,1.22,p.y);
  float f=pow(1.-abs(dot(n,-ray)),3.);
  float dirt=smoothstep(.49,.938,grain*.671+shade*.471+dry*.081);
  float axle=p.x<0.?fit.x:fit.y;
  float wheel=length(p.xy-vec2(axle,fit.z))/fit.z;
  ao*=.736+.264*smoothstep(.08,.831,p.y);
  if(metal){
    vec3 ink=body.rgb;
    float mask=id==121?1.:factoryStripe(body.w,p,side,deck,cab.y);
    if(bike&&id==120)mask=factoryStripe(body.w,vec3(1.5*p.x,p.y-.076,2.07*p.z),side,deck,cab.y-.157);
    if(lights.w==1.)mask=max(mask,bandEdge(p.y-cab.x+.24,.016)*side);
    if(lights.w==2.)mask=max(mask,max(side*bandEdge(p.y-.636,.066),deck*bandEdge(abs(p.z)-.151,.087)));
    ink=mix(ink,trim.rgb,clamp(mask,0.,1.));
    vec3 fade=mix(ink,vec3(.77,.72,.662),age*(.052+.081*shade));
    base*=fade;
    vec4 seams=station(14);
    float marks=fract(lights.w)*4.;
    bool rearMark=marks>=1.&&sn.x>.55&&sn.z<.38&&p.x<-.9&&p.y>cab.x;
    if(lights.w>=3.&&(side>.5||rearMark)){
      float h=fract(marks)*.5;
      bool badge=rearMark||(h>0.&&p.y<cab.x);
      vec2 print;
      if(rearMark){
        // One leaf of a closed van door, opposite any papers, off the seam.
        float high=min(.362,min(fit.w*.406,(cab.y-cab.x)*.488));
        float z=fit.w*(marks<2.?.374:-.374);
        print=vec2((p.z-z)*.75,p.y-mix(cab.x,cab.y,.55))/high+.5;
      }else if(badge){
        float x=(seams.x+seams.y)*.5;
        print=vec2((p.x-x)*sign(p.z)*.75,(p.y-cab.x+.282+h*.5))/h+.5;
      }else print=fleetPrint(p,station(13).xyz);
      float edge=.5-max(abs(print.x-.5),abs(print.y-.5));
      if(edge>0.){
        print.x=badge?.75+print.x*.25:print.x*.75;
        vec4 stamp=legend(45.+floor(lights.w),print,sheet);
        base=mix(base,stamp.rgb,smoothstep(.11,.84,stamp.a)*smoothstep(0.,.016,edge));
      }
      if(abs(p.y-.46)<.018)base=vec3(.96,.79,.496);
    }
    float door=min(abs(p.x-seams.x),abs(p.x-seams.y));
    float belt=abs(p.y-cab.x+.036);
    float crease=min(door,belt);
    float face=(bike?0.:side)*(1.-smoothstep(cab.x,cab.x+.018,p.y));
    float foot=max(0.,p.y-seams.z);
    float arch=abs(wheel*fit.z-seams.w);
    float dirtLine=smoothstep(.616,.902,wear.b+grain*.17);
    float shadow=face*(.173*(1.-smoothstep(0.,.034,crease))+
     .193*(1.-smoothstep(.0,.057,arch))+.186*exp(-10.*foot));
    shadow+=deck*.245*exp(-16.*abs(p.x-cab.z));
    ao*=1.-min(.469,shadow);
    float reflection=.052*sn.y+.058*pow(max(0.,1.-belt*8.),3.);
    base*=.936+reflection;
    spec=.188+.149*extra.z;gloss=.126+.13*extra.z;
    float chip=face*max(exp(-18.*arch),max(exp(-50.*crease),exp(-12.*foot)));
    float pit=smoothstep(.679,.852,shade*.44+grain*.28+wear.g*.275+.069*dry+.068*age+.108*chip);
    base=mix(base,vec3(.36,.231,.146)*(.7+.43*grain),min(.88,pit*age));
    float stains=(smoothstep(.43,.816,shade)*dry+dirtLine*.25*face)*age;
    base=mix(base,vec3(.46,.394,.324),stains*.277);
    base=mix(base,vec3(.523,.497,.439),age*chip*smoothstep(.643,.894,wear.g*.73+detail.g*.35)*.616);
    if(coachCrease>.001){
      float scrape=smoothstep(.272,.71,coachCrease+grain*.721-.395);
      base=mix(base,vec3(.28,.273,.256)+.454*shade,scrape*.921);
    }
  }else if(pane){
    vec3 refl=reflect(ray,n);
    float band=smoothstep(.078,.16,refl.y+wear.r*.067);
    float stripe=bandEdge(refl.y-.335,.044);
    base=mix(vec3(.079,.083,.099),vec3(.177,.187,.218),band*.58+refl.y*.125);
    base+=vec3(.08,.09,.099)*(stripe*.338+f);
    base*=.805+.247*smoothstep(cab.x,cab.y,p.y);
    gloss=.227;spec=.445;
    #ifdef MOTOR_GLASS
     opacity=bike?.47+.391*f:clamp(.774+.183*f+age*dirt*.16,.452,.976);
     float occupant=station(13).w;
     if(occupant<0.){
       // Keep the rear glass dark and the same sky reflection on the
       // windscreen and front doors. Tint builds towards grazing angles.
       float post=station(14).x;
       float front=id==131?1.:smoothstep(post-.13,post+.04,p.x)*smoothstep(.45,.72,sn.z);
       float film=-occupant+.51*f+(.04+.08*age)*dirt;
       opacity=mix(opacity,min(opacity,film),front);
     }else if(occupant>.5&&length(cameraPosition-vp)<1.98){
       opacity=.058+.083*dirt;
       #ifdef GLAZING
         onGlass(base,emission,opacity,gloss,dirt);
       #endif
     }
    #endif
  }else if(id==122){
    float scan=reflect(ray,n).y;
    float horizon=1.-smoothstep(-.11,.08,abs(scan-.047));
    base*=.705+.176*sign(scan)+.135*cos(scan*9.)+.372*horizon;
    gloss=.27;spec=.711;
  }else if(id==125){
    float a=sin(plane.x*317.)*sin(p.y*293.);
    base*=.822+.237*a+.264*detail.g;spec=.057;
  }else if(id==129||id==6){
    base*=.87+.082*sin(p.y*348.+19.*wear.r)+.221*wear.g;
  }else if(id==130||id==139){
    float row=floor((uv.y+.2)*.5);
    vec2 st=vec2(uv.x,uv.y-2.*row);
    // The operator owns the broadside on generated delivery bodies. Vans
    // use the painted pressing above. Box trucks reuse their freight quad.
    if(lights.w>=3.&&(row==7.||row==9.||(row>=24.&&row<32.))){
      vec3 panel=station(13).xyz;
      if(panel.y>cab.x){
        if(row<24.)discard;
        row=45.+floor(lights.w);
        st=fleetPrint(p,panel);
        if(max(abs(st.x-.5),abs(st.y-.5))>.5)discard;
      }
    }
    bool company=row>=48.&&row<56.;
    if(company)st.x*=.75;
    vec4 stamp=legend(row,st,sheet);
    if(stamp.a<.37)discard;
    base=company?stamp.rgb:stamp.rgb*mix(base,vec3(1.),step(.13,stamp.r-stamp.b)+step(.13,stamp.b-stamp.r));
    if(row>=16.&&row<24.)emission=1.365;
  }else if(id==47){
    vec2 cell=vec2(mod(lights.z,16.),floor(lights.z/16.));
    base=texture(coachTransfers,vec2(0.,.25)+(cell+vec2(uv.x,1.-uv.y))*vec2(.0625,-.03125)).rgb;
    spec=.312;
  }else if(id==137){
    float check=mod(floor((p.x+p.z)*16.)+floor(p.y*18.),2.);
    base*=mix(.103,.913,check);spec=.119;
  }else if(rubber){
    base*=.791+.256*wear.g+.178*detail.r;
    if(id==136)base*=.76+.36*step(.3,fract(uv.x*3.+uv.y*.124));
    spec=.026;gloss=.019;
    if(extra.y>.5&&wheel>.686&&wheel<1.054&&abs(p.z)>.49){
      float a=atan(p.y-fit.z,p.x-axle);
      float link=bandEdge(sin(a*7.+abs(p.z)*6.),.103);
      base=mix(base,vec3(.724,.716,.649),max(link,bandEdge(wheel-.827,.02)));
    }
  }else if(id==127||id==28){
    spec=.211;gloss=.088;
  }else if(id==128||id==9){
    // Aged cloth and leather lose dye in patches, with short pale
    // creases concentrated on the exposed face of the upholstery.
    float rubbed=smoothstep(.45,.92,age)*smoothstep(.44,.775,shade+.127*sn.y);
    float crease=smoothstep(.7,.87,wear.b*.586+detail.g*.414);
    base=base*(.841+.313*wear.g)+rubbed*(.097+.147*crease)*vec3(1.,.817,.597);
  }
  if(lens){
    int flags=int(lights.y+.5);
    float groove=.5+.5*sin(plane.x*347.+p.z*219.);
    base*=.883+.189*groove+.091*wear.g;
    spec=.392;gloss=.14;
    if(id==49&&lights.x>1.5){base=vec3(1.,.928,.71);emission=1.65;}
    if(id==48){
      float brake=(flags&1)!=0?1.:0.;
      if(lights.x>1.5||brake>.5){base=vec3(.994,.112,.045);emission=.647+brake*.853;}
    }
    if(id>=68&&id<=70){
      int bit=id==68?4:id==69?8:16;
      if((flags&bit)!=0){base=id==70?vec3(.963,.971,1.):vec3(1.,.506,.046);emission=1.591;}
    }
    if(id>=132&&id<=134&&lights.x>1.5){
      float flash=steadyLights>.5?.5:step(.5,fract(time*2.57+(p.z>0.?.5:0.)));
      emission=.557+1.047*flash;
    }
    base*=1.-smoothstep(.416,.836,coachCrease)*.79;
  }
  base*=1.+(shade-.5)*(.248+.28*age)+(grain-.5)*(.211+.236*age);
  vec4 grime=station(3);
  if(bike){
    base=mix(base,vec3(.369,.273,.19)*(.682+.63*wear.g),clamp(age*dry*dirt*.223,0.,.91));
    // The outrigger has its own tyre and mudguard. Keep a clean strip
    // between the two bodies if just one tyre left the road.
    float chair=step(1.,fit.w)*smoothstep(.31,.59,p.z);
    vec2 load=mix(grime.xz,grime.yw,fit.w>1.?chair:smoothstep(-.063,.063,p.z));
    float mass=max(load.x,load.y);
    if(mass>.003&&p.y<1.03&&!pane&&!lens&&id!=47&&id!=128&&id!=130&&id!=139){
      vec2 hub=p.xy-vec2(mix(axle,fit.x+.308,chair),fit.z);
      float arc=1.-smoothstep(.021,.197,abs(length(hub)-fit.z));
      float skirt=1.-smoothstep(.16,.82,p.y);
      float edge=max(skirt,(rubber?1.:.86)*arc);
      float depth=min(1.,mass*1.79)*(.274+.824*edge);
      vec2 spray=vec2(p.x-.32*p.y+.56*p.z,p.y+.43*p.x+.22*p.z);
      float spatter=max(slingDots(spray*vec2(16.,27.),depth),slingDots(spray*vec2(47.,73.),depth));
      // Ragged margins and drying runs around the denser thrown earth.
      float clump=wear.r*.42+detail.r*.28+wear.g*.22+wear.b*.08;
      float crust=smoothstep(.904,1.047,clump+.371*edge+.356*mass);
      float mask=min(1.,mass*2.384)*clamp(.179*edge+.648*crust+.943*spatter,0.,1.);
      if(rubber)mask*=.55+.32*sn.z;
      mask*=1.-smoothstep(.77,1.03,p.y);
      float grainy=smoothstep(.25,.812,clump-.221*spatter+.097*detail.g);
      vec3 clay=mix(vec3(.574,.372,.216),vec3(.209,.106,.052),grainy);
      vec3 ice=vec3(.73,.806,.873)*(.76+.43*wear.g);
      base=mix(base,mix(clay,ice,load.y/(load.x+load.y)),mask);
      spec=mix(spec,.071,mask);gloss=mix(gloss,.036,mask);
    }
  }else{
    vec2 load=mix(grime.xz,grime.yw,smoothstep(-.21,.21,p.z));
    float splatter=smoothstep(.271,.72,grain+.11*wear.b)*clamp(1.31-p.y+(.214-abs(wheel-1.))*.244,0.,1.);
    base=mix(base,vec3(.369,.273,.19)*(.682+.63*wear.g),clamp(splatter*load.x+age*dry*dirt*.223,0.,.91));
    base=mix(base,vec3(.784,.814,.836),splatter*load.y);
  }
  if(extra.x>.5){
    float oxide=smoothstep(.34,.741,shade+.179*detail.g);
    base=mix(base,vec3(.392,.202,.112)*(.44+.821*wear.g),oxide*.894);
    base*=1.-smoothstep(-.7,1.92,p.x+wear.b+.724*grain)*.734;
    gloss=.019;spec=.037;emission=0.;
  }
}
#endif
`
