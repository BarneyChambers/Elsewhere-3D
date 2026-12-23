// Potters' crocks close the loop. The crock stays with a preserved
// serving through trade and storage and comes back when it is eaten.
// Dried portions trade the extra weight for thirst on a long walk.
const fruit=[
  ['appleButter','Apple butter','apple','sugar','orchard',32,3,'Dark, silky fruit with a caramel edge.'],
  ['pearHoney','Honeyed pears','pear','honey','apiary',34,5,'Each pear half has a little well of honey.'],
  ['peachCompote','Peach compote','peach','sugar','orchard',33,6,'Soft peach slices in their own golden syrup.'],
  ['plumSpread','Purple plum spread','plum','sugar','orchard',30,3,'A tart skin cuts through the sweetness.'],
  ['figHoney','Figs in honey','fig','honey','apiary',36,2,'Tiny fig seeds crunch between the teeth.'],
  ['cloudHoney','Cloudberry honey','cloudberry','honey','apiary',29,3,'Amber berries suspended like beads in honey.'],
  ['brambleJelly','Bramble jelly','blackberry','sugar','bottling',29,2,'Strained until the jelly shines like stained glass.'],
  ['guavaPaste','Guava paste','guava','sugar','cannery',34,1,'Dense enough to cut a slice with a spoon.']
]
const brine=[
  ['dillSpears','Dill cucumber spears','cucumber','dill','deli',19,3,'A sharp crunch followed by a cool herbal finish.'],
  ['pickledRadish','Rose radishes','radish','vinegar','farm',18,2,'Thin pink rounds with a peppery bite.'],
  ['lemonBrine','Preserved lemons','lemon','salt','deli',16,-3,'Bright yellow wedges with soft aromatic peel.'],
  ['carrotCoins','Carrot coins','carrot','vinegar','farm',24,1,'Bright orange coins with scalloped edges.'],
  ['sweetCauliflower','Golden cauliflower','cauliflower','turmeric','cannery',23,1,'Small florets the colour of late summer.'],
  ['brineBeans','Pickled runner beans','runner','vinegar','farm',25,-1,'Long crisp green beans folded into loops.'],
  ['brinePepper','Roasted peppers','pepper','oil','cannery',27,3,'Soft red strips with flecks of blackened skin.'],
  ['gardenMix','Garden pickles','courgette','carrot','bottling',24,2,'Pale green ribbons twisted around carrot sticks.']
]
const relish=[
  ['greenRelish','Apple and onion relish','apple','onion','bottling',27,3,'A spoonful is sweet at first, then sharp.'],
  ['peachChutney','Hot peach chutney','peach','chilli','deli',28,2,'A slow heat hides behind the first taste of peach.'],
  ['beetDip','Beetroot relish','beetroot','radish','farm',23,1,'Deep red shreds with a prickly kick.'],
  ['gingerPear','Pear and ginger chutney','pear','ginger','orchard',29,3,'Small cubes of pear with strands of ginger.'],
  ['pumpkinSpread','Spiced pumpkin butter','pumpkin','spices','bottling',36,1,'A velvety spoonful of autumn.'],
  ['aubergineDip','Aubergine and sesame spread','aubergine','tahini','deli',35,1,'Silky aubergine flecked with sesame.'],
  ['oliveTomato','Olive and tomato relish','tomato','greenOlives','cannery',29,1,'Salty green olives in a bright red sauce.'],
  ['tartGrape','Grape and mustard relish','grapes','dijon','orchard',28,3,'A sweet grape bursts beneath the mustard.']
]
const dried=[
  ['appleLoops','Dried apple rings','apple',null,'orchard',21,-4,'Thin, chewy rings hang from a paper loop.'],
  ['pearCrisps','Pear crisps','pear',null,'orchard',23,-4,'Delicate slices with a soft centre.'],
  ['sunPlums','Prunes','plum',null,'deli',25,-3,'Dark plums folded into soft, sticky bites.'],
  ['figCoins','Pressed fig coins','fig',null,'deli',27,-3,'Each little disc is pressed with a leaf.'],
  ['berryRibbon','Strawberry fruit strips','strawberry',null,'orchard',21,-3,'A scarlet ribbon unfurls from the paper.'],
  ['currantDrops','Dried currants','currant',null,'bottling',19,-3,'Tiny tart berries by the handful.'],
  ['driedCaps','Dried woodland mushrooms','mushroom',null,'farm',18,-5,'Slender curls with a deep, savoury smell.'],
  ['tomatoPetals','Dried tomato petals','tomato',null,'cannery',19,-3,'Rubies of concentrated tomato.'],
  ['pumpkinChips','Pumpkin crisps','pumpkin',null,'farm',29,-4,'Broad orange flakes with a clean snap.'],
  ['coconutFlakes','Toasted coconut flakes','coconut',null,'deli',32,-6,'The thin edges are toasted brown.'],
  ['leafCrisps','Crisp garden leaves','greens',null,'bottling',17,-4,'Curled green leaves that crackle in the packet.'],
  ['chilliFlakes','Chilli and pepper flakes','pepper','chilli','cannery',17,-7,'A small packet with a fierce aftertaste.']
]

export const preserves={}
export const cupboardStock={}
for(const [kind,rows] of Object.entries({fruit,brine,relish,dried})){
  for(const [id,name,main,extra,place,food,water,note] of rows){
    const jar=kind!=='dried',cost={[main]:2}
    if(extra)cost[extra]=1
    if(jar)cost.crock=1
    if(kind==='brine'||kind==='relish')cost.vinegar=1
    preserves[id]={id,kind,name,food,water,note,cost,jar,place}
    cupboardStock[place]??=[]
    cupboardStock[place].push(id)
  }
}
export const preserveWeights=place=>Object.fromEntries(cupboardStock[place].map(id=>[id,1]))

export function registerPreserves(items,provision,make){
  for(const {id,name,food,water,note,cost,jar} of Object.values(preserves)){
    const ingredients=Object.entries(cost).reduce((sum,[k,n])=>sum+(k==='crock'?0:n*items[k].weight),0)
    const weight=(jar?items.crock.weight:0)+Math.floor(ingredients*(jar?.67:.4)*100)/100
    const extra=jar?{mood:8,returns:'crock'}:{mood:4,energy:4}
    const detail=jar?' Eat to recover the jar.':' Packs light and keeps on the road.'
    provision(id,name,Number(weight.toFixed(2)),food,water,note+detail,extra)
    make(id,cost,1,true,'cook')
  }
}
