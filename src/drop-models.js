import {salvageModel} from './item-models/salvage.js'
import {souvenir} from './item-models/souvenirs.js'
import {finds} from './item-models/finds.js'
import {costumeBag} from './item-models/costumes.js'
import {foldedGeometry,foldedMaterial} from './item-models/folded.js'
import {inventoryGear} from './wardrobe/ratings.js'
import {pieces} from './item-models/shapes.js'
import {firstAid} from './item-models/care.js'
import {supplies} from './item-models/supplies.js'
import {campBundle} from './item-models/camp.js'
import {Batch} from './mesh.js'
import {geometry} from './actors.js'
import {dist2} from './geo.js'
import {items} from './items.js'
import {propMesh} from './field-props.js'
import {guns} from './field-kit.js'
import {ordnance} from './ordnance.js'
import {blades} from './melee-kit.js'
import {rationBatch} from './food-props.js'
import {hasDisplayModel} from './display-models.js'
import {floorDisplay} from './interior-props.js'
import {weaponMaterial} from './weapon-finish.js'

const field=id=>Object.hasOwn(guns,id)||Object.hasOwn(blades,id)||Object.hasOwn(ordnance,id)
const flat=new Set(['wristSplint','shinBrace','tonic','feverStrip','herbs','rush','flax','batterycase','bouquet',
  'carrot','greens','skewers','bacon','sausage','radishToast','toast','oatBar','strawberry','runner','leek','chilli'])
const equipment=id=>id==='grenade'||id==='sword'||field(id)

// Only a few of the close objects can need the full weapon finish. Use
// the existing bag further out or for a group of different items. These
// are transient render records. Never sort or rewrite the saved drops.
export function detailDrops(placed,p){
  let close
  for(const o of placed)if(o.type==='dropped'&&o.loose){
    const d=dist2(o.p,p)
    if(d>34**2)o.loose=undefined
    else (close??=[]).push(o)
  }
  if(!close||close.length<=8)return
  close.sort((a,b)=>dist2(a.p,p)-dist2(b.p,p))
  let large=0,total=0
  for(const o of close){
    if(total===32||equipment(o.loose)&&large++>=8)o.loose=undefined
    else total++
  }
}

export function objectBatch(id){
  if(items[id]?.group==='Provisions')return rationBatch(id)
  const m=new Batch(),k=pieces(m)
  if(items[id]?.costume)costumeBag(k,items[id].costume)
  else if(items[id]?.souvenir)souvenir(k,id)
  else if(items[id]?.salvage)salvageModel(k,id)
  else if(hasDisplayModel(id))floorDisplay(m,id)
  else if(!firstAid(k,id)&&!supplies(m,k,id)&&!campBundle(k,id)&&!finds(k,id))return
  return m.bake()
}

// Each placed object owns its geometry until picked up or streamed out.
// Work from the finished bounds, including handles and magazine wells,
// so the lowest point sits at the support and the centre stays in reach.
export function looseGeometry(id,skeleton,fabric){
  const tool=equipment(id),cut=inventoryGear[id]
  let mesh
  if(cut){
    if(!skeleton)return
    mesh=foldedGeometry(skeleton,id,fabric)
  }else if(tool)mesh=propMesh(id)
  else{
    const raw=objectBatch(id)
    if(!raw?.indices.length)return
    mesh=geometry(raw)
  }
  if(tool)mesh.rotateZ(Math.PI/2).rotateY(Math.PI/2)
  else if(flat.has(id)||id.endsWith('Seeds'))mesh.rotateX(-Math.PI/2)
  mesh.computeBoundingBox()
  const {min,max}=mesh.boundingBox
  mesh.translate(-(max.x+min.x)/2,.006-min.y,-(max.z+min.z)/2)
  return mesh
}

export function looseMaterial(id,view){
  if(inventoryGear[id])return foldedMaterial(view)
  if(!field(id))return view.mat
  // A reload or swing on the held prop must not move a second copy on
  // the floor. Keep separate pose uniforms but share the finish texture.
  return view.floorFinish??=weaponMaterial(view.uniforms,view.props.material.uniforms.wearSheet.value)
}
