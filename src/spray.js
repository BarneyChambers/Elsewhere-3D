import {BufferGeometry,BufferAttribute,DynamicDrawUsage,Points,Sphere,ShaderMaterial} from 'three'
import {clamp,roll} from './geo.js'
import {wakePower} from './wake.js'

export const sprayCapacity=768

// A suspended droplet and its softer vapour share one point batch. Lit
// spray belongs in the world pass, behind the HUD and ahead of the film.
const vertexShader=`
  attribute vec2 mist;
  uniform float screenHeight,day,moonlight,directSun;
  uniform vec3 tintSun;
  varying vec4 colour;
  void main(){
    vec4 point=modelViewMatrix*vec4(position,1.);
    gl_Position=projectionMatrix*point;
    float d=max(.084,-point.z);
    float span=mist.x*screenHeight*projectionMatrix[1][1]*.5/d;
    gl_PointSize=clamp(span,1.,19.);
    float alpha=mist.y*min(1.,span)*smoothstep(.32,1.18,d)*(1.-smoothstep(27.,54.,d));
    vec3 sky=vec3(.12,.19,.26)*(.72+moonlight)+vec3(.49,.55,.55)*day;
    colour=vec4(sky+tintSun*.351*directSun,alpha);
  }
`
const fragmentShader=`
  varying vec4 colour;
  void main(){
    vec2 uv=gl_PointCoord*2.-1.;
    float radial=max(.0,1.-dot(uv,uv));
    float alpha=colour.a*radial*radial;
    gl_FragColor=vec4(colour.rgb,alpha);
  }
`
const dynamic=width=>new BufferAttribute(new Float32Array(sprayCapacity*width),width).setUsage(DynamicDrawUsage)

function create(view){
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',dynamic(3))
  geometry.setAttribute('mist',dynamic(2))
  geometry.boundingSphere=new Sphere()
  const {screenHeight,day,moonlight,tintSun,directSun}=view.uniforms
  const material=new ShaderMaterial({
    uniforms:{screenHeight,day,moonlight,tintSun,directSun},
    vertexShader,fragmentShader,transparent:true,depthWrite:false
  })
  const points=new Points(geometry,material)
  view.scene.add(points)
  return points
}

function release(particle,b,g,t,age,power,seq){
  const seed=g.seedInt+seq*13
  const side=roll(seed,1)>.5?1:-1
  const stern=roll(seed,2)>.82
  const mist=roll(seed,3)>.81
  const sign=b.v<0?-1:1,plan=b.plan
  const u=b.u[0],v=b.u[1]
  const axial=sign*plan.length*(stern?-.465:.133+.127*roll(seed,4))
  const width=side*plan.beam*(stern?.058+.139*roll(seed,5):.38+.093*roll(seed,5))
  const forward=axial-age*b.v
  const across=width-age*(b.drift||0)
  const slope=Math.abs(b.spin||0)*plan.length*.17
  const turn=clamp(1+side*(b.spin||0),.56,1.34)
  const splash=(stern?.32:1)*power*turn
  const horizontal=side*(.49+(1.31+2.97*roll(seed,6))*splash+slope)
  const longitudinal=b.v*(stern?-.07:.28+.41*roll(seed,7))
  const vertical=.523+(.7+3.57*roll(seed,8)**1.55)*splash+clamp(b.heave||0,-.38,.79)
  const wind=mist?.147:.048
  particle.start=t-age
  particle.x=b.p[0]+u*forward-v*across
  particle.z=b.p[1]+v*forward+u*across
  particle.y=b.y+.079+Math.sin(b.pitch||0)*axial+Math.sin(b.roll||0)*width
  particle.vx=longitudinal*u-horizontal*v+(g.localWeather?.wind?.[0]||0)*wind
  particle.vz=longitudinal*v+horizontal*u+(g.localWeather?.wind?.[1]||0)*wind
  particle.vy=vertical
  particle.ttl=clamp(2*vertical/9.81,.091,.93)
  particle.radius=(mist?.095:.018)*(.64+roll(seed,9)**1.45*2.31)*(.67+.57*power)
  particle.alpha=(mist?.41:1)*(.59+.41*roll(seed,10))
}

export class Spray{
  constructor(){this.clear()}
  clear(){
    if(this.points){
      this.points.removeFromParent()
      this.points.geometry.dispose()
      this.points.material.dispose()
    }
    this.points=null;this.pool=null
    this.cursor=this.count=this.carry=this.seq=0
    this.id=this.time=null
  }
  update(view,g){
    const b=g.helm,t=g.time
    const enabled=view.quality>0&&view.settings.motion!==false
    if(!enabled||this.time!=null&&(t<this.time||t-this.time>.51||b&&b.id!==this.id))this.clear()
    if(!enabled)return
    const power=wakePower(b)
    if(power>.17&&!this.points){
      this.pool=Array.from({length:sprayCapacity},()=>({start:-Infinity}))
      this.points=create(view)
      this.id=b.id
    }
    if(!this.points)return
    const dt=this.time==null?0:t-this.time
    this.time=t
    if(power>.17&&dt>0){
      this.carry+=dt*power*power*(view.quality===2?1040:427)
      const n=Math.floor(this.carry)
      this.carry-=n
      for(let i=0;i<n;i++){
        release(this.pool[this.cursor],b,g,t,dt*(1-(i+.5)/n),power,this.seq++)
        this.cursor=(this.cursor+1)%sprayCapacity
      }
    }
    const geo=this.points.geometry,{position,mist}=geo.attributes
    let count=0
    let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity,minY=Infinity,maxY=-Infinity
    for(let i=0;i<sprayCapacity;i++){
      const a=this.pool[i],age=t-a.start
      if(!(age<a.ttl))continue
      const f=age/a.ttl
      const x=a.x-view.origin[0]+age*a.vx,z=a.z-view.origin[1]+age*a.vz
      const y=a.y+age*(a.vy-4.905*age)
      minX=Math.min(minX,x);maxX=Math.max(maxX,x)
      minZ=Math.min(minZ,z);maxZ=Math.max(maxZ,z)
      minY=Math.min(minY,y);maxY=Math.max(maxY,y)
      position.setXYZ(count,x,y,z)
      mist.setXY(count++,a.radius*(.843+.47*f),a.alpha*(1-f*f))
    }
    this.count=count
    this.points.visible=count>0&&view.uniforms.immersion.value.x<.5
    if(!count&&power<=.17){this.clear();return}
    geo.setDrawRange(0,count)
    if(!count)return
    geo.boundingSphere.center.set((minX+maxX)*.5,(minY+maxY)*.5,(minZ+maxZ)*.5)
    geo.boundingSphere.radius=.58+.5*Math.hypot(maxX-minX,maxY-minY,maxZ-minZ)
    for(const attribute of [position,mist]){
      attribute.clearUpdateRanges()
      attribute.addUpdateRange(0,count*attribute.itemSize)
      attribute.needsUpdate=true
    }
  }
}
