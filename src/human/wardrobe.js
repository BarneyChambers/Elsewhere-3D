import {garments} from '../wardrobe/catalogue.js'
import {inventoryGear} from '../wardrobe/ratings.js'
import {wornSlots} from '../wardrobe/loadout.js'

// A clean shave stays clean unless the player selected a beard or stubble.
export const canGrowBeard=style=>(style.beard??'none')!=='none'||style.stubble>0

// The fallback renderer needs the whole dressed body while the public
// avatar loads. Keep the visible overlay separate from validated clothing
// records, so a remote selection cannot become a saved or owned garment.
const overlays=new WeakMap()
export function bindPeerLayers(state,mask){
  if(!Number.isSafeInteger(mask)||mask<1||mask>=2**state.items.length)throw Error('Invalid clothing layers')
  const items=state.items.filter((_,i)=>Math.floor(mask/2**i)%2)
  overlays.set(state,{...state,items})
  return state
}

// The custom profile already owns its starting clothes. Project equipped
// inventory items over those colours, never the legacy rig's default costume.
export function wornHuman(g,fitted){
  if(g.wardrobe)return overlays.get(g.wardrobe)??fitted
  const ids=new Set()
  for(const slot of wornSlots){
    const item=g.equip?.[slot]
    if(item&&Object.hasOwn(inventoryGear,item))ids.add(inventoryGear[item])
  }
  if(!ids.size)return
  return {...fitted,items:fitted.items.filter(item=>ids.has(item.id))}
}

// Slot priority is independent of equip order. In particular, changing the
// dye of a shirt can move it to the end of a saved wardrobe.
export function clothingLayers(wardrobe){
  const slots=Object.create(null)
  for(const g of wardrobe?.items??[])slots[garments[g.id]?.slot]=g
  const base=slots.suit??slots.dress??slots.shirt??slots.undershirt
  const middle=slots.midlayer,outer=slots.coat??slots.jacket
  const vest=!outer&&middle&&middle.sleeve===0?middle:null
  const bottom=slots.suit??slots.dress??slots.trousers??slots.shorts??slots.skirt
  return {slots,base,middle,outer,vest,bottom}
}

function topCut(g){
  const sleeve=g.sleeve??garments[g.id].sleeve??1
  return sleeve===0?'vest':sleeve<.75?'shirt':'longshirt'
}

export function humanStyle(initial,wardrobe,blood=true){
  if(!wardrobe)return initial
  // Keep physical finishes local to the rendered copy. The same saved
  // character can wear different recovered items in successive fits.
  const fabric={blood}
  const style={...initial,fabric}
  const {slots,base,middle,outer,vest,bottom}=clothingLayers(wardrobe)
  function draw(g,place,cut){
    fabric[place]=g
    style[place]=cut
    style[place+'Color']=g.color
    style[place+'Pattern']=g.pattern
  }
  if(slots.underwear||slots.undershirt){
    fabric.underwear=slots.underwear??slots.undershirt
    style.underwearColor=fabric.underwear.color
  }
  if(base||middle)style.outer='none'
  if(base)draw(base,'top',topCut(base))
  // The open jacket has one inset panel. It shows the visible middle
  // garment where present. A closed coat has no exposed shirt panel.
  if(outer){
    if(middle)draw(middle,'top',topCut(middle))
    draw(outer,'outer',garments[outer.id].slot)
  }else if(middle&&!vest){
    if(middle.id==='jumper')draw(middle,'top','longshirt')
    else draw(middle,'outer',middle.id==='poncho'?'coat':'jacket')
  }
  if(base||middle||outer){
    style.topPattern??='plain'
    style.pattern=style.outer==='none'?style.topPattern:style.outerPattern
  }
  if(bottom){
    const item=garments[bottom.id]
    const skirt=item.slot==='skirt'||item.slot==='dress'
    draw(bottom,'bottom',skirt?'skirt':item.slot==='shorts'||item.shortLegs?'shorts':'pants')
  }
  const feet=slots.footwear
  if(feet)draw(feet,'feet',/Boots|wellies|sabatons|skates/.test(feet.id)?'boots':'shoes')
  return style
}
