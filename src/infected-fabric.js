import {panel as M} from './infected-form.js'
import {garments} from './wardrobe/catalogue.js'

// Pattern coordinates live in the rest mesh. Landmarks on the sleeve,
// head and torso follow their own topology, even during a fall. Colour
// comes from the job palette and a per-actor wash, never from old UVs.
export const weave=patterns=>`
uniform float facialHair;
#ifndef DISTANT
uniform sampler2D dermis;
#endif
vec3 fabricColor(float value){
  uint rgb=uint(value);
  return vec3(float(rgb>>16u),float((rgb>>8u)&255u),float(rgb&255u))*(1./255.);
}
float smudge(vec2 p,vec2 centre,vec2 scale){
  return 1.-smoothstep(.12,1.,length((p-centre)/scale));
}
float welt(float distanceToLine,float width){
  return 1.-smoothstep(.61*width,1.29*width,abs(distanceToLine));
}
vec3 fleshTone(){
  if(vc.r>0.)return vc;
  float tone=fract(31.743*identity);
  return mix(vec3(.439,.321,.239),vec3(.759,.633,.522),.16+.78*tone);
}
vec3 agedSkin(vec3 skin,vec2 p,float front,float cloud,float pore){
  if(cutPanel==${M.hair}){
    vec3 hair=mix(vec3(.082,.062,.045),vec3(.209,.153,.093),fract(identity*61.87));
    if(vc.r>0.)hair=vc;
    #ifndef DISTANT
      float grain=noise2(vec2((abs(p.x)+.394*p.y+.079*cloud)*49.,p.y*8.7));
      hair*=.63+.671*grain;
    #endif
    return hair*(.647+.431*cloud+.258*pore);
  }
  if(cutPanel==${M.line}){
    if(p.y>-.16)return skin*vec3(.411,.335,.303);
    if(p.y>-.51)return skin*vec3(.448,.337,.289);
    float rim=welt(abs(p.x)-.269,.087)+welt(p.y+.582,.068);
    float gum=welt(p.y+.861,.067)*welt(p.x,.194);
    return mix(vec3(.083,.047,.044),vec3(.186,.111,.091),sat(.51*rim+.486*gum));
  }
  if(cutPanel==${M.tooth}){
    float edge=smoothstep(.29,.49,abs(fract(p.x*14.66+.46)-.5));
    return vec3(.613,.528,.416)*(.942-.26*edge+.109*pore);
  }
  if(cutPanel==${M.eye}||cutPanel==${M.iris}){
    float dome=smudge(vec2(abs(p.x),p.y),vec2(.334,.007),vec2(.167,.071));
    vec3 sclera=cutPanel==${M.iris}?vec3(.32,.379,.36):vec3(.483,.48,.436);
    return mix(vec3(.159,.128,.107),sclera,.24+.739*dome);
  }
  if(cutPanel==${M.lip})return skin*vec3(.629,.477,.452);
  vec2 side=vec2(abs(p.x),p.y);
  vec2 orbit=(side-vec2(.336,.018))/vec2(.289,.192);
  float bruising=1.-smoothstep(.113,1.774,length(orbit)+.138*pore-.07);
  float hollow=smudge(side,vec2(.532,-.4),vec2(.223,.352));
  #ifdef DISTANT
    skin*=1.-front*(.472*bruising+.246*hollow);
  #else
    // Sample the same skin as a fitted face. The proxy has its own
    // teeth and moving lower jaw, so stop short of the printed mouth.
    bool female=facialHair<.5;
    float u=p.x*541.;
    float v=(female?254.:232.)-p.y*(p.y<0.?612.:525.);
    if(v<84.)v=84.*exp((v-84.)/111.);
    float lip=(1.-smoothstep(127.,187.,abs(u)))*smoothstep(529.,580.,v);
    float mask=front*(1.-smoothstep(274.,360.,abs(u)))*(1.-lip);
    mask*=smoothstep(6.,65.,v)*(1.-smoothstep(735.,829.,v));
    vec2 atlas=vec2((female?450.:1342.)+u,887.+clamp(v,2.,885.))/1774.;
    vec3 sampleFace=texture2D(dermis,atlas).rgb;
    sampleFace*=mix(vec3(1.),skin/vec3(.637,.537,.449),.86);
    float fleck=noise2(vec2(p.x,p.y+rest.z*5.)*71.+identity*31.);
    skin*=.766+.269*cloud+.169*pore+.096*fleck;
    skin*=1.-front*(.41*bruising+.19*hollow);
    skin=mix(skin,sampleFace*(.831+.078*pore),mask);
    // Roll the corners of the lip into the cheek. This relief follows
    // the two moving rows of teeth instead of exposing a flat cutout.
    float fold=smudge(side,vec2(.243,-.666),vec2(.143,.207));
    float lipShade=smudge(side,vec2(.0,-.746),vec2(.373,.262));
    skin*=1.-front*(.33*fold+.45*lipShade);
    float chin=smoothstep(.61,.98,-p.y+p.x*p.x*.49);
    float growth=fract(identity*79.213);
    float stubble=(.134+.148*growth)*chin*(.569+.495*fleck+.202*pore);
    skin*=1.-stubble*front*facialHair*step(.68,growth);
    // Discolouration follows the side of the cheek, cheekbone, forehead,
    // then jaw. Keep the eyes and the centre of the face unobscured.
    float mirror=step(.5,fract(identity*117.6))*2.-1.;
    float x=p.x*mirror+.081*(pore-.5)+.124*(cloud-.5)+.046*(fleck-.5);
    float streak=welt(x-.285-.111*p.y,.051+.022*cloud)*welt(p.y+.91,.365);
    float bruise=smudge(vec2(x,p.y),vec2(-.492,-.302),vec2(.106,.216));
    float temple=welt(x+.25*p.y-.541,.026+.033*cloud)*welt(p.y-.516,.263);
    float trail=welt(x+.335-.151*p.y,.027)*welt(p.y+.641,.26);
    trail=max(trail,.718*welt(x+.267-.041*p.y,.031)*welt(p.y+.747,.46));
    float wetMask=max(max(bruise,temple),max(streak,trail));
    float edged=welt(abs(x)-.267,.089)*welt(p.y+.826,.318);
    float bead=smudge(vec2(x,p.y),vec2(-.581,-.237),vec2(.056,.083));
    float blood=max(max(wetMask,bead),edged*.689)*(.193+.424*pore+.518*cloud+.249*fleck);
    skin=mix(skin,vec3(.249,.092,.06)*(.657+.721*cloud),sat(.69*blood)*bloodOn*front);
  #endif
  return skin;
}

// Signed throat coordinates continue through the open shirt. Skin,
 // tendons and the drying trail follow one surface through the V.
vec3 throat(vec3 skin,vec2 p,float front,float cloud,float pore){
  float u=abs(p.x),y=p.y;
  float fibre=welt(u-.212-.167*(y-1.),.046);
  float valley=welt(u-.138-.166*(y-1.),.043);
  float fall=welt(y-1.169,.049)*welt(u,.114);
  skin*=.672+.267*cloud+.174*pore+front*(.148*fibre-.104*valley-.082*fall);
  float tilt=fract(identity*9.33)-.5;
  float x=p.x-.107-.37*tilt-(.137+.21*tilt)*(y-1.)+.174*(cloud-.5)+.063*(pore-.5);
  float mark=welt(x,.035+.041*cloud)*(.156+.729*cloud+.336*pore);
  mark=max(mark,.734*welt(x+.209,.059)*welt(y-.924,.273)*pore);
  float trace=smoothstep(.24,.91,fract(identity*11.7))*smoothstep(.27,.67,cloud);
  return mix(skin,vec3(.23,.081,.054)*(.661+.686*cloud),bloodOn*front*trace*sat(mark));
}
vec3 uniformDye(){
  int row=uniformRow&1023;
  vec4 dye=row>0?texelFetch(wardrobe,ivec2(0,row),0):vec4(8939349.,4738126.,10258301.,0.);
  int shoes=(uniformRow>>23)&7;
  int flags=int(dye.w)|((uniformRow>>10)&~(7<<13));
  ${patterns.map((name,i)=>'bool wear_'+name+'=(flags&'+(1<<i)+')!=0;').join('\n  ')}
  vec3 top=fabricColor(dye.x),pants=fabricColor(dye.y),trim=fabricColor(dye.z);
  vec3 ink=vec3(.139,.124,.113),milk=vec3(.719,.685,.59),brass=vec3(.673,.531,.302);
  vec3 skin=fleshTone();
  float front=smoothstep(-.071,.275,cutInfo.y);
  float x=st.x,y=st.y,u=abs(x);
  bool sleeve=cutPanel==${M.arm}||cutPanel==${M.cuff}||cutPanel==${M.cuffTurn};
  bool shirt=cutPanel==${M.tunic};
  bool apron=cutPanel==${M.apron};
  bool neck=cutPanel==${M.neck};
  int motif=shirt&&row>0?int(texelFetch(wardrobe,ivec2(textureSize(wardrobe,0).x-2,row),0).w):0;
  bool openCoat=(outerwear.x<.5||shoes!=0)&&!wear_bib&&!wear_buttons&&!wear_reflect&&motif!=1&&motif!=4;
  float shade=cutInfo.x;
  float weather=fract(identity*11.257);
  float cloud=.54,pore=.48;
  #ifndef DISTANT
    vec2 grain=vec2(rest.x+rest.z*.37,rest.y-rest.z*.591)+vec2(31.651,24.977)*identity;
    cloud=noise2(grain*28.);
    pore=noise2(grain*178.);
  #endif
  if(cutPanel<=${M.tooth}&&cutPanel!=${M.nail})return agedSkin(skin,st,front,cloud,pore)*shade;
  if(cutPanel==${M.ear}){
    float hollow=1.-smoothstep(.49,.814,y);
    vec3 tissue=skin*vec3(.917,.807,.773);
    tissue*=.857+.251*pore+.081*welt(y-.739,.067);
    return mix(tissue,tissue*vec3(.704,.533,.477),hollow)*shade;
  }
  if(shoes!=0&&cutPanel>=${M.leg}&&cutPanel<=${M.lace}){
    // The summer cut has socks and open shoes. Avoid painting trouser
    // seams down a bare leg or switching from bright boots at promotion.
    vec3 sock=vec3(.66,.646,.613)*(.806+.198*cloud+.194*pore);
    if(cutPanel==${M.leg}){
      if(wear_shorts&&y>.409){
        if(y>.731)return sock*(1.-.332*welt(y-.755,.01))*shade;
        return skin*(.715+.31*cloud+.162*pore-.191*welt(y-.424,.022))*shade;
      }
    }else{
      vec3 shoe=vec3(1.,.982,.956)*(.093+.112*float(shoes));
      if(wear_shorts){
        if(y>.354&&cutPanel!=${M.lace}&&abs(y-.656)>.146)return sock*shade;
      }else if(cutPanel==${M.sole})shoe=wear_trainers?milk*.82:ink;
      if(cutPanel==${M.lace}||cutPanel==${M.welt})shoe*=.692;
      return shoe*shade*(.821+.16*cloud+.214*pore);
    }
  }
  if(cutPanel==${M.placket}){
    vec3 hem=mix(top,milk,.068);
    hem*=1.-.34*welt(x-.108,.14)-.172*welt(x-.79,.061);
    return hem*(.87+.253*cloud)*shade;
  }
  if(cutPanel==${M.harness}||cutPanel==${M.sling}){
    vec3 leather=cutPanel==${M.sling}?vec3(.314,.194,.117):vec3(.196,.175,.137);
    if(shoes!=0&&outerwear.x>=0.)leather=mix(wear_short?trim:top,ink,.46);
    leather*=1.-.312*welt(u-.915,.083);
    #ifndef DISTANT
      leather*=.846+.227*cloud+.162*pore;
      float stitch=welt(u-.712,.043)*step(.37,fract(y*164.));
      leather=mix(leather,milk,.326*stitch);
      if(abs(y-.372)<.014)leather=mix(leather,brass,.584);
    #endif
    return leather*shade;
  }
  if(cutPanel==${M.webbing}){
    float across=abs(x-4.);
    vec3 strap=wear_brewer?vec3(.235,.135,.084):mix(trim,ink,.566);
    strap*=1.-.325*welt(across-.907,.084);
    #ifndef DISTANT
      float tack=welt(across-.697,.044)*step(.43,fract(y*112.));
      strap=mix(strap,milk,.423*tack);
      float pin=length(vec2((x-4.)*12.,(y-.048)*251.));
      strap=mix(strap,brass,1.-smoothstep(2.56,4.53,pin));
    #endif
    return strap*shade*(.88+.199*pore);
  }
  if(neck)return throat(skin,st,front,cloud,pore)*shade;
  bool gearCoat=outerwear.x>1.5;
  bool hand=cutPanel==${M.palm}||cutPanel==${M.nail};
  if((hand&&!wear_gloves)||(sleeve&&wear_short&&y>.395&&!gearCoat)){
    #ifndef DISTANT
      if(hand&&y>=4.){
        float t=y-4.;
        float cool=smoothstep(.183,.981,t)*(.137+.191*cloud);
        skin=mix(skin,skin.bgr*vec3(.819,.789,.926),cool);
        float arc=(t-.886)*10.6;
        float bed=1.-smoothstep(.194,.232,cutInfo.y+1.+.213*arc*arc);
        skin=mix(skin,vec3(.503,.437,.342)*(.87+.231*pore),.834*bed);
      }
    #endif
    float dirt=(.029+.118*weather)*smoothstep(.35,.781,pore);
    float cuff=sleeve?.41*welt(y-.396,.023):0.;
    return skin*(.716+.283*cloud+.241*pore-dirt-cuff)*shade;
  }
  vec3 cloth=top;
  float stain=0.;
  if(shirt||sleeve||apron){
    #ifndef DISTANT
      if(wear_check){
        float a=mod(floor(x*5.8),2.),b=mod(floor(y*11.),2.);
        cloth=mix(cloth,trim,.147*(a+b));
      }
      if(wear_quilt)cloth*=1.-.224*welt(fract(10.*y)-.5,.061);
      if(wear_stripe)cloth=mix(cloth,milk,.243*welt(fract(11.*x)-.5,.091));
    #endif
    if(sleeve){
      float end=wear_short?.395:.879;
      if(wear_cuffs&&abs(y-end)<.034)cloth=mix(top,trim,.714);
      if(wear_short&&y>.362)cloth*=1.129-.317*welt(y-.368,.009);
      if(cutPanel==${M.cuff})cloth=mix(cloth,wear_cuffs?trim:top,.552);
      if(cutPanel==${M.cuffTurn})cloth*=.728;
      if(wear_reflect&&abs(y-.494)<.047)cloth=trim;
      cloth*=1.-.41*welt(y-end,.009)-.146*welt(u-.047,.014)*(1.-front);
      float shoulder=fract(identity*327.31)<.56?-1.:1.;
      float falloff=sign(rest.x)==shoulder?.742:.313;
      stain=smudge(st+vec2(.237*pore,.182*(cloud-.5)),vec2(.661*shoulder,.179+.173*weather),vec2(.394,.159))*falloff;
      if(!wear_short)stain=max(stain,.68*welt(y-.847,.122)*front);
    }else if(apron){
      float a=abs(x-4.);
      vec3 leather=vec3(.295,.194,.124);
      cloth=trim;
      cloth*=1.-.358*welt(a-.924,.019)-.21*welt(y-.746,.007);
      cloth=mix(cloth,leather,welt(y-.21,.049));
      #ifndef DISTANT
        float edge=welt(a-.891,.007)+welt(y-.733,.005);
        edge*=step(.36,fract(x*32.+y*66.));
        cloth=mix(cloth,milk,.498*edge);
        if(a<.603&&y<.089&&y>-.167){
          cloth*=1.-.31*welt(y-.071,.013)+.16*welt(y-.05,.019);
          cloth*=.916-.338*welt(a-.58,.016)-.338*welt(y+.153,.011);
        }
        float pin=smudge(vec2(a,y),vec2(.763,.711),vec2(.087,.029));
        cloth=mix(cloth,brass,pin);
        if(wear_brewer){
          vec2 label=(st-vec2(4.,.524))*vec2(1.,3.41);
          label=mat2(.83,.554,-.554,.83)*label;
          float bean=1.-smoothstep(.87,1.,length(label/vec2(.113,.18)));
          float cut=welt(label.x+.021*sin(label.y*19.),.014);
          cloth=mix(cloth,milk,.762*bean*(1.-cut));
        }
      #endif
      stain=.64*welt(y+.139+.071*cloud,.073);
    }else{
      float frontV=max(0.,(y-.607)*1.196);
      bool open=openCoat&&front>.5&&u<frontV;
      if(wear_vest&&(!openCoat||u>frontV+.142))cloth=mix(trim,top,.175);
      if(wear_reflect&&(abs(y-.367)<.054||abs(y-.63)<.037))cloth=trim;
      if(wear_piping&&front>.5&&abs(x-.019)<.019)cloth=trim;
      if(wear_bib||wear_braces||motif==5){
        float band=front>.5?u-.545+.061*(y-.76):wear_brewer?u-abs(.571-1.48*(.923-y)):u-.552;
        vec3 straps=wear_brewer?vec3(.306,.19,.127):mix(trim,ink,.219);
        if(abs(band)<.101&&(!wear_bib||y<.783)){
          cloth=straps*(1.-.33*welt(abs(band)-.081,.011));
          cloth=mix(cloth,milk,.336*welt(abs(band)-.063,.005));
        }
        #ifdef DISTANT
          if(wear_bib&&front>.5&&y<.78&&u<.741)cloth=trim;
        #endif
      }
      #ifndef DISTANT
        float yoke=welt(y-.834+.095*x*x,.006);
        float flapY=.648+.027*x;
        if(front>.5&&!wear_bib&&x>.2&&x<.703&&y<flapY&&y>.363){
          float seam=min(abs(x-.639),abs(x-.252));
          cloth*=.982-.183*welt(seam,.014)-.154*welt(y-.395,.008);
          cloth*=1.-.237*welt(y-flapY+.071,.009)+.131*welt(y-flapY+.041,.033);
          cloth=mix(cloth,brass,.711*smudge(st,vec2(.436,flapY-.04),vec2(.042,.018)));
        }
        if(front>.5){
          if(motif==1&&y>.274&&y<.831&&abs(x+.047*(y-.764))<.084+.057*(1.-y)){
            cloth=mix(trim,ink,.21);
            cloth*=1.-.231*welt(y-.777,.013);
          }
          if(motif==2&&abs(x-(y-.427)*2.)<.101)cloth=mix(vec3(.264,.185,.143),ink,.219);
          if(motif==3){
            float cord=abs(u-.158-.892*(y-.51));
            if(y>.493&&y<.94&&cord<.026)cloth=ink;
          }
          if(motif==4&&y>.78-u*.145)cloth=mix(trim,ink,.183);
          if(motif==6&&y>.768-.091*u)cloth=mix(trim,top,.733);
          if(motif==7)cloth=mix(cloth,trim,.199*step(.737,cloud)*step(.671,pore));
          if(motif==9&&abs(x+.356)<.066&&y>.346)cloth=mix(top,trim,.651);
          if(motif==10&&u>.241&&u<.807&&y>.236&&y<.452)cloth*=.787+.312*welt(y-.413,.019);
          if(motif==11&&u<.081&&y<.71&&y>.366)cloth=mix(top,trim,.82);
          float closure=welt(x+.033,.017);
          float placket=welt(x-.061,.009);
          float stud=welt(x-(wear_buttons?.216:.007),.033)*welt(fract(y*6.44)-.4,.067);
          if(wear_buttons)stud=max(stud,welt(x+.216,.033)*welt(fract(y*6.44)-.4,.067));
          cloth*=1.-.49*closure-.18*placket;
          cloth=mix(cloth,mix(brass,milk,.428),stud*.775);
        }
        cloth*=1.-.231*yoke-.219*welt(y-.019,.008);
      #endif
      if(open){
        float fold=1.-.248*welt(u-frontV,.054);
        return throat(skin,st,front,cloud,pore)*fold*shade;
      }
      if(openCoat)cloth*=1.-front*.313*welt(u-frontV,.016)*step(.608,y);
      if(!wear_bib&&outerwear.x>=0.&&!wear_harness){
        float lapel=.747+.064*sat(1.-3.84*abs(u-.529));
        float tip=welt(y-lapel,.045)*welt(u-.546,.256);
        cloth*=1.-.443*front*tip;
      }
      stain=smudge(st,vec2(-.426,.556),vec2(.354,.289))*.79;
      float drip=welt(x+.234*(1.-y)+.381*(cloud-.5)+.198*(pore-.5),.058+.133*pore);
      drip*=.39+.578*cloud+.159*pore;
      stain=max(stain,drip*smoothstep(.078,.691,y)) * front;
    }
  }else if(cutPanel==${M.coat}){
    cloth=top*(1.-.39*welt(y-.957,.017)-.221*welt(u-.926,.033));
    if(shoes!=0&&wear_tunic){
      cloth*=1.-.139*smoothstep(.72,.767,y)-.161*welt(y-.724,.019);
    }else if(front>.5){
      float gap=.096*y*y;
      cloth*=1.-.392*welt(u-gap-.027,.019);
      if(u>.273&&u<.673&&y>.104&&y<.527)
        cloth*=.923+.116*welt(y-.162,.025)-.192*welt(y-.206,.025);
    }
    stain=.427*welt(y+.062*cloud-.946,.063)*smoothstep(.181,.711,cloud);
  }else if(cutPanel==${M.seat}||cutPanel==${M.leg}){
    cloth=pants;
    bool trousers=cutPanel==${M.leg};
    #ifdef DISTANT
      if(!trousers&&(wear_coat||wear_tunic||wear_tails&&front<.5))cloth=mix(top,pants,.624);
    #endif
    if(trousers){
      if(wear_shorts&&y>.409)cloth=skin;
      if(wear_pads&&y>.551)cloth=milk;
      if(wear_knees&&abs(y-.504)<.085&&front>.5)cloth=trim;
      if(wear_reflect&&abs(y-.696)<.031)cloth=trim;
      if(wear_boots&&y>.778)cloth=ink*1.282;
      cloth*=1.-.303*welt(abs(cutInfo.y),.041)-.186*welt(y-.984,.008);
      #ifndef DISTANT
        // One knee takes most of the abrasion. Wear runs diagonally
        // across a fold, with a faint secondary mark on some trousers.
        float lead=step(.5,fract(identity*713.42))*2.-1.;
        float side=sign(rest.x);
        float age=fract(identity*32.54);
        float used=side==lead?1.:.331*age;
        float crease=y-.492+.073*(weather-.5)+x*side*(.031+.054*age);
        float width=.025+.048*weather;
        float scar=welt(crease+.073*(cloud-.51)+.026*(pore-.48),width);
        float area=welt(x+.43*side-.726*(age-.501),.487);
        float rub=sat(scar*area*used*front);
        stain=rub*(.38+.637*fract(identity*272.36));
        cloth=mix(cloth,milk,.22*rub*(.3+.853*pore));
        cloth*=1.-.289*welt(crease+.021*cloud,.008)*area*front*used;
        if(!wear_boots&&!wear_shorts&&age>.587){
          float turn=y-.937+side*.017*x;
          if(turn>.0)cloth*=1.117+.126*pore;
          cloth*=1.-.418*welt(turn,.009)-.122*welt(turn-.029,.007);
        }
      #endif
    }else{
      if(y>.611&&(wear_coat||wear_tunic||wear_tails))cloth=top;
      else{
        if(y>.733){
          cloth=wear_belt?ink:mix(ink,pants,.446);
          if(abs(u-.524)<.059)cloth=pants*1.152;
          cloth*=1.-.318*welt(y-.813,.013)-.224*welt(y-.916,.015);
        }
        if(front>.5&&u<.162&&y>.773&&y<.924)cloth=mix(cloth,brass,.621);
      }
    }
  }else if(cutPanel==${M.shoe})cloth=wear_trainers?mix(milk,top,.219):mix(ink,vec3(.305,.213,.153),.425);
  else if(cutPanel==${M.sole})cloth=wear_trainers?milk:ink*.786;
  else if(cutPanel==${M.welt})cloth=mix(ink,trim,.243);
  else if(cutPanel==${M.lace})cloth=mix(ink,milk,.423);
  else if(hand)cloth=mix(shoes!=0&&!wear_short?top:trim,ink,.392);
  else if(cutPanel==${M.lining})cloth=mix(top,ink,.816);
  else if(cutPanel==${M.lapel}){
    cloth=mix(top,milk,.173);
    float edge=welt(u-.825-.99*(.951-y),.028)+welt(u-.364-.216*(y-.79),.02);
    cloth*=1.-.239*edge-.149*welt(y-.789,.008);
  }else if(cutPanel==${M.collar})cloth=mix(top,milk,.071);
  if(outerwear.x>.5){
    vec3 shell=outerwear.x>2.5?vec3(.534,.289,.207):gearCoat?vec3(.217,.308,.317):vec3(.342,.254,.171);
    if(shoes!=0)shell=fabricColor(outerwear.x>2.5?${garments.fieldJacket.color}.:
      gearCoat?${garments.parka.color}.:${garments.vest.color}.);
    if(shirt){
      shell*=1.-.248*welt(fract(y*8.)-.5,.048);
      if(front>.5&&u<.023)shell=mix(brass,ink,.386);
    }
    cloth=mix(cloth,shell,outerwear.y);
  }
  float worn=.963+.112*weather;
  vec3 clothColor=mix(cloth,vec3(.362,.298,.241),.038+.056*weather);
  #ifndef DISTANT
    float mark=smoothstep(.259,.941,stain*.706+.217*cloud+.249*pore);
    mark*=smoothstep(.0,.509,stain);
    clothColor=mix(clothColor,vec3(.201,.066,.042)*(.549+.822*cloud),.763*mark*bloodOn);
    worn*=.843+.176*cloud+.117*pore;
  #endif
  return clothColor*shade*worn;
}
`
