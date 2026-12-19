import {Group,Mesh} from 'three'
import {add,normal,clamp,decay,dist2} from './geo.js'
import {carRotation} from './driver.js'
import {camper} from './caravan.js'
import {geometry} from './actors.js'
import {selectedQuality,flashesAllowed} from './display-options.js'
import {blink} from './vehicle-electrics.js'
import {shell,galleyCover,galleyShelf,parkedJack,drawPin,runningLights,awning,touringWheel} from './caravan-body.js'

function spaceToOpen(g,t){
  const side=normal(t.u)
  const clear=(p,d,y,k)=>g.space.cast(p,t.y+y,add(p,d,k),t.y+y,.129,t.id)>.982
  const back=[-1,1].every(s=>clear(add(t.p,side,s*.575),t.u,1.544,-2.778))
  const door=[-1,0,1].every(s=>clear(add(t.p,t.u,s*1.396),side,1.55,2.539))
  return {back,door}
}

// All rigs share the same geometry and material. Only the paint and the
// detail band differ. Keep a bounded pool even after a long fast drive.
export class TouringFleet{
  constructor(view){
    this.view=view
    this.pool=[]
    this.shapes=new Map()
    this.order=[]
  }
  part(key,build){
    if(!this.shapes.has(key))this.shapes.set(key,geometry(build()))
    return this.shapes.get(key)
  }
  create(){
    const body=new Group(),model={body}
    const place=(key,build,x=0,y=0,z=0)=>{
      const m=new Mesh(this.part(key,build),this.view.mat)
      for(const layer of [1,2,5])m.layers.enable(layer)
      m.position.set(x,y,z)
      body.add(m)
      return m
    }
    model.skin=place('0/far',()=>shell(0,false))
    model.lid=place('lid0',()=>galleyCover(0),-2.005,1.807)
    model.stove=place('stove',galleyShelf,-1.991,.928)
    model.legs=place('stands',parkedJack)
    model.pin=place('pin',drawPin,camper.arm,camper.eye)
    model.strip=place('strip',awning,0,2.112,.825)
    model.tyres=[-1,1].map(s=>{
      const m=place('wheels',touringWheel,0,camper.wheel,s*camper.track)
      m.scale.z=s
      return m
    })
    model.brakes=place('stop',runningLights)
    model.blinkers=[-1,1].map(s=>place('signal',()=>runningLights(true),0,0,s*.687))
    this.view.scene.add(body)
    this.pool.push(model)
    return model
  }
  sync(g,shadows,origin){
    const {view,order,pool}=this,[x,z]=origin
    const limit=[81,128,171][selectedQuality(view)],fine=[24,42,59][view.quality]
    order.length=0
    for(const t of Object.values(g.caravans)){
      const d=dist2(t.p,g.p)
      if(d<limit*limit)order.push({t,d})
    }
    order.sort((a,b)=>a.d-b.d)
    this.omitted=Math.max(0,order.length-18)
    const count=Math.min(order.length,18)
    for(let i=0;i<count;i++){
      const {t,d}=order[i],near=d<fine*fine
      const m=pool[i]||this.create(),color=t.paint,style=color+'/'+(near?'local':'far')
      shadows.add(t.p[0]-x,t.y+(t.ride||0),t.p[1]-z,t)
      if(m.style!==style){
        m.style=style
        m.skin.geometry=this.part(style,()=>shell(color,near))
        m.lid.geometry=this.part('lid'+color,()=>galleyCover(color))
      }
      const v=g.vehicles[t.puller],active=v&&v.id===g.driving
      m.body.visible=true
      m.body.position.set(t.p[0]-x,t.y+(t.ride||0),t.p[1]-z)
      carRotation(t,m.body.rotation)
      for(const wheel of m.tyres){
        wheel.position.y=clamp(camper.wheel-(t.ride||0)-wheel.position.z*(t.lean||0),.207,.478)
        wheel.rotation.z=-(t.travel||0)/camper.wheel
      }
      const time=g.time,changed=m.id!==t.id
      const dt=changed?0:clamp(time-m.time,0,.11)
      const camping=!g.driving&&!g.board&&!g.flight&&d<4.73**2
      if(changed||m.camping!==camping){
        m.clear=camping?spaceToOpen(g,t):{}
        m.camping=camping
      }
      const back=m.clear.back?1:0,door=m.clear.door?1:0
      m.rear=changed?back:decay(m.rear,back,6.41,dt)
      m.cover=changed?door:decay(m.cover,door,5.22,dt)
      m.id=t.id;m.time=time
      m.lid.rotation.z=-m.rear*1.786
      m.stove.rotation.z=m.rear*1.57
      m.stove.visible=m.rear>.127
      m.strip.visible=m.cover>.054
      m.strip.scale.z=Math.max(m.cover,.01)
      m.legs.visible=!v&&near
      m.pin.visible=!!v
      m.pin.rotation.y=t.bend||0
      const signal=active&&blink(v,time,!flashesAllowed(this.view.settings))
      m.brakes.visible=!!(active&&(v.brake||v.headlights))
      m.blinkers[0].visible=signal===-1||signal===2
      m.blinkers[1].visible=signal===1||signal===2
    }
    for(let i=count;i<pool.length;i++)pool[i].body.visible=false
  }
}
