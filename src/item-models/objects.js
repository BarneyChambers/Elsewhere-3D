import {notionModel} from './notions.js'
import {dyeModel} from './dyestuff.js'
import {salvageModel} from './salvage.js'
import {souvenir} from './souvenirs.js'
import {finds} from './finds.js'
import {costumeBag} from './costumes.js'
import {pieces} from './shapes.js'
import {firstAid} from './care.js'
import {supplies} from './supplies.js'
import {campBundle} from './camp.js'
import {rationBatch} from '../food-props.js'
import {Batch} from '../mesh.js'
import {items} from '../items.js'

// Rotate the gripped model so flat items and packet labels face up.
const flat=new Set(['wristSplint','shinBrace','tonic','feverStrip','herbs','rush','flax','batterycase','bouquet',
  'carrot','greens','skewers','bacon','sausage','radishToast','toast','oatBar','strawberry','runner','leek','chilli'])
export const faceUp=id=>flat.has(id)||id.endsWith('Seeds')

export function goodsBatch(id,m=new Batch()){
  if(items[id]?.group==='Provisions')return rationBatch(id,m)
  const k=pieces(m)
  if(items[id]?.costume)costumeBag(k,items[id].costume)
  else if(items[id]?.souvenir)souvenir(k,id)
  else if(items[id]?.salvage)salvageModel(k,id)
  else if(!firstAid(k,id)&&!supplies(m,k,id)&&!campBundle(k,id)&&!finds(k,id)&&!dyeModel(k,id)&&!notionModel(k,id))return
  return m.bake()
}
