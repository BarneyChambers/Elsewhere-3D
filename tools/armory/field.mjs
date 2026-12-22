import {sketch,band,disc} from './plate.mjs'

const rim=['steel','M20 15V8Q31 5 42 8L43 15Z','M23 11L38 11','M24 9H33']
const tab=['iron','M25 5L42 5L55 23L52 44L46 50L47 24L39 10H25Z','M39 6L51 23L49 40','M28 7H36']
const ring=['steel',disc(19,11,8),disc(19,11,4),'M14 9L17 6']
const round='M15 23L22 15H40Q46 17 50 29L48 46L41 56Q32 60 20 56L12 45L10 30Z'
const can='M18 21L22 15H41L47 21V54Q33 62 17 54Z'
const seam='M15 25H47M13 37H49M16 48H45'
const stripe=(tone,y=31)=>band(tone,18,y,28,8,'','M21 '+(y+2)+'H33')
const pin=['gold',disc(27,9,3)]
function oval(colour,lines,parts=[],turn=19){
  return sketch(turn,[colour,round,lines,'M15 30L19 23M15 40L16 44'],...parts,rim,tab,ring)
}
function tin(colour,parts,turn=14){
  return sketch(turn,[colour,can,'M18 22H46M18 52H46','M21 28V46'],...parts,rim,tab,pin)
}
const tins=['ink','M20 24H44V50H20Z','M26 29V45M38 29V45','M24 27H40']
const face='M5 30Q6 15 32 15Q58 15 59 30V42Q54 53 31 53Q10 52 5 41Z'
const groove='M6 32Q14 47 34 45Q52 44 58 33M12 40V46M22 44V51M42 43V50M52 39V46'
const lip=['iron','M6 31Q5 13 33 13Q57 13 58 30Q54 43 32 43Q10 43 6 31Z','M15 34Q34 44 50 33','M10 26Q14 19 25 18']
const light=['scarlet',disc(45,21,3.7),'','M44 20H45']
const trim=band('gold',35,32,12,6)
const strap=band('leather',20,17,9,34,'M23 20V49','M26 20V48')
const seal=['paper','M30 24H49V38H30Z','M34 29H45M34 33H42','M32 26H42']
const handle=['ink','M20 23V10Q30 2 44 10V23H39V14Q31 11 25 14V23Z','M27 10H38']
const stripeBox=(base,top,parts,turn=-15)=>sketch(turn,handle,[base,'M6 22L13 16H53L59 22V50L54 55H10L6 49Z',
  'M6 27H58M14 30V53M50 30V53','M9 26V39'],
  [top,'M6 21L13 16H53L59 22L53 29H10Z','M14 24H49','M13 19H43'],...parts)
function shell(tone,edge,shape,parts=[]){
  return sketch(-41,['iron','M1 23L15 27H26V37H15L1 41Z','M6 29L16 32L6 36','M4 25L14 28'],
    [tone,shape,'M36 22V42','M29 25L47 26'],band(edge,31,21,7,22),...parts)
}
const tube='M19 26L27 20L47 20Q61 23 67 32Q61 41 47 44L27 43L19 38Z'
const tapered='M17 29L35 22L51 23L67 32L51 41L35 42L17 35Z'
const short='M22 29L28 18L51 19L61 26V39L51 46L28 46L22 35Z'
const rear=['iron','M1 22L8 23L14 26L14 40L7 43L1 43Z','M5 26V39','M4 24H7']
const upper=band('iron',18,16,20,9,'M23 17V24M34 17V24','M25 18H32')
const grip=['bark','M20 38H30L26 52L18 51Z','M21 46H26','M23 41L22 44']
const front=['iron','M39 34H46L49 48H42Z','M42 41H46','M42 37H44']
const plate=['ink','M17 30H46L40 42H21Z','M29 37H37','M25 32H38']
const sight=band('navy',22,13,26,8,'M42 14V20','M25 15H39')
const endCap=band('iron',57,19,8,24,'M60 23V39','M62 22V32')
const flared=['iron','M55 21L66 17L70 18V45L65 47L55 40Z','M64 21V43','M58 23L66 20']
const barrel=(tone,parts,turn=-39)=>sketch(turn,[tone,'M2 23H62L66 28V36L62 40H2Z',
  'M4 36H57M12 24V39M51 24V39','M8 26H58'],...parts)

