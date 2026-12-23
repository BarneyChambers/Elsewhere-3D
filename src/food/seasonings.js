// Regional groceries are complete, portable portions. Any kitchen can
// use them. Supply is local and grocers can receive a second consignment.
export const markets={
  fr:['dijon','tarragon'],de:['caraway','kraut'],en:['maltVinegar','yeastSpread'],es:['paprika','greenOlives'],
  sv:['dill','lingonberryJam'],ja:['miso','nori'],zh:['soySauce','ginger'],hi:['turmeric','ghee'],
  ar:['tahini','sumac'],bn:['mustardOil','jaggery'],pt:['saltCod','piriPiri'],id:['sweetSoy','tamarind'],
  ur:['basmati','cardamom'],ru:['buckwheat','pickledMushrooms'],tr:['bulgur','pepperPaste'],it:['basil','semolina']
}

// Each household measures a little differently. Use the whole tin or
// packet in a batch, including the seasoning in the prepared portions.
export const staples=[
  ['dijon','Dijon mustard',.12,'A pale, sharp mustard to stir through a pan sauce.'],
  ['tarragon','Dried tarragon',.03,'Thin, fragrant leaves tied with a strip of raffia.'],
  ['caraway','Caraway seeds',.05,'Little crescent-shaped seeds. Toast them with potatoes.'],
  ['kraut','Sauerkraut',.29,'Cabbage ribbons packed tightly into a jar.',17,4],
  ['maltVinegar','Malt vinegar',.18,'A splash cuts through melted cheese or a pan of chips.'],
  ['yeastSpread','Savoury yeast spread',.09,'Thick and salty. Spread it thinly before toasting.'],
  ['paprika','Smoked paprika',.04,'A red tin with a thumbprint in the pepper dust.'],
  ['greenOlives','Green olives',.23,'Pitted, packed in brine and ready to slice.',21,-3],
  ['dill','Dried dill',.03,'A paper band holds these delicate green fronds together.'],
  ['lingonberryJam','Lingonberry jam',.2,'Tart red berries preserved for the winter.',29,2],
  ['miso','Miso paste',.15,'A little tub of fermented bean paste. Brush over rice before grilling.'],
  ['nori','Roasted nori',.05,'Crisp sheets of seaweed in a resealable sleeve.',11,-2],
  ['soySauce','Soy sauce',.16,'A small glass dispenser with two little spouts.'],
  ['ginger','Ginger root',.11,'Break off a fragrant knob and slice it over fish.'],
  ['turmeric','Ground turmeric',.04,'Leaves a golden mark on the end of a spoon.'],
  ['ghee','Ghee',.16,'A jar of clarified butter for frying rice or flatbreads.'],
  ['tahini','Tahini',.18,'Stir the oil back into the sesame paste before serving.'],
  ['sumac','Ground sumac',.05,'A dark crimson spice with a sharp, lemony taste.'],
  ['mustardOil','Mustard oil',.17,'A narrow bottle of golden cooking oil with a pungent aroma.'],
  ['jaggery','Jaggery',.16,'A block of dark, unrefined sugar. Grate into a simmering chutney.'],
  ['saltCod','Salt cod',.25,'A cured fillet wrapped in paper. Soak before cooking.'],
  ['piriPiri','Piri-piri sauce',.1,'An orange-red splash of hot pepper sauce.'],
  ['sweetSoy','Kecap manis',.17,'A thick, sweet soy sauce that clings to noodles.'],
  ['tamarind','Tamarind pulp',.12,'A pressed block of tart fruit, good in glazes and broths.'],
  ['basmati','Basmati rice',.29,'Long, fragrant grains for a rice pudding or a pot of pilau.'],
  ['cardamom','Cardamom pods',.04,'Crush a few green pods for their tiny dark seeds.'],
  ['buckwheat','Buckwheat groats',.28,'Toasted kernels that swell into a nutty porridge.'],
  ['pickledMushrooms','Pickled mushrooms',.24,'Small caps in a clear, spiced brine.',16,3],
  ['bulgur','Bulgur wheat',.26,'Cracked grains. Soften with water and toss with greens.'],
  ['pepperPaste','Red pepper paste',.15,'A dark red savoury paste made from ripe peppers.'],
  ['basil','Dried basil',.035,'A little bundle of dark, curled leaves for pasta.'],
  ['semolina','Semolina',.27,'Coarse golden flour. Knead with water for fresh pasta.']
]

