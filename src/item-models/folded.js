import {garments,paired} from '../wardrobe/catalogue.js'
import {inventoryGear} from '../wardrobe/ratings.js'
import {outfitMesh} from '../wardrobe/outfit-mesh.js'
import {dress,equip,garmentFabric} from '../wardrobe/wardrobe.js'
import {fabricAtlas,skinAtlas} from '../wardrobe/weave.js'
import {survivorIdentity} from '../wardrobe/gameplay.js'
import {fabricAt} from '../stock/workwear.js'

const base={...dress(1),items:[]}
const standing=new Set(['headwear','helmet','footwear','backpack','shoulderBag','belt','utilityBelt','pouches'])
const soft=new Set(['shirt','jacket','midlayer','undershirt','coat','suit','dress','costume','trousers','shorts','skirt','socks','gloves'])
const sleeves=new Set(['shirt','midlayer','jacket','coat','undershirt','dress','suit','costume'])

// Use the same dye lot as the Vicinity drawing. Only fall back to the
// wearer's palette for a cut that never had a recorded fabric.
export function looseFabric(g,o){
  const cut=inventoryGear[o.loose]
  if(!cut)return
  return fabricAt(g,o,o.loose)??garmentFabric(g.wardrobe??survivorIdentity(g).state,cut)
}

export function foldedMaterial(view){
  if(!view.foldedMaterial){
    const mat=view.material({dermis:skinAtlas(),fabric:fabricAtlas()})
    mat.defines.TAILORED=1
    mat.defines.STATIC_PORTRAIT=1
    mat.defines.FOLDED_PRINT=1
    view.foldedMaterial=mat
  }
  return view.foldedMaterial
}

// A garment is cut in its own bind frame. Detach it from the rig, close
// the gap between paired items, then lay soft goods face up with the
// sleeves tucked under the body. Keep the dye, weave UVs and all trims.
export function foldedGeometry(skeleton,id,fabric){
  const cut=inventoryGear[id]
  const {slot}=garments[cut]
  const state=equip(base,cut,fabric?{color:fabric.color,pattern:fabric.pattern}:{})
  const fine=sleeves.has(slot)||slot==='headwear'||slot==='eyewear'||slot==='footwear'
  const mesh=outfitMesh(skeleton,0,state,{single:cut,foldedId:id,lod:fine?0:1})
  mesh.deleteAttribute('rigJoints')
  const {position:p,uv}=mesh.attributes
  // Checks, insignia and stripes use the location on the original cut.
  // Reprojecting onto the flattened sleeves turns checks into stripes.
  mesh.setAttribute('unfolded',p.clone())
  mesh.computeBoundingBox()
  const {min,max}=mesh.boundingBox
  let gap=0
  if(paired.includes(slot)&&min.x<0&&max.x>0){
    gap=Infinity
    for(let i=0;i<p.count;i++)gap=Math.min(gap,Math.abs(p.getX(i)))
    gap=Math.max(0,gap-.016)
  }
  const pack=slot==='backpack'&&cut!=='sashimono'
  const upright=standing.has(slot)&&!pack,fabricDepth=slot==='costume'?.21:soft.has(slot)?.39:.86
  const fold=sleeves.has(slot)?Math.min((max.x-min.x)*.28,.205):Infinity
  const axis=(max.z+min.z)*.5
  const waist=max.y-min.y>1?(min.y+max.y)*.5-.045:-Infinity
  for(let i=0;i<p.count;i++){
    uv.setX(i,0)
    const x=p.getX(i),side=Math.sign(x),w=Math.abs(x)-gap
    p.setX(i,w*side)
    if(upright)continue
    if(pack){
      // Set the pack on its harness. The soft webbing folds flat under
      // the rigid frame, leaving the front pockets and lashings on top.
      const z=p.getZ(i)
      p.setXYZ(i,-w*side,z<-.129?-z:.129-(z+.129)*.11,-p.getY(i))
      continue
    }
    const z=(p.getZ(i)-axis)*fabricDepth
    let height=z
    if(w>fold){
      // Turn the cloth over a rounded edge. Leave the torso broad enough
      // for buttons and high visibility stripes to remain readable.
      const a=Math.min(Math.PI,(w-fold)/.052)
      const free=w-fold-.052*a
      const radius=Math.max(.024,.052+z*.42)
      p.setX(i,side*(fold+radius*Math.sin(a)-free))
      height=z-2*radius*Math.sin(a/2)**2
    }
    const y=p.getY(i)
    if(y<waist){
      const leg=waist-y,a=Math.min(Math.PI,leg/.072)
      const radius=Math.max(.03,.072+height*.37)
      p.setXYZ(i,p.getX(i),height-2*radius*Math.sin(a/2)**2,-waist+radius*Math.sin(a)-(leg-a*.072))
    }else p.setXYZ(i,p.getX(i),height,-y)
  }
  if(cut==='sashimono')mesh.rotateZ(Math.PI/2)
  if(!upright){
    mesh.deleteAttribute('normal')
    mesh.computeVertexNormals()
  }
  mesh.computeBoundingBox()
  mesh.computeBoundingSphere()
  return mesh
}
