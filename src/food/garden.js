// A packet chooses a cultivar. The previous mixed packet still chooses
// between the four original vegetables according to day length and weather.
// Temperature windows are in-game balance values. Extra hours are added to
// the bed's own field survey, once, when sizing its growing cycle.
function cultivar(label,name,extra,low,high,weight,food,water,perish,note){
  return {label,name,extra,low,high,weight,food,water,perish,note}
}
export const cultivars={
  beetroot:cultivar('Beetroot','beetroots',2,4,29,.16,11,4,4320,'Deep red roots. Make a pot of borscht or seal in vinegar.'),
  radish:cultivar('Radish','radishes',-4,2,26,.08,6,5,2880,'A crisp, peppery bite for slaw or buttered toast.'),
  parsnip:cultivar('Parsnip','parsnips',3,3,25,.19,13,2,4320,'A sweet pale root. Roasts well with carrots.'),
  leek:cultivar('Leek','leeks',2,3,26,.2,8,6,3600,'A white stem and broad green leaves. Slice into potato soup.'),
  cabbage:cultivar('Red cabbage','red cabbages',4,4,27,.36,15,9,4320,'Layered violet leaves for slaw or stuffed cabbage rolls.'),
  spinach:cultivar('Spinach','spinach bunches',-3,3,24,.1,8,5,1440,'A handful of dark green leaves. Wilt them in cream.'),
  cauliflower:cultivar('Cauliflower','cauliflowers',4,6,26,.33,15,8,3240,'A dense white head. Bake under a crust of cheese.'),
  broccoli:cultivar('Broccoli','broccoli heads',3,5,27,.23,13,6,2520,'Stems and green florets for a pot of soup.'),
  cucumber:cultivar('Cucumber','cucumbers',1,12,34,.21,7,16,2880,'Juicy enough to ease thirst. Serve chilled or in a salad.'),
  aubergine:cultivar('Aubergine','aubergines',6,15,36,.26,0,0,2880,'A glossy purple aubergine. Cook it in ratatouille or roast over a flame.'),
  courgette:cultivar('Courgette','courgettes',1,11,34,.2,10,8,2880,'A summer squash for fritters and stews.'),
  pepper:cultivar('Bell pepper','bell peppers',3,13,35,.16,9,9,2880,'A red sweet pepper. Hollow it out and fill with rice.'),
  chilli:cultivar('Red chilli','red chillies',2,14,36,.04,0,0,4320,'A fiery little pod for bean chilli or infused oil.'),
  pumpkin:cultivar('Pumpkin','pumpkins',8,12,35,.83,0,0,7200,'A small winter squash. Make creamy soup or a spiced pie.'),
  runner:cultivar('Runner beans','bean bunches',2,10,32,.14,0,0,2160,'Long green pods. Cook with spices or stir into a pot of chilli.'),
  strawberry:cultivar('Strawberries','strawberry punnets',3,7,29,.13,11,8,1620,'A punnet of sweet berries. Eat soon or cook into jam.')
}
export const packetFor=id=>id+'Seeds'
export const packetNames=Object.keys(cultivars).map(packetFor)
export const packetCrops=Object.fromEntries(Object.keys(cultivars).map(id=>[packetFor(id),id]))
export const packets=Object.fromEntries(packetNames.map(name=>[name,1]))
const singular={runner:'Runner bean',strawberry:'Strawberry'}
export function registerGarden(item,provision,make){
  for(const [id,crop] of Object.entries(cultivars)){
    const {label,name,weight,food,water,perish,note,low,high}=crop
    const packet=packetFor(id)
    provision(id,label,weight,food,water,note,{perish,packet,...(!food&&!water?{ingredient:true}:{})})
    item(packet,(singular[id]??label)+' seeds','Supplies',.02,'tree',{
      sows:id,action:'Sow',note:`Grow ${name} in a plot at ${low}–${high} °C. Save a packet from each harvest.`
    })
  }
  for(const [id,label,weight,food,water,note,effects,cost,n=2,hot=true] of gardenDishes){
    provision(id,label,weight,food,water,note,effects)
    make(id,cost,n,hot,'cook')
  }
}

