import {BufferAttribute,BufferGeometry,DynamicDrawUsage,Vector3} from 'three'
import {surfaceNormals,surfacePositions} from './core-surface.js'

// Precompute in fitted bind space, then drive sparse offsets ahead of
// skinning. Every pass (including the game's depth override) sees the same
// shape. Input poses, baked targets and the authored inverse binds stay intact.
const sat=v=>Math.max(0,Math.min(1,v))
const bell=t=>Math.max(0,1-t*t)**2
const along=new Vector3(),radial=new Vector3(),offset=new Vector3()
const channels=6,rib=4,lag=5,stride=13
const neutral=new Float32Array(channels)

function segment(start,joint,end,arm,drive){
  const first=new Vector3().subVectors(joint.bind,start.bind)
  const second=new Vector3().subVectors(end.bind,joint.bind)
  const length=first.length(),distal=second.length()
  first.normalize()
  second.normalize()
  const axis=first.clone().add(second).normalize()
  const inner=second.clone().addScaledVector(first,-first.dot(second)).normalize()
  return {start,joint,end,arm,drive,first,second,length,distal,axis,inner}
}

function fittedRegions(pose){
  const regions=new Map()
  for(const [side,limb] of pose.limbs.entries()){
    const {arm,fore,hand,thigh,calf,foot}=limb
    const elbow=segment(arm,fore,hand,true,side)
    const knee=segment(thigh,calf,foot,false,2+side)
    regions.set(arm,elbow)
    regions.set(fore,elbow)
    regions.set(thigh,knee)
    regions.set(calf,knee)
  }
  const chest={drive:rib,low:pose.at.pelvis.bind.y,high:pose.at.neck_01.bind.y,
    width:Math.abs(pose.at.upperarm_l.bind.x-pose.at.upperarm_r.bind.x)*.5}
  for(const name of ['spine_01','spine_02','spine_03'])regions.set(pose.at[name],chest)
  return pose.nodes.map(j=>regions.get(j))
}

function limbField(region,p,build){
  const {arm,joint,first,second,axis,inner,length,distal}=region
  along.subVectors(p,joint.bind)
  const distance=along.dot(axis)
  const halfWidth=(arm?.245:.25)*length
  // Compensate for loss of volume at the pivot in linear blend skinning.
  // The bisector makes the field continuous across the two bone groups.
  const pivot=bell(distance/halfWidth)
  radial.copy(along).addScaledVector(axis,-distance)
  const size=radial.length()
  const scale=arm?length/.26:length/.41
  const falloff=1-sat((size/scale-(arm?.076:.116))/.048)
  if(!falloff)return 0
  const lift=pivot*Math.min((arm?.006:.008)*scale,size*.16)
  offset.copy(radial).multiplyScalar(lift*falloff/(size||1))
  const proximal=distance<0
  const direction=proximal?first:second,t=along.dot(direction)
  radial.copy(along).addScaledVector(direction,-t)
  const radius=radial.length()
  if(radius<.0001)return 0
  radial.divideScalar(radius)
  const facing=radial.dot(inner)
  let belly,amount
  if(proximal){
    // A flexing biceps shortens and rounds out toward the forearm.
    // The antagonist flattens slightly. Calf and thigh use gentler lobes.
    belly=arm?bell((t/length+.43)/.39):bell((t/length+.36)/.33)
    amount=arm?.0064*(.35+.65*facing):.0035*(.61+.39*facing)
  }else{
    belly=arm?bell((t/distal-.23)/.22):bell((t/distal-.36)/.31)
    amount=arm?.0023:.0038*(.72+.28*facing)
  }
  offset.addScaledVector(radial,falloff*belly*amount*build.power*scale)
  return belly*falloff*(arm?.0014:.002)*build.soft
}

function ribField(chest,p,build){
  const t=(p.y-chest.low)/(chest.high-chest.low)
  const width=p.x/chest.width
  const zone=1-sat((Math.abs(width)-.68)/.34)
  const pulse=bell((t-.6)/.36)*zone
  const depth=sat((p.z+.12)*5.4)
  offset.set(.0026*width,.0016*depth,.0045*(depth-.2)).multiplyScalar(pulse)
  return bell((t-.39)/.37)*zone*depth*build.soft*.0032
}

