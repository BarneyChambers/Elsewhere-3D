import {insulation,rainProtection} from '../climate.js'
import {items} from '../items.js'
import {kgLimit,packMass,roomFor,slotLimit,usedSlots} from '../packing.js'
import {presets} from './catalogue.js'
import {costumeCare} from './costume-loot.js'
import {outfitPieces} from './dressing.js'
import {firstDye} from './fabric-stack.js'
import {visibleWardrobe} from './gameplay.js'
import {obstructingGear,protection} from './loadout.js'
import {clothingManifest,hiddenBy,inventoryGear} from './ratings.js'
import {dress} from './wardrobe.js'

export const canTry=id=>Object.hasOwn(inventoryGear,id)||!!items[id]?.costume

// A real set may have a missing shoe, an extra hat or an individual print.
// Only use what is still in the opened container. Other choices are labelled
// examples from the public wardrobe, independent of undiscovered stock.
export function matchingSets(g,id,source){
  const cut=inventoryGear[id]
  if(!cut)return []
  const sets=[]
  if(source){
    const fabrics=g.storedFabrics?.[source.id],bag=g.cache?.[source.id]
    if(fabrics&&bag){
      const ids=outfitPieces(fabrics,bag)
      if(ids.length>1&&ids.includes(id))sets.push({name:'Here · '+source.name,ids,fabrics,found:true})
    }
  }
  for(const preset of presets){
    if(preset.stagewear||!preset.items.includes(cut))continue
    const fabrics=clothingManifest(dress(preset.id,g.wardrobe?.seed??0))
    if(Object.hasOwn(fabrics,id)&&Object.keys(fabrics).length>1)
      sets.push({name:preset.name,ids:Object.keys(fabrics),fabrics,preset:preset.id})
  }
  return sets
}

export function fitStats(g){
  const {equip,bag,testKit,loan,loanCount}=g
  return {heat:insulation(g),rain:rainProtection(g),guard:protection(equip),limit:kgLimit(g),slots:slotLimit(equip),
    load:packMass(bag,testKit,loan,loanCount),used:usedSlots(bag,equip,testKit,loan,loanCount)}
}

// Keep the fitting on a disposable survivor. Even when a player is too
// heavily loaded to switch, show the result and tell them what must move.
export function tryOn(g,id,dye,source,set){
  if(!canTry(id))return
  const equip={...g.equip},bag={...g.bag},fabrics={...g.fabrics}
  const look=Object.assign(Object.create(g),{equip,bag,fabrics})
  const delta={},stow=[],remove=[]
  const ids=set?.ids??[id]
  for(const key of ids){
    const it=items[key],slot=it.slot
    const take=set?.found||key===id&&source
    if(!bag[key]||take){
      delta[key]=1
      bag[key]=(bag[key]||0)+1
    }
    if(it.costume){
      look.wardrobe=costumeCare(look,dress(it.costume,g.wardrobe?.seed??0))
      continue
    }
    const worn=equip[slot]
    if(worn&&worn!==key)stow.push(worn)
    equip[slot]=key
    const shade=(key===id&&dye)||(set?.found&&set.fabrics[key])||g.fabrics?.[key]||set?.fabrics[key]
    if(shade)fabrics[key]=firstDye(shade)
  }
  // Fit the whole proposed set before checking seals. An old pack being
  // replaced by a suit's own pack should never count as an obstruction.
  for(const key of ids){
    if(!items[key].slot)continue
    let other
    while((other=obstructingGear(equip,key,items[key].slot))){
      if(ids.includes(other))return
      remove.push(other)
      delete equip[items[other].slot]
    }
  }
  const reason=roomFor(g,delta,equip)
  const hidden=hiddenBy(visibleWardrobe(look).items,id)
  return {look,ids,stow,remove,reason,hidden,before:fitStats(g),after:fitStats(look)}
}
