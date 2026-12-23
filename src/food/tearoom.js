// One hot or cold drink and one small plate per local menu. Recipes go
// with the player. The counter sign and the loose display use the city.
export const drinks=[
  ['fr','tarragonFizz','Tarragon apple cooler',.26,6,31,'A sprig of tarragon in a glass of sharp apple juice.',{juice:1,tarragon:1},1,false],
  ['de','kuemmelTee','Caraway tea',.24,1,31,'Toast the seeds before brewing. A few still float in the cup.',{caraway:1,water:1},2],
  ['en','appleShrub','Malt apple shrub',.27,8,29,'Apple, sugar and a splash of malt vinegar, topped up with water.',{apple:1,maltVinegar:1,sugar:1,water:1},3,false],
  ['es','chocolateNaranja','Orange hot chocolate',.25,16,24,'Thick cocoa under a curl of fresh orange peel.',{cocoa:1,orange:1,milk:1},2],
  ['sv','lingonSaft','Lingonberry cordial',.26,8,34,'A spoonful of red jam stirred through cool spring water.',{lingonberryJam:1,water:1},2,false],
  ['ja','misoCup','Miso broth',.23,10,26,'A dark lacquer bowl with strips of nori in cloudy broth.',{miso:1,nori:1,water:1},3],
  ['zh','gingerDates','Ginger and date tea',.25,8,31,'A slice of ginger and two sweet dates steeped together.',{ginger:1,dates:1,water:1},3],
  ['hi','haldiDoodh','Haldi doodh',.25,14,23,'Golden milk with ground turmeric whisked into the froth.',{turmeric:1,milk:1},2],
  ['ar','sumacCooler','Sumac lemonade',.3,5,36,'Ruby sumac steeped in lemonade and strained into a tall glass.',{sumac:1,lemonade:1},1,false],
  ['bn','gurCha','Gur cha',.24,12,27,'Black tea rounded out with milk and a little jaggery.',{blackTea:1,jaggery:1,milk:1},2,true,10],
  ['pt','galao','Galão',.28,9,25,'A tall glass of hot milk with a short, dark coffee poured through.',{coffee:1,milk:1},2,true,12],
  ['id','esAsem','Es asem',.28,8,33,'Tamarind pulp mixed with sugar and water, served cold.',{tamarind:1,sugar:1,water:1},2,false],
  ['ur','elaichiChai','Elaichi chai',.24,11,26,'Bruised cardamom pods simmered with milk and black tea.',{cardamom:1,milk:1,blackTea:1},2,true,11],
  ['ru','grechkaTea','Roasted buckwheat tea',.23,4,29,'Toasted groats leave a nutty aroma in the tea glass.',{buckwheat:1,water:1},3],
  ['tr','elmaCayi','Elma çayı',.22,7,30,'A little tulip glass of hot apple tea with a slice of lemon.',{apple:1,lemon:1,water:1},3],
  ['it','conPanna','Espresso con panna',.13,9,9,'Strong coffee with a small peak of whipped cream.',{coffee:1,cream:1},2,true,19]
]

export const bites=[
  ['fr','mustardTwists','Dijon cheese twists',.13,21,-1,'Golden strips of pastry brushed with mustard and cheese.',{dijon:1,flour:1,cheese:1,butter:1},4],
  ['de','krautPocket','Sauerkraut pocket',.19,26,3,'A warm rye crust crimped over a filling of sliced cabbage.',{kraut:1,ryeBread:1,cheese:1},3],
  ['en','yeastPinwheel','Savoury pinwheel',.15,23,-2,'A dark ribbon of yeast spread wound into a soft bread roll.',{yeastSpread:1,flour:1,butter:1},3],
  ['es','oliveToast','Olive and tomato bread',.16,21,3,'Crusty bread rubbed with tomato, green olive and smoky paprika.',{greenOlives:1,paprika:1,bread:1,tomato:1},4,false],
  ['sv','dillCrisp','Dill and egg crispbread',.14,22,1,'Boiled egg cut into rounds with dill over thin rye crispbread.',{dill:1,eggs:1,crispbread:1},2],
  ['ja','senbei','Nori senbei',.09,17,-3,'Pressed rice crackers toasted over the fire and wrapped in nori.',{nori:1,rice:1},3],
  ['zh','congYouBing','Spring onion pancake',.16,24,-1,'A flaky onion pancake with a saucer of soy sauce.',{soySauce:1,flour:1,onion:1,oil:1},4],
  ['hi','paratha','Ghee paratha',.15,25,-1,'Layers of folded dough brushed with ghee and griddled.',{ghee:1,flour:1,water:1},3],
  ['ar','tahiniBiscuits','Tahini biscuits',.1,19,-2,'Two crumbly sesame biscuits sweetened with honey.',{tahini:1,flour:1,honey:1},4],
  ['bn','alooChop','Aloo chop',.14,22,1,'Spiced potato in a chickpea crust, fried in mustard oil.',{mustardOil:1,potato:1,chickpeas:1,spices:1},4],
  ['pt','bacalhauToast','Piri-piri cod toast',.19,27,-2,'Desalted cod flaked over toast with a dash of piri-piri.',{saltCod:1,piriPiri:1,bread:1,water:1},4],
  ['id','kecapSkewer','Sweet soy skewer',.17,26,3,'Chicken pieces lacquered with sweet soy and green chilli.',{sweetSoy:1,chicken:1,chilli:1},3],
  ['ur','riceCutlet','Basmati cutlet',.16,22,1,'Basmati and mashed potato pressed into little pan-fried cakes.',{basmati:1,potato:1,eggs:1},4],
  ['ru','pirozhok','Mushroom pirozhok',.16,24,1,'A baked bun filled with mushrooms and soft onion.',{pickledMushrooms:1,flour:1,onion:1,yeast:1},4],
  ['tr','biberliEkmek','Biberli ekmek',.16,23,2,'A flatbread topped with deep red pepper paste and onion.',{pepperPaste:1,flour:1,onion:1,oil:1},4],
  ['it','semolinaBiscuit','Lemon semolina biscuits',.13,20,-1,'Pale golden biscuits with a little grated lemon peel.',{semolina:1,lemon:1,butter:1,sugar:1},5]
]

export const teaMenu=Object.fromEntries(drinks.map(([code,id])=>[code,[id,bites.find(r=>r[0]===code)[1]]]))
export const teaCups=new Set(drinks.map(row=>row[1]))

export function registerTearoom(provision,make){
  for(const [,id,name,kg,food,water,note,cost,n,fire=true,energy] of [...drinks,...bites]){
    const glass=teaCups.has(id)
    const effects={perish:glass?960:1440,mood:glass?10:8}
    if(fire&&glass)effects.warmth=16
    if(energy)effects.energy=energy
    provision(id,name,kg,food,water,note,effects)
    make(id,cost,n,fire,'cook')
  }
}
