import {Color,DoubleSide,MeshStandardMaterial,Vector4} from 'three'
import {materials,patterns} from '../wardrobe/catalogue.js'

// Layer local albedo and specular response on Three's lighting, preserving
// the same fog, shadow and colour conversion as the rest of the actor.
const eyes=`
  vec2 center=vMapUv.x+vMapUv.y<1.?vec2(.294,.300):vec2(.706,.704);
  vec2 pupil=vMapUv.xy-center-focus.xy;
  float r=length(pupil);
  vec2 dir=pupil/max(r,.00001);
  float iris=focus.z;
  float aperture=focus.w;
  float band=clamp((r-aperture)/(iris-aperture),0.,1.);
  vec3 sclera=texture2D(map,center+dir*clamp(.121+r-iris,.121,.242)).rgb;
  float fibre=texture2D(map,center+dir*mix(.035,.108,band)).g;
  float angle=atan(dir.y,dir.x+.00001);
  float radial=sin(angle*87.+1.8*sin(21.*angle+band*6.));
  float spokes=sin(angle*39.+5.1*band+sin(angle*12.-3.1*band));
  float detail=1.-smoothstep(.018,.13,fwidth(angle));
  radial*=1.-smoothstep(.012,.068,fwidth(angle));
  vec3 pigment=vColor.rgb*(.31+fibre*2.25)*(1.+.22*radial+.12*spokes*detail);
  float collarette=smoothstep(.21,.39,band+.075*spokes*detail);
  pigment*=mix(vec3(1.19,.99,.71),vec3(.94,1.045,1.09),collarette);
  pigment*=1.-.78*smoothstep(.7,.98,band);
  pigment*=1.-.139*dir.y;
  pigment=mix(vec3(.003,.004,.005),pigment,smoothstep(aperture-.003,aperture+.004,r));
  // Keep the limbal ring soft as the projected iris shrinks below a
  // few pixels. The pupil keeps its own aperture.
  float rim=clamp(.67*fwidth(r),.006,.019);
  float edge=smoothstep(iris-rim,iris+rim,r);
  vec3 white=sclera*vec3(.69,.72,.755);
  white=mix(white,white*vec3(1.09,.62,.53),exposure.x);
  vec3 eye=mix(pigment,white,edge);
  vec2 socket=vMapUv-center;
  float lateral=socket.x*(center.x<.5?1.:-1.);
  float closure=center.x<.5?exposure.y:exposure.z;
  float arch=1.39*socket.x*socket.x;
  float lidCoord=socket.y-.074*lateral;
  float upper=smoothstep(-.051,.092,lidCoord+arch+.131*closure);
  float lower=smoothstep(.022,.116,-lidCoord+arch*.78);
  float corner=smoothstep(.086,.238,abs(lateral));
  float shade=(1.-.64*upper)*(1.-.34*lower)*(1.-.42*corner);
  eye*=shade;
  eye*=mix(vec3(1.),vec3(1.07,.76,.69),corner*.7);
  float tear=1.-smoothstep(.137,.247,-lateral);
  eye=mix(eye,vec3(.32,.099,.078)*shade,(1.-tear)*.75);
  // Clouding starts at the outer iris. Retain the pupil, fibres and
  // limbal ring beneath the film as the two eyes deteriorate unevenly.
  float haze=smoothstep(.125,1.,exposure.x);
  float veil=smoothstep(.015,.56,band)*(1.-.58*smoothstep(.68,.96,band));
  float cloud=mix(.18+.61*veil,.23,edge)*haze*(center.x<.5?1.:.81);
  vec3 film=vec3(.383,.435,.365)*shade*(.78+.61*fibre+.055*spokes*detail);
  eye=mix(eye,film,cloud);
  vec2 glint=(pupil-vec2(-.036,.031))/vec2(.011,.014);
  vec2 spark=(pupil-vec2(.048,.023))/vec2(.005,.008);
  float catchlight=exp(-dot(glint,glint))+.36*exp(-dot(spark,spark));
  // A small corneal reflection survives the soft upper-lid shadow.
  eye+=vec3(.85,.9,1.)*catchlight*(1.-exposure.x*.57)*sqrt(shade);
  float meniscus=1.-smoothstep(.001,.007,abs(lidCoord+.091-arch*.73));
  eye+=vec3(.088,.082,.075)*meniscus*(1.-closure)*(1.-corner);
  diffuseColor.rgb*=eye;
`

