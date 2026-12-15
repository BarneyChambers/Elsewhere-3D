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
const gold=0xe6a545,olive=0x555433,teal=0x225059,scarlet=0xb2351d
export const flareOffset={courier:.144,warden:.619,grouse:.518,burst:.288,falcon:.562,comet:.472}
function emblem(b,shape,paint,offset){
  for(const side of [-1,1]){
    const pts=shape.map(([z,y])=>[side*offset,y*.001,z*.001])
    const center=pts.reduce((p,v)=>v.map((n,i)=>p[i]+n/pts.length),[0,0,0])
    for(let i=0;i<pts.length;i++)b.tri(center,pts[i],pts[(i+1)%pts.length],paint,mat.metal)
  }
}
function depot(b,id){
  if(id==='comet'){
    form(b,[[-67,-98,-87,15],[-51,-101,60,21],[-12,-84,66,24,steel],[31,36,84,25]])
    const ring=(z,r,c)=>[z,65-r,65+r,r,c]
    form(b,[ring(-365,58,ink),ring(-357,78,steel),ring(-323,78,olive),ring(-32,72,olive),ring(-25,74,edge),
      ring(50,74,olive),ring(62,75,gold),ring(304,75,olive),ring(332,75,0xd88126),ring(410,75,olive),
      ring(420,81,edge),ring(436,81,olive),ring(459,78,ink)],true)
    for(const z of [-302,-291,399])form(b,[ring(z,73),ring(z+3,78,ink),ring(z+8,78,edge)],true)
    for(const z of [151,172,193,214])form(b,[ring(z,74),ring(z+5,77,brown),ring(z+21,77,0x543c26)],true)
    emblem(b,[[119,63],[94,81],[126,76],[134,109],[141,81],[168,90],[148,66],[166,48],[141,53],[131,32],[123,56],[75,51]],gold,.074)
  }else if(id==='sword'){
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
  }else{
    const short=id==='burst',paint=short?teal:0x3b3837
    form(b,[[-61,-87,-71,17],[-48,-86,33,21,brown,mat.wood],[-19,-84,48,22,short?amber:scarlet,mat.wood],[15,19,57,17,brown,mat.wood]])
    form(b,[[-93,23,86,21],[-79,11,95,26,edge],[-66,12,97,27,paint],[142,14,97,26,paint],[154,22,93,25,steel],
      [158,23,93,26,gold],[186,24,92,25,paint],[199,29,85,23,edge]])
    form(b,[[54,12,21,17],[73,-107,40,22],[113,-115,37,22,steel],[126,25,43,17]])
    if(short){
      form(b,[[165,39,76,17],[249,41,74,16,steel],[258,37,81,22,edge],[277,37,81,22,ink]],true)
      emblem(b,[[-52,61],[-19,68],[-34,93],[15,70],[73,89],[31,58],[44,37],[-1,50]],gold,.027)
    }else{
      form(b,[[-304,-58,53,26],[-292,-55,54,26,brown],[-282,-53,56,26,0x9e4122,mat.wood],
        [-126,16,54,21,0x78281a,mat.wood],[-68,19,62,20,brown,mat.wood]])
      form(b,[[144,37,76,17],[480,39,75,16,steel],[485,36,78,18,edge],[551,37,77,18,ink]],true)
      form(b,[[174,9,85,20],[191,4,88,25,brown,mat.wood],[212,3,88,27,0x9c3822,mat.wood],
        [356,8,86,24,0x89331e,mat.wood],[374,14,84,22,edge],[389,21,81,20,steel]])
      emblem(b,[[-35,56],[-5,86],[24,56],[-5,26]],gold,.027)
    }
    for(const s of [-1,1])for(const j of [-53,100,126]){
      b.beam([s*.025,.044,j*.001],[s*.029,.044,j*.001],.0044,edge,mat.metal,7,.004,true)
    }
  }
}
export function propMesh(id){
  const b=new Batch()
  if(['comet','burst','falcon','sword','grenade'].includes(id))depot(b,id)
  else if(id==='courier'){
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
    this.meshes=new Map([...gunIds,'sword','grenade'].map(id=>{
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
    const toss=g.effects?.toss
    const extra=toss&&!toss.released?'grenade':actor.blade?'sword':null
    const prop=actor.root.visible&&(extra?this.meshes.get(extra):visibleProp(g)&&pose.show&&this.meshes.get(id))
    if(this.last&&this.last!==prop)this.last.visible=false
    this.last=prop
    this.flash.visible=this.smoke.visible=this.dust.visible=false
    if(!prop)return
    prop.visible=true
    if(extra){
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
    if(!fx||fx.id!==id||age>.55)return
    const near=view.eyeView?.active
    if(this.fx!==fx){
      this.fx=fx
      const at=near?view.eyeView.prop:prop
      this.anchor.set(0,.053,flareOffset[id]).applyQuaternion(at.quaternion).add(at.position)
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
    if(!fx.hit&&id!=='comet'){
      this.dust.visible=age<.36
      view.pos(fx.point.p,fx.point.y,this.dust.position)
      this.dust.position.y+=age*.28
      this.dust.scale.setScalar(k*(.191+age*.98))
      this.dust.material.opacity=clamp(1-age/.36)
    }
  }
}
