import {specialMenus} from '../food/kitchens.js'

// A single signed menu owns the public plate, the ingredients, the cold
// case and the offers at the till. Keep papers, tools and clothes on
// their own fittings. There are no all-purpose bonus rolls here.
const words=s=>s?s.split(' '):[]
function kitchen(id,label,also,pantry,cold,prep,extras,wanted){
  const plates=[...specialMenus[id].map(r=>r[0]),...words(also)]
  const seller={label,wares:[...plates,...words(extras)],wanted:words(wanted)}
  const store=words(pantry),chilled=words(cold),bench=words(prep)
  return {plates,seller,store,chilled,bench,shelf:[...store,...plates]}
}
export const restaurants={
  pizza:kitchen('pizza','Pizzerias','',
    'flour yeast oil tomato paste salt chilli',
    'cheese sausage mushroom spinach tomato butter',
    'flour yeast oil tomato cheese mushroom sausage spinach',
    'water soda lemonade juice flour yeast cheese tomato',
    'wood matches onion mushroom'),
  italian:kitchen('italian','Italian restaurants','basilPasta basilGnocchi conPanna semolinaBiscuit',
    'pasta flour oil tomato rice stockCube coffee sugar',
    'milk cream butter cheese peach mushroom chanterelle eggs',
    'chestnuts pineNuts potato oil tomato bread',
    'water coffee lemonade juice pasta oil tomato',
    'herbs milk eggs butter'),
  indian:kitchen('indian','Indian restaurants','goldenRice gobi paratha haldiDoodh',
    'flour lentils splitPeas spices rice chickpeas chilli',
    'milk spinach cauliflower chicken cheese tomato greens',
    'potato onion spices cauliflower flour chilli',
    'water milk blackTea rice lentils spices chickpeas flour',
    'cauliflower tomato onion potato'),
  asian:kitchen('asian','Asian restaurants','',
    'rice flour oil sugar salt spices pasta blackTea',
    'chicken guava cabbage greens eggs broccoli carrot mushroom',
    'coconut rice oil chilli greens chicken cabbage flour',
    'water blackTea juice lemonade rice coconut chilli greens oil',
    'chicken eggs cabbage freshfish')
}

export function restaurantFor(f){
  if(f.place==='restaurant'&&!(f.workwear&&f.fitting==='cabinet')&&f.company==null&&!f.post&&!f.issue&&!f.stall&&!f.vehicle&&
    !f.metro&&!f.reserve&&!f.pickup&&(!f.storage||f.fitting==='fridge')&&Object.hasOwn(restaurants,f.cuisine))return restaurants[f.cuisine]
}

export function kitchenStock(f){
  const menu=restaurantFor(f)
  if(!menu)return
  switch(f.fitting){
    case 'fridge':return menu.chilled
    case 'cabinet':return menu.store
    case 'bench':return menu.bench
    case 'shelf':case 'dispatch':case 'market':case 'rack':case 'displayCase':return menu.shelf
  }
}
