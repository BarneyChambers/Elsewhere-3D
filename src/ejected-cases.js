import * as T from 'three'
import {weaponFit} from './weapon-design.js'

// One finite pool. World-space spawn points survive sector-origin changes.
// Sample a ballistic arc and a single diminishing bounce analytically so
// animation and sound never depend on the number of frames in the arc.
export class Cases{
  constructor(scene){
    this.pool=Array.from({length:18},()=>({at:-Infinity,start:new T.Vector3(),velocity:new T.Vector3()}))
    this.index=0
    this.temp=new T.Object3D()
    const mesh=this.mesh=new T.InstancedMesh(new T.CylinderGeometry(.006,.007,.033,9),
      new T.MeshBasicMaterial({vertexColors:true}),this.pool.length)
    const geo=mesh.geometry,p=geo.getAttribute('position'),colors=new Float32Array(3*p.count)
    for(let j=0;j<p.count;j++){
      const k=.74+.26*Math.cos(j*1.76)
      colors.set(p.getY(j)>.015?[.15,.11,.06]:[k,k*.81,k*.47],j*3)
    }
    geo.setAttribute('color',new T.BufferAttribute(colors,3))
    mesh.frustumCulled=false;mesh.visible=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    scene.add(mesh)
  }
  emit(view,fx,prop,g,mode){
    if(!['slide','auto','pump','bolt','lever'].includes(mode.action)||mode.family==='launcher'||fx.id==='fw189'||fx.id==='fw190')return
    const fit=weaponFit(fx.id),entry=this.pool[this.index++%this.pool.length]
    const delay=mode.action==='slide'||mode.action==='auto'?.024:.22
    entry.at=fx.time+delay
    entry.start.set(-.031,fit.muzzle[1],fit.short?.036:.059).applyQuaternion(prop.quaternion).add(prop.position)
    entry.start.x+=view.origin[0];entry.start.z+=view.origin[1]
    entry.velocity.set(-1.73-.47*Math.cos(fx.time*34),1.38+.38*Math.sin(fx.time*51),-.48).applyQuaternion(prop.quaternion)
    entry.floor=g.y+.014
    entry.flight=(entry.velocity.y+Math.sqrt(entry.velocity.y**2+19.62*Math.max(0,entry.start.y-entry.floor)))/9.81
    entry.scale=fit.short?.71:mode.family==='pump'?1.44:1
    this.until=entry.at+1.4
  }
  update(view,g){
    const {mesh,temp}=this
    mesh.visible=false
    if(!this.until||g.time>this.until||view.settings.motion===false)return
    let count=0
    for(const row of this.pool){
      const t=g.time-row.at
      if(t<0||t>1.4)continue
      const arc=Math.min(t,row.flight),after=t-arc
      temp.position.copy(row.start).addScaledVector(row.velocity,arc+Math.min(.252,after)*.39)
      temp.position.x-=view.origin[0];temp.position.z-=view.origin[1]
      temp.position.y=after>0?row.floor+Math.max(0,after*(1.09-4.905*after)):temp.position.y-4.905*t*t
      const roll=arc+Math.min(.223,after)*.48
      temp.rotation.set(roll*21,roll*14,roll*8)
      temp.scale.setScalar(row.scale*Math.min(1,(1.4-t)*4))
      temp.updateMatrix();mesh.setMatrixAt(count++,temp.matrix)
    }
    mesh.visible=count>0
    mesh.count=count
    if(count)mesh.instanceMatrix.needsUpdate=true
  }
}