export const field={
  151:oval('sage',seam+'M24 16Q15 32 25 56M34 16L33 57M41 18Q49 33 39 56',[pin]),
  152:oval('iron',seam,[['steel','M14 31L48 31L49 37H12Z','M16 34H41']],12),
  153:oval('pine','M22 17L20 29L25 55M40 17L45 29L39 56',[
    ['scarlet','M12 27Q28 30 48 27L50 35Q32 38 11 34Z'],band('gold',22,17,18,6)]),
  154:tin('rust',[band('ink',23,29,18,17,'M27 40L31 34L34 42L38 35','M25 31H39'),stripe('orange',45)],20),
  155:tin('ink',[stripe('wheat',24),band('copper',28,35,9,15,'M32 38V47')],-10),
  156:sketch(24,['pine','M24 12H35V25Q44 29 44 34V57H14V34Q14 29 24 25Z','M23 19H35','M19 34L24 29'],
    band('paper',15,36,28,15,'','M17 38H39'),band('rust',18,41,22,5),
    ['wheat','M23 15L22 9L34 3L47 8L54 6L58 15L45 18L34 12L32 17Z','M30 8L44 13L50 11','M27 9L33 6']),
  157:tin('iron',[tins,stripe('ivory',32),['gold',disc(32,36,4)]],-17),
  158:tin('paper',[stripe('iron',26),stripe('leather',39)],20),
  159:tin('sky',[stripe('navy',24),band('paper',22,34,20,15,'M26 39H38M26 43H35')],13),
  160:oval('ink',seam+'M20 21V51M30 19V54M41 22V51',[band('wheat',14,29,35,6)],-14),
  161:sketch(-9,['sage',face,groove,'M8 37L10 41'],lip,['sage',disc(32,25,11),disc(32,25,4),'M25 22L28 18'],light),
  162:sketch(8,['pine',face,groove,'M8 29L12 22'],lip,['pine','M13 27Q14 18 32 18Q49 18 51 27Q49 37 32 37Q14 37 13 27Z',
    'M22 21L26 25M38 31L43 33M40 23L43 20M23 33L26 29','M18 26L21 23'],['copper',disc(32,27,5)]),
  163:sketch(9,['iron','M11 32H53L56 56L50 52L46 36L40 52L36 53L39 32H27L29 53L24 52L20 35L16 54L11 56Z'],
    ['sage','M4 14Q32 5 60 14L58 42Q31 34 6 42Z','M8 21Q32 15 56 21M8 36Q32 29 55 36','M10 16Q28 12 45 14'],
    band('gold',23,21,18,9,'M28 25H36')),
  164:sketch(-12,['pine',can,'M18 21Q30 31 46 21M20 47Q32 53 45 47','M21 30V42'],
    ['sage','M15 16Q27 3 44 12L49 18Q44 27 30 25Q13 25 15 16Z','M22 19Q32 24 43 17','M23 14L32 12'],
    ['iron',disc(31,13,6)],light),
  165:stripeBox('copper','wheat',[strap,seal],17),
  166:sketch(-14,handle,['leather','M8 18H52L57 49L52 55H9L5 50Z','M9 37H52M12 43H50','M8 28V46'],
    ['sage','M8 17H54V31L45 38H17L7 32Z','M14 29H46','M13 20H50'],band('bark',26,23,11,24),band('gold',26,33,11,10,'M29 38H34')),
  167:stripeBox('iron','navy',[strap,band('leather',41,17,8,36),trim],10),
  168:sketch(-27,['rust','M7 15H53Q62 21 56 28Q63 34 56 40Q61 46 53 52H7Q0 47 7 40Q0 34 7 27Q0 21 7 15Z',
    'M7 28H56M7 40H56','M10 18H50M10 31H50M10 43H50'],band('bark',15,13,8,40),band('bark',41,13,8,40),band('paper',24,26,16,13)),
  169:stripeBox('wheat','cream',[band('cocoa',13,16,9,38),seal],-16),
  170:stripeBox('pine','sage',[strap,trim,band('ink',41,4,5,19),band('steel',38,3,11,6),light],-12),
  171:stripeBox('bark','iron',[band('copper',12,17,8,35),['paper',disc(38,33,14),'M38 22V26M48 33H45M38 40V45M28 33H31M38 26V34L44 37','M31 27L34 25']],16),
  172:shell('sage','copper',tapered,[band('steel',43,22,6,20)]),
  173:shell('pine','gold',tube,[['lemon','M55 22L65 27L68 32L63 39L55 42Z']]),
  174:shell('iron','scarlet',tapered,[band('leather',22,27,6,11)]),
  175:shell('sage','gold',short,[band('wheat',51,20,9,25,'M56 24V41')]),
  176:barrel('sage',[rear,plate,grip,front,band('rust',47,21,9,20),
    ['pine','M51 22L63 17L76 31L63 45L51 39Z','M63 18V43','M55 23L61 21']]),
  177:barrel('pine',[rear,upper,plate,grip,band('wheat',47,23,7,17),endCap]),
  178:barrel('sage',[endCap,plate,front,band('pine',7,21,8,21),band('gold',26,22,5,17)]),
  179:barrel('pine',[rear,plate,grip,upper,sight,flared]),
  180:barrel('sage',[rear,upper,sight,plate,grip,front,band('iron',12,18,17,26,'M18 19V41','M21 21H26'),endCap]),
  181:barrel('pine',[plate,grip,front,sight,band('iron',4,21,9,20),flared,band('scarlet',48,24,5,14)],-35),
  182:sketch(-35,['cocoa','M0 26H25L23 35L0 44Z','M5 38L16 31','M4 29H17'],plate,grip,
    band('iron',20,23,32,14,'M25 27V33M29 27V33','M33 26H48'),band('bark',40,20,24,18,'M46 32H59','M44 23H60')),
  183:barrel('iron',[grip,front,upper,endCap,band('ink',21,21,22,19,'M25 23V38M30 23V38M35 23V38M40 23V38')],-31),
  184:barrel('iron',[plate,grip,front,upper,band('navy',12,27,23,9),endCap],-33),
  185:barrel('ink',[plate,grip,upper,['iron',disc(36,38,14),disc(36,38,8),'M28 30L32 28'],trim]),
  186:barrel('navy',[plate,grip,front,band('iron',2,19,32,26,'M8 23V40M13 23V40M19 23V40','M23 23H30'),endCap]),
  188:sketch(-35,band('iron',4,26,62,10,'M60 27V35','M34 28H55'),grip,front,plate,
    ['rust','M0 21Q-1 11 13 15L24 21L20 42H5L0 37Z','M6 19V39M16 22V40','M10 18L17 20'],band('gold',53,25,5,12))
}
