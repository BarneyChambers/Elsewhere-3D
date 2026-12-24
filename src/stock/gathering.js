import {hash} from '../geo.js'

// Picking the crop is a world decision. Rolling its yield is a search
// decision. A contiguous field uses one crop at every crossing of a tile
// boundary. A small allotment can grow a different crop on each bed.
const roots=['potato','carrot','beetroot','parsnip','onion','leek','cabbage']
const summer=['tomato','courgette','cucumber','runner','pepper','pumpkin','aubergine']
const grains=['wheat','barley','wheat','oats','rye']
const temperate=['apple','pear','apple','plum','peach','pear']
const warm=['orange','lemon','pear','fig','guava','orange']
const lowlands={flax:'flax',sugar_beet:'sugarBeet',wheat:'wheat',barley:'barley',rapeseed:'rapeseed',potato:'potato'}
const pick=(list,key,seed)=>list[(hash(key+'/crop-line',seed)>>>0)%list.length]

export function fieldHarvest(f,seed,point,grain){
  const land=f.tags.landuse
  const variety=f.polder?.crop??f.tags.crop
  if(land==='vineyard')return 'grapes'
  // Distance from the equator at the first vertex keeps the choice
  // stable even if the orchard crosses a latitude band or a sector.
  if(land==='orchard'&&f.tags['elsewhere:village']==='english')return 'apple'
  if(land==='orchard')return pick(Math.abs(f.p[0][1])<3000000?warm:temperate,f.id,seed)
  if(land==='farmland'){
    if(Object.hasOwn(lowlands,variety))return lowlands[variety]
    return pick(grain?grains:roots,f.id,seed)
  }
  return pick(hash(point+'/bed',seed)&1?summer:roots,point,seed)
}
// Use a separate hash. Adding a regional crop cannot move a trunk,
// change a bush's fruiting roll or perturb the next site in a tile.
const cool=['berry','blueberry','blueberry','cloudberry','currant']
const mild=['berry','raspberry','blackberry','blueberry','currant','berry']
const sunny=['berry','mulberry','blackberry','mulberry']
const dry=['mulberry','berry']
export function bushHarvest(id,seed,env,cover){
  const cold=cover==='taiga'||['tundra','taiga','alpine'].includes(env.biome)||env.temperature<.27
  const warm=cover==='rainforest'||env.biome==='rainforest'||env.temperature>.595
  return pick(cold?cool:cover==='steppe'||env.moisture<.22?dry:warm?sunny:mild,id,seed)
}
export function treeHarvest(id,seed,mode){
  if(mode==='pine')return 'pine'
  if(mode==='palm')return 'coconut'
  if(mode==='date')return 'dates'
  if(mode==='broad'||mode==='green'||mode==='garden')
    return pick(['copse','walnut','chestnut','hazel','copse'],id,seed)
  return 'copse'
}
const bonus=(chance,choices)=>({chance,choices:choices.map(([weight,items])=>({weight,items}))})
const orchard=bonus(.18,[[3,{herbs:1}],[1,{worms:1}]])
const field=bonus(.24,[[3,{seed:1}],[2,{worms:1}],[1,{greens:1}]])
const grain=bonus(.24,[[4,{seed:1}],[1,{worms:1}]])
const line=(name,id,extra,quantity=2)=>({
  kind:'crops',name,stock:{[id]:1},draws:[2,3],extra,regrowth:{[id]:quantity}
})
const shrub=(name,id)=>({...line(name,id,bonus(.16,[[3,{herbs:1}],[1,{worms:1}]])),kind:'berry'})
const under=(name,chance,choices)=>({...line(name,'wood',bonus(chance,choices),1),kind:'woodland'})
const fruitTree=(name,id)=>({
  ...under(name,.68,[[5,{[id]:1}],[2,{[id]:2}],[1,{herbs:1}]]),
  regrowth:{wood:1,[id]:1}
})
export const harvests={
  berry:shrub('Gather wild berries','berries'),raspberry:shrub('Pick raspberries','raspberry'),
  blackberry:shrub('Pick blackberries','blackberry'),blueberry:shrub('Pick blueberries','blueberry'),
  currant:shrub('Pick redcurrants','currant'),cloudberry:shrub('Pick cloudberries','cloudberry'),
  mulberry:shrub('Pick mulberries','mulberry'),
  pine:fruitTree('Forage beneath a pine','pineNuts'),hazel:fruitTree('Forage beneath a hazel','hazelnuts'),
  chestnut:fruitTree('Forage beneath a chestnut','chestnuts'),walnut:fruitTree('Forage beneath a walnut','walnuts'),
  dates:fruitTree('Forage beneath a date palm','dates'),coconut:fruitTree('Forage beneath a coconut palm','coconut'),
  copse:under('Gather fallen branches',.52,[[4,{herbs:1}],[3,{mushroom:1}],[2,{worms:1}],[1,{bouquet:1}]]),
  windfall:under('Forage fallen wood',.61,[[3,{worms:2}],[3,{mushroom:2}],[2,{chanterelle:1}]]),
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
  peach:line('Pick peaches','peach',orchard),plum:line('Pick plums','plum',orchard),
  fig:line('Pick figs','fig',orchard),guava:line('Pick guavas','guava',orchard),
  grapes:line('Pick grapes','grapes',orchard)
}
export function gatheringFor(f){
  const key=f.gathering
  if(!key||!Object.hasOwn(harvests,key)||f.kind!==harvests[key].kind||f.storage||f.pickup||f.fitting||f.metro||f.reserve)return
  return harvests[key]
}