export const marketMeals=[
  ['dijonChicken','Tarragon mustard chicken',.27,38,4,'Pan-seared chicken in a sharp mustard sauce.',{dijon:1,tarragon:1,chicken:1},2],
  ['krautHash','Caraway potato hash',.32,35,3,'Crisp potatoes and shredded sauerkraut with toasted caraway.',{caraway:1,kraut:1,potato:1},2],
  ['savouryMelt','Savoury cheese melt',.22,32,-3,'Yeast spread, bubbling cheese and a dash of malt vinegar on toast.',{maltVinegar:1,yeastSpread:1,cheese:1,bread:1},3],
  ['smokyBeans','Smoky olive beans',.28,34,7,'Beans in a deep red paprika sauce studded with sliced olives.',{paprika:1,greenOlives:1,beans:1},2],
  ['dillCakes','Dill potato cakes',.21,29,4,'Dill-flecked potato cakes topped with tart lingonberries.',{dill:1,lingonberryJam:1,potato:1},2],
  ['yakiOnigiri','Grilled miso onigiri',.16,24,-1,'Rice triangles with a savoury miso crust and a crisp nori wrap.',{miso:1,nori:1,rice:1},3],
  ['gingerFish','Ginger soy fish',.29,38,9,'Steamed river fish under a tangle of fresh ginger.',{soySauce:1,ginger:1,freshfish:1},2],
  ['goldenRice','Turmeric rice',.22,32,4,'Hot buttery rice coloured gold with turmeric.',{turmeric:1,ghee:1,rice:1},2],
  ['sesameBowl','Sumac chickpea bowl',.24,31,6,'Chickpeas dressed with tahini and a scattering of sumac.',{tahini:1,sumac:1,chickpeas:1},2,false],
  ['tomatoChutney','Sweet tomato chutney',.19,25,5,'Tomato simmered in mustard oil with a shaving of jaggery.',{mustardOil:1,jaggery:1,tomato:2},3],
  ['codCakes','Piri-piri cod cakes',.23,32,1,'Soaked salt cod mashed with potato and fried with a little chilli sauce.',{saltCod:1,piriPiri:1,potato:1,water:1},3],
  ['tamarindNoodles','Tamarind noodles',.22,28,3,'Pasta tossed in a glossy sweet soy and tamarind glaze.',{sweetSoy:1,tamarind:1,pasta:1},2],
  ['cardamomKheer','Cardamom kheer',.25,28,10,'Fragrant basmati rice slowly thickened in sweet milk.',{basmati:1,cardamom:1,milk:1,sugar:1},3],
  ['mushroomKasha','Mushroom kasha',.25,32,4,'Buckwheat groats with tangy mushroom caps folded through.',{buckwheat:1,pickledMushrooms:1},2],
  ['kisir','Kısır',.23,29,8,'A cool bulgur salad with red pepper paste and chopped greens.',{bulgur:1,pepperPaste:1,greens:1,water:1},3,false],
  ['basilPasta','Fresh basil pasta',.24,30,6,'Hand-rolled semolina curls with basil and olive oil.',{basil:1,semolina:1,oil:1,water:1},3]
]

export function registerMarkets(provision,make){
  for(const [id,name,kg,note,food=0,water=0] of staples)
    provision(id,name,kg,food,water,note,food?{mood:4}:{ingredient:true})
  for(const [id,name,kg,food,water,note,cost,n,fire=true] of marketMeals){
    const effects={mood:12,perish:id==='tomatoChutney'?10080:fire?1440:1080}
    if(fire&&id!=='tomatoChutney')effects.warmth=12
    provision(id,name,kg,food,water,note,effects)
    make(id,cost,n,fire,'cook')
  }
}