const weather=`
  if(dot(garmentWear,vec4(1.))>0.){
    vec3 patchPos=weave*vec3(12.,9.,15.);
    float soil=clothNoise(patchPos),grain=clothNoise(patchPos*11.);
    float stain=soil*.58+clothNoise(patchPos*3.5)*.29+grain*.13;
    float dust=smoothstep(.46,.82,stain+.13*garmentWear.y-.14*weave.y)*garmentWear.y;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.066,.038,.019),dust*.69);
    vec2 chest=(weave.xy-vec2(.117,.414))*vec2(6.7,4.5);
    float bleed=1.-smoothstep(.13,1.29,length(chest)+.81*(soil-.38));
    float trail=clothNoise(weave*vec3(127.,11.,46.));
    float blood=smoothstep(.53,.79,stain+.34*bleed+.10*trail+.081*garmentWear.z)*garmentWear.z;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.09,.006,.003)*(.45+grain),blood*.92);
    float wear=garmentWear.w;
    float split=min(
      min(clothSplit(weave.xy-vec2(-.116,.489),.061,.38,wear),clothSplit(weave.xy-vec2(-.122,.47),.036,.47,wear)),
      min(clothSplit(weave.xy-vec2(.076,.171),.079,-.61,wear),clothSplit(weave.xy-vec2(-.108,-.397),.056,-.09,wear)));
    split+=.76*(grain-.5);
    float rub=smoothstep(.62,.84,stain+.043*wear)*wear;
    diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.87+vec3(.056,.044,.038),rub);
    float fray=(1.-smoothstep(.86,2.8,split))*wear;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.35,.284,.194)*(.44+.88*grain),fray*.75);
    diffuseColor.rgb*=1.-.91*wear*(1.-smoothstep(.44,1.06,split));
    diffuseColor.rgb*=1.-garmentWear.x*.37;
  }
`

