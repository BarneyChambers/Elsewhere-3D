import * as THREE from 'three'
import {geometry} from './actors.js'
import {airframes} from './airframes.js'
import {MountView} from './mount-view.js'
import {airframeMesh,gearMeshes,propellerMesh,windsockMesh} from './airframes-mesh.js'
import {add,clamp,dist2,facing,lerp,right} from './geo.js'

function model(geo,mat){
  const mesh=new THREE.Mesh(geo,mat)
  mesh.layers.enable(1);mesh.layers.enable(2)
  return mesh
}

// Short translucent arcs trail each blade. The sweep follows the actual
// rotor transform, so the centre stays still in a turn or during lift-off.
function sweep(tail){
  const positions=[],rgba=[],index=[]
  for(let j=0;j<4;j++)for(let k=0;k<=8;k++){
    const a=j*Math.PI*.5+(tail?.324:.788)+(tail?-1:1)*k*.113
    const i=positions.length/3,fade=(1-k/8)**2
    for(const r of tail?[.17,1.25]:[1.15,6.77,6.99,7.31]){
      const x=r*Math.cos(a),z=r*Math.sin(a)
      if(tail)positions.push(x,z,0)
      else positions.push(x,3.988-.208*(r/7.31)**2,z)
      if(r===6.99)rgba.push(.76,.37,.051,fade*.156)
      else rgba.push(.036,.044,.042,fade*.265)
    }
    const w=tail?2:4
    if(k)for(let t=i;t<i+w-1;t++)index.push(t-w,t,t+1,t-w,t+1,t-w+1)
  }
  const geo=new THREE.BufferGeometry()
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
  geo.setAttribute('color',new THREE.Float32BufferAttribute(rgba,4))
  geo.setIndex(index)
  return geo
}

function spin(root,v,dt,motion){
  const {blades}=root.userData
  // Cap the phase advance to avoid apparently reversing the four-blade
  // rotor in slow frames. Never spin an empty parked helicopter.
  const speed=motion?clamp(v.throttle):0
  for(const [i,b] of blades.entries()){
    const a=i?'z':'y'
    if(speed>0)b.rotation[a]=(b.rotation[a]+Math.min(.717,dt*speed*(i?46:20)))%(Math.PI*2)
    b.children[0].visible=speed>.42
  }
}

// One body draw per aircraft, including the Kestrel's fixed-pod racks.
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
      const discs=data.discs?.map(({data,pivot},i)=>({geo:geometry(data),pivot,arc:sweep(i===1)}))
      this.models.set(key,{body:geometry(data.body),props:data.props,hullCount:data.hullCount,discs})
    }
    const {body,props,discs}=this.models.get(key)
    const mesh=model(body,view.mat)
    mesh.userData.frame=this.models.get(key)
    mesh.userData.props=[]
    if(discs){
      this.blur??=new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:THREE.DoubleSide})
      mesh.userData.blades=discs.map(({geo,pivot,arc})=>{
        const blade=model(geo,view.mat),trail=new THREE.Mesh(arc,this.blur)
        blade.position.fromArray(pivot)
        trail.visible=false
        blade.add(trail)
        mesh.add(blade)
        return blade
      })
      mesh.userData.mount=new MountView(mesh,v,view.mat)
    }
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
      const rotationLift=d.rotor?0:Math.max(0,Math.sin(v.pitch)*d.length*.058)
      view.pos(v.p,v.y+rotationLift,root.position)
      root.rotation.set(v.bank,Math.PI/2-v.yaw,v.pitch,'YZX')
      if(d.rotor){
        spin(root,v,dt,view.settings?.motion!==false)
        const mount=root.userData.mount
        if(g.gunner?.sight&&g.gunner.id===v.id&&!g.photo)mount.hide()
        else mount.sync(v,view.settings,pilot||dist2(v.p,g.p)<56**2,v,dt)
        continue
      }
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
  let pitch=clamp(g.pitch,-.64,1.14),yaw=g.camYaw,nose=v.nose,p,y
  // The nose camera is fixed to the fuselage. Probe for terrain and
  // obstructions behind the aircraft only when using the chase camera.
  if(!nose){
    const start=v.y+d.axis+d.height*.29
    // Put the horizon behind the target rather than behind the tail boom.
    // The entire offset travels through the ordinary chase collision cast.
    const shoulder=d.rotor&&v.mount?clamp((v.agl||0)/8)*clamp((cam.aspect||1)/1.2):0
    const goal=add(add(v.p,facing(yaw),-reach*Math.cos(pitch)),right(yaw),shoulder*5.6)
    const height=Math.max(g.space.height(goal)+.91,start+Math.sin(pitch)*reach+shoulder*3.15)
    const clear=v.airborne&&v.agl>(d.rotor?45:d.height*2)?1:g.space.cast(v.p,start,goal,height,.21,v.id)
    const t=Math.max(0,clear-.023)
    nose=reach*t<d.length*.63
    if(!nose){
      p=lerp(v.p,goal,t)
      y=start+(height-start)*t
      yaw-=Math.atan2(shoulder*5.6*t,reach*t+32)
      pitch+=Math.atan2(shoulder*4.58*t,reach*t+32)
    }
  }
  if(nose){
    const offset=d.rotor?d.nose+.16:d.length*.511
    p=add(v.p,v.u,offset)
    y=v.y+d.axis+d.body*.278+Math.sin(v.pitch)*offset
    if(!v.nose)pitch=.088-v.pitch
  }
  view.eyeBlend=0;view.lastHeight=undefined;view.camDistance=reach
  view.pressure=view.screen.focus.value=0
  view.screen.portraitLens.value.set(4,0)
  view.pos(p,y,cam.position)
  cam.rotation.set(-pitch,-yaw,view.settings.motion===false?0:-v.bank*(nose?.82:.19),'YXZ')
  cam.fov=clamp(view.settings.fov+(nose?8:0),44,101)
  cam.updateProjectionMatrix();cam.updateMatrixWorld()
  u.lampOrigin.value.copy(cam.position)
  const axis=cam.getWorldDirection(u.lampAxis.value)
  g.aim={p,y,axis:axis.toArray(),fov:cam.fov,aspect:cam.aspect}
  u.lightOn.value=0
  view.particles.visible=u.rain.value-u.snow.value>.033
}
