import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Helmet} from '../../src/cycles/helmet.js'
import {fingerArcs} from '../../src/grip.js'
import {fingers} from '../../src/shaders.js'
import {Driver} from '../../src/driver.js'
import {fitRider} from '../../src/cycles/rider.js'
import {compressed} from '../../src/files.js'

const world={p:[0,0],y:0,yaw:Math.PI/2,camYaw:Math.PI/2,pitch:.152}
const rotation=new T.Quaternion()
const space={ground:()=>0}

async function mannequin(name){
  const bytes=await compressed(globalThis.MOTOR_RIDERS[name]).arrayBuffer()
  const {scene:root,animations}=await new GLTFLoader().parseAsync(bytes,'')
  const mesh=root.getObjectByProperty('isSkinnedMesh',true)
  // These rigs bend the digits in the vertex shader. Match the curved
  // grip of the game hands on the studio's standard lit material.
  const axis=fingerArcs(mesh,name),bend=new T.Vector2(.91,.91)
  mesh.material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{palmAxis:{value:axis},gripStrength:{value:0},fingerBend:{value:bend}})
    shader.vertexShader=fingers+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nbendFingers(transformed,objectNormal);')
  }
  const pose=new T.AnimationMixer(root)
  const capture=clip=>{
    pose.clipAction(animations.find(a=>a.name===clip)).play()
    pose.setTime(.2)
    const positions=mesh.skeleton.bones.map(b=>[b,b.quaternion.clone(),b.position.clone()])
    pose.stopAllAction()
    return positions
  }
  const bone=key=>root.getObjectByName(key)
  const actor={name,root,mesh,hips:bone('Hips'),lowerBack:bone('Spine02'),chest:bone('Spine'),head:bone('Head'),
    feet:{legs:['Left','Right'].map(prefix=>({upper:bone(prefix+'UpLeg'),lower:bone(prefix+'Leg'),boot:bone(prefix+'Foot')}))}}
  const helmet=new Helmet(actor)
  actor.driver=new Driver(actor)
  const idle=capture('Idle_Loop'),drive=capture('Driving_Loop'),sit=capture('Sitting_Idle_Loop')
  mesh.frustumCulled=false
  root.visible=false
  return {
    root,
    fit(p,v,roll,passenger=false,board=null){
      helmet.fit(v)
      const u=board?T.MathUtils.smoothstep(board.progress,.067,.736):1
      bend.setScalar(board?.31+.6*board.hold:.91)
      const stance=passenger?sit:drive
      for(let i=0;i<stance.length;i++){
        const [b,q,pos]=stance[i]
        b.quaternion.copy(q)
        b.position.copy(pos)
        if(u<1){
          b.quaternion.slerp(idle[i][1],1-u)
          b.position.lerp(idle[i][2],1-u)
        }
      }
      root.position.set(0,0,0)
      const bike={...v,...world,u:[1,0],v:roll?p.pedal?3:7:0,pedalling:p.pedal&&roll}
      rotation.setFromEuler(new T.Euler(v.bank||0,0,v.pitch||0,'YZX'))
      fitRider(actor.driver,actor,{...world,space,board,passenger},bike,p,rotation,.12)
      root.updateMatrixWorld(true)
    },
    dispose(){
      helmet.dispose()
      mesh.geometry.dispose()
      mesh.material.map?.dispose()
      mesh.material.dispose()
      mesh.skeleton.dispose()
    }
  }
}

export class Riders{
  constructor(scene){
    this.scene=scene
    this.actors=new Map()
    this.sky=new T.HemisphereLight(0xfffbf2,0xaabedd,1.74)
    this.key=new T.DirectionalLight(0xfff6de,2.24)
    this.key.position.set(4,5,2)
    scene.add(this.sky,this.key)
  }
  async load(name){
    if(name==='crew')return Promise.all([this.load('hiker'),this.load('female-mechanic')])
    if(!name||this.actors.has(name))return
    const actor=await mannequin(name)
    if(this.actors.has(name)){actor.dispose();return}
    this.actors.set(name,actor)
    this.scene.add(actor.root)
  }
  update(p,v,{rider,shade,roll,motion}){
    const selected=p.cycle&&this.actors.get(rider==='crew'?'hiker':rider)
    const companion=p.sidecar&&rider==='crew'&&this.actors.get('female-mechanic')
    for(const actor of this.actors.values())actor.root.visible=actor===selected||actor===companion
    if(!selected)return
    this.key.intensity=shade?.838:2.24
    this.sky.intensity=shade?.927:1.74
    selected.fit(p,v,!!roll,false,motion?.board)
    if(companion)companion.fit(p,v,!!roll,true)
  }
  dispose(){
    for(const actor of this.actors.values())actor.dispose()
  }
}
