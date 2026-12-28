import {BufferAttribute,BufferGeometry,Color,Group,Matrix4,SkinnedMesh,Vector3} from 'three'
import {garments} from '../wardrobe/catalogue.js'
import {accessories,accessoriesIds,gloves,plates} from '../wardrobe/equipment.js'
import {headgear} from '../wardrobe/headgear.js'
import {luggage} from '../wardrobe/luggage.js'
import {costumeProps} from '../wardrobe/costume-props.js'
import {onSide} from '../wardrobe/patterns.js'
import {surfaceNormals} from './core-surface.js'
import {GearPattern} from './gear-fit.js'
import {carrier,webbing} from './gear-carrier.js'
import {chestMount} from './gear-surface.js'
import {beltPouches,footballPads,garmentTrim,trimClothes} from './gear-trim.js'
import {clothingLayers} from './wardrobe.js'
import {sourceCount,bodyCount} from './outfit-pack.js'
import {equipmentMaterial,exposeCloth} from './outfit-materials.js'

const patterns={...headgear,...luggage,...costumeProps,...Object.fromEntries(accessoriesIds.map(id=>[id,accessories]))}
const sealed=new Set(['dinosaurHead','hazmatHood','eodHelmet','spaceHelmet','raceHelmet','powerHelmet','greatHelm','scrapHelmet'])
const faceSlots=new Set(['respirator','faceCovering','eyewear'])
const openCrowns=new Set(['headphones','halo','antennae','laurel','bunnyEars','catEars','devilHorns','warCrown'])
const slot=item=>garments[item.id]?.slot

export function gearCover(wardrobe,helmet){
  const items=wardrobe?.items??[],slots=items.map(slot)
  const fullFace=helmet==='closed'||items.some(g=>sealed.has(g.id))
  const crown=items[slots.indexOf('headwear')]?.id
  return {
    helmet:!!helmet||slots.includes('helmet')||items.some(g=>g.id==='balaclava'),
    headwear:slots.includes('headwear'),
    ...(slots.includes('backpack')?{backpack:true}:{}),
    ...(crown==='visorCap'?{openCrown:'visor'}:openCrowns.has(crown)?{openCrown:true}:{}),
    faceCover:fullFace||slots.includes('respirator')||slots.includes('faceCovering'),
    fullFace
  }
}

export function gearItems(wardrobe,helmet){
  return (wardrobe?.items??[]).filter(item=>{
    const s=slot(item)
    if(helmet&&(s==='headwear'||s==='helmet'||helmet==='closed'&&faceSlots.has(s)))return false
    return Object.hasOwn(patterns,item.id)||Object.hasOwn(gloves,item.id)
  })
}

// A close glove inherits the actual fingertips, knuckles and wrist blend.
// The moving hand remains the same size and orientation at the weapon grip.
function sleeve(b,items,pose,rig,core,hidden,skin,lod=0){
  // A covered triangle and its offset must share the same three corners.
  // At a distance this also removes thousands of unseen fingertip faces.
  const p=pose.positions,normals=surfaceNormals(core,p),ids=core.vertex,triangles=core.lods[lod]
  const n=new Vector3(),v=new Vector3()
  const joints=pose.nodes.map(j=>/^(hand|thumb|index|middle|ring|pinky|lowerarm)/.test(j.name))
  for(const sign of [-1,1]){
    const g=items.find(i=>onSide(i,sign))
    if(!g)continue
    b.start(g)
    const side=sign===1?'l':'r'
    const centre=pose.at['hand_'+side].bind,fore=pose.at['lowerarm_'+side].bind
    const axis=centre.clone().sub(fore).normalize()
    const length=.001*gloves[g.id][1]
    const thickness=g.id==='boxingGloves'?.016:g.id==='mittens'?.01:g.id==='medicalGloves'?.0016:.0043
    const selected=new Uint8Array(bodyCount),rim=new Float32Array(bodyCount)
    for(let i=0;i<bodyCount;i++){
      if(p[i*3]*sign<=0||!joints[rig.indices[i*4]])continue
      const fromWrist=v.fromArray(p,3*i).sub(centre).dot(axis)
      if(fromWrist< -length)continue
      selected[i]=1
      rim[i]=Math.max(0,1-(fromWrist+length)/.022)
      if(fromWrist> -length+.016)hidden[i]=1
    }
    const map=new Uint32Array(bodyCount)
    function corner(k){
      const i=ids[k]
      if(map[i])return map[i]-1
      n.fromArray(normals,3*k)
      const point=new Vector3().fromArray(p,3*i).addScaledVector(n,thickness+rim[i]*.004).multiplyScalar(1000)
      point.y+=b.shift
      const index=b.pin(point,[0,0,0,0],0)
      b.paint(g.color,1-rim[i]*.44)
      map[i]=index+1
      skin.push(index,i)
      return index
    }
    for(let k=0;k<triangles.length;k+=3){
      const a=triangles[k],c=triangles[k+1],d=triangles[k+2]
      if(selected[ids[a]]&&selected[ids[c]]&&selected[ids[d]])b.triangles.push(corner(a),corner(c),corner(d))
    }
  }
}

