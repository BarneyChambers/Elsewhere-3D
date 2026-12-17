import {range} from './range.js'
import {hash} from './geo.js'

// Body and contrast enamel, followed by a mask in enamelFinish. A finish
// fitted at the garage covers the factory paint without rerolling it.
export const grades=['Common','Uncommon','Rare','Epic','Legendary']
export const gradeInk=['#eaddc4','#9fd098','#82c4f6','#e0a2fa','#ffcb55']
export const coats=[
  ['Cinnabar',0xbd402a],['Taxi',0xf6b636],['Parchment',0xe8dfbf],['Verdigris',0x3f9284],
  ['Kingfisher',0x4485b9],['Moss',0x6e8146],['Claret',0x803337],['Night',0x27333f]
]
const paints=[
  [
    ['Milk glass',0xe1dfcc,0x303a41,0],['Graphite',0x484949,0x9ca3a1,0],
    ['Porcelain',0xddd3b1,0x878582,0],['Atlantic',0x446784,0xbdcfda,0],
    ['Graph paper',0x8b969c,0x394144,0],['Bramble',0x6e3c41,0xac9b87,0],
    ['Clay',0xb4634c,0xe1c594,0],['Pesto',0x61735a,0xc0b385,0],
    ['Carmine',0xb44339,0x4b3831,0],['Lagoon',0x56928a,0x244147,0],
    ['Midnight',0x29384b,0x8a9bab,0],['Tin',0xc1c6c7,0x4b504f,0],
    ['Espresso',0x614a3a,0xf5d49f,0],['Pear',0x90935c,0xe6d3a1,0],
    ['Granite',0x686e73,0xcbcecd,0],['Dune',0xcba674,0x504f4b,0]
  ],[
    ['Willow',0x437358,0xe9dfaf,1],['Capri',0x42aaa8,0xf4efdb,2],
    ['Wasabi',0xacbd45,0x2b3424,4],['Boysenberry',0x78315a,0xf7cf84,1],
    ['Pollen',0xf6b931,0x302823,2],['Tide pool',0x224d59,0x6ac8c6,4],
    ['Ember',0xcd542b,0x232627,2],['Royal mail',0xb03634,0xf3ca80,1],
    ['Sun porch',0xead2ae,0x8e372d,4],['Forest frost',0x2c6056,0xd2d7cc,2],
    ['Cinder',0x444346,0xec7948,1],['Wisteria',0x9f91bf,0xf7e5bd,2]
  ],[
    ['Marina',0x3872bc,0xfff0cb,3],['Lemon drop',0xf7d548,0x203147,6],
    ['Canyon rush',0x7e2c36,0xf19143,5],['Sunset pass',0xd9603d,0xf6d282,4],
    ['Mint condition',0x99dfc1,0x195a56,3],['North star',0xe8eff2,0x165ca7,5],
    ['Racing green',0x235545,0xe1b563,6],['Night watch',0x2e354d,0xef6e55,3],
    ['Firebird',0xd02f39,0xffe7b8,6],['Encre',0x443861,0xcda4ed,5]
  ],[
    ['Voltage',0x462977,0x40efdc,5],['Rose quartz',0xd5589b,0xffd79b,7],
    ['Ice floe',0x14557e,0x9bf0e9,7],['Ghost orchid',0xe9e8d9,0xb4438a,3],
    ['Black comet',0x222833,0xf6c147,5],['Fire opal',0xa21f31,0xff962c,7],
    ['Aubergine',0x332147,0xe4a9ec,6],['Blue racer',0x2278ad,0xf67036,5]
  ],[
    ['Solar eclipse',0x191c29,0xffb841,8],['Aurora',0x14403e,0x5cfacd,9],
    ['Imperial violet',0x652c90,0xffdc88,8],['Phoenix',0xac231e,0xffc249,9],
    ['Icelight',0xdef3ed,0x266aff,8],['Midnight bloom',0x26154b,0xff70b3,9]
  ]
]
export const schemes=paints.flatMap((group,grade)=>group.map(([name,body,trim,mask])=>({name,grade,body,trim,mask})))
const offsets=paints.map((_,i)=>paints.slice(0,i).reduce((sum,p)=>sum+p.length,0))
export function paintRoll(id,seed){
  const bits=hash(id+'/palette',seed),roll=bits%1000
  const tier=roll<640?0:roll<870?1:roll<965?2:roll<995?3:4
  return offsets[tier]+(bits>>>10)%paints[tier].length
}
export const factoryPaint=v=>Number.isInteger(v?.scheme)?schemes[v.scheme]:undefined
export const visiblePaint=v=>v?.finish==null&&v.operator==null?factoryPaint(v):undefined
export const paintName=p=>grades[p.grade]+' · '+p.name
export function restoreModel(v){
  if(!Number.isInteger(v.scheme)||!schemes[v.scheme])delete v.scheme
  if(!Number.isInteger(v.variant)||range[v.variant]?.model!==v.model)delete v.variant
}
