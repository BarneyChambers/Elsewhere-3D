import {BufferAttribute,BufferGeometry,Group,Mesh,SkinnedMesh,SRGBColorSpace,Texture} from 'three'
import {faceSpan,fitMouth,followFeatures,followMouth,resetFace} from './face-fit.js'
import {updateNormals} from './outfit-normals.js'
import {cutChanged,dimensions,palette} from './outfit-dirty.js'
import {parseOutfit,sourceCount} from './outfit-pack.js'
import {outfitLayers,transferWeights,validateBody,writeFit} from './outfit-fit.js'
import {colorPiece,finishMaterial,outfitMaterial} from './outfit-materials.js'

async function unpackTexture(bytes,name){
  const blob=new Blob([bytes],{type:'image/webp'})
  let image
  if(typeof createImageBitmap==='function'){
    image=await createImageBitmap(blob,{imageOrientation:'flipY',premultiplyAlpha:'none',colorSpaceConversion:'none'})
  }else{
    const url=URL.createObjectURL(blob)
    try{
      image=new Image()
      image.src=url
      await image.decode()
    }finally{URL.revokeObjectURL(url)}
  }
  const map=new Texture(image)
  map.flipY=typeof createImageBitmap!=='function'
  map.name='HM08 '+name
  map.colorSpace=SRGBColorSpace
  map.anisotropy=4
  map.needsUpdate=true
  return map
}

// The scene owns one pack. Characters own only their merged batches. A
// caller can supply a native decoder in headless tooling or a worker.
export async function decodeOutfit(bytes,decodeTexture=unpackTexture){
  const {items,textures,anchors}=parseOutfit(bytes)
  const maps=Object.create(null),cache=new WeakMap()
  let disposed=false
  const dispose=()=>{
    if(disposed)return
    disposed=true
    for(const map of Object.values(maps)){
      map.dispose()
      map.image?.close?.()
    }
  }
  const results=await Promise.allSettled(Object.entries(textures).map(async([name,data])=>{
    maps[name]=await decodeTexture(data,name)
  }))
  const failed=results.find(r=>r.status==='rejected')
  if(failed){dispose();throw failed.reason}
  return {
    items,anchors,maps,skin:maps.youngFemale,dispose,
    // Nearest source for a single-map consumer. Fitted actors interpolate
    // all active maps directly in the skin shader.
    skinFor({morphs={}}={}){
      const age=morphs.age>=59?'old':'young',shape=morphs.gender>=.5?'Male':'Female'
      return maps[age+shape]
    },
    binding(item,body){
      if(disposed)throw Error('Released outfit pack')
      let rig=cache.get(body.weights)
      if(!rig||rig.indices!==body.indices){
        rig={indices:body.indices,bindings:new Map()}
        cache.set(body.weights,rig)
      }
      if(!rig.bindings.has(item))rig.bindings.set(item,transferWeights(anchors,item,body))
      return rig.bindings.get(item)
    }
  }
}

const sat=v=>Math.max(0,Math.min(1,v))

// Scalp values select strand flow in the groom shader. Positive values
// belong to the face. The second channel encodes edge and cap density.
const hairFlow={afro01:-2,ponytail01:-1,long01:-1,braid01:-1,short04:-.75,short02:-.25}
const faceFlow={brows:1,lashes:2,beard:3}
const defaultRim=[1,.54,.08,1.85]
const hairRim={afro01:[1,1.41,.127,1.85],ponytail01:[1,.811,.13,1.85]}

