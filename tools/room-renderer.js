import * as THREE from 'three'
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js'
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js'
import {GTAOPass} from 'three/addons/postprocessing/GTAOPass.js'
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js'
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js'
import {T,STRIDE} from '../src/mesh.js'
import {add,dist2} from '../src/geo.js'
import {inspection} from './occupied-study.js'
import {viewAngle} from './inspection-projection.js'
import {clockFace} from '../src/city-finish.js'
import {needlework} from '../src/upholstery.js'
import {stairFinishes} from '../src/stair-finishes.js'

// Inspection lighting is independent of the survival simulation clock. Read
// the finished GPU batch, with its original indexed positions and surfaces.
function geometry(batch,y,materials,outline){
  const {data,indices}=batch,n=data.length/STRIDE
  const c=new Float32Array(n*3),color=new THREE.Color()
  let glass=false
  for(let i=0;i<n;i++){
    const k=i*STRIDE
    if(data[k+8]===T.stairGlass)glass=true
    color.setHex(data[k+9]).toArray(c,i*3)
  }
  const g=new THREE.BufferGeometry()
  const buf=new THREE.InterleavedBuffer(data,STRIDE)
  for(const [name,stride,offset] of [['position',3,0],['normal',3,3],['uv',2,6],['surface',1,8]])
    g.setAttribute(name,new THREE.InterleavedBufferAttribute(buf,stride,offset))
  g.setAttribute('color',new THREE.BufferAttribute(c,3))
  const mask=new Uint8Array(n)
  if(outline)for(const i of outline)mask[i]=1
  g.setAttribute('picked',new THREE.BufferAttribute(mask,1))
  // Study batches retain the original triangle order for picking. Split a
  // private copy of the index only when we need the transparent draw.
  if(glass){
    const split=new indices.constructor(indices.length)
    let head=0,tail=indices.length
    for(let k=0;k<indices.length;k+=3){
      const pane=data[indices[k]*STRIDE+8]===T.stairGlass
      const at=pane?(tail-=3):head
      if(!pane)head+=3
      for(let i=0;i<3;i++)split[at+i]=indices[k+i]
    }
    g.setIndex(new THREE.BufferAttribute(split,1))
    g.addGroup(0,head,0)
    g.addGroup(head,indices.length-head,1)
  }else g.setIndex(new THREE.BufferAttribute(indices,1))
  const geometry=new THREE.Mesh(g,glass?materials:materials[0])
  geometry.position.y=-y
  geometry.castShadow=geometry.receiveShadow=true
  return geometry
}

