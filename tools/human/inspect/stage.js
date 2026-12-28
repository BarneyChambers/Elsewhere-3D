import {
  Color,DirectionalLight,DoubleSide,HemisphereLight,MeshBasicMaterial,MeshNormalMaterial,OrthographicCamera,
  Scene,SkeletonHelper,Vector3,WebGLRenderer
} from 'three'
import {HumanAvatar,selectHumanLOD} from '../../../src/human/avatar.js'
import {inspectCoverage} from '../../../src/human/outfit-coverage.js'
import {previewKit} from './catalogue.js'
import {motionPlayer} from './motion.js'

// Ambient sky, key, rim and key direction in model space. Lights stay in
// place while orbiting so surface relief can be examined at grazing angles.
const lighting={
  Studio:[0xfff3e3,1.65,0xffedde,2.33,0xc1eaff,2.4,[-2,3,4]],
  Overcast:[0xf4f8ff,2.32,0xe3eeff,1.38,0xffffff,1.4,[.5,5,3]],
  Sunset:[0xffe6c7,1.18,0xffba7c,3.3,0x899dff,2.7,[4,1,3]],
  Moonlight:[0xb3cef9,.76,0xaccbff,1.8,0xb9fbff,3.1,[-4,4,1]],
  'Side light':[0xffefdc,.74,0xfff3e4,3.32,0x9fc9e0,1.2,[-6,1,1]],
  Backlight:[0xfff3e3,1.2,0xffefe5,.7,0xffdb92,5,[0,1,5]]
}
const radians=Math.PI/180
const aim=new Vector3(),head=new Vector3()
const garmentWindow={Shirt:[.707,.7],Legs:[.30,.7],Boots:[.1,.404]}
export function frameCamera(camera,avatar,view,aspect){
  const {pose}=avatar,{height:h}=pose
  const yaw=radians*view.angle,sin=Math.sin(yaw),cos=Math.cos(yaw)
  const full=view.framing==='Body'
  let size
  if(garmentWindow[view.framing]){
    const [centre,span]=garmentWindow[view.framing]
    aim.set(0,centre*h,0)
    size=span*h
  }else if(full){
    // Fit the projected pose, including wide gestures and lying poses.
    // Fixed-scale comparisons keep feet on the same baseline.
    let left=Infinity,right=-Infinity,low=Infinity,high=-Infinity
    for(const {point:{x,y,z}} of pose.nodes){
      const across=cos*x-sin*z
      left=Math.min(left,across);right=Math.max(right,across)
      low=Math.min(low,y);high=Math.max(high,y)
    }
    const mid=(left+right)*.5
    size=Math.max(view.scaleMetres||h*.76,(right-left+h*.20)/aspect,high-low+h*.27)
    aim.set(mid*cos,view.scaleMetres?size*.45:(low+high)*.5+pose.root.position.y+h*.02,-mid*sin)
  }else{
    // Track the animated cranium instead of a fixed height or bind landmark.
    avatar.focus(aim)
    pose.at.head.bone.getWorldPosition(head)
    aim.lerp(head,.56)
    const p=avatar.morph.positions
    const span=Math.min(.45,Math.max(.12,p[3*881+1]-p[3*791+1]))
    if(view.framing==='Eye'){
      avatar.focus(aim)
      aim.x+=span*.135
      aim.y+=span*.028
      size=span*.30
    }else if(view.framing==='Bust'){
      size=span*2.96
      aim.y-=span*.67
    }else{
      size=span*1.64
      aim.y-=span*.055
    }
    size=Math.max(size,.85*size/aspect)
  }
  size/=view.zoom
  camera.top=size*.5;camera.bottom=-camera.top
  camera.right=camera.top*aspect;camera.left=-camera.right
  camera.position.set(sin*5,view.framing==='Boots'?1.32:full?.32:0,cos*5).add(aim)
  camera.lookAt(aim)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  return size
}

