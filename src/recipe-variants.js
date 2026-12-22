import {berryTones,nutKinds} from './food/wild.js'

const fruitChoices=(ids,count,extras={})=>Object.fromEntries(ids.map(id=>[id,{[id]:count,...extras}]))
const berries=Object.keys(berryTones).filter(id=>id!=='berries')

// A substitute is chosen explicitly. Its keyed ingredient distinguishes
// the command, while the preparation retains the original product ID.
export const alternatives={
  thread:{flax:{flax:2}},
  orchard:fruitChoices(['apple','pear','peach','plum','fig'],2),
  jam:fruitChoices(berries,3),
  nuts:fruitChoices(nutKinds.filter(id=>id!=='chestnuts'),1),
  trailcakes:{apple:{apple:1,cereal:1},pear:{pear:1,cereal:1},...fruitChoices(berries,2,{cereal:1})},
  driedfish:{lemon:{freshfish:1,lemon:1}},
  relish:{carrot:{carrot:2,onion:1,sugar:1}},
  trailMix:{orchard:{nuts:1,orchard:1}},
  tunaRice:{fish:{rice:1,fish:1,sweetcorn:1}},
  pastaBake:{fish:{pasta:1,fish:1,cheese:1}},
  lentilSoup:{tomato:{lentils:1,tomato:2,water:1}},
  tomatoPasta:{tomato:{pasta:1,tomato:2,herbs:1}},
  crumble:{pear:{pear:2,cereal:1,butter:1},apple:{apple:2,cereal:1,butter:1}},
  chutney:{apple:{apple:2,vinegar:1,spices:1}},
  hotCocoa:{chocolate:{chocolate:1,milk:1}}
}

export function prepareVariants(recipes,items,workshops=[],variants=alternatives){
  const bases=new Set(recipes.map(r=>r.id))
  for(const product of Object.keys(variants))if(!bases.has(product))
    throw Error('Missing base recipe for '+product)
  const rows=[]
  for(const base of recipes){
    rows.push(base)
    if(!Object.hasOwn(variants,base.id))continue
    for(const [id,cost] of Object.entries(variants[base.id])){
      const key=base.id+'-'+id
      if(!Object.hasOwn(items,id)||!cost||!Object.hasOwn(cost,id))throw Error('Missing substitute for '+key)
      rows.push({...base,cost,key,variant:items[id].name})
    }
  }
  return rows.concat(workshops)
}
