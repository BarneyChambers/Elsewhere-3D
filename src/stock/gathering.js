import {hash} from '../geo.js'

// Picking the crop is a world decision. Rolling its yield is a search
// decision. A contiguous field uses one crop at every crossing of a tile
// boundary. A small allotment can grow a different crop on each bed.
const roots=['potato','carrot','beetroot','parsnip','onion','leek','cabbage']
const summer=['tomato','courgette','cucumber','runner','pepper','pumpkin','aubergine']
const grains=['wheat','barley','wheat','oats','rye']
const temperate=['apple','pear','apple']
const warm=['orange','lemon','pear']
const lowlands={flax:'flax',sugar_beet:'sugarBeet',wheat:'wheat',barley:'barley',rapeseed:'rapeseed',potato:'potato'}
const pick=(list,key,seed)=>list[(hash(key+'/crop-line',seed)>>>0)%list.length]

export function fieldHarvest(f,seed,point,grain){
  const land=f.tags.landuse
  const variety=f.polder?.crop??f.tags.crop
  if(land==='vineyard')return 'grapes'
  // Distance from the equator at the first vertex keeps the choice
  // stable even if the orchard crosses a latitude band or a sector.
  if(land==='orchard')return pick(Math.abs(f.p[0][1])<3000000?warm:temperate,f.id,seed)
  if(land==='farmland'){
    if(Object.hasOwn(lowlands,variety))return lowlands[variety]
    return pick(grain?grains:roots,f.id,seed)
  }
  return pick(hash(point+'/bed',seed)&1?summer:roots,point,seed)
}
const bonus=(chance,choices)=>({chance,choices:choices.map(([weight,items])=>({weight,items}))})
const orchard=bonus(.18,[[3,{herbs:1}],[1,{worms:1}]])
const field=bonus(.24,[[3,{seed:1}],[2,{worms:1}],[1,{greens:1}]])
const grain=bonus(.24,[[4,{seed:1}],[1,{worms:1}]])
const line=(name,id,extra,quantity=2)=>({
  kind:'crops',name,stock:{[id]:1},draws:[2,3],extra,regrowth:{[id]:quantity}
})
export const harvests={
  herbs:line('Cut terrace herbs','herbs',bonus(.2,[[3,{seed:1}],[1,{worms:1}]])),
  greens:line('Gather garden greens','greens',bonus(.39,[[4,{seed:1}],[2,{radish:1}],[2,{spinach:1}],[1,{worms:1}]])),
  wheat:line('Gather wheat','wheat',grain),barley:line('Gather barley','rawBarley',grain),
  rye:line('Gather rye','rye',grain),oats:line('Gather oats','oats',grain),
  rapeseed:line('Collect oilseeds','rapeseed',grain),flax:line('Cut flax','flax',grain),
  sugarBeet:line('Lift sugar beet','sugarBeet',field),potato:line('Dig potatoes','potato',field),
  carrot:line('Pull carrots','carrot',field),beetroot:line('Pull beetroot','beetroot',field),
  parsnip:line('Dig parsnips','parsnip',field),onion:line('Lift onions','onion',field),
  leek:line('Pull leeks','leek',field),cabbage:line('Cut cabbages','cabbage',field),
  tomato:line('Pick tomatoes','tomato',field),courgette:line('Cut courgettes','courgette',field),
  cucumber:line('Pick cucumbers','cucumber',field),runner:line('Pick runner beans','runner',field),
  pepper:line('Pick sweet peppers','pepper',field),pumpkin:line('Pick pumpkins','pumpkin',field,1),
  aubergine:line('Pick aubergines','aubergine',field),
  apple:line('Gather apples','apple',orchard),pear:line('Gather pears','pear',orchard),
  orange:line('Gather oranges','orange',orchard),lemon:line('Gather lemons','lemon',orchard),
  grapes:line('Pick grapes','grapes',orchard)
}
export function gatheringFor(f){
  const key=f.gathering
  if(!key||!Object.hasOwn(harvests,key)||f.kind!==harvests[key].kind||f.storage||f.pickup||f.fitting||f.metro||f.reserve)return
  return harvests[key]
}
