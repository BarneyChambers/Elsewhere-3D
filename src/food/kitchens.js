// A second main course for local restaurants. Keep the recipe beside
// its menu entry and reuse the same ID on the plate and the sales slip.
export const houseSpecials={
  fr:['leekTart','Leek and mustard tart',.22,33,2,'Butter-soft leeks under a thin golden crust with Dijon.',{leek:1,dijon:1,flour:1,butter:1},3],
  de:['carawaySausage','Caraway sausage supper',.34,42,3,'Seared sausage, caraway and a heap of sauerkraut.',{sausage:1,caraway:1,kraut:1},2],
  en:['fishChips','Fish and chips',.31,42,0,'River fish in a crisp soda batter with chips and malt vinegar.',{freshfish:1,flour:1,soda:1,potato:1,maltVinegar:1},3],
  es:['paprikaSteak','Pepper and paprika steak',.3,43,5,'Sliced steak with sweet peppers and a light dusting of smoked paprika.',{steak:1,paprika:1,pepper:1,oil:1},2],
  sv:['forestToast','Chanterelle toast',.23,31,2,'Fried chanterelles on dark rye with fresh cream and dill.',{chanterelle:1,ryeBread:1,dill:1,cream:1},3],
  ja:['misoEggplant','Miso aubergine',.2,28,8,'Two halves of a roasted aubergine glazed with miso and sugar.',{aubergine:1,miso:1,sugar:1},2],
  zh:['gingerGreens','Ginger stir-fry',.22,27,9,'Broccoli florets and crisp green beans stir-fried with ginger.',{broccoli:1,runner:1,ginger:1,oil:1},3],
  hi:['gobi','Aloo gobi',.28,36,6,'Cauliflower and potato in a golden turmeric and spice coating.',{turmeric:1,cauliflower:1,potato:1,spices:1},3],
  ar:['tahiniFish','Lemon tahini fish',.29,39,7,'White fish in a lemon and tahini sauce with toasted pine nuts.',{tahini:1,freshfish:1,lemon:1,pineNuts:1},3],
  bn:['shorsheFish','Mustard fish curry',.26,36,9,'A river fish curry with mustard oil and fresh chilli.',{mustardOil:1,freshfish:1,chilli:1,tomato:1},3],
  pt:['codPotato','Bacalhau à Brás',.29,38,2,'Soaked salt cod with fine potato sticks and soft egg.',{saltCod:1,eggs:1,potato:1,water:1},3],
  id:['nasiGoreng','Nasi goreng',.26,38,4,'Fried rice darkened with sweet soy and topped with a fried egg.',{sweetSoy:1,rice:1,eggs:1,chilli:1},3],
  ur:['yakhni','Chicken pulao',.28,41,6,'Long basmati grains and tender chicken cooked in spiced broth.',{basmati:1,chicken:1,stockCube:1,cardamom:1},3],
  ru:['beetSalad','Vinegret salad',.23,28,8,'Diced beets, potatoes and carrots tossed with pickled mushrooms.',{beetroot:1,potato:1,carrot:1,pickledMushrooms:1},3],
  tr:['bulgurPilav','Bulgur pilav',.26,32,6,'Bulgur cooked in a rich tomato broth with red pepper paste.',{bulgur:1,pepperPaste:1,tomato:1,water:1},3],
  it:['basilGnocchi','Basil gnocchi',.21,32,4,'Soft potato dumplings in a basil and tomato sauce.',{basil:1,potato:1,flour:1,tomato:1},3]
}

// Four named cuisines come from restaurant signs on the generated map.
// The menu takes precedence even outside the kitchen's home region.
export const specialMenus={
  pizza:[
    ['margherita','Margherita slice',.17,28,0,'Cheese and tomato under a scattering of basil.',{flour:1,cheese:1,tomato:1,basil:1},4],
    ['fungiSlice','Mushroom pizza slice',.18,28,0,'Thin mushroom caps scattered over a crisp cheese crust.',{flour:1,cheese:1,mushroom:1,oil:1},4],
    ['diavola','Spicy sausage slice',.2,32,-2,'Thin rounds of sausage and red chilli on a bubbling cheese base.',{flour:1,sausage:1,cheese:1,chilli:1},4],
    ['calzone','Spinach calzone',.24,35,1,'A folded pizza filled with spinach and melted cheese.',{flour:1,cheese:1,spinach:1,yeast:1},3]
  ],
  italian:[
    ['risotto','Mushroom risotto',.24,32,8,'Rice stirred in hot stock, finished with slivers of chanterelle.',{rice:1,stockCube:1,chanterelle:1,butter:1},3],
    ['bruschetta','Tomato bruschetta',.16,23,2,'Toasted bread heaped with diced tomato, basil and oil.',{bread:1,tomato:1,basil:1,oil:1},4],
    ['chestnutPasta','Chestnut tagliatelle',.28,37,1,'Wide ribbons of pasta in a chestnut and cream sauce.',{pasta:1,chestnuts:1,cream:1},2],
    ['peachPanna','Peach panna cotta',.15,21,6,'A custard of cream and milk with a glossy peach topping.',{cream:1,milk:1,peach:1,sugar:1},4]
  ],
  indian:[
    ['chanaMasala','Chana masala',.25,36,7,'Chickpeas simmered with onion, tomato and toasted spices.',{chickpeas:1,onion:1,tomato:1,spices:1},3],
    ['naan','Butter naan',.14,23,-1,'Fire-blistered flatbread finished with a little ghee.',{ghee:1,flour:1,yeast:1,water:1},4],
    ['saag','Spiced spinach',.21,26,6,'A thick green curry with small cubes of fresh cheese.',{spinach:1,cheese:1,ghee:1,spices:1},3],
    ['samosa','Potato samosa',.14,23,0,'A triangular pastry filled with potato and spiced split peas.',{potato:1,flour:1,splitPeas:1,spices:1},4]
  ],
  asian:[
    ['potstickers','Pan-fried dumplings',.21,31,3,'Pleated dumplings with cabbage and chicken, browned on one side.',{flour:1,chicken:1,cabbage:1,oil:1},4],
    ['rolledEgg','Rolled omelette',.17,26,3,'A little rice and chopped greens wrapped in thin sheets of egg.',{eggs:1,rice:1,greens:1},3],
    ['coconutChicken','Coconut chicken curry',.3,42,9,'Chicken and fresh chilli in a rich coconut sauce.',{chicken:1,coconut:1,chilli:1,spices:1},3],
    ['guavaRice','Guava rice pudding',.18,25,5,'Creamy rice and a spoonful of pink guava compote.',{guava:1,rice:1,coconut:1,sugar:1},4]
  ]
}

export const kitchenRecipes=[...Object.values(houseSpecials),...Object.values(specialMenus).flat()]
export function registerKitchens(provision,make){
  for(const [id,name,kg,food,water,note,cost,n] of kitchenRecipes){
    const cold=['peachPanna','beetSalad','guavaRice'].includes(id)
    provision(id,name,kg,food,water,note,{perish:1080,mood:cold?16:13,...!cold&&{warmth:14}})
    make(id,cost,n,true,'cook')
  }
}