const pattern=`
varying float surfaceId;
varying vec3 rp;
varying vec2 chart;
float noise1(vec2 p){
  vec3 a=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  a+=dot(a,a.yzx+33.33);
  return fract((a.x+a.y)*a.z);
}
float grain(vec2 p){
  vec2 a=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(noise1(a),noise1(a+vec2(1,0)),f.x),
     mix(noise1(a+vec2(0,1)),noise1(a+1.),f.x),f.y);
}
// The offline viewer does not load the game's texture array.
vec3 tex(int layer,vec2 uv){
  return vec3(grain(uv*(layer==13?9.:37.)));
}
float blocks(vec2 p,float w){
  vec2 t=abs(fract(p)-.5);
  vec2 aa=max(vec2(.0001),fwidth(p));
  vec2 line=smoothstep(.5-w-aa*.5,.5-w+aa*.5,t);
  return 1.-max(line.x,line.y);
}
`
function pigment(mark){
  const m=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.71})
  m.shadowSide=THREE.DoubleSide
  m.onBeforeCompile=shader=>{
    shader.uniforms.showFeature=mark
    shader.vertexShader='attribute float picked; varying float selected; attribute float surface; varying float surfaceId; varying vec3 rp; varying vec2 chart;\n'+
      shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nsurfaceId=surface;rp=position;chart=uv;selected=picked;')
    shader.fragmentShader='varying float selected;uniform float showFeature;\n'+pattern+shader.fragmentShader
      .replace('#include <opaque_fragment>',`
        // Tint only selected triangles after scene lighting. A second
        // coincident overlay would corrupt the ambient occlusion buffer.
        outgoingLight+=selected*showFeature*vec3(.84,.285,.009);
        #include <opaque_fragment>
      `)
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        int id=int(surfaceId+.5);
        vec3 wn=abs(normalize(cross(dFdx(rp),dFdy(rp))));
        vec2 q=wn.y>.77?rp.xz:vec2(wn.x>.718?rp.z:rp.x,rp.y);
        float grit=noise1(floor(q*431.));
        vec3 dye=diffuseColor.rgb;
        float sheen=.68;
        if(id==${T.partitionGlass}&&mod(floor(gl_FragCoord.x)+3.*floor(gl_FragCoord.y),9.)>0.)discard;
        if((id>=${T.stairCarpet}&&id<=${T.paintedRiser})||id==${T.dressedStone}){
          int m=id;
          vec2 worldXZ=rp.xz;
          vec3 vp=rp;
          vec2 st=chart;
          vec3 albedo=dye;
          float spec=0.,shine=0.;
          ${stairFinishes}
          dye=albedo;
          sheen=.844-spec-shine;
        }else if(id==${T.clock}){
          vec2 st=chart;
          float dialTime=608.;
          ${clockFace}
          dye=mix(vec3(.997,.846,.601),vec3(.036,.045,.05),ink);
          sheen=.32;
        }else if(id==${T.needlework}){
          vec3 albedo=dye;
          vec2 st=chart;
          ${needlework}
          dye=albedo;
          sheen=.85;
        }else if(id==6||id==96||id==92||id==42||id==113){
          if(id==96||id==92||id==42){
            vec2 planks=q*vec2(.61,6.75);
            planks.x+=noise1(vec2(94.,floor(planks.y)));
            dye*=mix(.54,1.,blocks(planks,.009))*(.84+.33*noise1(floor(planks)));
            q.y+=floor(planks.y)*5.1;
          }
          float bend=grain(q*vec2(1.7,4.2));
          vec2 v=vec2(q.x,q.y+.031*bend+.004*sin(9.*q.x));
          float a=grain(v*vec2(2.,57.))*.62+grain(v*vec2(6.,241.))*.38;
          dye*=.63+.61*a+.144*bend;
          sheen=.48;
        }else if(id==9||id==20||id==34||id==21||id==94||id==101){
          dye*=.82+.32*grit;
          if(id==21){
            vec2 sq=mod(floor(q*17.),2.);
            dye=mix(dye,vec3(.79,.74,.64),abs(sq.x-sq.y)*.62);
          }
          if(id==101){
            vec2 v=fract(chart*vec2(5.,3.))-.5;
            float s=abs(v.x)+abs(v.y);
            dye=mix(dye,vec3(.73,.48,.26),step(.39,s)*step(s,.477));
            dye=mix(dye,vec3(.19,.12,.085),step(s,.18));
          }
          sheen=.86;
        }else if(id==0||id==97||id==93||id==83||id==55){
          vec2 tile=q*(id==0?vec2(4.37,12.3):id==97?vec2(2.54,6.33):vec2(3.14));
          if(id==0||id==97)tile.x+=mod(floor(tile.y),2.)*.5;
          dye*=.84+noise1(floor(tile))*.27;
          dye=mix(id==0?vec3(.234,.192,.151):dye*1.83, dye,blocks(tile,id==0?.038:.009));
          if(id==83)dye=mix(dye,vec3(.86,.78,.57),step(.88,cos(tile.x*12.57)*cos(tile.y*12.57)));
          sheen=id==0?.8:.39;
        }else if(id==28||id==88||id==74||id==98){
          sheen=id==88?.25:.345;
          dye*=.915+.13*grit;
        }else if(id==26||id==102) sheen=.214;
        else if(id==13||id==12||id==100||id==3||id==2)dye*=.875+.143*grain(q*4.)+.107*grit;
        diffuseColor.rgb=dye;
      `)
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=sheen;')
      .replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nif(dot(normal,vViewPosition)<0.)normal=-normal;')
      .replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        if(id==27||id==86)totalEmissiveRadiance+=diffuseColor.rgb*4.71;
        if(id==85||id==${T.display})totalEmissiveRadiance+=diffuseColor.rgb*1.71;
      `)
  }
  return m
}

