import * as T from 'three'
import {Batch,T as mat} from './mesh.js'
import {geometry} from './actors.js'
import {clamp,TAU} from './geo.js'
import {gunIds,guns} from './field-kit.js'
import {visibleProp} from './field-pose.js'

// Nonfunctional, solid stage props. The silhouette is a sequence of
// bevelled rings in art space. All the painted bands share one draw.
const ink=0x282831,steel=0x464950,edge=0x706c63,brown=0x753e23,amber=0x9e5627,ivory=0xe4cea2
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
export function propMesh(id){
  const b=new Batch()
  if(id==='courier'){
    form(b,[[-54,-76,-65,13],[-39,-80,5,17],[-12,-68,59,19],[12,6,59,18],[28,31,58,16]])
    form(b,[[-58,46,52,15],[-49,37,69,17,steel],[-11,35,71,18,steel],[96,38,71,17,steel],[131,42,70,16,steel],[134,45,67,15,edge]])
    for(const s of [-1,1]){
      form(b,[[-46,-63,-53,3],[-33,-65,0,5,brown,mat.wood],[-20,-54,24,5,amber,mat.wood],[11,13,24,4,brown,mat.wood]],true,s*16)
      for(let j=0;j<7;j++)b.beam([s*.017,.041,j*.004-.039],[s*.017,.062,j*.004-.042],.0014,ink,mat.metal)
      b.beam([s*.018,-.018,-.019],[s*.022,-.018,-.019],.009,0xd4a552,mat.metal,8,.007,true)
    }
  }else{
    const large=id==='warden',wood=large?brown:amber
    form(b,[[-332,-94,20,21],[-325,-94,29,26],[-317,-92,33,26,steel],[-273,-83,36,27,wood,mat.wood],
      [-262,-80,37,27,large?wood:ivory,mat.wood],[-252,-76,38,27,wood,mat.wood],[-244,-74,39,27,large?wood:ivory,mat.wood],
      [-135,-28,39,24,wood,mat.wood],[-73,-22,13,21,wood,mat.wood],[-21,-27,16,20,wood,mat.wood],
      [31,0,53,22,wood,mat.wood],[40,0,52,23,edge],[132,8,58,22,steel],[139,10,53,22,ink]])
    form(b,[[34,37,62,20],[122,35,62,20,steel],[153,34,61,16,ink],[large?603:502,37,59,13,steel],[large?608:507,37,59,13,edge]],true)
    if(large){
      form(b,[[123,6,38,23],[182,-6,42,25,wood,mat.wood],[275,-4,42,25,wood,mat.wood],[371,1,47,23,wood,mat.wood],[409,19,42,19,wood,mat.wood]],true)
      for(let j=0;j<10;j++){
        const z=235+9*j
        form(b,[[z-2,-7,62,26],[z,-9,65,28,0x4e4934,mat.cloth],[z+8,-9,65,28,j===3?ivory:0x777344,mat.cloth]],true)
      }
    }else{
      form(b,[[122,4,33,13],[395,5,29,13,ink]],true)
      for(let j=0;j<12;j++){
        const z=148+j*13
        form(b,[[z-3,-3,36,23],[z,-6,38,26,brown,mat.wood],[z+9,-6,38,26,wood,mat.wood],[z+13,-3,37,24,brown,mat.wood]],true)
      }
    }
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
    this.meshes=new Map(gunIds.map(id=>{
      const mesh=new T.Mesh(propMesh(id),view.mat)
      mesh.layers.enable(1);mesh.layers.enable(3);mesh.visible=false
      view.scene.add(mesh)
      return [id,mesh]
    }))
    this.flash=haze(true);this.smoke=haze(false);this.dust=haze(false)
    this.flash.visible=this.smoke.visible=this.dust.visible=false
    view.scene.add(this.flash,this.smoke,this.dust)
    this.anchor=new T.Vector3()
  }
  update(view,g){
    const actor=view.player,pose=actor.fieldPose
    const id=g.equip.gun,mode=guns[id]
    const prop=visibleProp(g)&&actor.root.visible&&pose.show&&this.meshes.get(id)
    if(this.last&&this.last!==prop)this.last.visible=false
    this.last=prop
    this.flash.visible=this.smoke.visible=this.dust.visible=false
    if(!prop)return
    prop.visible=true
    prop.position.copy(pose.position);prop.quaternion.copy(pose.rotation)
    const fx=g.shotFX,age=fx?g.time-fx.time:Infinity
    if(!fx||fx.id!==id||age>.55)return
    const near=view.eyeView?.active
    if(this.fx!==fx){
      this.fx=fx
      const at=near?view.eyeView.prop:prop
      this.anchor.set(0,.053,id==='courier'?.144:id==='warden'?.619:.518).applyQuaternion(at.quaternion).add(at.position)
      this.anchor.x+=view.origin[0];this.anchor.z+=view.origin[1]
    }
    const p=this.flash.position.copy(this.anchor)
    p.x-=view.origin[0];p.z-=view.origin[1]
    const k=mode.weight*(near?.585:1)
    this.flash.visible=age<.066&&view.settings.motion!==false
    this.flash.scale.setScalar((.25+age)*k)
    this.flash.material.opacity=clamp(1-age*15)
    this.flash.material.rotation=fx.time*41
    this.smoke.visible=true
    this.smoke.position.copy(p);this.smoke.position.y+=age*.36
    this.smoke.scale.setScalar(k*(.17+age*.69))
    this.smoke.material.opacity=(near?.36:.58)*clamp(1-age/.55)
    this.smoke.material.rotation=fx.time*13+age
    if(!fx.hit){
      this.dust.visible=age<.36
      view.pos(fx.point.p,fx.point.y,this.dust.position)
      this.dust.position.y+=age*.28
      this.dust.scale.setScalar(k*(.191+age*.98))
      this.dust.material.opacity=clamp(1-age/.36)
    }
  }
}
