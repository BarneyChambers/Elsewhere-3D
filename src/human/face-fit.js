import {weightUnit} from './outfit-pack.js'

const sat=x=>Math.min(1,Math.max(0,x))
const upper=3*474,lower=3*493
const brows=1,lashes=2,beard=4
const moving={brows,lashes,beard}

// The renderer may not have consumed the last upload yet. Preserve both
// full refits and other dirty parts of this same hair or mouth batch.
function upload(attr,start,count){
  for(const range of attr.updateRanges){
    if(range.start<=start&&range.start+range.count>=start+count)return
  }
  attr.addUpdateRange(start,count)
}

export function faceSpan(item,start){
  const dynamic=moving[item.slot]||item.slot==='mouth'
  return {item,start,rest:dynamic?new Float32Array(item.vertices*3):null}
}

// Restore the bite slightly below the upper lip margin. Darken deep
// surfaces and the back of the tongue in linear colour before lighting.
export function fitMouth(span,attr,base,scale,rewrite){
  const {item,start}=span,teeth=item.id==='teeth'
  const p=attr.position.array,c=attr.color.array
  for(let i=0,k=start*3;i<item.vertices;i++,k+=3){
    if(rewrite){
      p[k+1]-=.0026*scale
      if(item.zone[i])p[k+2]-=.002*scale
    }
    const z=rewrite?p[k+2]:span.rest[3*i+2]
    const depth=(base[upper+2]-z)/scale
    const occlusion=teeth?.17+.83*sat((.043-depth)/.032):.09+.46*sat((.043-depth)/.027)
    c[k]=Math.round(c[k]*occlusion)
    c[k+1]=Math.round(c[k+1]*occlusion)
    c[k+2]=Math.round(c[k+2]*occlusion)
  }
}

export function resetFace(batch,base,scale){
  batch.base=base
  batch.scale=scale
  if(batch.name==='hair'){
    batch.expression={}
    batch.manualBlink=0
  }else if(batch.name==='mouth'){
    const attr=batch.mesh.geometry.attributes.normal
    batch.angle=batch.tongue=0
    batch.mesh.visible=true
    batch.mesh.material.color.setScalar(.063)
    for(const span of batch.spans){
      const offset=span.start*3
      span.normals??=new Float32Array(span.rest.length)
      span.normals.set(attr.array.subarray(offset,offset+span.rest.length))
    }
  }
}

// Apply the same signed attachment weights to animated offsets as to the
// permanent fit. Beard cards share one root across their four vertices.
function follow(span,p,base,posed){
  const {item,start,rest}=span,{ref,blend}=item
  const step=item.slot==='beard'?4:1
  for(let i=0,k=0;i<item.vertices;i+=step,k+=3*step){
    const u=blend[i*2]/weightUnit,v=blend[i*2+1]/weightUnit,w=1-u-v
    const a=ref[k]*3,b=ref[k+1]*3,c=ref[k+2]*3
    for(let d=0;d<3;d++){
      const delta=u*(posed[a+d]-base[a+d])+v*(posed[b+d]-base[b+d])+w*(posed[c+d]-base[c+d])
      for(let j=k+d;j<k+3*step;j+=3)p[start*3+j]=rest[j]+delta
    }
  }
}

export function followFeatures(batch,blink,face,points){
  if(!batch)return
  const {base,expression,scale}=batch
  let dirty=0
  const weights=face?.weights
  const manual=weights&&points?0:blink
  if(batch.manualBlink!==manual)dirty|=lashes
  batch.manualBlink=manual
  // Compare the scalar channels before touching any vertex data.
  for(const id in weights)if(!(id in expression))expression[id]=0
  for(const id in expression){
    const v=weights?.[id]||0
    if(expression[id]===v)continue
    expression[id]=v
    if(id.startsWith('eye-')||id==='eyebrows-right-up')dirty|=brows|lashes
    else if(id.startsWith('eyebrows-')||id==='nose-compression')dirty|=brows
    else dirty|=beard
  }
  if(!dirty)return
  const attr=batch.mesh.geometry.attributes.position,p=attr.array
  let changed=false
  for(const span of batch.spans){
    const {start,item,rest}=span
    if(!(moving[item.slot]&dirty))continue
    if(points)follow(span,p,base,points)
    else{
      // Geometry-only callers may not have an animated HM08 surface.
      p.set(rest,3*start)
      if(item.slot==='lashes')for(let i=0,k=start*3;i<item.vertices;i++,k+=3){
        p[k+1]+=scale*manual*(item.zone[i]?-.009:.0028)
        p[k+2]+=scale*manual*.0012
      }
    }
    upload(attr,3*start,rest.length)
    changed=true
  }
  if(changed)attr.needsUpdate=true
}

// Rotate the entire lower row about a single mandibular hinge. Lip
// protrusion need not imply a wide jaw. Read the actual lower margin
// instead of estimating opening from a single speech coefficient.
export function followMouth(batch,jaw,tongue,points){
  if(!batch)return
  const {base,scale,mesh}=batch
  const drop=points?Math.max(0,base[lower+1]-points[lower+1]):.031*scale*jaw
  const angle=Math.min(.36,drop*10.7/scale)
  const opening=points?Math.min(points[upper+1],points[3*520+1])-Math.max(points[lower+1],points[3*540+1]):drop
  // Cull the occluded inner geometry at lip contact. Ambient spill fades
  // in with the aperture so enamel cannot flash white at the release.
  mesh.visible=!points||opening>.00018*scale
  const exposure=points?sat((opening/scale-.001)/.021):jaw
  mesh.material.color.setScalar(.063+.63*Math.sqrt(exposure))
  if(angle===batch.angle&&tongue===batch.tongue)return
  const {position,normal}=mesh.geometry.attributes,p=position.array,n=normal.array
  const sin=Math.sin(angle),cos=Math.cos(angle)
  const hy=base[upper+1]+.033*scale,hz=base[upper+2]-.095*scale
  for(const {start,item,rest,normals} of batch.spans){
    const soft=item.id==='tongue'
    if(!soft&&angle===batch.angle)continue
    for(let i=0,k=0,j=start*3;i<item.vertices;i++,k+=3,j+=3){
      if(!item.zone[i])continue
      const y=rest[k+1]-hy,z=rest[k+2]-hz
      const tip=soft?sat((rest[k+2]-base[lower+2]+.054*scale)/(.032*scale))*tongue:0
      p[j+1]=hy+y*cos-z*sin+tip*(.008*scale+.12*drop)
      p[j+2]=hz+y*sin+z*cos+tip*.005*scale
      n[j+1]=normals[k+1]*cos-normals[k+2]*sin
      n[j+2]=normals[k+1]*sin+normals[k+2]*cos
    }
    upload(position,3*start,rest.length)
    upload(normal,3*start,rest.length)
  }
  batch.angle=angle
  batch.tongue=tongue
  position.needsUpdate=normal.needsUpdate=true
}
