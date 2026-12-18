import * as THREE from 'three'
import {geometry} from './actors.js'
import {airframes} from './airframes.js'
import {airframeMesh,gearMeshes,propellerMesh,windsockMesh} from './airframes-mesh.js'
import {add,clamp,dist2,facing,lerp} from './geo.js'

function model(geo,mat){
  const mesh=new THREE.Mesh(geo,mat)
  mesh.layers.enable(1);mesh.layers.enable(2)
  return mesh
}

// One body draw per aircraft. Only the rotors have separate transforms.
// Cached geometry is bounded by the small frame × colour palette and shared
// by every field streamed since launch.
export class AircraftView{
  constructor(){
    this.models=new Map()
    this.gear=new Map()
    this.roots=new Map()
    this.socks=new Map()
  }
  make(view,v){
    const key=v.type+'-'+v.paint+(v.floats?'-sea':'')
    if(!this.models.has(key)){
      const data=airframeMesh(v.type,v.paint,v.floats)
      this.models.set(key,{body:geometry(data.body),props:data.props,hullCount:data.hullCount})
    }
    const {body,props}=this.models.get(key)
    const mesh=model(body,view.mat)
    mesh.userData.frame=this.models.get(key)
    mesh.userData.props=[]
    for(const {x,y,z,r} of props){
      this.blade??=geometry(propellerMesh())
      const rotor=model(this.blade,view.mat)
      rotor.position.set(x,y,z);rotor.scale.setScalar(r)
      mesh.add(rotor);mesh.userData.props.push(rotor)
    }
    this.roots.set(v.id,mesh);view.scene.add(mesh)
    return mesh
  }
  retract(root,v,dt){
    const state=root.userData,{frame}=state
    const up=v.airborne&&v.agl>Math.max(10,6-1.69*v.climb)
    if(!up&&!state.legs)return
    if(!state.legs){
      // Share both the vertices and index buffer with the parked aircraft.
      // Three independent hinge meshes are used only during the animation.
      if(!frame.bare){
        const b=frame.bare=new THREE.BufferGeometry()
        for(const [key,value] of Object.entries(frame.body.attributes))b.setAttribute(key,value)
        b.setIndex(frame.body.index);b.setDrawRange(0,frame.hullCount)
        b.boundingSphere=frame.body.boundingSphere
      }
      root.geometry=frame.bare
      if(!this.gear.has(v.type)){
        const legs=gearMeshes(v.type).map(({data,pivot,side})=>({geo:geometry(data),pivot,side}))
        this.gear.set(v.type,legs)
      }
      state.legs=this.gear.get(v.type).map(({geo,pivot,side})=>{
        const wheel=model(geo,root.material)
        wheel.position.fromArray(pivot)
        root.add(wheel)
        return {wheel,side}
      })
      state.fold=v.agl>24?1:0
    }
    state.fold=v.airborne?clamp(state.fold+(up?1:-1)*dt*.88):0
    const a=state.fold*state.fold*(3-2*state.fold)*Math.PI*.5
    for(const {wheel,side} of state.legs){
      wheel.visible=state.fold<1
      wheel.rotation.set(side*a,0,side?0:-a)
      if(!state.fold)wheel.removeFromParent()
    }
    if(!state.fold){root.geometry=frame.body;state.legs=null}
  }
  clear(){
    for(const set of [this.roots,this.socks]){
      for(const mesh of set.values())mesh.removeFromParent()
      set.clear()
    }
  }
  sync(view,g,dt){
    const range=view.uniforms.drawLimit.value+29
    for(const [id,mesh] of this.roots){
      const v=g.planes.get(id)
      if(!v||dist2(v.p,g.p)>range**2){
        mesh.removeFromParent();this.roots.delete(id)
      }
    }
    for(const v of g.planes.values()){
      if(dist2(v.p,g.p)>range**2)continue
      const root=this.roots.get(v.id)||this.make(view,v)
      const d=airframes[v.type],pilot=g.pilot===v
      const rotationLift=Math.max(0,Math.sin(v.pitch)*d.length*.058)
      view.pos(v.p,v.y+rotationLift,root.position)
      root.rotation.set(v.bank,Math.PI/2-v.yaw,v.pitch,'YZX')
      if(pilot)for(const prop of root.userData.props)prop.rotation.x+=dt*(19+v.throttle*38)
      if(v.type!=='lark'&&!v.floats&&(pilot||root.userData.legs))this.retract(root,v,dt)
    }
    for(const [key,sock] of this.socks)if(!g.space.sectors.has(key)){
      sock.removeFromParent();this.socks.delete(key)
    }
    for(const d of g.space.sectors.values())if(d.socks){
      const site=d.socks[0]
      if(!this.socks.has(d.key)){
        this.fabric??=geometry(windsockMesh())
        const sock=model(this.fabric,view.mat)
        this.socks.set(d.key,sock);view.scene.add(sock)
      }
      const sock=this.socks.get(d.key)
      view.pos(site.p,site.y,sock.position)
      const wind=g.weatherMotion?.drift||[1,0]
      sock.rotation.set(Math.sin(g.time*5.1)*.066,
        -Math.atan2(wind[1],wind[0])+.17*Math.sin(g.time*.54),-.1+.068*Math.cos(g.time*3.62),'YZX')
    }
  }
}

export function aircraftCamera(view,g){
  const v=g.pilot,d=airframes[v.type],cam=view.cam,u=view.uniforms
  const reach=Math.max(11.8,d.length*1.34,d.span/(1.36*Math.min(1.1,cam.aspect)))
  let pitch=clamp(g.pitch,-.64,1.14),nose=v.nose,p,y
  // The nose camera is fixed to the fuselage. Probe for terrain and
  // obstructions behind the aircraft only when using the chase camera.
  if(!nose){
    const start=v.y+d.axis+d.height*.29
    const goal=add(v.p,facing(g.camYaw),-reach*Math.cos(pitch))
    const height=Math.max(g.space.height(goal)+.91,start+Math.sin(pitch)*reach)
    const clear=v.airborne&&v.agl>d.height*2?1:g.space.cast(v.p,start,goal,height,.21,v.id)
    const t=Math.max(0,clear-.023)
    nose=reach*t<d.length*.63
    if(!nose){p=lerp(v.p,goal,t);y=start+(height-start)*t}
  }
  if(nose){
    const offset=d.length*.511
    p=add(v.p,v.u,offset)
    y=v.y+d.axis+d.body*.278+Math.sin(v.pitch)*offset
    if(!v.nose)pitch=.088-v.pitch
  }
  view.eyeBlend=0;view.lastHeight=undefined;view.camDistance=reach
  view.pressure=view.screen.focus.value=0
  view.screen.portraitLens.value.set(4,0)
  view.pos(p,y,cam.position)
  cam.rotation.set(-pitch,-g.camYaw,view.settings.motion===false?0:-v.bank*(nose?.82:.19),'YXZ')
  cam.fov=clamp(view.settings.fov+(nose?8:0),44,101)
  cam.updateProjectionMatrix();cam.updateMatrixWorld()
  u.lampOrigin.value.copy(cam.position)
  const axis=cam.getWorldDirection(u.lampAxis.value)
  g.aim={p,y,axis:axis.toArray(),fov:cam.fov,aspect:cam.aspect}
  u.lightOn.value=0
  view.particles.visible=u.rain.value-u.snow.value>.033
}