function weightMaterial(bone){
  const material=new MeshBasicMaterial({side:DoubleSide})
  material.onBeforeCompile=shader=>{
    shader.uniforms.hmBone=bone
    shader.vertexShader='uniform float hmBone; varying float hmWeight;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        hmWeight=dot(skinWeight,vec4(1.)-step(vec4(.5),abs(skinIndex-vec4(hmBone))));`)
    shader.fragmentShader='varying float hmWeight;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
        diffuseColor.rgb=mix(vec3(.008,.018,.04),vec3(.06,.53,.57),smoothstep(.0,.45,hmWeight));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.48,.06),smoothstep(.45,.85,hmWeight));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.97,.84),smoothstep(.85,1.,hmWeight));`)
  }
  return material
}
const batchColours={body:0xf1bd95,cloth:0x2885ab,hair:0xdeb145,eyes:0x84d3b8,mouth:0x9f5585,'worn gear':0xaa7fea}
const surfaces=avatar=>[avatar.body,...avatar.outfit.group.children,...(avatar.gear?.group.children??[])]
const batchName=mesh=>mesh.name.replace('HM08 ','')
export function meshStats(avatar){
  const buffers=new Set()
  const batches=[]
  for(const mesh of surfaces(avatar)){
    const {index,attributes,drawRange}=mesh.geometry
    for(const attribute of [index,...Object.values(attributes)])buffers.add(attribute.array)
    batches.push({name:batchName(mesh),vertices:attributes.position.count,
      triangles:Math.min(drawRange.count,index.count)/3})
  }
  const bytes=[...buffers].reduce((n,array)=>n+array.byteLength,0)
  const masked=(avatar.surface.index.length-avatar.body.geometry.drawRange.count)/3
  return {batches,bytes,masked}
}

export function createStage(canvas,lib,motion){
  const renderer=new WebGLRenderer({canvas,antialias:true,alpha:true})
  const scene=new Scene(),camera=new OrthographicCamera(-1,1,1,-1,.01,24)
  const sky=new HemisphereLight(0xffffff,0xc2b6af),key=new DirectionalLight(),rim=new DirectionalLight()
  rim.position.set(2,3,-4)
  scene.add(sky,key,rim)
  const source=motionPlayer(motion),bone={value:0}
  const colours=new Map(Object.entries(batchColours).map(([k,color])=>[k,new MeshBasicMaterial({color,side:DoubleSide})]))
  const weights=weightMaterial(bone),normal=new MeshNormalMaterial({side:DoubleSide})
  let avatar,helper,stats,angle,kit,fitMs=0
  function release(){
    if(helper){
      helper.removeFromParent()
      helper.dispose()
    }
    avatar?.dispose()
  }
  function changeLOD(lod){
    release()
    avatar=new HumanAvatar(lib,source.skeleton,lod)
    helper=new SkeletonHelper(avatar.root)
    // The Root-to-pelvis link is a motion anchor on the floor, not a limb.
    const segments=helper.bones.filter(b=>b.parent?.isBone)
    helper.geometry.setIndex(segments.flatMap((b,i)=>b===avatar.pose.at.pelvis.bone?[]:[2*i,2*i+1]))
    helper.setColors(new Color(0xffbc63),new Color(0x9ffff0))
    helper.frustumCulled=false
    helper.renderOrder=100
    scene.add(avatar.root,helper)
  }
  function draw(person,view,width,height,time=0){
    const start=performance.now()
    if(canvas.width!==width||canvas.height!==height)renderer.setSize(width,height,false)
    const level=selectHumanLOD({pixels:height*view.zoom,hero:true})
    const lod=view.lod==='Auto'?Math.min(level,3):view.lod
    if(avatar?.lod!==lod)changeLOD(lod)
    const changed=avatar.person!==person||view.kit!==kit
    if(changed){
      const t=performance.now()
      avatar.fit(person,{wardrobe:previewKit(person,view.kit)})
      kit=view.kit
      fitMs=performance.now()-t
      stats=meshStats(avatar)
    }
    const t=performance.now()
    const active=source.sample(view.clip,view.phase)
    const ground=!/^(Jump|Swim|Sitting|Driving|Death)/.test(view.clip)
    avatar.update(time,{...view,neutral:!active,ground,dead:view.clip.startsWith('Death')&&view.phase>.8})
    avatar.root.updateMatrixWorld(true)
    const poseMs=performance.now()-t
    const [ambient,a,color,b,edge,c,direction]=lighting[view.light]
    sky.color.setHex(ambient);sky.intensity=a
    key.color.setHex(color);key.intensity=b;key.position.fromArray(direction)
    rim.color.setHex(edge);rim.intensity=c
    angle=view.angle*radians
    const span=frameCamera(camera,avatar,view,width/height)
    helper.visible=view.skeleton
    bone.value=lib.rig.joints.findIndex(j=>j.name===view.joint)
    const restore=[]
    if(view.shade!=='Surface'){
      for(const mesh of surfaces(avatar)){
        restore.push([mesh,mesh.material])
        mesh.material=view.shade==='Weights'?weights:view.shade==='Normals'?normal:colours.get(batchName(mesh))
      }
    }
    const rendering=performance.now()
    try{
      renderer.render(scene,camera)
    }finally{
      for(const [mesh,material] of restore)mesh.material=material
    }
    const end=performance.now()
    const {render:{calls,triangles},memory:{geometries,textures}}=renderer.info
    return {timeMs:end-start,drawMs:end-rendering,poseMs,fitMs,changed,calls,triangles,geometries,textures,
      ...stats,lod,height:avatar.pose.height,clearance:avatar.clearance,foot:avatar.pose.floor(),span}
  }
  return {
    draw,clips:source.clips,
    coverage(){
      avatar.pose.skeleton.update()
      const surface={...lib.core,index:avatar.surface.index}
      const fit={...avatar.outfit,gear:avatar.gear}
      return inspectCoverage(surface,lib.rig,avatar.pose,fit,{angle,width:384,height:512,trace:true})
    },
    dispose(){
      release()
      source.dispose()
      for(const mat of [weights,normal,...colours.values()])mat.dispose()
      lib.dispose()
      renderer.dispose()
    }
  }
}
