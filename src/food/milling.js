// A field gives the raw crop. Grinding, threshing, drying and pressing
// lead back to the same products sold at a kitchen counter.
export const fieldGoods=[
  ['wheat','Wheat ears',.24,'A tied bundle of grain. Use a workbench to grind flour.'],
  ['rawBarley','Barley ears',.17,'Rub the hulls off at a workbench for pearl barley, or toast for tea.'],
  ['rye','Rye grain',.21,'Dense rye kernels. Mix with flour for a dark loaf or crispbread.'],
  ['oats','Oat sheaf',.21,'Thresh a pair of sheaves into dry oats for porridge.'],
  ['rapeseed','Oilseeds',.14,'Tiny black seeds from the yellow fields. Press them for cooking oil at a bench.'],
  ['sugarBeet','Sugar beet',.32,'Boil the sliced roots to make sugar for preserves and baking.']
]
export const millMeals=[
  ['grapeJuice','Grape juice',.28,13,27,'Pressed purple grapes. Drink before the juice turns.',
    {mood:8,perish:1440},{grapes:2},1,false],
  ['ryeBread','Dark rye loaf',.31,36,0,'A heavy loaf made from rye grain, flour and yeast.',
    {mood:7,perish:4320},{rye:1,flour:1,yeast:1},2],
  ['crispbread','Rye crispbread',.12,22,-5,'A stack of dry rye crackers for carrying all week.',
    {energy:6},{rye:2,salt:1,water:1},3],
  ['barleyTea','Roasted barley tea',.24,3,23,'A warm, nutty brew made from toasted grains.',
    {warmth:19,mood:10},{rawBarley:1,water:1},2]
]
export function registerFields(item,provision,make){
  for(const [id,name,kg,note] of fieldGoods)provision(id,name,kg,0,0,note,{ingredient:true})
  item('flax','Flax stems','Supplies',.12,'tree',{note:'Strip the long fibres and twist them into twine.'})
  provision('grapes','Purple grapes',.18,12,13,'A bunch of red grapes. Press them or dry them into raisins.',{mood:6,perish:2880})
  for(const [id,label,kg,food,water,note,effects,cost,n,fire=true] of millMeals){
    provision(id,label,kg,food,water,note,effects)
    make(id,cost,n,fire,'cook')
  }
  make('flour',{wheat:2},1,false,'craft',true)
  make('barley',{rawBarley:2},1,false,'craft',true)
  make('cereal',{oats:2})
  make('oil',{rapeseed:2},1,false,'craft',true)
  make('sugar',{sugarBeet:2},2,true,'cook')
  make('raisins',{grapes:2},2,true,'cook')
}