export const gardenDishes=[
  ['slaw','Crunchy slaw',.24,21,10,'Thin ribbons of cabbage and radish with a little vinegar.',
    {mood:6,perish:1080},{cabbage:1,radish:1,vinegar:1},2,false],
  ['beetPickle','Pickled beetroot',.19,16,4,'A sweet, sharp preserve. Keeps at room temperature.',
    {mood:7},{beetroot:2,vinegar:1,sugar:1},2,false],
  ['radishToast','Radish tartine',.18,24,1,'Fresh radish rounds on thickly buttered bread.',
    {energy:5,mood:7,perish:1080},{bread:1,radish:1,butter:1},2,false],
  ['gazpacho','Chilled tomato soup',.28,19,23,'Cool cucumber, tomato and sweet pepper for a hot afternoon.',
    {mood:10,perish:1080},{tomato:2,cucumber:1,pepper:1},2,false],
  ['gardenSalad','Summer salad',.19,19,13,'Fresh spinach and cucumber with lemon.',
    {mood:8,perish:900},{spinach:1,cucumber:1,lemon:1},2,false],
  ['berryCream','Strawberries and cream',.15,17,9,'Juicy berries under a little whipped cream.',
    {mood:20,energy:5,perish:720},{strawberry:1,cream:1},2,false],
  ['borscht','Beetroot borscht',.34,35,19,'A bowl of ruby beetroot soup with cabbage and potato.',
    {warmth:24,mood:11,perish:1920},{beetroot:1,cabbage:1,potato:1}],
  ['soupLeek','Leek and potato soup',.34,34,18,'Soft leeks and potato in vegetable stock.',
    {warmth:22,mood:9,perish:1800},{leek:1,potato:1,stockCube:1}],
  ['brocSoup','Broccoli soup',.31,29,16,'A thick green soup blended with cream.',
    {warmth:21,mood:10,perish:1080},{broccoli:1,cream:1,stockCube:1}],
  ['gratin','Cauliflower cheese',.32,42,6,'Tender florets baked in a golden cheese sauce.',
    {warmth:17,mood:15,perish:1080},{cauliflower:1,cheese:1,milk:1}],
  ['dipSpinach','Creamed spinach',.22,24,7,'Wilted leaves folded into warm cream with a hint of spice.',
    {warmth:13,mood:9,perish:960},{spinach:2,cream:1,spices:1}],
  ['roastRoots','Glazed roots',.26,30,4,'Carrots and parsnips roasted with a glaze of honey.',
    {warmth:14,mood:10,perish:2160},{parsnip:1,carrot:1,honey:1}],
  ['rolls','Stuffed cabbage rolls',.27,36,6,'Rice and chopped mushrooms wrapped in red cabbage.',
    {warmth:17,mood:11,perish:1620},{cabbage:1,rice:1,mushroom:1}],
  ['stuffedPeppers','Stuffed peppers',.3,38,6,'Sweet peppers roasted with rice and lentils.',
    {warmth:16,mood:8,perish:1620},{pepper:2,rice:1,lentils:1}],
  ['beanChilli','Three bean chilli',.35,43,9,'Long green beans, tinned beans and chickpeas with a kick.',
    {warmth:24,mood:13,perish:1620},{runner:1,beans:1,chickpeas:1,chilli:1}],
  ['chilliOil','Chilli oil',.13,0,0,'Infused oil for spicy aubergine or a batch of hot beans.',
    {ingredient:true},{chilli:1,oil:1}],
  ['charredEggplant','Spicy aubergine',.22,27,2,'Smoky slices cooked with chilli oil.',
    {warmth:17,mood:9,perish:1560},{aubergine:1,chilliOil:1}],
  ['ratatouille','Ratatouille',.34,33,13,'A slow stew of aubergine, courgette and tomato.',
    {warmth:20,mood:12,perish:1800},{aubergine:1,courgette:1,tomato:2}],
  ['courgetteCake','Courgette fritters',.18,25,2,'Crisp golden cakes of grated courgette and egg.',
    {warmth:12,mood:7,perish:1440},{courgette:1,flour:1,eggs:1},3],
  ['hotBeans','Hot runner beans',.17,21,4,'Green beans fried in chilli oil.',
    {warmth:18,mood:7,perish:1440},{runner:2,chilliOil:1}],
  ['soupPumpkin','Pumpkin soup',.29,30,16,'Golden squash with cream and toasted spices.',
    {warmth:24,mood:13,perish:1080},{pumpkin:1,cream:1,spices:1},3],
  ['pumpkinPie','Pumpkin pie',.26,31,2,'Slices of a sweet squash pie with a buttery crust.',
    {mood:18,energy:11,perish:2520},{pumpkin:1,flour:1,butter:1,sugar:1},4],
  ['jamBerry','Strawberry jam',.17,20,2,'A sealed strawberry preserve for the road.',
    {mood:14,energy:7},{strawberry:2,sugar:1}]
]