function createBatch(name,pack,parts,body,key,gather){
  const geometry=new BufferGeometry()
  const size=parts.reduce((n,item)=>n+item.vertices,0)
  const attribute=(name,Type,dim,normalized=false)=>geometry.setAttribute(name,
    new BufferAttribute(new Type(size*dim),dim,normalized))
  attribute('position',Float32Array,3)
  attribute('uv',Uint16Array,2,true)
  attribute('color',Uint8Array,3,true)
  if(name==='hair')attribute('hmFibre',Float32Array,2)
  if(name==='cloth')attribute('hmMotif',Uint8Array,1)
  const skinned=!!body.indices
  if(skinned){
    attribute('skinIndex',Uint16Array,4)
    attribute('skinWeight',Float32Array,4)
  }
  const attrs=geometry.attributes,index=[]
  const spans=[]
  let start=0
  for(const item of parts){
    if(skinned&&item.id===gather){
      // Carried hair is pinned to the crown. The shared loose binding
      // follows the spine and must survive removing the pack unchanged.
      for(let i=start;i<start+item.vertices;i++){
        attrs.skinIndex.setX(i,body.indices[881*4])
        attrs.skinWeight.setX(i,1)
      }
    }else if(skinned){
      const skin=pack.binding(item,body)
      attrs.skinIndex.array.set(skin.indices,4*start)
      attrs.skinWeight.array.set(skin.weights,4*start)
    }
    attrs.uv.array.set(item.uv,start*2)
    if(attrs.hmFibre){
      const category=faceFlow[item.slot]??hairFlow[item.id]??0
      // A double curl cap needs an opaque foundation closer to its
      // outline. Leave the detached curl planes on their authored alpha.
      const rim=hairRim[item.id]??defaultRim
      for(let i=0;i<item.vertices;i++){
        const layer=item.zone[i]>>6
        attrs.hmFibre.setXY(start+i,category,rim[layer])
      }
    }
    for(let k=0;k<item.index.length;k+=3){
      const t=item.index
      index.push(t[k]+start,t[k+1]+start,t[k+2]+start)
    }
    spans.push(faceSpan(item,start))
    start+=item.vertices
  }
  geometry.setIndex(index)
  const material=outfitMaterial(name,pack.maps[parts[0].map])
  const mesh=skinned?new SkinnedMesh(geometry,material):new Mesh(geometry,material)
  mesh.name='HM08 '+name
  // The parent handles actor visibility as a unit, including crouch and
  // ragdoll poses which can leave the neutral geometry bounds.
  mesh.frustumCulled=false
  mesh.castShadow=mesh.receiveShadow=true
  return {mesh,key,name,spans}
}

// Smooth the continuous part of each haircut around the actual skull.
// Authored split UVs and the ends of cards would otherwise cast hard
// bands of light across the same lock. Keep the free ends' own normals.
function shapeHair(batch,p){
  const {mesh,spans}=batch
  const cap=spans.find(({item})=>item.slot==='hair')
  if(!cap)return
  const {start,item}=cap
  const {normal,position}=mesh.geometry.attributes
  const a=normal.array,b=position.array
  const height=Math.max(.12,p[881*3+1]-p[791*3+1])
  const x=(p[5399*3]+p[11998*3])*.5,y=p[881*3+1]-.376*height,z=(p[962*3+2]+p[5320*3+2])*.5
  mesh.material.userData.focus.set(x,y,z,2.4/height)
  for(let i=0,j=start*3;i<item.vertices;i++,j+=3){
    const dx=(b[j]-x)*1.42,dy=b[j+1]-y,dz=(b[j+2]-z)*.93
    const coverage=sat(1+dy/height*3.8)
    if(!coverage)continue
    const dot=a[j]*dx+a[j+1]*dy+a[j+2]*dz
    const k=(dot<0?-1:1)*coverage*3.4/Math.max(.01,Math.sqrt(dx*dx+dy*dy+dz*dz))
    const nx=a[j]+k*dx,ny=a[j+1]+k*dy,nz=a[j+2]+k*dz
    const d=1/Math.sqrt(nx*nx+ny*ny+nz*nz)
    a[j]=nx*d;a[j+1]=ny*d;a[j+2]=nz*d
  }
  normal.needsUpdate=true
}

function release(batch){
  batch.mesh.removeFromParent()
  batch.mesh.geometry.dispose()
  batch.mesh.material.dispose()
}

