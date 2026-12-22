import {T} from './mesh.js'
import {plantedCrop} from './food/crop-props.js'

// One set of physical dimensions for the offline model fit, placement,
// contact shadows and collision. Axes run across, up, away from the viewer.
export const gardenProps={
  picnic:[2.13,.83,1.64],
  shed:[2.63,2.83,2.42],
  barrow:[.665,.734,1.51],
  mower:[.653,.962,1.37],
  swing:[3.66,2.31,2.488],
  planter:[1.24,.33,.44],
  rose:[.61,.85,.613],
  grill:[.611,.933,.59],
  case:[.709,.519,.283],
  rucksack:[.448,.714,.428],
  cart:[.622,1.05,1.133],
  tent:[2.59,1.56,2.24],
  hose:[.614,.931,.697],
  compost:[1.31,1.034,1.222],
  trellis:[1.163,2.186,.16],
  trunk:[1.287,.645,.677]
}

// A planted bed remains one local mesh. Crossed leaves stay visible along
// either row, while stakes and fruit identify the tall, trained crops.
const foliage={onion:0x68946a,potato:0x4d792f,carrot:0x739838,tomato:0x416b2b,pear:0x597235}
export function buildPlot(m,plot){
  const crop=plot.pear?'pear':plot.crop,ripe=plot.ripe
  const colour=foliage[crop]??0x5f8738,tall=crop==='tomato'||crop==='pear'
  m.box([0,0],0,1.83,.14,1.2,plot.watered?0x39291d:0x614231,T.gravel)
  for(const s of [-1,1]){
    m.box([0,s*.62],0,1.89,.23,.066,0x82593c,T.wood)
    m.box([s*.93,0],0,.066,.23,1.18,0x956749,T.wood)
    for(let j=-1;j<=1;j++){
      const p=[j*.58,s*.28],height=(ripe?(tall?.71:.45):.23)+s*j*.04
      if(plantedCrop(m,crop,p,ripe,s,j))continue
      const axis=[.8,s*.6]
      m.panel(p,axis,.14,.46,height,colour,T.leaf)
      m.panel(p,[-axis[1],axis[0]],.14,.39,height*.84,colour,crop==='onion'||crop==='carrot'?T.weeds:T.leaf)
      if(tall)m.pole(p,.14,.78,.016,0x9a7753,T.wood,4)
      if(!ripe)continue
      if(tall){
        for(const k of [-1,1]){
          const fruit=[p[0]+k*.09,p[1]+s*.066],y=.5+k*.093
          const tint=plot.pear?0xd8bb42:0xc83e23
          m.pole(fruit,y,.063,.038,tint,T.solid,6,.076)
          m.pole(fruit,y+.063,plot.pear?.119:.05,.076,tint,T.solid,6,plot.pear?.02:.041)
        }
      }else if(crop){
        const tint={carrot:0xe8731e,potato:0xb88949,onion:0xe5bc81}[crop]
        m.pole(p,.14,.082,.084,tint,T.solid,7,crop==='onion'?.024:.063)
      }
    }
  }
}

