// Times in the inventory are world minutes. Durations begin when a source
// is opened and are carried between the pack, ground, lockers and car.
export const ingredients=[
  ['apple','Orchard apple',.16,12,8,'Sweet under a bruised skin. Two make a bottle of juice.',{perish:5760,mood:4}],
  ['pear','Russet pear',.18,13,9,'Soft at the stem. Good in a pie.',{perish:2880,mood:6}],
  ['lemon','Lemon',.09,3,5,'Zest for a tart or a jar of marmalade.',{perish:5760}],
  ['tomato','Vine tomatoes',.18,9,11,'Still smell of the greenhouse. Use in soup or sandwiches.',{perish:2880}],
  ['onion','Brown onion',.14,8,-2,'Keeps in a dry pocket. The base of a good fry-up.',{perish:8640}],
  ['potato','Baking potatoes',.31,10,0,'Starchy and a bit green. Better cooked.',{perish:7200,risk:13}],
  ['carrot','Bunched carrots',.23,13,5,'Crunchy roots. Save a bunch for a curry.',{perish:4320}],
  ['mushroom','Field mushrooms',.13,6,3,'Earthy caps from a damp pasture. Grill before eating.',{perish:1440,risk:24}],
  ['eggs','Farm eggs',.24,14,1,'Four eggs in a folding card box. Cook them first.',{perish:2880,risk:35}],
  ['cheese','Waxed cheddar',.21,24,-3,'A sharp wedge in red wax. Melts well.',{perish:5760}],
  ['sausage','Smoked sausage',.29,31,-8,'Dense and salty. Good in a skillet.',{perish:4320}],
  ['steak','Raw steak',.32,16,0,'Fresh beef. Cook it with potatoes and carrots for Sunday dinner.',{perish:1080,risk:58}],
  ['flour','Baker’s flour',.39,0,0,'Stoneground flour for pies, tarts and pastries.',{ingredient:true}],
  ['sugar','Sugar cubes',.11,6,-1,'Crumbling at the corners. Dissolve in a drink or a preserve.',{energy:6}],
  ['coffee','Roast coffee beans',.18,0,0,'Dark beans in a folded paper bag. Brew over a fire.',{ingredient:true}],
  ['milk','Whole milk',.51,12,22,'The bottle is still cold. Use it before it turns.',{perish:1440,returns:'empty'}]
]

// Normal crafting transactions handle batch yields, weight, slots and
// learning. Cold recipes are useful to someone on the move without a camp.
export const dishes=[
  ['juice','Pressed apple juice',.31,12,31,'Two apples crushed into a single sweet drink.',{energy:9,mood:8,perish:2160},{apple:2},1,false],
  ['lemonade','Lemonade',.29,4,32,'Tart, cold and just sweet enough.',{energy:9,mood:12,perish:2160},{lemon:1,sugar:1,water:1},2,false],
  ['brew','Camp coffee',.28,1,21,'A bitter cup for the first watch.',{warmth:16,energy:29,mood:5},{coffee:1,water:1},2],
  ['latte','Milky coffee',.31,11,24,'Foamed milk and dark roast in a chipped red cup.',{warmth:19,energy:28,mood:13,perish:1080},{milk:1,coffee:1},2],
  ['toast','Cheese on toast',.21,33,0,'The edges have just started to bubble.',{warmth:10,mood:7,perish:1800},{bread:1,cheese:1},2],
  ['omelette','Herb omelette',.23,41,6,'A four-egg breakfast folded around wild herbs.',{warmth:14,mood:12,perish:1440},{eggs:1,herbs:1}],
  ['pie','Orchard pie',.22,34,4,'Pear and apple under a lattice crust.',{mood:17,energy:6,perish:2880},{pear:1,apple:1,flour:1},3],
  ['tart','Lemon tart',.23,26,4,'Sharp lemon curd in a crisp shell.',{energy:13,mood:21,perish:2160},{flour:1,eggs:1,lemon:1},3],
  ['sandwich','Garden sandwich',.24,27,7,'A pair of sandwiches with fresh greens and tomato.',{mood:8,perish:1800},{greens:1,tomato:1,bread:1},2,false],
  ['skillet','All-day fry-up',.36,49,5,'Sausage, soft onions and crisp potatoes.',{mood:16,warmth:18,perish:1800},{sausage:1,onion:1,potato:1},2],
  ['roast','Sunday dinner',.37,56,8,'Steak, golden potatoes and carrots. Enough for two.',{warmth:22,mood:23,perish:1440},{steak:1,potato:1,carrot:1},2],
  ['soup','Tomato soup',.38,22,26,'Rich broth with slow-cooked onions.',{warmth:26,mood:10,perish:1440},{tomato:1,water:1,onion:1},2],
  ['curry','Root vegetable curry',.39,47,9,'Sweet carrot and potato over spiced rice.',{warmth:28,mood:13,perish:1800},{carrot:1,potato:1,rice:1},2],
  ['skewers','Woodland skewers',.27,31,8,'Charred mushrooms with garden tomatoes.',{warmth:13,mood:11,perish:1260},{mushroom:1,tomato:1}],
  ['pastry','Morning buns',.17,29,2,'Two golden spirals with a sweet crust.',{mood:14,energy:10,perish:2880},{flour:1,milk:1,sugar:1},3],
  ['marmalade','Clear marmalade',.22,27,4,'Golden shreds of lemon peel. Keeps without refrigeration.',{mood:14,energy:8},{lemon:2,sugar:1}]
]
export function registerFood(provision,make){
  for(const row of ingredients)provision(...row)
  for(const [id,name,w,food,water,note,extra,cost,count=1,hot=true] of dishes){
    provision(id,name,w,food,water,note,extra)
    make(id,cost,count,hot,'cook')
  }
}
