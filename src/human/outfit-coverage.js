// Inspect the actual post-skin triangles in an orthographic depth buffer.
// The same projection is used for the full body silhouette and the clothed
// draw. The diagnostic uses flat region colours and never exports the body.
export function projectSkin(input,indices,weights,palette,angle){
  const points=new Float32Array(input.length)
  const c=Math.cos(angle),s=Math.sin(angle)
  for(let i=0,k=0;i<input.length;i+=3,k+=4){
    let x=0,y=0,z=0
    const u=input[i],v=input[i+1],w=input[i+2]
    for(let q=k;q<k+4;q++){
      const weight=weights[q]
      if(!weight)continue
      const j=indices[q]*16,p=palette
      x+=weight*(p[j]*u+p[j+4]*v+p[j+8]*w+p[j+12])
      y+=weight*(p[j+1]*u+p[j+5]*v+p[j+9]*w+p[j+13])
      z+=weight*(p[j+2]*u+p[j+6]*v+p[j+10]*w+p[j+14])
    }
    points[i]=c*x-s*z;points[i+1]=y;points[i+2]=s*x+c*z
  }
  return points
}

export function inspectCoverage(core,rig,pose,fit,{width=256,height=368,angle=0,protectedAt=coreCoverage,trace=false}={}){
  if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<1||height<1||
    width>2048||height>2048||!Number.isFinite(angle))throw Error('Invalid coverage frame')
  const count=width*height
  const zbuf=new Float32Array(count).fill(-Infinity)
  const target=new Uint8Array(count),result=new Uint8Array(count)
  const pixels=new Uint8Array(count*3)
  // Attribute a sample only after the final depth test. Another layer
  // may cover it. Ordinary batch checks skip this extra buffer.
  const source=trace?new Uint32Array(count):null
  const m=pose.skeleton.boneMatrices
  const body=projectSkin(pose.positions,rig.indices,rig.weights,m,angle)
  let lo=Infinity,hi=-Infinity,left=Infinity,right=-Infinity
  for(let i=0;i<13380*3;i+=3){
    left=Math.min(left,body[i]);right=Math.max(right,body[i])
    lo=Math.min(lo,body[i+1]);hi=Math.max(hi,body[i+1])
  }
  const scale=.86*Math.min(width/(right-left),height/(hi-lo))
  const ox=width*.5-scale*(left+right)*.5,oy=height*.5+scale*(lo+hi)*.5
  function draw(points,index,kind,color){
    for(let j=0;j<index.length;j+=3){
      let i=index[j],k=index[j+1],l=index[j+2]
      if(!kind){i=core.vertex[i];k=core.vertex[k];l=core.vertex[l]}
      const a=i*3,b=k*3,c=l*3
      const x=ox+scale*points[a],y=oy-scale*points[a+1],z=points[a+2]
      const u=ox+scale*points[b]-x,v=oy-scale*points[b+1]-y,w=points[b+2]-z
      const p=ox+scale*points[c]-x,q=oy-scale*points[c+1]-y,r=points[c+2]-z
      const det=u*q-p*v
      if(Math.abs(det)<1e-6)continue
      const x0=Math.max(0,Math.ceil(x+Math.min(0,u,p))),x1=Math.min(width-1,Math.floor(x+Math.max(0,u,p)))
      const y0=Math.max(0,Math.ceil(y+Math.min(0,v,q))),y1=Math.min(height-1,Math.floor(y+Math.max(0,v,q)))
      const hide=!kind&&fit.hidden[i]&&fit.hidden[k]&&fit.hidden[l]
      const rest=core.base
      const shade=.52+.48*Math.abs(det)/Math.hypot(det,scale*(v*r-w*q),scale*(w*p-u*r))
      const red=shade*(color?color.getX(i)**.45*255:206)
      const green=shade*(color?color.getY(i)**.45*255:159)
      const blue=shade*(color?color.getZ(i)**.45*255:124)
      for(let py=y0;py<=y1;py++)for(let px=x0;px<=x1;px++){
        const dx=px-x,dy=py-y
        const t=(dx*q-dy*p)/det,s=(dy*u-dx*v)/det
        if(t<0||s<0||s+t>1)continue
        const at=py*width+px
        if(!kind)target[at]=1
        if(hide)continue
        const d=z+t*w+s*r
        if(d<zbuf[at])continue
        zbuf[at]=d
        // A reduced triangle can span a knee or a neckline. Test the
        // interpolated rest position at this sample, never just a corner.
        const h=1-t-s
        result[at]=kind||(protectedAt(
          h*rest[a]+t*rest[b]+s*rest[c],
          h*rest[a+1]+t*rest[b+1]+s*rest[c+1],
          h*rest[a+2]+t*rest[b+2]+s*rest[c+2])?2:1)
        if(source&&result[at]===2)source[at]=j
        pixels[3*at]=red;pixels[3*at+1]=green;pixels[3*at+2]=blue
      }
    }
  }
  draw(body,core.index,0)
  for(const group of [fit.group,fit.gear?.group])if(group)for(const mesh of group.children){
    const g=mesh.geometry,a=g.attributes
    const points=projectSkin(a.position.array,a.skinIndex.array,a.skinWeight.array,m,angle)
    draw(points,g.index.array,3,a.color)
  }
  const counts=trace?new Map():null
  let gaps=0,leaks=0,area=0
  for(let i=0;i<count;i++){
    if(target[i])area++
    if(result[i]===2){
      if(source)counts.set(source[i],(counts.get(source[i])||0)+1)
      leaks++;pixels.set([255,48,149],i*3)
    }
    if(!result[i]){
      if(target[i])gaps++
      pixels.set(target[i]?[255,207,48]:[32,37,43],i*3)
    }
  }
  const out={pixels,width,height,gaps,leaks,area}
  if(trace){
    out.contacts=Array.from(counts,([j,samples])=>({
      samples,triangle:j/3,vertices:[0,1,2].map(k=>core.vertex[core.index[j+k]])
    })).sort((a,b)=>b.samples-a.samples||a.triangle-b.triangle)
  }
  return out
}

// Common protected areas inside the opaque foundation layers. Coordinates
// refer to the HM08 source, so these checks survive changes of proportion.
export function coreCoverage(x,y,z){
  return (y>.38&&y<.465&&Math.abs(x)<.116&&z>.04)||
    (y>-.046&&y<.036&&Math.abs(x)<.125)
}
