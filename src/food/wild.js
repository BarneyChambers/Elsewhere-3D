// Keep wild and cultivated fruit separate even where both can be preserved.
// Each berry keeps its colour from the branch to the handful in view.
export const berryTones={
  berries:0xa54369,raspberry:0xde3445,blackberry:0x452c59,blueberry:0x4979bb,
  currant:0xc5242e,cloudberry:0xff8d1a,mulberry:0x8b2f61
}
export const wildFruit=[
  ['raspberry','Raspberries',.12,9,7,1440,'Soft red berries from a bramble. Make preserves before they spoil.'],
  ['blackberry','Blackberries',.12,10,6,2160,'A handful of dark bramble fruit. Good with oats.'],
  ['blueberry','Blueberries',.11,9,7,2160,'Blue berries with a pale bloom. Cook into jam or fold into oatcakes.'],
  ['currant','Redcurrants',.1,8,7,2880,'A tart stem of small red berries. Steep in hot water with honey.'],
  ['cloudberry','Cloudberries',.11,11,6,2160,'Golden fruit from cold northern ground. Serve with cream.'],
  ['mulberry','Mulberries',.13,10,8,1440,'Long purple berries. Preserve before the juice soaks through.'],
  ['peach','Fresh peach',.16,13,11,2160,'Soft orchard fruit. Eat fresh or cut into slices for drying.'],
  ['plum','Plums',.15,12,8,2880,'A pair of purple plums. Stew with spices or dry for the road.'],
  ['guava','Pink guava',.18,13,12,2880,'Fragrant pink flesh under a green skin. Press for juice.'],
  ['fig','Fresh figs',.12,13,7,1440,'Short-lived fruit from a warm orchard. Combine with walnuts or dry.'],
  ['dates','Dates',.11,17,1,8640,'A sweet cluster from a date palm. Good with oats and nuts.'],
  ['coconut','Coconut',.49,19,21,10080,'A heavy palm fruit with a drink of coconut water inside. Grate into rice.'],
  ['chanterelle','Chanterelles',.1,8,3,1440,'Golden mushrooms found beside fallen wood. Fry with herbs.']
]
const nuts=[
  ['walnuts','Walnuts',.12,15,'Ridged kernels in hard shells. Roast or pair with figs.'],
  ['hazelnuts','Hazelnuts',.1,14,'Small nuts in leafy husks. Roast over a campfire.'],
  ['pineNuts','Pine kernels',.08,12,'Pale seeds from pine cones. Toast for rice or a travelling ration.'],
  ['chestnuts','Sweet chestnuts',.17,0,'Glossy nuts in spiny husks. Cook before eating.']
]
export const nutKinds=nuts.map(([id])=>id)
export const wildDishes=[
  ['cloudCream','Cloudberry cream',.16,20,7,'Whipped cream and golden berries. Serve cold.',
    {perish:720,mood:20},{cloudberry:1,cream:1},2,false],
  ['berryBrew','Redcurrant tea',.24,5,25,'Tart redcurrants and a little honey in a steaming mug.',
    {warmth:21,mood:8},{currant:1,honey:1,water:1},2],
  ['stewedPlums','Spiced plums',.22,22,11,'Soft plum halves cooked with sugar and spices.',
    {perish:2880,mood:12},{plum:2,sugar:1,spices:1},2],
  ['guavaJuice','Guava juice',.29,13,26,'Pink juice pressed from two guavas.',
    {perish:1440,mood:7},{guava:2},1,false],
  ['figSalad','Figs and walnuts',.21,27,7,'Split figs with walnuts and soft cheese.',
    {perish:1080,mood:17},{fig:1,walnuts:1,cheese:1},2,false],
  ['coconutRice','Coconut rice',.25,32,13,'Rice simmered in coconut water with shredded flesh.',
    {perish:2160,warmth:16},{rice:1,coconut:1},2],
  ['pineRice','Pine nut rice',.23,27,5,'Rice with toasted pine kernels and chopped herbs.',
    {perish:2160,warmth:14},{rice:1,pineNuts:1,herbs:1},2],
  ['forestPan','Pan of chanterelles',.17,21,4,'Golden caps browned in butter with fresh herbs.',
    {perish:1440,warmth:16,mood:11},{chanterelle:1,herbs:1,butter:1},2],
  ['dateBites','Date and oat bites',.1,21,-2,'Dates rolled in oats and broken hazelnuts. Keep a few for a long walk.',
    {energy:12},{dates:1,cereal:1,hazelnuts:1},3,false]
]
export function registerWild(provision,make){
  for(const [id,name,kg,food,water,perish,note] of wildFruit)
    provision(id,name,kg,food,water,note,{perish,mood:4})
  for(const [id,name,kg,food,note] of nuts)
    provision(id,name,kg,food,food?-2:0,note,food?{}:{ingredient:true})
  make('nuts',{chestnuts:1},1,true,'cook')
  for(const [id,name,kg,food,water,note,effects,cost,n,fire=true] of wildDishes){
    provision(id,name,kg,food,water,note,effects)
    make(id,cost,n,fire,'cook')
  }
}
