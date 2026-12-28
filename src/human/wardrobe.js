import {garments} from '../wardrobe/catalogue.js'
import {inventoryGear} from '../wardrobe/ratings.js'
import {wornSlots} from '../wardrobe/loadout.js'

// The custom profile already owns its starting clothes. Project equipped
// inventory items over those colours, never the legacy rig's default costume.
export function wornHuman(g,fitted){
  if(g.wardrobe)return fitted
  const ids=new Set()
  for(const slot of wornSlots){
    const item=g.equip?.[slot]
    if(item&&Object.hasOwn(inventoryGear,item))ids.add(inventoryGear[item])
  }
  if(!ids.size)return
  return {...fitted,items:fitted.items.filter(item=>ids.has(item.id))}
}

export function humanStyle(initial,wardrobe){
  if(!wardrobe)return initial
  const style={...initial}
  let level=0
  for(const {id,color,sleeve,pattern} of wardrobe.items){
    const slot=garments[id]?.slot
    const draw=(place,cut)=>{
      style[place]=cut
      style[place+'Color']=color
      style[place+'Pattern']=pattern
      if(place==='top'||place==='outer')style.pattern=pattern
    }
    switch(slot){
      case 'shirt':
        if(!level)style.outer='none'
        draw('top',id==='stringer'||sleeve==='none'?'vest':sleeve==='long'||/Shirt|flannel|tunic/.test(id)?'longshirt':'shirt')
        break
      case 'undershirt':
        style.underwearColor=color
        break
      case 'midlayer':
        if(!level)draw('outer','jacket')
        break
      case 'jacket': case 'coat':
        level=1
        draw('outer',slot)
        break
      case 'trousers': case 'shorts': case 'skirt':
        draw('bottom',slot==='trousers'?'pants':slot)
        break
      case 'footwear':
        draw('feet',/Boots|wellies|sabatons/.test(id)?'boots':'shoes')
        break
      case 'suit': case 'dress':
        style.outer='none'
        draw('top','longshirt')
        draw('bottom',slot==='dress'?'skirt':'pants')
        break
    }
  }
  return style
}
