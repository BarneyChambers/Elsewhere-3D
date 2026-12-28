import {Vector3} from 'three'
import {fitted} from './outfit-geometry.mjs'

// Build continuous bindings from each open edge of the cut garment.
// Each new loop inherits its own neighbouring skin supports exactly.
export function trim(item,base){
  const {obj,shape,select}=item
  const p=fitted(base,shape),count=p.length,edges=new Map()
  for(const face of obj.faces)if(select(face[0][0]))for(let j=0;j<face.length;j++){
    const [a,t]=face[j],[b,r]=face[(j+1)%face.length]
    const key=Math.min(a,b)*65536+Math.max(a,b)
    if(!edges.delete(key))edges.set(key,[a,b,t,r])
  }
  const next=new Map([...edges.values()].map(edge=>[edge[0],edge]))
  if(next.size!==edges.size)throw Error('Unordered jersey opening on '+item.id)
  const tones=[],angle=new Vector3(),q=new Vector3(),axis=new Vector3(),v=new Vector3()
  const factor=[0,1,2].map(i=>10*shape.scale[i*3+2]/Math.abs(base[shape.scale[i*3]][i]-base[shape.scale[i*3+1]][i]))
  while(next.size){
    const start=next.keys().next().value,ring=[],center=new Vector3()
    let i=start
    do{
      const edge=next.get(i)
      if(!edge)throw Error('Open jersey seam')
      next.delete(i)
      ring.push(edge)
      center.add(q.fromArray(p[i]))
      i=edge[1]
    }while(i!==start)
    center.multiplyScalar(1/ring.length)
    const arm=Math.abs(center.x)>1.16,collar=!arm&&center.y>5
    if(!collar&&!arm)continue
    if(collar)axis.set(0,1,-.11).normalize()
    else if(item.id==='vest')axis.set(Math.sign(center.x),-.22,.06).normalize()
    else axis.set(Math.sign(center.x)*.71,-.71,.23).normalize()
    // Distances in source decimetres. The last fold is a dark inner lining.
    const profile=collar?
      [[0,0,180],[.024,.031,248],[.089,.032,236],[.105,.019,254],[.102,-.008,155],[.063,-.028,102]]:
      [[0,0,157],[.014,.018,255],[.054,.017,221],[.064,.008,250],[.062,-.017,127]]
    const rows=[]
    for(const [a] of ring){
      angle.fromArray(p[a]).sub(center)
      angle.addScaledVector(axis,-angle.dot(axis)).normalize()
      const indices=[]
      for(const [out,radius,tone] of profile){
        const row=shape.rows[a].slice()
        v.copy(axis).multiplyScalar(out).addScaledVector(angle,radius)
        for(let j=0;j<3;j++)row[6+j]+=v.getComponent(j)*factor[j]
        indices.push(shape.rows.length)
        tones[shape.rows.length]=tone
        shape.rows.push(row)
      }
      rows.push(indices)
    }
    for(const [j,[,,t,r]] of ring.entries()){
      const a=rows[j],b=rows[(j+1)%ring.length]
      for(let k=0;k<a.length-1;k++){
        obj.faces.push([[b[k],r],[a[k],t],[a[k+1],t],[b[k+1],r]])
      }
    }
  }
  item.select=i=>i>=count||select(i)
  item.zone=i=>tones[i]??0
}