function createFitting(pack){
  const group=new Group(),batches=new Map(),hidden=new Uint8Array(sourceCount)
  group.name='HM08 fitted layers'
  return {
    group,hidden,pack,soleY:Infinity,
    gaze(x=0,y=0,blinkAmount=0,jawAmount=0,face,points){
      const eye=batches.get('eyes')?.mesh.material.userData
      const focus=eye?.focus
      if(focus){
        // Left eye's UV island increases toward the character's right.
        focus.x=Math.max(-1,Math.min(1,x))*.066
        focus.y=Math.max(-1,Math.min(1,y))*.047
        eye.exposure.y=sat(face?.leftBlink??blinkAmount)
        eye.exposure.z=sat(face?.rightBlink??blinkAmount)
      }
      followFeatures(batches.get('hair'),sat(blinkAmount),face,points)
      followMouth(batches.get('mouth'),sat(jawAmount),sat(face?.tongue??0),points)
    },
    weather(state){
      const style=this.style
      for(const batch of batches.values())finishMaterial(batch,style,state)
    },
    refit(body,person,options){
      const {style={},state={}}=person
      const cut=outfitLayers(pack,style,state,options)
      this.style=style
      this.soleY=Infinity
      this.clothFitted=false
      this.maskChanged=false
      hidden.fill(0)
      const headScale=Math.max(.45,Math.min(2,(body.positions[881*3+1]-body.positions[791*3+1])/.233))
      for(const [name,parts] of Object.entries(cut.layers)){
        let batch=batches.get(name)
        const key=cut.lod+'/'+parts.map(a=>a.id).join('/')+(name==='hair'?':'+cut.beard+'/'+cut.gather:'')
        if(batch&&(batch.key!==key||batch.indices!==body.indices||batch.weights!==body.weights)){
          release(batch);batches.delete(name);batch=null
          this.maskChanged=true
        }
        if(!parts.length)continue
        const fresh=!batch
        if(fresh){
          this.maskChanged=true
          batch=createBatch(name,pack,parts,body,key,cut.gather)
          batch.indices=body.indices;batch.weights=body.weights
          batches.set(name,batch)
          group.add(batch.mesh)
        }
        const g=batch.mesh.geometry,{position,color}=g.attributes,p=position.array
        const size=dimensions(name,style,state,cut),dyes=palette(name,style)
        const rewrite=fresh||size!==batch.size||cutChanged(batch,body.morph)
        const tint=fresh||dyes!==batch.dyes||name==='mouth'&&rewrite
        batch.morph=body.morph
        batch.revision=body.morph?.version
        batch.size=size
        batch.dyes=dyes
        if(rewrite)batch.soleY=Infinity
        for(const span of batch.spans){
          const {start,item,rest}=span
          for(const v of item.mask)hidden[v]=1
          // A skirt carries its own hem. The layer beneath it needs
          // only the common lining, avoiding a double cut at the back.
          if(item.lodMasks&&!(item.id==='briefs'&&style.bottom==='skirt')){
            for(const v of item.lodMasks[cut.lod])hidden[v]=1
          }
          if(tint)colorPiece(color,start,item,style,g.attributes.hmMotif)
          if(rewrite)writeFit(p,start,item,body.positions,style,state,cut)
          if(tint&&name==='mouth')fitMouth(span,g.attributes,body.positions,headScale,rewrite)
          if(!rewrite)continue
          if(rest)rest.set(p.subarray(3*start,3*(start+item.vertices)))
          if(item.slot==='feet'){
            for(let k=3*start+1;k<3*(start+item.vertices);k+=3)batch.soleY=Math.min(batch.soleY,p[k])
          }
        }
        this.soleY=Math.min(this.soleY,batch.soleY)
        finishMaterial(batch,style,state)
        if(tint){
          color.needsUpdate=true
          if(g.attributes.hmMotif)g.attributes.hmMotif.needsUpdate=true
        }
        if(!rewrite)continue
        if(name==='cloth')this.clothFitted=true
        position.clearUpdateRanges()
        position.addUpdateRange(0,p.length)
        position.needsUpdate=true
        updateNormals(g)
        if(name==='hair')shapeHair(batch,body.positions)
        g.boundingBox=g.boundingSphere=null
        if(name==='hair'||name==='mouth')resetFace(batch,body.positions,headScale)
      }
      return this
    },
    dispose(){
      for(const batch of batches.values())release(batch)
      batches.clear()
    }
  }
}

// The caller binds every returned SkinnedMesh to the adapted body skeleton.
// Supplying positions alone is useful for the rest-pose inspector and tests.
export function fitOutfit(pack,body,person,previous,options){
  validateBody(body)
  if(previous&&previous.pack!==pack){previous.dispose();previous=null}
  return (previous??createFitting(pack)).refit(body,person,options)
}
