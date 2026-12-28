import {Color,DoubleSide,MeshStandardMaterial,Vector4} from 'three'

// Three's physical lighting remains responsible for shading. These passes
// only replace local albedo, keeping fog, skinning and scene lighting intact.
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
  vec3 pigment=vColor.rgb*(.33+fibre*3.1);
  pigment*=1.-.58*smoothstep(.78,.995,band);
  pigment=mix(vec3(.004,.005,.006),pigment,smoothstep(aperture-.003,aperture+.003,r));
  float edge=smoothstep(iris-.004,iris+.004,r);
  vec3 white=sclera*vec3(1.02,1.08,1.11);
  white=mix(white,white*vec3(1.12,.56,.47),exposure.x);
  vec3 eye=mix(pigment,white,edge);
  vec2 socket=vMapUv-center;
  eye*=1.-.42*smoothstep(.005,.105,socket.y)-.17*smoothstep(.105,.215,abs(socket.x));
  eye=mix(eye,vec3(.45,.51,.45),exposure.x*.82);
  vec2 glint=(pupil-vec2(-.037,.04))/vec2(.012,.016);
  eye+=vec3(.51,.55,.62)*exp(-dot(glint,glint))*(1.-exposure.x*.75);
  diffuseColor.rgb*=eye;
`

// Stains follow the rest surface through a stride and can be updated
// without rebuilding the mesh. Three octaves only run on dirty clothes.
const cloth=`
  if(dot(exposure,vec4(1.))>0.){
    vec3 patchPos=vTailorBind*vec3(13.,10.,16.);
    float stain=clothNoise(patchPos)*.61+clothNoise(patchPos*3.2)*.28+clothNoise(patchPos*12.)*.11;
    float wear=exposure.w;
    float dust=smoothstep(.53,.82,stain+.37*exposure.y-.08*vTailorBind.y)*exposure.y;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.094,.064,.042),dust);
    float blood=smoothstep(.57,.78,stain+.33*exposure.z)*exposure.z;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.14,.008,.004),blood*.94);
    float fray=smoothstep(.63,.78,clothNoise(vTailorBind*vec3(61.,243.,61.))+.09*wear);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.43,.36,.27),fray*wear*.58);
    diffuseColor.rgb*=1.-exposure.x*.37;
  }
`
const textureNoise=`
  varying vec3 vTailorBind;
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
  vec2 radial=swept?vec2(flow.x,.88*flow.y+.475*flow.z):
    vec2(.95*flow.x-.312*flow.y,flow.z+.23*flow.y);
  float h=swept?.475*flow.y-.88*flow.z:.95*flow.y+.312*flow.x-.2*flow.z;
  float ring=length(radial);
  float angle=atan(radial.y,radial.x+.00001);
  float arc=atan(ring,h+.00001);
  angle+=arc*(swept?.067:.46)+.034*sin(4.*arc+3.*angle);
  if(vFibre.x< -1.5)angle+=.038*sin(34.*arc+.55*sin(28.*angle));
  float clump=angle*53.+.7*sin(17.*angle-1.3*arc)+.54*sin(2.9*arc);
  float fine=angle*386.+1.6*sin(clump)+sin(angle*94.+1.6*arc);
  float soft=1.-smoothstep(.8,4.,fwidth(clump));
  float thin=1.-smoothstep(1.2,5.,fwidth(fine));
  float lock=smoothstep(.024,.25,ring)*(
    soft*(.38*sin(clump)+.18*sin(angle*126.+arc*2.7))+
    thin*(.42*sin(fine)+.29*sin(angle*239.+2.2*sin(clump))));
`

export function outfitMaterial(name,map){
  const hair=name==='hair',eye=name==='eyes'
  const material=new MeshStandardMaterial({name:'HM08 '+name,map,side:DoubleSide,vertexColors:true,
    roughness:eye?.21:hair?.73:.85,alphaTest:hair?.028:0,transparent:hair})
  material.forceSinglePass=true
  if(name==='mouth')material.color.setScalar(.063)
  const focus=new Vector4(),exposure=new Vector4()
  material.userData={focus,exposure}
  material.customProgramCacheKey=()=>'outfit-v1-'+name
  material.onBeforeCompile=shader=>{
    shader.uniforms.focus={value:focus}
    shader.uniforms.exposure={value:exposure}
    let fs='uniform vec4 focus, exposure;\n'+shader.fragmentShader
    if(eye){
      fs=fs.replace('#include <map_fragment>',eyes).replace('#include <color_fragment>','')
    }else if(name==='cloth'){
      shader.vertexShader='varying vec3 vTailorBind;\n'+
        shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vTailorBind=position;')
      fs=textureNoise+fs.replace('#include <color_fragment>','#include <color_fragment>\n'+cloth)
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
          float fibreTone=texture2D(map,vMapUv).g;
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.70,.68,.63)*fibreTone,silver);
          diffuseColor.rgb*=(1.+(.14+exposure.z*.21)*filament)*(1.-exposure.x*.29);
          diffuseColor.a*=1.-exposure.w*(.28+.17*filament);
        }
        if(vFibre.x<.5){
          diffuseColor.rgb*=1.06+.44*lock;
          diffuseColor.a*=smoothstep(.035,.83,vFibre.y+.31*lock);
        }else if(vFibre.x<1.5){
          diffuseColor.a*=.79;
        }else if(vFibre.x<2.5){
          diffuseColor.a*=.61;
        }
      `)
      fs=fs.replace('#include <lights_physical_fragment>',`
        #include <lights_physical_fragment>
        float sheen=vFibre.x<.5?.42+.31*lock:.39;
        material.specularColor*=sheen;
        material.specularF90*=sheen;
      `)
    }
    shader.fragmentShader=fs
  }
  return material
}

export function finishMaterial(batch,style,state){
  const m=batch.mesh.material,{focus,exposure}=m.userData
  const wet=state.wetness||0,decay=Math.max(0,((state.infection??-1)+1)/6)
  switch(batch.name){
    case 'cloth':
      exposure.set(wet,Math.min(1,(state.dirt||0)+decay*.45),state.blood||0,Math.min(1,(state.wear||0)+decay*.7))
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

export function colorPiece(attribute,start,item,style){
  const {slot,id,zone}=item
  let dye=style[slot+'Color']
  if(id==='undershirt'||id==='briefs')dye=style.underwearColor
  if(slot==='brows'||slot==='lashes')dye=style.browColor
  if(slot==='eyes')dye=style.irisLeft
  const primary=new Color(dye??0xffffff)
  const patch=new Color(slot==='eyes'?style.irisRight??dye??0xffffff:style.topColor??0xffffff)
  const twoTone=slot==='eyes'||slot==='outer'
  for(let i=0;i<item.vertices;i++){
    const c=twoTone&&zone[i]?patch:primary
    attribute.setXYZ(start+i,c.r,c.g,c.b)
  }
}