// The render mesh has UV seams. Use the original welded normal graph on
// skin, and the actual garment index on cloth. Precompute the change once.
function garmentNormals(geometry,positions){
  const temp=new BufferGeometry()
  temp.setIndex(geometry.index)
  temp.setAttribute('position',new BufferAttribute(positions,3))
  temp.computeVertexNormals()
  return temp.attributes.normal.array
}

function spans(vertices){
  let gap=32
  const ranges=[]
  do{
    ranges.length=0
    let start=vertices[0],last=start
    for(const i of vertices){
      if(i-last>gap){
        ranges.push({start:3*start,count:3*(last+1-start)})
        start=i
      }
      last=i
    }
    ranges.push({start:3*start,count:3*(last+1-start)})
    gap*=2
  }while(ranges.length>10)
  return ranges
}

function mark(attribute,ranges){
  // A refit or a facial edit may be waiting for the same upload.
  if(attribute.updateRanges.length+ranges.length>24){
    attribute.clearUpdateRanges()
    attribute.addUpdateRange(0,attribute.array.length)
  }else if(!attribute.updateRanges.some(r=>r.count===attribute.array.length)){
    for(const {start,count} of ranges)attribute.addUpdateRange(start,count)
  }
  attribute.needsUpdate=true
}

function compileLayer(avatar,mesh,regions,build){
  const skin=mesh===avatar.body
  const {core}=avatar.library
  const {geometry}=mesh
  const {position,normal,skinIndex,skinWeight}=geometry.attributes
  const count=position.count,p=new Vector3()
  const base=skin?avatar.morph.positions:position.array
  // A refit can immediately follow an animated frame, including when the
  // sculpt did not change. Start every fit from the undeformed rest shape.
  if(skin&&avatar.tissue){
    surfacePositions(core,base,position.array)
    surfaceNormals(core,base,normal.array)
    const full=[{start:0,count:position.array.length}]
    mark(position,full)
    mark(normal,full)
  }
  const bent=base.slice(),selected=new Uint16Array(count),drivers=new Uint8Array(count)
  const rows=new Float32Array(count*stride)
  let n=0
  const indices=skinIndex.array,weights=skinWeight.array
  for(let i=0;i<count;i++){
    let best=4*i
    for(let j=best+1;j<4*i+4;j++)if(weights[j]>weights[best])best=j
    const region=regions[indices[best]]
    if(!region)continue
    const k=3*i,r=skin?3*core.vertex[i]:k
    p.fromArray(base,r)
    offset.set(0,0,0)
    const inertia=region.drive===rib?ribField(region,p,build):limbField(region,p,build)
    if(offset.lengthSq()<1e-10&&Math.abs(inertia)<.00001)continue
    const row=n*stride
    selected[n]=i
    drivers[n]=region.drive
    for(let c=0;c<3;c++){
      rows[row+c]=base[r+c]
      rows[row+3+c]=normal.array[k+c]
      rows[row+6+c]=offset.getComponent(c)
      bent[r+c]=base[r+c]+rows[row+6+c]
    }
    rows[row+12]=inertia
    n++
  }
  if(!n)return
  const bentNormals=skin?surfaceNormals(core,bent):garmentNormals(geometry,bent)
  for(let j=0;j<n;j++){
    const i=3*selected[j],row=j*stride
    for(let c=0;c<3;c++)rows[row+9+c]=bentNormals[i+c]-rows[row+3+c]
  }
  position.setUsage(DynamicDrawUsage)
  normal.setUsage(DynamicDrawUsage)
  const vertices=selected.slice(0,n)
  return {mesh,vertices,rows:rows.slice(0,n*stride),drivers:drivers.slice(0,n),ranges:spans(vertices)}
}

function apply(layer,values){
  const {vertices,rows,drivers,ranges,mesh}=layer
  const {position,normal}=mesh.geometry.attributes
  const p=position.array,n=normal.array
  for(let j=0,r=0;j<vertices.length;j++,r+=stride){
    const i=vertices[j]*3,w=values[drivers[j]]
    p[i]=rows[r]+rows[r+6]*w
    p[i+1]=rows[r+1]+rows[r+7]*w+rows[r+12]*values[lag]
    p[i+2]=rows[r+2]+rows[r+8]*w
    const x=rows[r+3]+rows[r+9]*w,y=rows[r+4]+rows[r+10]*w,z=rows[r+5]+rows[r+11]*w
    const d=w?1/(Math.sqrt(x*x+y*y+z*z)||1):1
    n[i]=x*d
    n[i+1]=y*d
    n[i+2]=z*d
  }
  mark(position,ranges)
  mark(normal,ranges)
}

