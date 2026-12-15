import * as T from 'three'
import {head,limbs} from './injury.js'

// The skin shader cuts halfway across each edge that spans two regions.
// Join those exact midpoints rather than placing generic covers on joints.
// Store the sparse edge list once, independent of each actor and frame.
export function seamLayout(geometry){
  const {position,rigJoints}=geometry.attributes
  const index=geometry.index
  const seams={}
  for(const bit of [...limbs,head]){
    const list=[],vertices=[],map=new Map()
    const vertex=i=>{
      if(!map.has(i)){
        map.set(i,vertices.length)
        vertices.push({
          p:new T.Vector3().fromBufferAttribute(position,i),
          a:rigJoints.getX(i)*16,b:rigJoints.getY(i)*16,f:rigJoints.getZ(i),
          pos:new T.Vector3()
        })
      }
      return vertices[map.get(i)]
    }
    for(let i=0;i<index.count;i+=3){
      let a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2)
      const x=rigJoints.getW(a)===bit,y=rigJoints.getW(b)===bit,z=rigJoints.getW(c)===bit
      if(x===y&&x===z)continue
      if(x===y)[a,c]=[c,a]
      else if(x===z)[a,b]=[b,a]
      list.push([vertex(a).pos,vertex(b).pos,vertex(c).pos])
    }
    seams[bit]={list,vertices}
  }
  return seams
}

const frame=new T.Matrix4(),world=new T.Matrix4()
const start=new T.Vector3(),end=new T.Vector3(),mid=new T.Vector3(),temp=new T.Vector3()
const maxFaces=16384
export class SkinSeams{
  constructor(view){
    const geometry=new T.BufferGeometry()
    this.vertices=new T.BufferAttribute(new Float32Array(maxFaces*9),3).setUsage(T.DynamicDrawUsage)
    geometry.setAttribute('position',this.vertices)
    const material=new T.ShaderMaterial({
      uniforms:view.uniforms,side:T.DoubleSide,
      vertexShader:`
        varying vec3 pt;
        varying float radius;
        void main(){
          pt=position;
          radius=gl_VertexID%3==0?0.:1.;
          gl_Position=projectionMatrix*viewMatrix*vec4(pt,1.);
        }
      `,
      fragmentShader:`
        varying vec3 pt;
        varying float radius;
        uniform vec3 sun;
        uniform float day,bleed;
        void main(){
          vec3 n=normalize(cross(dFdx(pt),dFdy(pt)));
          float light=.21+day*(.39+.43*max(0.,dot(n,sun)));
          float grain=fract(sin(dot(floor(pt*158.),vec3(4.723,7.12,11.51)))*286.538);
          float rim=smoothstep(.35,1.,radius+.2*(grain-.5));
          vec3 dye=mix(vec3(.097,.012,.009),vec3(.35,.026,.015),rim);
          dye=mix(vec3(.04,.048,.049),dye,bleed)*(.86+grain*.22);
          gl_FragColor=vec4(dye*light,1.);
        }
      `
    })
    material.uniforms={...view.uniforms,bleed:{value:1}}
    this.mesh=new T.Mesh(geometry,material)
    this.mesh.frustumCulled=false
    this.mesh.visible=false
    this.mesh.layers.enable(2)
    view.scene.add(this.mesh)
    this.layouts=new WeakMap()
    this.count=0
  }
  add(geometry,skin,matrix,mask){
    if(!this.layouts.has(geometry))this.layouts.set(geometry,seamLayout(geometry))
    const seams=this.layouts.get(geometry)
    world.copy(matrix)
    world.elements[3]=world.elements[7]=world.elements[11]=0
    for(const bit of [...limbs,head]){
      if(!(mask&bit))continue
      const {list,vertices}=seams[bit]
      if(!list.length||this.count+list.length*3>this.vertices.count)continue
      for(const {pos,p,a,b,f} of vertices){
        pos.copy(p).applyMatrix4(frame.fromArray(skin,a))
        if(f>.003)pos.lerp(temp.copy(p).applyMatrix4(frame.fromArray(skin,b)),f)
        pos.applyMatrix4(world)
      }
      mid.set(0,0,0)
      for(const [a,b,c] of list)mid.addScaledVector(a,2).add(b).add(c)
      mid.multiplyScalar(.25/list.length)
      for(const [a,b,c] of list){
        start.copy(a).lerp(b,.5)
        end.copy(a).lerp(c,.5)
        this.vertices.setXYZ(this.count++,mid.x,mid.y,mid.z)
        this.vertices.setXYZ(this.count++,start.x,start.y,start.z)
        this.vertices.setXYZ(this.count++,end.x,end.y,end.z)
      }
    }
  }
  flush(blood){
    this.mesh.visible=this.count>0
    if(!this.count)return
    this.mesh.material.uniforms.bleed.value=blood
    this.mesh.geometry.setDrawRange(0,this.count)
    this.vertices.clearUpdateRanges()
    this.vertices.addUpdateRange(0,this.count*3)
    this.vertices.needsUpdate=true
    this.count=0
  }
}