export function viewer(canvas){
  const gl=new THREE.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true,powerPreference:'high-performance'})
  gl.shadowMap.enabled=true
  gl.shadowMap.type=THREE.PCFSoftShadowMap
  gl.shadowMap.autoUpdate=false
  gl.toneMapping=THREE.ACESFilmicToneMapping
  gl.toneMappingExposure=1.21
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(58,1,.035,95)
  camera.rotation.order='YXZ'
  scene.background=new THREE.Color(0xe5f1f5)
  const target=new THREE.WebGLRenderTarget(4,4,{type:THREE.HalfFloatType,samples:4})
  const composer=new EffectComposer(gl,target)
  const base=new RenderPass(scene,camera)
  const ao=new GTAOPass(scene,camera,4,4,undefined,{radius:.33,distanceExponent:1.74,
    thickness:1.15,distanceFallOff:.92,scale:1.1,samples:16})
  // Game batches include walls whose winding faces inward. The depth and
  // normals used for contact shadows must see exactly the same faces as
  // pigment(), otherwise solid posts appear to be hollow at close range.
  ao.normalMaterial.side=THREE.DoubleSide
  ao.normalMaterial.flatShading=true
  ao.blendIntensity=.94
  const glow=new UnrealBloomPass(new THREE.Vector2(4,4),.121,.32,1.012)
  for(const pass of [base,ao,glow,new OutputPass()])composer.addPass(pass)
  const mark={value:1}
  const railGlass=new THREE.MeshStandardMaterial({
    vertexColors:true,roughness:.14,opacity:.17,
    transparent:true,depthWrite:false,side:THREE.DoubleSide
  })
  railGlass.forceSinglePass=true
  const materials=[pigment(mark),railGlass]
  const t=new THREE.Group()
  let companion
  const hemi=new THREE.HemisphereLight(0xfff5e7,0xe0c3a8,1.24)
  const lamps=Array.from({length:12},()=>new THREE.PointLight(0xffcf9b,0,6,1.69))
  const sun=new THREE.DirectionalLight(0xffe3bb,2.76)
  sun.position.set(7,4.4,5)
  sun.castShadow=true
  Object.assign(sun.shadow.camera,{left:-14,right:14,top:14,bottom:-14,near:.05,far:44})
  sun.shadow.mapSize.set(2048,2048)
  sun.shadow.normalBias=.007
  sun.shadow.bias=-.00023
  const key=lamps[0]
  key.castShadow=true
  key.shadow.mapSize.set(512,512)
  key.shadow.bias=-.00065
  key.shadow.normalBias=.014
  key.shadow.camera.near=.06
  scene.add(t,hemi,sun,...lamps)
  let study,focus,plan=false,evening=false,width=1,height=1,drag=null,dirty=false
  function draw(){
    if(dirty)return
    dirty=true
    requestAnimationFrame(()=>{
      dirty=false
      composer.render()
    })
  }
  function changeLights(){
    const r=study.room,cen=r.center,b=r.box
    const lights=[]
    const p=focus?.p||cen
    if(!plan){
      for(const l of r.luminaires||[]){
        const task=l.kind==='under'||l.kind==='task'
        const h=l.h-(l.kind==='pendant'?.119:.078)
        lights.push({p:l.p,h,color:l.ink||(l.cold?0xe9f4ff:task?0xffc38e:0xffc68d),
          power:l.kind==='accent'?1.062:task?1.54:l.kind==='ceiling'?2.87:2.54})
      }
      const windows=[]
      for(const w of r.walls)for(const c of w.holes){
        const pt=add(add(w.a,w.u,c.x),w.inward,.235)
        windows.push({p:pt,h:c.b+c.h*.62,color:0xd6eaff,power:evening?.37:4.83})
      }
      windows.sort((a,b)=>dist2(a.p,p)-dist2(b.p,p))
      lights.push(...windows.slice(0,6))
      if(!lights.length)lights.push({p:cen,h:2.44,power:4.3,color:0xffcea5})
      lights.sort((a,b)=>dist2(a.p,p)/a.power-dist2(b.p,p)/b.power)
    }
    const eye=[camera.position.x+cen[0],camera.position.z+cen[1]]
    lights.splice(3,0,{p:eye,h:2.28,color:0xffe0b6,power:evening?.71:1.47})
    for(const [i,bulb] of lamps.entries()){
      const l=lights[i]
      bulb.intensity=l&&!plan?l.power:0
      if(l){
        bulb.position.set(l.p[0]-cen[0],l.h,l.p[1]-cen[1])
        bulb.color.setHex(l.color)
      }
    }
    hemi.intensity=plan?2.89:evening?.451:1.223
    sun.intensity=plan?.19:evening?.17:3.78
    const span=Math.max(b[2]-b[0],b[3]-b[1])
    sun.position.set(span*1.3,span*.78,span)
    scene.background.setHex(plan?0x313432:evening?0x374963:0xe3f1ff)
    gl.shadowMap.needsUpdate=true
  }
  function pose(){
    if(!study)return
    const r=study.room,[x,z]=r.center,b=r.box
    camera.aspect=width/height
    if(companion)companion.visible=!plan
    if(plan){
      camera.fov=18
      const extent=Math.max((b[2]-b[0])/camera.aspect,b[3]-b[1])*1.126
      const h=extent*.5/Math.tan(camera.fov*Math.PI/360)+1.47
      camera.position.set((b[2]+b[0])/2-x,h,(b[1]+b[3])/2-z)
      camera.rotation.set(-Math.PI/2,0,0)
      camera.near=h-1.83
      camera.far=h+10
      ao.enabled=false
    }else{
      camera.near=.037
      camera.far=92
      const ref=focus?.outline?focus:inspection(study,focus||r.fittings[0])
      const {eye,height:h,target,focus:y}=ref
      camera.fov=viewAngle(camera.aspect,ref)
      camera.position.set(eye[0]-x,h,eye[1]-z)
      camera.lookAt(target[0]-x,y,target[1]-z)
      ao.enabled=true
    }
    camera.updateProjectionMatrix()
    changeLights()
    draw()
  }
  function resize(){
    const scale=Math.min(window.devicePixelRatio,1.65,Math.sqrt(2500000/(canvas.clientWidth*canvas.clientHeight)))
    width=Math.max(2,Math.round(canvas.clientWidth*scale))
    height=Math.max(2,Math.round(canvas.clientHeight*scale))
    gl.setSize(width,height,false)
    composer.setSize(width,height)
    pose()
  }
  new ResizeObserver(resize).observe(canvas)
  resize()
  canvas.addEventListener('pointerdown',e=>{
    if(plan)return
    canvas.setPointerCapture(e.pointerId)
    drag=[e.clientX,e.clientY,camera.rotation.y,camera.rotation.x]
  })
  canvas.addEventListener('pointermove',e=>{
    if(!drag)return
    camera.rotation.y=drag[2]+(e.clientX-drag[0])*.0044
    camera.rotation.x=THREE.MathUtils.clamp(drag[3]+(e.clientY-drag[1])*.0044,-1.48,1.48)
    draw()
  })
  canvas.addEventListener('lostpointercapture',()=>{drag=null})
  canvas.addEventListener('wheel',e=>{
    if(plan)return
    e.preventDefault()
    camera.fov=THREE.MathUtils.clamp(camera.fov+e.deltaY*.025,28,91)
    camera.updateProjectionMatrix()
    draw()
  },{passive:false})
  return {
    display(data,f){
      if(study!==data){
        for(const mesh of t.children)mesh.geometry.dispose()
        t.clear()
        companion=null
        for(const b of data.batches){
          if(!b.indices.length)continue
          const obj=geometry(b,data.room.y,materials,b===data.batches[0]?data.selected?.outline:null)
          t.add(obj)
        }
        if(data.court){
          const shell=geometry(data.court,data.room.y,materials)
          t.add(shell)
        }
        if(data.adjacent){
          const {mesh,room}=data.adjacent
          companion=geometry(mesh,data.room.y,materials)
          companion.position.x=room.center[0]-data.room.center[0]
          companion.position.z=room.center[1]-data.room.center[1]
          t.add(companion)
        }
      }
      study=data;focus=f;plan=!f;pose()
    },
    mark(flag){mark.value=Number(flag);draw()},
    light(flag){evening=flag;changeLights();draw()},
    reset:pose
  }
}
