import * as THREE from 'three'
import {discardPlaced} from './camp/cargo.js'

// The preview belongs to the main colour pass alone. It never casts a
// shadow, changes collision, enters a snapshot or appears in a photograph.
export class CampPreview{
  constructor(scene,model){
    this.model=model
    const box=new THREE.BoxGeometry()
    this.fill=new THREE.MeshBasicMaterial({transparent:true,opacity:.18,depthWrite:false,side:THREE.DoubleSide})
    this.outline=new THREE.LineBasicMaterial({transparent:true,opacity:.96,depthWrite:false})
    this.root=new THREE.Mesh(box,this.fill)
    this.edges=new THREE.LineSegments(new THREE.EdgesGeometry(box),this.outline)
    this.edges.renderOrder=5
    this.root.renderOrder=4
    this.root.add(this.edges)
    // A chevron above the front edge makes orientation legible on square
    // items too. Its local coordinates use the same axes as placed meshes.
    const mark=new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-.19,.52,-.24),new THREE.Vector3(0,.52,-.44),new THREE.Vector3(.19,.52,-.24)
    ])
    this.front=new THREE.Line(mark,this.outline)
    this.front.renderOrder=5
    this.root.add(this.front)
    this.root.visible=false
    scene.add(this.root)
  }
  // Keep one real prop inside the coloured bounds. Undo the non-uniform
  // parent scale so the mesh keeps its authored dimensions as it turns.
  // Geometry belongs to the preview, material to the world or gear cache.
  fit(plan,look,mark){
    if(!this.model||this.kind===plan.type&&this.look===look&&this.mark===mark)return
    if(this.sample)discardPlaced(this.sample)
    const sample=this.sample=this.model(plan,look,mark)
    this.kind=plan.type
    this.look=look;this.mark=mark
    if(sample.cargo)sample.cargo.layers.set(0)
    else sample.clear()
    sample.layers.set(0)
    sample.scale.set(1/plan.w,1/plan.h,1/plan.d)
    sample.position.y=-.5
    this.root.add(sample)
  }
  show(view,plan,look,mark){
    this.fit(plan,look,mark)
    const {p,u,w,d,h,y,reason}=plan
    view.pos(p,y+h*.5+.012,this.root.position)
    this.root.rotation.y=-Math.atan2(u[1],u[0])
    this.root.scale.set(w,h,d)
    this.fill.opacity=reason||!this.sample ? .18 : .07
    this.fill.color.setHex(reason?0xeb543e:0x14efa6)
    this.outline.color.setHex(reason?0xff9b61:0x9affd4)
    this.root.visible=true
  }
  hide(){this.root.visible=false}
  dispose(){
    this.root.removeFromParent()
    for(const obj of [this.root,this.edges,this.front])obj.geometry.dispose()
    if(this.sample)discardPlaced(this.sample)
    this.fill.dispose();this.outline.dispose()
  }
}