// Marks follow the rest surface through a stride. A tear reveals a dark
// lining, preserving the opaque foundation even under maximum damage.
const cloth=`
  vec3 weave=vTailorBind;
  vec2 plane=weave.xy+vec2(.53,-.16)*weave.z;
  vec2 spacing=plane*17.;
  float fade=1.-smoothstep(.22,.93,length(fwidth(spacing)));
  float fibre=smoothstep(.0,.85,sin(4050.*plane.x+2.8*sin(2760.*plane.y)));
  diffuseColor.rgb*=1.+.09*(fibre-.5)*(1.-smoothstep(.014,.047,length(fwidth(spacing))));
  int garment=int(vMotif+.5);
  int panel=garment>>4;
  int motif=garment&15;
  vec4 finish=hmFabric[panel];
  vec4 garmentWear=max(exposure,hmLocal[panel]);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.43,.35,.25),finish.w)*finish.z;
  if(motif>0&&fade>0.){
    vec3 base=diffuseColor.rgb,ink=base;
    if(motif==1||motif==10){
      vec2 grid=fract(spacing);
      vec2 check=step(.54,grid);
      ink*=.46+.42*(check.x+check.y);
      if(motif==10){
        vec2 stripe=abs(fract(spacing*.5-.12)-.5);
        ink=mix(ink,vec3(.49,.31,.14),.74*(1.-smoothstep(.015,.028,min(stripe.x,stripe.y))));
      }
    }else if(motif==2){
      ink*=mix(.48,1.22,smoothstep(.21,.27,fract(spacing.y)));
    }else if(motif==3){
      vec2 q=fract(spacing*.68)-.5;
      float petals=.236+.101*cos(5.*atan(q.y,q.x+.00001));
      ink=mix(base,vec3(.93,.67,.38),1.-smoothstep(petals,petals+.032,length(q)));
      if(length(q)<.082)ink=vec3(.56,.21,.04);
    }else if(motif<=9){
      vec3 patchPos=motif==9?floor(weave*96.)/6.:weave*16.;
      float fleck=clothNoise(patchPos*.76)*.73+clothNoise(patchPos*2.49)*.27;
      vec3 accent=motif==5?vec3(.46,.29,.16):motif==6?vec3(.52,.63,.72):
        motif==7?vec3(.069,.16,.048):motif==8?vec3(.14,.16,.18):vec3(.105,.074,.036);
      ink=fleck<.35?base*.34:fleck<.52?accent:fleck<.67?base:mix(base,vec3(.41,.32,.19),.61);
    }else if(motif==11){
      float angle=fract(spacing.y*.58+.56*abs(spacing.x));
      ink*=mix(.56,1.16,smoothstep(.27,.31,angle));
    }else if(motif==12){
      float band=abs(fract(weave.y*4.1+.88)-.5);
      ink=mix(base,vec3(.76,.82,.79),1.-smoothstep(.067,.084,band));
    }else if(motif==13&&weave.z>.048){
      vec2 badge=abs((weave.xy-vec2(.084,.395))*vec2(1.,1.42));
      float gold=1.-smoothstep(.025,.028,max(badge.x,badge.y));
      ink=mix(base,vec3(.83,.47,.081),gold);
    }
    diffuseColor.rgb=mix(base,ink,fade);
  }
  ${weather}
`
const textureNoise=`
  varying vec3 vTailorBind;
  float clothSplit(vec2 p,float size,float slope,float wear){
    float width=size*(.16+.84*wear);
    float across=p.y+p.x*slope+.0018*sin(177.*p.x)+.0009*sin(471.*p.x);
    return length(vec2(p.x/width,across/(.001+.0035*wear)));
  }
  float clothGrain(vec3 p){
    vec3 t=fract(p*vec3(.1031,.11369,.13787));
    t+=dot(t,t.yzx+19.19);
    return fract((t.x+t.y)*t.z);
  }
  float clothNoise(vec3 p){
    vec3 a=floor(p),d=fract(p);
    d=d*d*(3.-2.*d);
    vec3 b=vec3(1,0,0);
    float low=mix(mix(clothGrain(a),clothGrain(a+b),d.x),mix(clothGrain(a+b.yxz),clothGrain(a+b+b.yxz),d.x),d.y);
    a+=b.yzx;
    float high=mix(mix(clothGrain(a),clothGrain(a+b),d.x),mix(clothGrain(a+b.yxz),clothGrain(a+b+b.yxz),d.x),d.y);
    return mix(low,high,d.z);
  }
`