function build(pose,wardrobe,items,options,hidden,layers,trim){
  const {rig,core}=options
  const b=new GearPattern(pose,wardrobe.seed,options)
  const {slots,base,middle,outer}=layers
  b.sleeveTop=(outer??middle??base)?.id
  b.armour=plates[slots.chestArmour?.id]
  const fitted=b.surface.cloth?.attributes.skinIndex
  const panel=slots.chestArmour?.id==='plateCarrier'||slots.chestArmour?.id==='heavyPlate'
  if(fitted&&(!b.armour||panel))b.fittedStraps=webbing
  b.softVest=b.close&&slots.chestArmour?.id==='vest'
  b.hasPack=!!slots.backpack
  b.toolRig=slots.specialist?.id==='toolRig'
  const hands=[],skin=[]
  // Build the plate first so the pack can seat on its actual back panel.
  const order=slots.chestArmour?[slots.chestArmour,...items.filter(g=>g!==slots.chestArmour)]:items
  for(const g of order){
    if(slot(g)==='gloves'){hands.push(g);continue}
    // The detailed harness reads the armour dimensions even when the
    // saved pack precedes the vest. Other garments have their own fit.
    b.hero=b.close&&slot(g)==='backpack'
    b.device=chestMount(b,g.id)
    b.start(g)
    const start=b.rig.length
    if(fitted&&panel&&g===slots.chestArmour)carrier(b,g)
    else if(fitted&&g.id==='footballPads')footballPads(b,g)
    else if(g.id==='pouches'&&panel)beltPouches(b,g)
    else patterns[g.id](b,g)
    if(slot(g)==='chestArmour')b.mountPlate(start)
    if(slot(g)==='backpack')b.mountPack(start)
  }
  b.device=null
  if(hands.length)sleeve(b,hands,pose,rig,core,hidden,skin,options.lod)
  if(trim)trimClothes(b,trim)
  if(!b.triangles.length)return null
  const n=b.points.length,geometry=new BufferGeometry()
  const positions=new Float32Array(n*3),colors=new Uint8Array(n*3),finish=new Uint8Array(n*2)
  const indices=new Uint16Array(n*4),weights=new Float32Array(n*4)
  const c=new Color(),stain=new Color(0x631b14),dirt=new Color(0x574b36)
  for(let i=0,k=0,j=0;i<n;i++,k+=3,j+=4){
    const p=b.points[i]
    positions[k]=p.x*.001
    positions[k+1]=(p.y-b.shift)*.001
    positions[k+2]=p.z*.001
    const blend=Math.max(0,Math.min(1,b.rig[j+2]))
    indices[j]=b.toPalette[b.rig[j]]
    indices[j+1]=b.toPalette[b.rig[j+1]]
    weights[j]=1-blend;weights[j+1]=blend
    const grain=(Math.imul(i+1,2654435761)>>>0)/4294967296
    c.setRGB(b.color[k],b.color[k+1],b.color[k+2]).convertSRGBToLinear()
    c.lerp(dirt,b.finishData[j+3]*(.22+grain*.37)).lerp(stain,b.finishData[j+2]*grain)
    colors[k]=Math.min(255,Math.round(255*c.r))
    colors[k+1]=Math.min(255,Math.round(255*c.g))
    colors[k+2]=Math.min(255,Math.round(255*c.b))
    finish[2*i]=Math.round(255*b.finishData[j+1])
    finish[2*i+1]=Math.round(255*b.finishData[j])
  }
  b.surface.bind(indices,weights)
  for(let k=0;k<skin.length;k+=2){
    const dst=4*skin[k],src=skin[k+1]*4
    for(let j=0;j<4;j++){
      indices[dst+j]=rig.indices[src+j]
      weights[dst+j]=rig.weights[src+j]
    }
  }
  geometry.setAttribute('position',new BufferAttribute(positions,3))
  geometry.setAttribute('color',new BufferAttribute(colors,3,true))
  geometry.setAttribute('hmFinish',new BufferAttribute(finish,2,true))
  geometry.setAttribute('skinIndex',new BufferAttribute(indices,4))
  geometry.setAttribute('skinWeight',new BufferAttribute(weights,4))
  geometry.setIndex(b.triangles)
  geometry.computeVertexNormals()
  return geometry
}

function emptyGear(){
  const group=new Group()
  group.name='HM08 equipment'
  return {group,hidden:new Uint8Array(sourceCount),weather(state,blood){
    const mesh=group.children[0]
    if(mesh)exposeCloth(mesh.material.userData.exposure,state,blood)
  },dispose(){
    for(const mesh of group.children){mesh.geometry.dispose();mesh.material.dispose()}
    group.clear()
  }}
}

// Call when the body or wardrobe changes, never in the animation loop.
// Loaned riding helmets already have a separate game mesh.
export function fitGear(pose,wardrobe,previous,options={}){
  const layer=previous??emptyGear(),items=gearItems(wardrobe,options.helmet)
  layer.hidden.fill(0)
  const layers=clothingLayers(wardrobe)
  const trim=garmentTrim(layers,options.lod)
  const geometry=items.length||trim?build(pose,wardrobe,items,options,layer.hidden,layers,trim):null
  if(!geometry){layer.dispose();return layer}
  let mesh=layer.group.children[0]
  if(mesh){
    mesh.geometry.dispose()
    mesh.geometry=geometry
    mesh.boundingSphere=mesh.boundingBox=null
  }else{
    const material=equipmentMaterial()
    mesh=new SkinnedMesh(geometry,material)
    mesh.name='HM08 worn gear'
    mesh.castShadow=mesh.receiveShadow=true
    mesh.frustumCulled=false
    layer.group.add(mesh)
  }
  mesh.bind(pose.skeleton,new Matrix4())
  return layer
}
