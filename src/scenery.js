import * as THREE from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {compressed} from './files.js'
import {dist2,HALF} from './geo.js'

const limit=256
// Distance-cull small props individually and submit a single instance buffer
// per model. Street and room materials share one texture atlas.
export class Scenery{
  async init(view){
    if(this.groups)return
    const bytes=await compressed(GAME_FILES.scenery).arrayBuffer()
    const {scene}=await new GLTFLoader().parseAsync(bytes,'')
    const source=scene.children[0].material
    const map=source.map
    map.colorSpace=THREE.NoColorSpace;map.anisotropy=4;map.needsUpdate=true
    const mat=view.material({gearTex:{value:map},gearKind:{value:4}})
    mat.defines.GEAR=1;mat.defines.STREET=1
    this.groups=new Map()
    this.instance=new THREE.Matrix4()
    this.rotation=new THREE.Euler()
    this.color=new THREE.Color()
    for(const prop of scene.children){
      const obj=new THREE.InstancedMesh(prop.geometry,mat,limit)
      obj.frustumCulled=false;obj.count=0
      obj.layers.enable(1);obj.layers.enable(2)
      obj.setColorAt(0,this.color)
      obj.instanceColor.setUsage(THREE.DynamicDrawUsage)
      obj.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      view.scene.add(obj)
      this.groups.set(prop.name,obj)
    }
    source.dispose()
  }
  sync(view,g){
    const max=[42,63,86][view.quality],threshold=(max+HALF*1.42)**2
    const m=this.instance,e=this.rotation
    for(const b of this.groups.values())b.count=0
    for(const d of g.space.sectors.values()){
      if(!d.scenery||dist2(g.p,d.origin)>threshold)continue
      for(const prop of d.scenery){
        const {p,key,y,theta,tilt,scale,tone}=prop
        if(dist2(p,g.p)>max*max*(key==='sack'||key==='cone'?.46:1))continue
        const mesh=this.groups.get(key)
        if(!mesh||mesh.count>=limit)continue
        m.makeRotationFromEuler(e.set(0,theta,tilt,'YXZ'))
        if(scale!==1)m.multiplyScalar(scale)
        m.setPosition(p[0]-view.origin[0],y,p[1]-view.origin[1])
        m.elements[15]=2
        mesh.setColorAt(mesh.count,this.color.setRGB((tone>>16)/255,((tone>>8)&255)/255,(tone&255)/255))
        mesh.setMatrixAt(mesh.count++,m)
      }
    }
    for(const [room,t] of view.interiors){
      if(!t.mesh.visible)continue
      for(const prop of room.fittings){
        if(!prop.model)continue
        const mesh=this.groups.get(prop.model)
        if(!mesh||mesh.count>=limit)continue
        const {theta,p,tone}=prop
        m.makeRotationY(theta)
        m.setPosition(p[0]-view.origin[0],room.y+.013,p[1]-view.origin[1])
        m.elements[15]=2
        mesh.setColorAt(mesh.count,this.color.setRGB((tone>>16)/255,((tone>>8)&255)/255,(tone&255)/255))
        mesh.setMatrixAt(mesh.count++,m)
      }
    }
    for(const group of this.groups.values()){
      group.visible=group.count>0
      if(group.count){group.instanceMatrix.needsUpdate=true;group.instanceColor.needsUpdate=true}
    }
  }
}

