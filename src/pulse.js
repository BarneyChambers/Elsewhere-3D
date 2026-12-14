import * as THREE from 'three'
import {clamp} from './geo.js'

// The gauntlet is a piece of the fictional relay. Spin two light hoops about
// the glass core, with brief connected flashes where the light jumps.
const V=THREE.Vector3
const Z=new V(0,0,1)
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
  constructor(scene){
    this.glove=new THREE.Group()
    scene.add(this.glove)
    this.steel=surface(0x5d6973)
    this.inner=surface(0xffd496)
    this.light=surface(0x8decff,.74)
    const ring=new THREE.TorusGeometry(.076,.008,7,34)
    const base=shape(this.glove,new THREE.CylinderGeometry(.063,.046,.144,12),this.steel)
    base.rotation.x=Math.PI/2
    this.core=shape(this.glove,new THREE.IcosahedronGeometry(.056,1),this.inner)
    this.core.position.z=.109
    this.hoop=shape(this.glove,ring,this.light);this.hoop.position.z=.107
    this.rim=shape(this.glove,ring,this.inner);this.rim.scale.setScalar(.83);this.rim.position.z=.046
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
    if(g.driving||g.swimming||!g.equip.pulse){this.hide();return}
    glove.visible=player.root.visible
    player.hand.getWorldPosition(glove.position)
    player.elbow.getWorldPosition(glove.up)
    const axis=new V().subVectors(glove.position,glove.up).normalize()
    glove.quaternion.setFromUnitVectors(Z,axis)
    glove.position.addScaledVector(axis,.062)
    this.hoop.rotation.set(.58*Math.sin(g.time*2),.7*Math.cos(g.time*2),0)
    this.light.opacity=.53+.19*Math.sin(g.time*3)
    this.core.scale.setScalar(.86+.085*Math.sin(g.time*2)+.84*clamp(1-age*6))
    if(!g.pulseEffect||age>=.29){
      if(this.active)for(const b of this.beams)b.line.visible=b.trail.visible=b.halo.visible=false
      this.active=false
      return
    }
    this.active=true
    if(this.effect!==g.pulseEffect){
      this.effect=g.pulseEffect
      this.start=glove.position.clone().addScaledVector(axis,.109)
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