// Hair grows around a crown or pulls back towards the nape. Evaluate
// strands in bind space so turns, wind and blinks never slide the pattern.
// Frequencies are whole turns and fade out before individual fibres alias.
const groom=`
  vec3 flow=vCrown;
  bool swept=vFibre.x<-.5&&vFibre.x> -1.5;
  bool crop=vFibre.x<-.125&&vFibre.x>-.375;
  bool curls=vFibre.x< -1.5;
  if(crop)flow.x+=.39*flow.z*clamp(flow.y+.13,0.,1.);
  vec2 radial=swept?vec2(flow.x,.88*flow.y+.475*flow.z):
    vec2(.95*flow.x-.312*flow.y,flow.z+.23*flow.y);
  float h=swept?.475*flow.y-.88*flow.z:.95*flow.y+.312*flow.x-.2*flow.z;
  float ring=length(radial);
  float angle=atan(radial.y,radial.x+.00001);
  float arc=atan(ring,h+.00001);
  angle+=arc*(swept?.067:.46)+.039*sin(5.*arc+3.*angle)+.014*sin(7.*arc-13.*angle);
  if(curls)angle+=.038*sin(34.*arc+.55*sin(28.*angle));
  float wave=sin(angle*11.+2.4*arc+.76*sin(angle*5.-3.1*arc));
  float clump=angle*53.+1.1*wave+.83*sin(17.*angle-1.3*arc)+.54*sin(2.9*arc);
  float fine=angle*386.+1.6*sin(clump)+sin(angle*94.+1.6*arc)+1.41*wave;
  float soft=1.-smoothstep(.8,4.,fwidth(clump));
  float thin=1.-smoothstep(1.2,5.,fwidth(fine));
  float lock=smoothstep(.024,.25,ring)*(
    soft*(.16*sin(clump)+.09*sin(angle*126.+arc*2.7))+
    thin*(.39*sin(fine)+.24*sin(angle*239.+2.2*sin(clump))));
  float temples=smoothstep(.48,.83,abs(flow.x))*smoothstep(-.89,-.32,flow.y)*(1.-smoothstep(.01,.67,flow.y));
  float roots=max(temples,1.-smoothstep(.13,.64,ring));
`

