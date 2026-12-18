// A substitute is chosen explicitly. Its keyed ingredient distinguishes
// the command, while the preparation retains the original product ID.
export const alternatives={
  orchard:{apple:{apple:2},pear:{pear:2}},
  trailcakes:{apple:{apple:1,cereal:1},pear:{pear:1,cereal:1}},
  driedfish:{lemon:{freshfish:1,lemon:1}},
  relish:{carrot:{carrot:2,onion:1,sugar:1}}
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
