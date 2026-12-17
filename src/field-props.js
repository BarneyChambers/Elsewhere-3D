import {meleeMesh} from './melee-model.js'
import {ordnanceMesh} from './ordnance-model.js'
import {blades} from './melee-kit.js'
import {ordnance} from './ordnance.js'
import {Cases} from './ejected-cases.js'
import * as T from 'three'
import {Batch,T as mat} from './mesh.js'
import {geometry} from './actors.js'
import {clamp,TAU} from './geo.js'
import {weaponFit} from './weapon-design.js'
import {weaponMesh} from './weapon-model.js'
import {weaponMaterial,setMechanism} from './weapon-finish.js'
import {guns} from './field-kit.js'
import {visibleProp} from './field-pose.js'

// Nonfunctional, solid stage props. The silhouette is a sequence of
// bevelled rings in art space. All the painted bands share one draw.
const ink=0x282831,steel=0x464950,edge=0x706c63,brown=0x753e23,ivory=0xe4cea2
function form(b,rows,rounded=false,offset=0){
  let prev
  for(const [z,low,high,r,c=ink,m=mat.metal] of rows){
    const profile=[]
    const n=rounded?12:8
    for(let i=0;i<n;i++){
      const a=TAU*(i+.5)/n,k=rounded?1:.37
      const bend=x=>Math.sign(x)*Math.abs(x)**k
      profile.push([(offset+bend(Math.cos(a))*r)*.001,(low+high+bend(Math.sin(a))*(high-low))*.0005,z*.001])
    }
    if(prev)for(let i=0;i<n;i++){
      const j=(i+1)%n
      b.quad(prev[i],prev[j],profile[j],profile[i],c,m,.39,.52)
    }
    else for(let i=1;i<n-1;i++)b.tri(profile[0],profile[i+1],profile[i],c,m)
    prev=profile
  }
  for(let i=1;i<prev.length-1;i++)b.tri(prev[0],prev[i],prev[i+1],ink)
}
const gold=0xe6a545,olive=0x555433,scarlet=0xb2351d
export function propMesh(id,optic){
  if(guns[id])return weaponMesh(id,optic)
  if(blades[id])return meleeMesh(id)
  if(ordnance[id])return ordnanceMesh(id)
  const b=new Batch()
  if(id==='sword'){
    b.beam([0,0,-.144],[0,0,.09],.022,brown,mat.wood,9,.021,true)
    for(let i=0;i<9;i++){
      const z=-.127+i*.024
      b.beam([0,0,z],[0,0,z+.005],.024,i%3?edge:gold,mat.metal,9)
    }
    b.beam([0,0,-.146],[0,0,-.124],.036,gold,mat.metal,9,.028,true)
    b.beam([0,-.092,.093],[0,.09,.093],.017,gold,mat.metal,8,.014,true)
    for(let i=0;i<14;i++){
      const arc=j=>[0,Math.sin(j*Math.PI/14)*.074,-.136+.235*j/14]
      b.beam(arc(i),arc(i+1),.0078,gold,mat.metal,6)
    }
    form(b,[[88,-24,21,10],[118,-23,22,8,gold],[326,-24,24,7,0xc1c7c4],[602,-15,31,6,0xd6e0df],
      [766,4,46,5,0xc1d1dd],[847,26,54,4,0xd8dcd1],[907,64,65,1,ivory]])
    for(const s of [-1,1]){
      const path=[[.01,0,-.12],[.02*s,-.072,-.135],[.035*s,-.078,-.207],[.029*s,-.139,-.196],[.022*s,-.153,-.289]]
      for(let i=0;i<path.length-1;i++){
        const a=path[i],c=path[i+1],off=p=>[p[0]+.019,p[1]+.018,p[2]+.005]
        b.quad(a,c,off(c),off(a),i%2?scarlet:0xe6482a,mat.cloth,.3,.32)
      }
    }
  }else if(id==='grenade'){
    form(b,[[-70,-27,27,25],[-44,-49,49,49,olive],[-13,-55,55,55,olive],[9,-55,55,55,gold],[38,-51,51,50,olive],[62,-34,34,34,olive],[72,-19,19,19,steel]],true)
    b.beam([0,0,.042],[0,.047,.078],.015,edge,mat.metal,8,.013,true)
  }
  return geometry(b.bake())
}
function haze(flash){
  const c=document.createElement('canvas');c.width=c.height=96
  const brush=c.getContext('2d'),n=flash?8:22
  for(let k=0;k<n;k++){
    const a=k*2.39996,r=flash?3:Math.sqrt(k/n)*23
    const x=48+Math.sin(a)*r,y=48+Math.cos(a)*r
    brush.save()
    brush.translate(x,y);brush.rotate(a);if(flash)brush.scale(.24+.12*(k%3),1)
    const g=brush.createRadialGradient(0,0,0,0,0,flash?45:23)
    g.addColorStop(0,flash?'#fffde8':'#cec3b04a');g.addColorStop(.39,flash?'#ffb24d98':'#a6a09428')
    g.addColorStop(1,flash?'#ff782100':'#857e7400')
    brush.fillStyle=g;brush.fillRect(-48,-48,96,96);brush.restore()
  }
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace
  return new T.Sprite(new T.SpriteMaterial({map,depthWrite:false,blending:flash?T.AdditiveBlending:T.NormalBlending}))
}
export class FieldProps{
  constructor(view){
    this.view=view
    this.meshes=new Map()
    this.material=weaponMaterial(view.uniforms)
    this.cases=new Cases(view.scene)
    this.flash=haze(true);this.smoke=haze(false);this.dust=haze(false)
    this.flash.visible=this.smoke.visible=this.dust.visible=false
    view.scene.add(this.flash,this.smoke,this.dust)
    this.anchor=new T.Vector3()
  }
  // The cache is bounded even if the whole catalogue is inspected. A
  // retained model reuses its geometry in the shadow, eye and studio passes.
  get(id,optic){
    const key=optic&&guns[id]&&weaponFit(id).opticKey!==optic?id+'/'+optic:id
    let mesh=this.meshes.get(key)
    if(mesh){
      if(this.recent!==key){this.meshes.delete(key);this.meshes.set(key,mesh);this.recent=key}
      return mesh
    }
    if(this.meshes.size>=8){
      const first=this.meshes.keys().next().value,old=this.meshes.get(first)
      old.removeFromParent()
      old.geometry.dispose()
      this.meshes.delete(first)
    }
    mesh=new T.Mesh(propMesh(id,optic),id==='sword'||id==='grenade'?this.view.mat:this.material)
    mesh.layers.enable(1);mesh.layers.enable(3);mesh.visible=false
    this.view.scene.add(mesh)
    this.meshes.set(key,mesh);this.recent=key
    return mesh
  }
  update(view,g){
    this.cases?.update(view,g)
    const actor=view.player,pose=actor.fieldPose
    const id=g.equip.gun,mode=guns[id]
    const toss=g.effects?.toss
    const extra=toss&&!toss.released?toss.id||'grenade':actor.blade?g.equip.blade:null
    const prop=actor.root.visible&&(extra?this.get(extra):visibleProp(g)&&pose.show&&this.get(id,g.gunOptics?.[id]))
    if(this.last&&this.last!==prop)this.last.visible=false
    this.last=prop
    this.flash.visible=this.smoke.visible=this.dust.visible=false
    if(!prop)return
    prop.visible=true
    if(extra){
      setMechanism(prop.material)
      if(actor.blade&&extra!=='sword'&&!toss){
        prop.position.copy(actor.fight.weapon.position)
        prop.quaternion.copy(actor.fight.weapon.rotation)
        return
      }
      const hand=actor.driver.arms[1]
      hand.hand.updateWorldMatrix(true,false)
      prop.position.copy(hand.palm).applyMatrix4(hand.hand.matrixWorld)
      prop.quaternion.setFromRotationMatrix(hand.hand.matrixWorld).multiply(this.handOffset??=hand.offset.clone().invert())
      if(extra==='sword'){
        const a=g.melee.active
        const phase=a?clamp(a.age/a.move.hit):0,settle=a?clamp((a.age-a.move.hit)/(a.move.end-a.move.hit)):0
        const side=a?.kind==='return'?-1:1
        const swing=phase<1?phase-1:Math.min(1,settle*2.86)
        const reach=a?Math.sin(Math.PI*phase*.5)*(1-clamp((settle-.23)*1.36)):0
        const rot=this.swing??=new T.Quaternion(),angle=this.angle??=new T.Euler()
        const sweep=reach>0?-.28+.54*swing:g.focus?-1.16:.24
        const yaw=reach>0?side*swing*1.87:g.focus?.72:-.28
        rot.setFromEuler(angle.set(sweep,yaw,side*.29,'YXZ')).premultiply(actor.root.quaternion)
        prop.quaternion.slerp(rot,g.focus?.96:reach>.001?.86:.78)
      }
      return
    }
    prop.position.copy(pose.position);prop.quaternion.copy(pose.rotation)
    const fx=g.shotFX,age=fx?g.time-fx.time:Infinity
    const active=fx?.id===id&&age>=0,quiet=id==='fw190'||id==='fw189'||id==='fw188'
    const suppressed=id==='fw060'||id==='fw078'
    const flash=active&&!quiet&&!suppressed&&view.settings.motion!==false?clamp(1-age/.074):0
    if(id==='fw100'){
      const delta=clamp(g.time-(this.rotorAt??g.time),0,.1)
      this.rotorAt=g.time
      this.rotation=((this.rotation||0)+delta*37*(active?clamp(1-age/.59):0))%TAU
    }
    setMechanism(prop.material,pose.mechanics,flash,id==='fw100'?this.rotation:0)
    if(!active||age>.55||quiet)return
    const near=view.eyeView?.active
    if(this.fx!==fx){
      this.fx=fx
      const at=near?view.eyeView.prop:prop
      if(view.settings.motion!==false)this.cases?.emit(view,fx,at,g,mode)
      this.anchor.fromArray(weaponFit(id).muzzle).applyQuaternion(at.quaternion).add(at.position)
      this.anchor.x+=view.origin[0];this.anchor.z+=view.origin[1]
    }
    const p=this.flash.position.copy(this.anchor)
    p.x-=view.origin[0];p.z-=view.origin[1]
    const k=mode.weight*(near?.585:1)*(suppressed?.34:1)
    this.flash.visible=flash>0&&!view.eyeView?.scoped
    this.flash.scale.setScalar((.25+age)*k)
    this.flash.material.opacity=clamp(1-age*15)
    this.flash.material.rotation=fx.time*41
    this.smoke.visible=!view.eyeView?.scoped
    this.smoke.position.copy(p);this.smoke.position.y+=age*.36
    this.smoke.position.x+=age*.14*Math.sin(13*fx.time)
    this.smoke.scale.setScalar(k*(.17+age*.69))
    this.smoke.material.opacity=(near?.36:.58)*clamp(1-age/.55)
    this.smoke.material.rotation=fx.time*13+age
    if(!fx.hit&&fx.surface!=='projectile'&&fx.surface!=='air'){
      this.dust.visible=age<.36
      this.dust.material.color.setHex(fx.surface==='water'?0x9ad4ef:fx.surface==='ground'?0xc9ac86:0xeeeeee)
      view.pos(fx.point.p,fx.point.y,this.dust.position)
      this.dust.position.y+=age*.28
      this.dust.scale.setScalar(k*(.191+age*.98))
      this.dust.material.opacity=clamp(1-age/.36)
    }
  }
}