export function outfitMaterial(name,map){
  const hair=name==='hair',eye=name==='eyes'
  const material=new MeshStandardMaterial({name:'HM08 '+name,map,side:DoubleSide,vertexColors:true,
    roughness:eye?.21:hair?.73:.85,alphaTest:hair?.028:0,transparent:hair})
  material.forceSinglePass=true
  if(name==='mouth')material.color.setScalar(.063)
  const focus=new Vector4(),exposure=new Vector4()
  material.userData={focus,exposure}
  if(name==='cloth'){
    material.userData.hmLocal=new Float32Array(panels.length*4)
    material.userData.hmFabric=new Float32Array(panels.length*4)
    setPanels(material.userData,null)
  }
  material.customProgramCacheKey=()=>'outfit-v2-'+name
  material.onBeforeCompile=shader=>{
    shader.uniforms.focus={value:focus}
    shader.uniforms.exposure={value:exposure}
    let fs='uniform vec4 focus, exposure;\n'+shader.fragmentShader
    if(eye){
      fs=fs.replace('#include <map_fragment>',eyes).replace('#include <color_fragment>','')
      fs=fs.replace('#include <lights_physical_fragment>',`
        #include <lights_physical_fragment>
        material.specularColor*=shade;
        material.specularF90*=shade;
      `)
    }else if(name==='cloth'){
      const count=panels.length
      shader.uniforms.hmFabric={value:material.userData.hmFabric}
      shader.uniforms.hmLocal={value:material.userData.hmLocal}
      shader.vertexShader='attribute float hmMotif; flat varying float vMotif; varying vec3 vTailorBind;\n'+
        shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vTailorBind=position; vMotif=hmMotif;')
      fs=textureNoise+`flat varying float vMotif;
        uniform vec4 hmLocal[${count}], hmFabric[${count}];
      `+fs.replace('#include <color_fragment>','#include <color_fragment>\n'+cloth)
        .replace('#include <roughnessmap_fragment>',`
          #include <roughnessmap_fragment>
          roughnessFactor=clamp(finish.x-.38*garmentWear.x,.16,1.);
        `).replace('#include <metalnessmap_fragment>',`
          #include <metalnessmap_fragment>
          metalnessFactor=finish.y;
        `)
    }else if(name==='mouth'){
      // Enamel inside the closed mouth only receives indirect spill.
      // Include the wet reflection in occlusion, or it glows at the lip seam.
      fs=fs.replace('#include <lights_physical_fragment>',`
        #include <lights_physical_fragment>
        material.specularColor*=diffuse.r;
        material.specularF90*=diffuse.r;
      `)
    }else if(hair){
      const varying='varying vec2 vFibre; varying vec3 vCrown;\n'
      shader.vertexShader='attribute vec2 hmFibre; uniform vec4 focus;\n'+varying+
        shader.vertexShader.replace('#include <begin_vertex>',`
          #include <begin_vertex>
          vFibre=hmFibre;
          vCrown=(position-focus.xyz)*focus.w*vec3(1.23,1.,1.);
        `)
      fs=varying+fs
      fs=fs.replace('#include <color_fragment>',`
        #include <color_fragment>
        float thread=vMapUv.x*28304.+vMapUv.y*1390.;
        float strand=sin(thread+2.8*sin(thread*.24));
        float detail=1.-smoothstep(1.,5.,fwidth(thread));
        float filament=strand*detail;
        ${groom}
        if(vFibre.x<.5)filament=lock;
        float silver=pow(exposure.y,2.55)*(.9+.1*filament);
        if(vFibre.x<.5||vFibre.x>2.5){
          float fibreTone=sampledDiffuseColor.g;
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.70,.68,.63)*fibreTone,silver);
          diffuseColor.rgb*=(1.+(.14+exposure.z*.21)*filament)*(1.-exposure.x*.29);
          // Thin loose locks and whiskers. Keep the dense cap opaque
          // so infection never exposes the back of intersecting cards.
          float loose=vFibre.x<.5?
            (1.-smoothstep(.3,.84,vFibre.y))*(1.-smoothstep(.18,.62,sampledDiffuseColor.a)):1.;
          diffuseColor.a*=1.-exposure.w*loose*(.28+.17*filament);
          diffuseColor.rgb*=mix(vec3(1.),vec3(.78,.84,.79),exposure.w);
        }
        if(vFibre.x<.5){
          float backing=smoothstep(1.03,1.8,vFibre.y);
          // The short swept crop has a painted sideburn on a much
          // larger support plane. Fade that plane out above the ear.
          if(swept&&vFibre.x>-.9){
            float side=smoothstep(.46,.72,abs(flow.x))*smoothstep(-.09,.18,flow.z);
            float turn=flow.y+.046*lock-.065*abs(flow.z-.3);
            backing*=1.-side*(1.-smoothstep(-.046,.26,turn));
            diffuseColor.a*=1.-side*(1.-smoothstep(-.48,.025,turn));
          }
          diffuseColor.a=max(diffuseColor.a,backing*.96);
          // The undercoat greys with the locks above it. Preserve the
          // selected pigment under low-alpha texels of the swept styles.
          vec3 base=mix(vColor.rgb,vec3(.70,.68,.63),silver);
          vec3 undercoat=base*(.51+.078*lock)*(1.-exposure.x*.29);
          diffuseColor.rgb=mix(diffuseColor.rgb,undercoat,(curls?.63:swept?.34:.09)+.31*silver);
          diffuseColor.rgb=max(diffuseColor.rgb,.77*undercoat*backing);
          float streak=wave*(.061+.094*exposure.z)*soft;
          diffuseColor.rgb*=mix(vec3(1.05,.995,.967),vec3(.711,.696,.685),roots);
          diffuseColor.rgb*=(1.06+.42*lock+streak);
          diffuseColor.a*=smoothstep(.038,.891,vFibre.y+.32*lock+.13*temples);
          // Separate fibres in the intermediate-opacity band. The
          // solid crown and fully transparent texels remain unchanged.
          diffuseColor.a*=1.+.99*lock*(1.-diffuseColor.a);
          if(curls){
            // Low-contrast outer curls should not draw dark lines at
            // intersections with the dense, independently lit shell.
            diffuseColor.a*=.67+.33*smoothstep(.95,1.39,vFibre.y);
            diffuseColor.rgb*=1.+.14*soft*sin(72.*arc+1.9*sin(37.*angle));
          }
          if(crop){
            // Follow the short locks at the temples and neck. The
            // lower tips share their atlas patch with several strands.
            float nape=smoothstep(.138,.441,-flow.z);
            float neck=flow.y-.089*lock+.036*abs(vCrown.x);
            diffuseColor.a*=1.-nape*(1.-smoothstep(-.509,-.355,neck));
            float edgeRegion=smoothstep(.54,.71,abs(vCrown.x))*(1.-smoothstep(.108,.34,flow.y));
            float temple=flow.z-.76*flow.y-.332-.114*lock;
            diffuseColor.a*=1.-edgeRegion*smoothstep(-.099,.11,temple);
            float side=smoothstep(.71,.99,abs(flow.x))*smoothstep(-.42,-.055,flow.z);
            diffuseColor.a*=1.-.42*side*(1.-smoothstep(-.164,.043,flow.y+.068*lock));
          }
          // The atlas tile for loose strands covers one folded card.
          // Taper its silhouette even when mipmaps blur individual hairs.
          if(vMapUv.x>.75&&vMapUv.y>.25&&vMapUv.y<.5){
            vec2 tuft=fract(vMapUv*4.);
            float along=1.-tuft.y;
            float axis=.5+.16*along*(1.-along);
            float taper=1.-smoothstep(.049,.366,abs(tuft.x-axis)+.193*along);
            diffuseColor.a*=.78*taper*smoothstep(.025,.297,along)*(1.-smoothstep(.334,.94,along));
          }
        }else if(vFibre.x<1.5){
          diffuseColor.a*=.92;
          diffuseColor.rgb*=.82;
        }else if(vFibre.x<2.5){
          diffuseColor.a*=.76;
        }else{
          // One quarter-atlas whisker tile, with a curved centre line.
          // Smooth the roots and narrow the long tips before alpha testing.
          vec2 tuft=fract(vMapUv*4.);
          float along=1.-tuft.y;
          float tuftOffset=abs(tuft.x-.5-.07*sin(2.4*along));
          float taper=1.-smoothstep(.34,.53,tuftOffset+.235*along);
          float tuftBody=smoothstep(.025,.255,along)*(1.-smoothstep(.568,.988,along))*
            (1.-smoothstep(.263,.477,tuftOffset+.19*along));
          diffuseColor.a*=taper*(.64+.68*tuftBody);
          diffuseColor.rgb*=.76+.46*along;
        }
      `)
      fs=fs.replace('#include <lights_physical_fragment>',`
        #include <lights_physical_fragment>
        float sheen=vFibre.x<.5?.38+.26*lock-.113*roots:vFibre.x>2.5?.25:.39;
        material.specularColor*=sheen;
        material.specularF90*=sheen;
      `)
    }
    shader.fragmentShader=fs
  }
  return material
}

