import * as THREE from 'three'
import {clamp,TAU} from './geo.js'
import {Batch,T} from './mesh.js'
import {geometry} from './actors.js'

// A wrist-bound fragment of the relay. Its crystal charges while focusing,
// lights the engraved bands and blooms briefly on each arc.
function cuff(){
  const b=new Batch()
  for(const [z0,z1,r0,r1,ink,mat] of [
    [-.067,.052,.06,.049,0x393734,T.cloth],[-.077,-.055,.063,.066,0x3b4242,T.metal],
    [-.054,-.048,.066,.065,0xc78745,T.metal],[.032,.058,.056,.051,0x494d49,T.metal],
    [.023,.029,.057,.057,0xb87a3f,T.metal]
  ])b.beam([0,0,z0],[0,0,z1],r0,ink,mat,20,r1,true)
  for(let i=0;i<10;i++){
    const theta=(i+.5)*TAU/10,x=Math.cos(theta),y=Math.sin(theta)
    b.beam([x*.061,y*.061,-.042],[x*.054,y*.054,.019],.0065,0x555753,T.metal,6,.005,true)
  }
  b.beam([.052,0,-.009],[.072,0,-.009],.041,0x262724,T.metal,12,.035,true)
  b.beam([.072,0,-.009],[.075,0,-.009],.033,0xc9904f,T.metal,12,.033,true)
  return geometry(b.bake())
}
const V=THREE.Vector3
// Each sleeve has a different radius. Build an ellipse in the actual bind
// frame once, then follow the forearm, including its authored twist.
export function cuffSocket(player){
  const s=player.mesh.skeleton
  const bind=bone=>s.boneInverses[s.bones.indexOf(bone)]
  const elbow=bind(player.elbow),hand=bind(player.hand)
  const wrist=new V().setFromMatrixPosition(hand.clone().invert())
  const start=new V().setFromMatrixPosition(elbow.clone().invert())
  const axis=wrist.clone().sub(start).normalize()
  const up=new V().crossVectors(axis,new V(1,0,0)).normalize()
  const across=new V().crossVectors(up,axis)
  const [width,height,length,x,y]={
    hiker:[1.05,1.101,.956,-.006,-.004],
    fisherman:[1.245,1.32,.965,-.004,.001],
    'female-mechanic':[.742,.744,.818,.001,.001]
  }[player.name]
  wrist.addScaledVector(axis,-.067*length).addScaledVector(across,x).addScaledVector(up,y)
  return new THREE.Matrix4().makeBasis(across,up,axis).setPosition(wrist).scale(new V(width,height,length)).premultiply(elbow)
}
const surface=(color,alpha=1)=>new THREE.MeshBasicMaterial({
  color,transparent:alpha<1,opacity:alpha,depthWrite:alpha===1,
  blending:alpha<1?THREE.AdditiveBlending:THREE.NormalBlending
})
function shape(root,geo,mat){
  const m=new THREE.Mesh(geo,mat)
  root.add(m)
  return m
}
export class PulseFX{
  constructor(view){
    const {scene}=view
    this.glove=new THREE.Group()
    scene.add(this.glove)
    this.glove.matrixAutoUpdate=false
    const band=shape(this.glove,cuff(),view.mat)
    band.layers.enable(1)
    this.inner=surface(0x62a9a5)
    this.light=surface(0x86f8fc,.58)
    this.core=shape(this.glove,new THREE.IcosahedronGeometry(.023,1),this.inner)
    this.core.position.set(.075,0,-.009)
    this.hoop=shape(this.glove,new THREE.TorusGeometry(.027,.0026,6,26),this.light)
    this.hoop.position.copy(this.core.position);this.hoop.rotation.y=Math.PI*.5
    this.rim=shape(this.glove,new THREE.TorusGeometry(.058,.0031,6,32),this.light)
    this.rim.position.z=.021
    const glow=new THREE.CylinderGeometry(.011,.006,1,6)
    const trail=new THREE.CylinderGeometry(.047,.029,1,6)
    const halo=new THREE.TorusGeometry(1,.041,4,27)
    this.line=surface(0xd7fdff,.86)
    this.wake=surface(0x61ecff,.31)
    this.wave=surface(0x89dfff,.55)
    this.beams=Array.from({length:4},()=>({
      line:shape(scene,glow,this.line),trail:shape(scene,trail,this.wake),
      halo:shape(scene,halo,this.wave)
    }))
    this.hide()
  }
  hide(){
    this.glove.visible=false
    for(const {line,trail,halo} of this.beams)line.visible=trail.visible=halo.visible=false
  }
  update(view,g){
    const player=view.player,glove=this.glove
    const age=g.time-(g.pulseEffect?.time??-20)
    if(g.driving||g.board||g.swimming||!g.equip.pulse){this.hide();return}
    glove.visible=player.root.visible
    if(this.actor!==player){this.actor=player;this.mount=cuffSocket(player)}
    player.elbow.updateWorldMatrix(true,false)
    glove.matrix.multiplyMatrices(player.elbow.matrixWorld,this.mount)
    glove.matrixWorldNeedsUpdate=true
    const charge=player.arcMix,flare=clamp(1-age*5)
    const k=charge*.6+flare*.82
    this.hoop.rotation.x=charge*Math.sin(g.time*2.37)*.38
    this.hoop.scale.setScalar(1+k*.82)
    this.light.opacity=.24+.05*Math.sin(g.time*3)+k*.63
    this.inner.color.setRGB(.11+k*.56,.42+k*.57,.45+k*.57)
    this.core.scale.set(.54+flare,1+k*.29,1+k*.29)
    if(!g.pulseEffect||age>=.29){
      if(this.active)for(const b of this.beams)b.line.visible=b.trail.visible=b.halo.visible=false
      this.active=false
      return
    }
    this.active=true
    if(this.effect!==g.pulseEffect){
      this.effect=g.pulseEffect
      this.start=this.core.getWorldPosition(new V())
      this.origin=view.origin
    }
    const start=this.start.clone()
    start.x+=this.origin[0]-view.origin[0];start.z+=this.origin[1]-view.origin[1]
    this.line.opacity=clamp(1-age/.15)
    this.wake.opacity=.39*clamp(1-age/.21)
    this.wave.opacity=.85*clamp(1-age/.29)
    const up=new V(0,1,0)
    for(const [i,{line,trail,halo}] of this.beams.entries()){
      const node=g.pulseEffect.nodes[i]
      line.visible=trail.visible=!!node&&age<.21
      halo.visible=!!node&&g.pulseEffect.hit
      if(!node)continue
      view.pos(node.p,node.y,halo.position)
      halo.quaternion.copy(view.cam.quaternion)
      halo.scale.setScalar(.048+age*1.41)
      line.position.lerpVectors(start,halo.position,.5)
      line.scale.y=start.distanceTo(halo.position)
      line.quaternion.setFromUnitVectors(up,new V().subVectors(halo.position,start).normalize())
      trail.position.copy(line.position);trail.scale.copy(line.scale);trail.quaternion.copy(line.quaternion)
      start.copy(halo.position)
    }
  }
}

