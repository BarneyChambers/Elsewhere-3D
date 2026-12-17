import * as T from 'three'
import {assemble} from '../../src/coach/assembly.js'
import {draft} from '../../src/coach/plan.js'
import {orderVehicle} from '../../src/coach/catalogue.js'
import {patina,transfers,stateTable,writeState} from '../../src/coach/finish.js'
import {motorVertex,motorFragment} from '../../src/coach/shader.js'
import {joint} from '../../src/coach/mesh.js'
import {doorRotation,swingPoint} from '../../src/coach/mounts.js'

const vertex=motorVertex+`
attribute vec2 surfaceData;
varying vec3 vp,vn,vc;
varying vec2 st;
flat varying int matID;
void main(){
  vec3 p=position,n=normal;
  coachIndex=0;
  if(!coachMotion(p,n)){gl_Position=vec4(3.,3.,3.,1.);return;}
  vp=p;vn=n;st=uv;
  uint v=uint(surfaceData.y);
  vc=vec3(float(v>>16u),float((v>>8u)&255u),float(v&255u))/255.;
  matID=int(surfaceData.x+.001);
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`
const fragment=`
uniform float time,shade;
varying vec3 vp,vn,vc;
varying vec2 st;
flat varying int matID;
`+motorFragment+`
void main(){
  vec3 ray=normalize(vp-cameraPosition);
  vec3 n=normalize(cross(dFdx(vp),dFdy(vp)));
  vec3 albedo=vc;
  float gloss=.035,spec=.029,emissive=0.,opacity=1.,ao=1.;
  finishCoach(matID,st,n,ray,albedo,gloss,spec,emissive,opacity,ao);
  vec3 sun=normalize(vec3(.615,.894,-.364));
  vec3 left=normalize(vec3(.521,.61,.728));
  float key=max(0.,dot(n,sun));
  float fill=max(0.,dot(n,left));
  vec3 back=normalize(vec3(-.74,.37,-.49));
  float rim=max(0.,dot(back,n));
  vec3 sky=mix(vec3(.42,.378,.351),vec3(.699,.773,.853),.48+n.y*.46);
  vec3 lit=sky*.819+vec3(.459,.412,.382)*key+vec3(.229,.228,.238)*fill+vec3(.225,.247,.287)*rim;
  vec3 reflected=reflect(ray,n);
  float fr=pow(1.-abs(dot(n,ray)),3.);
  float bar=1.-smoothstep(.015,.192,abs(reflected.y-.672));
  float box=smoothstep(.636,.987,dot(reflected,normalize(vec3(.412,.349,.84))));
  float edge=smoothstep(.56,.956,dot(reflected,normalize(vec3(-.68,.481,-.43))));
  vec3 surface=mix(lit,lit*vec3(.48,.54,.631),shade);
  vec3 col=albedo*ao*surface;
  col+=gloss*(vec3(.766,.799,.839)*(.247*bar+.32*box+.252*edge+.421*fr)+.055);
  col+=spec*vec3(1.,.96,.866)*pow(max(0.,dot(reflected,sun)),31.)*.381;
  col-=.69*max(vec3(0.),col-.817);
  if(emissive>0.)col=albedo*emissive;
  gl_FragColor=vec4(col,opacity);
}`
function shadows(){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=256
  const ctx=canvas.getContext('2d')
  const radial=ctx.createRadialGradient(128,128,0,128,128,128)
  for(const [t,a] of [[0,1],[.34,.85],[.67,.338],[.9,.046],[1,0]])radial.addColorStop(t,'rgba(255,255,255,'+a+')')
  ctx.fillStyle=radial;ctx.fillRect(0,0,256,256)
  return new T.CanvasTexture(canvas)
}
export class Studio{
  constructor(canvas){
    this.gl=new T.WebGLRenderer({canvas,alpha:true,antialias:true,preserveDrawingBuffer:true,powerPreference:'high-performance'})
    this.gl.setClearColor(0,0)
    this.scene=new T.Scene()
    this.camera=new T.PerspectiveCamera(23,1,.05,160)
    this.table=stateTable()
    this.ink={coachData:{value:this.table},coachPatina:{value:patina()},coachTransfers:{value:transfers()},time:{value:0},shade:{value:0}}
    const material=glass=>new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,uniforms:this.ink,
      defines:{MOTOR:1,...(glass?{MOTOR_GLASS:1}:{})},side:T.DoubleSide,
      transparent:glass,depthWrite:!glass,forceSinglePass:true})
    this.solid=material(false)
    this.glass=material(true)
    this.ground=new T.Group()
    this.scene.add(this.ground)
    this.shade=shadows()
    this.quad=new T.PlaneGeometry()
    this.ps=[]
    this.box=new T.Box3()
    this.center=new T.Vector3()
    this.loaded=[]
    this.options={}
  }
  contact(p){
    const planes=this.ground.children
    let n=0
    const stamp=(x,z,l,w,a)=>{
      let b=planes[n++]
      if(!b){
        const mat=new T.MeshBasicMaterial({map:this.shade,color:0x181917,transparent:true,depthWrite:false})
        b=new T.Mesh(this.quad,mat);b.rotation.x=-Math.PI/2;b.renderOrder=-1
        this.ground.add(b)
      }
      b.scale.set(l,w,1);b.position.set(x,.001,z)
      b.material.opacity=a;b.visible=true
    }
    const {L,w,axles,radius,track}=p
    stamp(-.086,-.057,L*1.46,w*4.16,.327)
    for(let j=-1;j<=1;j++)stamp(L*.222*j,0,.765*L,2.97*w,.581)
    for(const x of axles){
      const r=(x<0?p.rearRadius:p.frontRadius)??radius
      for(const side of p.key==='trike'&&x>0?[0]:[-1,1]){
        stamp(x,track*side,2.77*r,2.27*r,.899)
        stamp(x,track*side,1.17*r,1.33*r,1)
      }
    }
    for(;n<planes.length;n++)planes[n].visible=false
  }
  set(order,opts={}){
    for(const mesh of this.loaded){this.scene.remove(mesh);mesh.geometry.dispose()}
    this.loaded.length=0
    this.order=order
    const p=this.p=draft(order,{wreck:!!opts.wreck,street:opts.street})
    const {solid,glass}=assemble(p,opts.lod??0)
    this.triangles=0
    this.boundsKey=null
    for(const geo of [solid,glass]){
      if(!geo)continue
      const mesh=new T.Mesh(geo,geo===solid?this.solid:this.glass)
      this.loaded.push(mesh)
      this.scene.add(mesh)
      this.triangles+=geo.index.count/3
    }
    this.contact(p)
    this.options=opts
    this.update(opts)
    return p
  }
  frame(angle,rack,load){
    const key=[angle,rack,load].join('/')
    if(this.boundsKey===key)return
    this.boundsKey=key
    const point=new T.Vector3()
    const left=doorRotation(this.p.motion,-1,-angle),right=doorRotation(this.p.motion,1,angle)
    this.box.makeEmpty()
    for(const mesh of this.loaded){
      const {position,jointData:hinge}=mesh.geometry.attributes
      for(let i=0;i<position.count;i++){
        const type=hinge.getW(i)
        if(type===joint.carrier&&!rack||type===joint.load&&!load)continue
        point.fromBufferAttribute(position,i)
        if(type===joint.door&&angle){
          const x=hinge.getX(i),y=hinge.getY(i),z=hinge.getZ(i)
          const [a,b,c]=swingPoint(point.x-x,point.y-y,point.z-z,z<0?left:right)
          point.set(x+a,y+b,z+c)
        }
        this.box.expandByPoint(point)
      }
    }
    this.box.getCenter(this.center)
    this.center.y=Math.min(this.center.y,Math.max(this.p.payload.top,this.p.roof)*.533)
  }
  update(opts={}){
    Object.assign(this.options,opts)
    const {angle=0,steer=0,lights=false,weather,spin=0,load=false,rack=false,shade=0,brake=false,damage=false}=this.options
    this.ink.shade.value=shade
    this.frame(angle,rack,load)
    const v={...orderVehicle(this.order),wheelAngle:steer,steer:steer*1.6,travel:spin,headlights:lights,rack,brake,
      dirt:weather==='mud'?[.888,.723,0,0]:weather==='snow'?[.21,.28,.95,.92]:null,
      dents:damage?[.426,.35,.28,.417]:null}
    writeState(this.table.image.data,0,this.p,v,{running:true,left:-angle,right:angle,loaded:load,
      wear:weather==='new'?.012:weather==='aged'?1.14:undefined})
    this.table.needsUpdate=true
    this.ground.visible=this.options.shadow!==false
    this.solid.wireframe=this.glass.wireframe=!!this.options.wire
  }
  draw(width,height,yaw=.954,pitch=.239,zoom=1,time=0,turntable=false){
    const {camera,center,box,gl}=this
    if(gl.domElement.width!==width||gl.domElement.height!==height)gl.setSize(width,height,false)
    camera.aspect=width/height
    camera.updateProjectionMatrix()
    const h=Math.tan(camera.fov*Math.PI/360)
    const dx=Math.cos(yaw)*Math.cos(pitch),dz=Math.sin(yaw)*Math.cos(pitch),dy=Math.sin(pitch)
    let distance=0
    for(const x of [box.min.x-center.x,box.max.x-center.x])for(const z of [box.min.z-center.z,box.max.z-center.z])for(const y of [box.min.y-center.y,box.max.y-center.y]){
      if(turntable){
        // Maximise the projection over all azimuths so a rotating model
        // stays at a fixed distance, even on a long coach or a limousine.
        const r=Math.hypot(x,z),c=Math.cos(pitch)
        const across=dy*y+r*Math.hypot(c,1/(h*camera.aspect))
        const up=dy*y+c*y/h+r*Math.abs(c-dy/h)
        const down=dy*y-c*y/h+r*Math.abs(c+dy/h)
        distance=Math.max(distance,across,up,down)
        continue
      }
      const depth=dx*x+dy*y+dz*z
      const u=Math.abs(x*Math.sin(yaw)-z*Math.cos(yaw))
      const v=Math.abs(y*Math.cos(pitch)-(x*Math.cos(yaw)+z*Math.sin(yaw))*Math.sin(pitch))
      distance=Math.max(distance,depth+Math.max(u/camera.aspect,v)/h)
    }
    distance*=1.071/zoom
    camera.position.set(dx,dy,dz).multiplyScalar(distance).add(center)
    camera.lookAt(center)
    this.ink.time.value=time
    this.gl.render(this.scene,camera)
  }
  dispose(){
    for(const m of this.loaded)m.geometry.dispose()
    for(const child of this.ground.children)child.material.dispose()
    this.solid.dispose();this.glass.dispose();this.quad.dispose();this.table.dispose()
    this.ink.coachTransfers.value.dispose();this.ink.coachPatina.value.dispose();this.shade.dispose()
    this.gl.dispose()
  }
}