// The low four bits name a fabric print. The upper four route a panel to
// independent properties and saved condition without another draw or UV.
const panels=['','top','outer','bottom','feet','hat','underwear']
const sat=x=>Math.max(0,Math.min(1,x))
function setPanels(data,fabric){
  const {hmLocal,hmFabric}=data
  if(data.panels===fabric)return
  data.panels=fabric
  for(let i=0,j=0;i<panels.length;i++,j+=4){
    const garment=fabric?.[panels[i]],c=garment?.condition??{}
    const cloth=materials[garment?.material]
    hmLocal[j]=c.wet||0
    hmLocal[j+1]=Math.max(c.dirty||0,c.muddy||0,c.rusted||0)
    hmLocal[j+2]=fabric?.blood?c.blood||0:0
    hmLocal[j+3]=Math.max(c.torn||0,c.worn||0,c.deteriorated||0,c.cracked||0)
    hmFabric[j]=cloth?.roughness??.84
    hmFabric[j+1]=cloth?.metalness??0
    hmFabric[j+2]=(1-.17*(c.oil||0)-.23*(c.scorched||0)-.44*(c.burned||0))*
      (.97+.03*(garment?.quality??1))
    hmFabric[j+3]=sat((c.faded||0)*.34+(c.dusty||0)*.21+(c.worn||0)*.08+(c.deteriorated||0)*.13)
  }
}

