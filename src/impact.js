import * as T from 'three'
import {flashesAllowed} from './display-options.js'
import {clamp} from './geo.js'

const force={jab:.74,cross:1,hook:1.27,counter:1.41,shove:.89,guard:.73,parry:1.12,rising:1.18,return:1.24,turn:1.49,riposte:1.47}
const defense=e=>e.kind==='guard'||e.kind==='parry'
const strength=e=>(force[e.kind]??1)*(e.down?1.14:1)

// A short, damped lens response with no writes to yaw, aim or input state.
// A miss, a paused photo and the reduced-motion option have no impulse.
export function contactKick(g,cam){
  const hit=g.melee?.event
  if(!hit||g.photo||g.dead||g.driving||g.equip.gun)return
  const t=g.time-hit.at
  if(t<0||t>.25)return
  const amp=strength(hit)*Math.exp(-20*t)*Math.sin(59*t)*(defense(hit)?-1:1)
  cam.rotation.x+=amp*.0161
  cam.rotation.z+=amp*.0133*(hit.side||.42)
}

// Slivers of ivory and ochre, like flecks from the painted key art. Depth
// test against the actual character and scenery. All marks share one draw.
const warm=[[1,.876,.548],[1,.957,.816],[.902,.398,.143],[.871,.658,.367]]
const cool=[[.517,.919,1],[.942,1,.957],[.739,.956,.891],[.423,.745,.78]]
const count=25
export class Impact{
  constructor(view){
    const material=new T.MeshBasicMaterial({side:T.DoubleSide,transparent:true,opacity:.84,depthWrite:false})
    material.forceSinglePass=true
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute([
      -.55,.14,0, -.12,.53,0, .513,.04,0, -.16,-.42,0, -.345,-.33,0, -.267,-.11,0
    ],3))
    geo.setIndex([0,1,2,0,2,5,5,2,3,5,3,4])
    const mesh=this.mesh=new T.InstancedMesh(geo,material,count)
    mesh.visible=false;mesh.frustumCulled=false
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.setColorAt(0,new T.Color(1,1,1))
    mesh.instanceColor.setUsage(T.DynamicDrawUsage)
    this.mark=new T.Object3D()
    this.center=new T.Vector3();this.color=new T.Color()
    view.scene.add(mesh)
  }
  update(view,g){
    const {mesh,mark,center,color}=this
    const hit=g.melee?.event,t=g.time-(hit?.at??-1)
    mesh.visible=!!hit&&flashesAllowed(view.settings)&&t>=0&&t<.29&&!g.flight&&!g.driving&&!g.photo?.hide
    if(!mesh.visible)return
    const size=strength(hit),k=clamp(t/.29),brief=clamp(t/.108)
    const palette=hit.kind==='parry'?cool:warm
    mesh.material.opacity=.905*(1-k*k)
    view.pos(hit.p,hit.y,center)
    mesh.count=0
    for(let i=0;i<count;i++){
      const chip=i>=10
      if(!chip&&brief>=1)continue
      const seed=Math.cos(i*17.837+hit.at*.19),a=i*2.39996+.451*seed+hit.side*.389
      const dx=Math.cos(a),dy=Math.sin(a)
      const radius=size*(chip?.024+t*(.803+.439*seed):.091+.11*brief+.024*seed)
      const len=size*(chip?.032*(1-k):.117*(1-brief))*(1+.354*seed)
      const width=(chip?.0124:.023)*size*(1-k)
      const drop=chip?t*t*3.67-t*.34:0
      mark.position.set(dx*radius,dy*radius-drop,(chip?.033+t*(.479+seed*.57):.042))
        .applyQuaternion(view.cam.quaternion).add(center)
      mark.quaternion.copy(view.cam.quaternion)
      mark.rotateZ(a+(chip?t*10*seed:0))
      mark.scale.set(len,width,1)
      mark.updateMatrix()
      const j=mesh.count++
      mesh.setMatrixAt(j,mark.matrix)
      if(this.hit!==hit||this.wasBrief!==(brief<1)){
        color.setRGB(...palette[i%palette.length])
        mesh.setColorAt(j,color)
      }
    }
    mesh.instanceMatrix.needsUpdate=true
    if(this.hit!==hit||this.wasBrief!==(brief<1))mesh.instanceColor.needsUpdate=true
    this.hit=hit;this.wasBrief=brief<1
  }
}