function flexion(start,bend,end){
  along.subVectors(bend.point,start.point).normalize()
  radial.subVectors(end.point,bend.point).normalize()
  return sat((.965-along.dot(radial))/1.58)
}

// Exact critically damped response for the current interval. Restarts,
// teleports and seeking a timeline must not eject a soft layer into the air.
function inertia(s,time,y){
  const dt=time-s.time
  if(!Number.isFinite(dt)||dt<=0||dt>.16||Math.abs(y-s.y)>.19){
    if(dt===0&&y===s.y)return s.offset
    s.offset=s.velocity=0
  }else{
    const x=s.offset+s.y-y,rate=18
    const k=s.velocity+rate*x,decay=Math.exp(-rate*dt)
    s.offset=(x+k*dt)*decay
    s.velocity=(s.velocity-rate*k*dt)*decay
  }
  s.time=time
  s.y=y
  return s.offset
}

function sameTorso(avatar,cache){
  const {morph,library}=avatar
  if(!cache||cache.morph!==morph)return false
  if(cache.version===morph.version)return true
  if(cache.version+1!==morph.version||!morph.changes)return false
  // Include the neck and a full ring of neighbours around the shoulder
  // field. Large head edits can move the collar or an anchor as well.
  for(let i=0;i<morph.changedCount;i++)if(library.core.base[3*morph.changes[i]+1]<.60)return false
  return true
}

function sameCloth(layer,mesh){
  if(!layer||layer.mesh!==mesh)return false
  // The outfit may have refitted the same buffers in place. Even with an
  // unchanged garment ID, offsets can vary with the layers underneath.
  const p=mesh.geometry.attributes.position.array
  for(let j=0,r=0;j<layer.vertices.length;j++,r+=stride){
    const i=3*layer.vertices[j]
    if(p[i]!==layer.rows[r]||p[i+1]!==layer.rows[r+1]||p[i+2]!==layer.rows[r+2])return false
  }
  return true
}

export function fitTissue(avatar){
  if(avatar.lod!==0)return null
  const {pose,morph}=avatar
  const muscle=morph.value('muscle'),mass=morph.value('weight')
  const build={power:.62+.76*muscle-.19*mass,soft:.58+.64*mass-.26*muscle}
  const reuse=sameTorso(avatar,avatar.tissue)?avatar.tissue:null
  // A local edit can leave the entire animated layer resident. Reset only
  // layers whose companion has gone back to rest, even when time is paused.
  const clothKept=avatar.outfit.clothFitted===false
  if(clothKept&&avatar.tissue?.values.some(Boolean)){
    for(const layer of avatar.tissue.layers.slice(1))apply(layer,neutral)
  }
  if(reuse&&reuse.values.some(Boolean))apply(reuse.layers[0],neutral)
  let regions
  const layers=[reuse?.layers[0]??compileLayer(avatar,avatar.body,regions??=fittedRegions(pose),build)]
  for(const mesh of avatar.outfit.group.children){
    if(!mesh.geometry.attributes.hmMotif)continue
    const old=reuse?.layers[layers.length]
    const layer=sameCloth(old,mesh)?old:compileLayer(avatar,mesh,regions??=fittedRegions(pose),build)
    if(layer)layers.push(layer)
  }
  const values=new Float32Array(channels),previous=new Float32Array(channels),spring=reuse?.spring??{}
  const phase=(avatar.person.seed%211)/33
  function update(time,input={}){
    if(input.neutral){
      values.fill(0)
      spring.time=undefined
    }else{
      for(let i=0;i<pose.limbs.length;i++){
        const {arm,fore,hand,thigh,calf,foot}=pose.limbs[i]
        values[i]=flexion(arm,fore,hand)
        values[2+i]=flexion(thigh,calf,foot)
      }
      const effort=sat(input.exertion||0)
      values[rib]=input.dead?0:Math.sin(1.62*time+phase)*(.52+.38*effort)
      const y=pose.at.pelvis.point.y+pose.root.position.y
      values[lag]=input.dead?0:Math.max(-1,Math.min(1,8*inertia(spring,time,y)))
      if(input.dead)spring.time=undefined
    }
    let changed=false
    for(let i=0;i<channels;i++)if(values[i]!==previous[i])changed=true
    if(!changed)return false
    previous.set(values)
    for(const layer of layers)apply(layer,values)
    return true
  }
  return {layers,values,update,morph,version:morph.version,spring}
}
