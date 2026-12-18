import {BufferAttribute,BufferGeometry,Vector3} from 'three'
import {region} from './injury.js'

// All patterns are cut in millimetres in the armature's original bind
// frame. The same two joint indices and blend describe cloth and skin.
// Parts have separate material IDs even where they share an edge.
export const panel={
  skin:1,lip:2,brow:3,iris:4,eye:5,line:6,hair:7,nail:8,tooth:9,
  tunic:10,arm:11,cuff:12,collar:13,lapel:14,seat:15,leg:16,
  shoe:17,sole:18,welt:19,lace:20,cuffTurn:21,fly:22,lining:23,apron:24,palm:25,neck:26,webbing:27,
  harness:28,sling:29,coat:30,placket:31,ear:32
}
export const v=(x=0,y=0,z=0)=>new Vector3(x,y,z)
export const signed=(x,r)=>Math.sign(x)*Math.abs(x)**r
export const ring=(n,fn)=>Array.from({length:n},(_,i)=>{
  const t=i*Math.PI*2/n
  return fn(Math.sin(t),Math.cos(t),i)
})
export const mix=(a,b,t)=>a+(b-a)*t

export class Form{
  constructor(sk,model,lod){
    this.model=model
    this.lod=lod
    this.close=lod===0
    this.far=lod===2
    this.joints={}
    this.anchor={}
    this.mask=sk.bones.map(({name},i)=>{
      this.joints[name]=i
      this.anchor[name]=v().setFromMatrixPosition(sk.boneInverses[i].clone().invert()).multiplyScalar(1000)
      return region(name)
    })
    this.points=[];this.normals=[];this.uv=[];this.ink=[];this.rig=[]
    this.triangles=[]
  }
  count(high,middle,low){return this.close?high:this.far?low:middle}
  bone(a,b=a,t=0,mask=this.mask[this.joints[t>.5?b:a]]){
    return [this.joints[a],this.joints[b],t,mask]
  }
  pin(p,b,part,shade=1,x=0,y=0,side=0){
    const index=this.points.length
    this.points.push(p)
    this.normals.push(v())
    this.uv.push(x,y)
    if(this.ink)this.ink.push(part,shade,side)
    this.rig.push(b[0],b[1],b[2],b[3])
    return index
  }
  fan(ids,normal){
    for(let i=2;i<ids.length;i++)this.triangles.push(ids[0],ids[i-1],ids[i])
    if(normal)for(const i of ids)this.normals[i].copy(normal)
  }
  join(a,b,open=false,skip){
    for(let i=0;i<a.length-(open?1:0);i++){
      if(skip&&skip(i))continue
      const j=(i+1)%a.length
      // Both halves use the new course as the provoking vertex for
      // flat material IDs. A cuff or welt never cuts a diagonal seam.
      this.triangles.push(a[j],a[i],b[i],a[j],b[i],b[j])
    }
  }
  // Closed contour sections can be swept along any limb. Face each
  // normal away from the section centre, including mirrored hems and
  // fingers. Ring order follows the artist's drawing on either hand.
  loft(rows,caps=3,skip){
    const p=this.points
    for(let r=0;r<rows.length;r++){
      const row=rows[r],n=row.length
      const prev=rows[r-1]||row,next=rows[r+1]||row
      const center=v(),axis=v(),tangent=v(),out=v()
      for(const i of row)center.add(p[i])
      center.multiplyScalar(1/n)
      for(let k=0;k<n;k++){
        const i=row[k]
        axis.subVectors(p[next[k]],p[prev[k]])
        tangent.subVectors(p[row[(k+1)%n]],p[row[(k+n-1)%n]])
        out.subVectors(p[i],center)
        const normal=this.normals[i].crossVectors(axis,tangent)
        if(normal.dot(out)<0)normal.negate()
        if(normal.lengthSq()<1e-12)normal.copy(out)
        normal.normalize()
      }
      if(r)this.join(prev,row,false,skip&&((k)=>skip(r,k)))
    }
    if(caps&1)this.fan(rows[0])
    if(caps&2)this.fan(rows.at(-1))
    return rows
  }
  finish(includeRig=true){
    const geo=new BufferGeometry()
    const put=(name,list,size)=>geo.setAttribute(name,new BufferAttribute(Float32Array.from(list),size))
    const vectors=(name,list,scale)=>{
      const data=new Float32Array(list.length*3)
      for(let i=0;i<list.length;i++)list[i].multiplyScalar(scale).toArray(data,i*3)
      geo.setAttribute(name,new BufferAttribute(data,3))
    }
    vectors('position',this.points,.001)
    vectors('normal',this.normals,1)
    put('uv',this.uv,2)
    if(this.ink)put('dyed',this.ink,3)
    if(includeRig)put('rigJoints',this.rig,4)
    geo.setIndex(this.triangles)
    return geo
  }
}
