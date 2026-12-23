import {Batch} from './mesh.js'
import {wildModel} from './food/picking.js'
import {cropModel} from './food/crop-props.js'
import {drawServing} from './food/serving.js'
import {pieces} from './item-models/shapes.js'
import {teaCups} from './food/tearoom.js'
import {kitchenModel} from './food/kitchen-models.js'
import {teaModel} from './food/tea-models.js'
import {preserveModel} from './food/preserve-models.js'
import {marketModel} from './food/market-models.js'
import {marketProduce} from './food/hand-props.js'
import {garnish} from './food/garnish.js'
import {cupboard} from './food/cupboard.js'
import {packed} from './food/packed.js'
import {dishes,mug} from './food/dishes.js'

// Centres are the point gripped by the palm. The rim height is shared
// with the hand-to-mouth animation so tall bottles and mugs both line up.
const drinks=['water','waterjar','dirty','soda','juice','milk','lemonade','grapeJuice','guavaJuice']
const cup=id=>mug(id)||teaCups.has(id)
export const sip=id=>drinks.includes(id)||cup(id)
export const gripOffset=id=>cup(id)?.071:id==='soda'?.069:sip(id)?.129:.058
const recipes=[preserveModel,kitchenModel,teaModel,marketModel,marketProduce,packed,dishes,garnish,cupboard]
export function rationBatch(id,m=new Batch()){
  if(cropModel(m,id)||drawServing(m,id)||wildModel(m,id))return m.bake()
  const k=pieces(m)
  for(const draw of recipes)if(draw(k,id))break
  return m.bake()
}