export function exposeCloth(exposure,state,blood=true){
  const decay=Math.max(0,((state.infection??-1)+1)/6)
  exposure.set(state.wetness||0,sat((state.dirt||0)+decay*.45),blood?state.blood||0:0,
    sat((state.wear||0)+decay*.7))
}

// Equipment shares the same rest-space weather as the clothes. Its own
// material and fastener gloss stay per vertex in the single equipment draw.
export function equipmentMaterial(){
  const material=new MeshStandardMaterial({name:'Fitted equipment',vertexColors:true,side:DoubleSide,roughness:.72})
  const exposure=new Vector4(0,0,0,0)
  material.userData.exposure=exposure
  material.customProgramCacheKey=()=>'equipment-v1'
  material.onBeforeCompile=shader=>{
    shader.uniforms.exposure={value:exposure}
    shader.vertexShader='attribute vec2 hmFinish; varying vec2 vFinish; varying vec3 vTailorBind;\n'+
      shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vTailorBind=position; vFinish=hmFinish;')
    shader.fragmentShader=textureNoise+'uniform vec4 exposure; varying vec2 vFinish;\n'+
      shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 weave=vTailorBind;
        vec4 garmentWear=exposure;
        garmentWear.w*=1.-smoothstep(.12,.62,vFinish.y);
        ${weather}
      `).replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(.94-1.1*vFinish.x-.28*garmentWear.x,.18,.96);
      `).replace('#include <metalnessmap_fragment>',`
        #include <metalnessmap_fragment>
        metalnessFactor=vFinish.y;
      `)
  }
  return material
}

export function finishMaterial(batch,style,state){
  const m=batch.mesh.material,{focus,exposure}=m.userData
  const wet=state.wetness||0,decay=Math.max(0,((state.infection??-1)+1)/6)
  switch(batch.name){
    case 'cloth':
      setPanels(m.userData,style.fabric??null)
      exposeCloth(exposure,state,style.fabric?.blood)
      m.roughness=.84-wet*.38
      break
    case 'eyes':
      focus.z=.079+(style.irisSize??.5)*.061
      focus.w=focus.z*(.15+(style.pupilSize??.5)*.34)
      exposure.x=decay
      break
    case 'hair':
      exposure.set(wet,style.grey||0,style.highlights||0,decay)
      m.roughness=.76-wet*.32
  }
}

export function colorPiece(attribute,start,item,style,motif){
  const {slot,id,zone}=item
  let dye=style[slot+'Color']
  if(id==='undershirt'||id==='briefs')dye=style.underwearColor
  if(slot==='brows'||slot==='lashes')dye=style.browColor
  if(slot==='eyes')dye=style.irisLeft
  const primary=new Color(dye??0xffffff)
  const patch=new Color(slot==='eyes'?style.irisRight??dye??0xffffff:style.topColor??0xffffff)
  const twoTone=slot==='eyes'||slot==='outer'
  const pattern=slot=>Math.max(0,patterns.indexOf(style[slot+'Pattern']??
    (slot==='top'||slot==='outer'?style.pattern:null)))
  const encode=slot=>pattern(slot)+(style.fabric?Math.max(0,panels.indexOf(slot))*16:0)
  const panel=id==='briefs'||id==='undershirt'?'underwear':slot
  const print=motif?encode(panel):0,lining=motif&&twoTone?encode('top'):0
  for(let i=0;i<item.vertices;i++){
    const c=twoTone&&zone[i]?patch:primary
    const tint=(slot==='top'||id==='cap')&&zone[i]?zone[i]/255:1
    attribute.setXYZ(start+i,c.r*tint,c.g*tint,c.b*tint)
    if(motif)motif.setX(start+i,twoTone&&zone[i]?lining:print)
  }
}
