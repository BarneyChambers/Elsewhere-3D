import {sketch,disc,band} from './plate.mjs'

// Knives and kitchenware share a glint on the cutting edge. Change the
// spine, point, guard and handle shape independently of the finish.
const rivets='M7 32H8M18 32H19'
const grip=(colour,style='')=>[colour,style==='carved'?'M3 25L24 27L24 37L17 36Q11 39 4 40L0 36Z':
  style==='squared'?'M2 25H25V39H2Z':'M2 27L26 26L24 38H2L0 35V30Z',
style==='bound'?'M6 27L9 38M12 27L15 38M18 27L21 38':rivets,'M5 29H13']
const guard=(colour='iron')=>band(colour,22,22,5,20,'','M24 24V31')
const steel=(d,seam='',lit='M29 29H48')=>['steel',d,seam,lit]
const clip=steel('M22 25H49Q54 29 67 29Q58 39 43 39H22Z','M28 35H48L60 31','M31 27H44')
const drop=steel('M22 26H53L67 32L50 38H22Z','M29 34L59 32','M31 28H48')
const saw='M28 25L31 29L34 25L37 29L40 25L43 29L46 25'
const shaft=(dye,w=7,length=61)=>band(dye,1,32-w/2,length,w,'','M4 30H38')
const binding=band('ink',2,27,18,10,'M7 28V36M13 28V36','M4 29H17')
const blade=['steel','M40 24L58 24L66 15Q71 33 65 51Q54 39 40 40Z','M59 25Q63 34 59 44','M45 27H55']
const edge=['ivory','M59 25L66 15Q71 34 65 51L59 44Q64 35 59 25Z']
const collar=band('iron',38,26,7,12,'','M40 28H43')
const dGrip=['iron','M0 25L5 23L18 29L17 35L5 42L0 40Z','M5 29V36L12 32Z','M3 26V36']
const gripBolt=['gold',disc(13,33,2.5)]
const holes=Array.from({length:4},(_,i)=>disc(12+i*13,23,4.4)).join('')
const teeth=n=>Array.from({length:n},(_,i)=>`M${i*6+27} 29l2 -6l2 6v6l-2 6l-2 -6Z`).join('')

export const tools={
  101:sketch(-40,grip('ink','bound'),['iron','M22 25H53L67 31L52 39H22Z',saw,'M31 32H52'],
    ['steel','M28 35L59 32L52 39H27Z'],guard(),['copper',disc(6,32,2)]),
  102:sketch(-37,grip('bark','carved'),clip,guard('gold')),
  103:sketch(-27,['ink','M8 23L33 18L38 32L14 40Q3 49 0 35Q-3 26 8 23Z','M17 26L22 34M24 24L29 31','M9 26L29 20'],
    ['steel',disc(8,34,7),disc(8,34,3)],
    ['steel','M31 18Q57 13 61 48Q49 29 35 33Z','M36 22Q51 21 57 36','M39 19L46 21'],gripBolt),
  104:sketch(-36,drop,band('steel',0,25,27,15,'M1 32H26M6 29H7M11 29H12M16 29H17M6 36H7M11 36H12M16 36H17'),
    band('iron',21,24,6,16,'M23 28H25M23 36H25')),
  105:sketch(-33,grip('cocoa','squared'),drop,band('gold',21,27,6,11),['scarlet',disc(16,32,2.6)]),
  106:sketch(-42,grip('pine','bound'),['iron','M24 25H50L68 29L54 38H24Z',saw,'M30 32L54 30'],
    ['steel','M27 35L60 32L54 38H27Z'],guard('leather')),
  107:sketch(-32,grip('paper','carved'),clip,['gold','M20 22H25L30 37L25 41Z'],gripBolt),
  108:sketch(-39,grip('cocoa'),steel('M23 22H39Q56 23 70 37L27 39V31H23Z','M29 36L62 35','M27 25H40'),
    band('iron',21,24,5,12)),
  109:sketch(-34,grip('bark'),steel('M23 14H61V40Q42 46 25 42Z','M26 38Q42 42 60 36','M27 17H52'),
    ['iron',disc(55,20,2.5)],band('copper',19,27,6,10)),
  110:sketch(-41,grip('leather','bound'),steel('M20 26L68 21Q70 33 59 38H20Z','M24 35L52 34Q61 34 65 28','M26 28L58 25')),
  111:sketch(-34,grip('cocoa','carved'),['steel','M21 25Q39 21 48 26L67 42Q45 41 36 35L22 36Z',
    'M27 32Q38 29 45 35L57 39','M28 27L39 26'],band('gold',19,24,6,13)),
  112:sketch(-42,grip('pine','squared'),drop,guard('iron'),['iron',disc(25,21,5),disc(25,21,2)]),
  113:sketch(-38,['steel','M21 26H67L58 37H21Z','M48 27L40 36M56 27L48 36','M50 29H60'],
    ['gold','M2 24H34L43 31L37 40H2L-1 35Z','M6 36H31','M6 27H28'],
    band('ink',9,29,24,5),band('rust',22,25,8,10,'M25 27V33')),
  114:sketch(-27,['paper','M0 35Q17 26 36 30L32 39Q6 49 0 35Z','M7 36H8M26 34H28','M12 35L21 32'],
    steel('M29 30L57 9L66 22L40 39L34 34L28 35Z','M36 32L60 16','M38 26L54 14'),['bark',disc(32,33,2.5)]),
  115:sketch({turn:-41,aspect:1.15},band('iron',0,26,41,12,'M7 28V36M12 28V36M17 28V36M22 28V36','M27 29H37'),
    steel('M36 28H55L70 26Q65 35 54 36H38L34 34Z','M44 34H55','M40 30H53'),band('sky',28,27,6,10)),
  116:sketch(-42,shaft('wheat',8,58),binding,
    ['scarlet','M32 14Q44 21 59 17V36L52 54L45 36Q47 26 31 22Z','M48 33H56M51 37L52 47','M36 18L50 21'],
    ['steel','M30 14Q49 20 59 16L60 8Q47 14 31 9Z','M36 13L45 14'],band('iron',48,25,9,9)),
  117:sketch(-41,shaft('copper',9,55),blade,edge,collar),
  118:sketch(-37,shaft('cocoa',12,49),binding,['iron','M35 19H53L64 11Q70 32 61 51L54 41L35 42Z','M42 25H53V34H42Z','M39 22H47'],
    ['steel','M60 15L64 11Q70 32 61 51L56 44Q62 28 60 15Z'],band('orange',35,24,6,14)),
  119:sketch(-45,shaft('iron',8,59),binding,
    ['navy','M39 24L58 14L65 12L63 36L52 38L51 52L44 44Z','M47 26L56 23L55 33L48 34Z','M43 25L54 19'],
    ['steel','M60 14L65 12L63 36L57 36Z']),
  120:sketch(-46,shaft('bark',9,58),
    ['iron','M33 4Q69 25 41 60Q51 32 33 4Z','M48 29L50 36','M41 14Q54 26 49 38'],collar),
  121:sketch(-43,shaft('steel',8,58),binding,['navy','M38 6L53 18L58 32L54 50L47 45L40 34L40 25L46 27Z',
    'M43 28L50 29L51 39','M46 17L50 22'],band('orange',28,28,11,8)),
  122:sketch(-41,['wheat','M-1 27H5V29L26 28Q43 22 64 24Q72 32 65 40Q47 41 28 36L5 35V37H-1Z',
    'M38 28L58 26M40 36L61 37','M31 30L48 27'],band('rust',37,25,5,13),binding),
  123:sketch(-40,shaft('wheat'),['paper','M20 32L29 20H63L68 23V41L64 44H29Z','M28 31L36 23M29 34L36 41','M38 23H60'],
    ['navy','M39 20H54L45 43H31Z'],['orange','M54 21H60L52 43H45Z'],band('navy',0,27,20,10)),
  124:sketch(-38,['rust','M-1 40L7 29H48Q68 26 64 47L57 51L56 41L52 37H10L4 43Z','M7 35H49','M15 31L49 31'],
    ['steel','M-1 40L4 35L10 38L4 44Z'],['iron','M56 43L64 40L64 50L60 48L57 53Z']),
  125:sketch(-46,shaft('cocoa',9,53),binding,
    ['iron','M40 13H58L63 18V46L58 51H40L36 46V18Z','M37 23H62M37 41H62','M40 18V37'],band('steel',42,27,14,9)),
  126:sketch(-45,shaft('lemon',9,51),binding,['steel','M36 14H60V23L54 25V36Q51 46 33 53L42 40L44 28L36 24Z',
    'M44 30H53M39 46L46 40M40 17V22','M44 16H57'],band('navy',29,28,10,8)),
  127:sketch(-37,shaft('copper',10,50),['iron','M41 15H56V42H41Z','M42 25H55','M44 18V36'],
    band('steel',37,11,23,11,'','M40 14H56'),['steel',disc(48,44,9),'','M42 43L46 39']),
  128:sketch(-40,['scarlet','M1 26H44L48 14H59V40H33L29 37H1Z','M9 32H30','M6 29H31'],
    ['steel','M49 23H53V11H41V3H63V31H49Z','M49 6H59M55 17V26','M44 6H47'],
    band('iron',36,15,9,21,'M38 21H43M38 26H43M38 31H43')),
  129:sketch(-41,['steel','M-1 32Q-1 24 8 26L35 25Q42 12 61 14L51 25L53 34L67 34Q61 52 41 44L34 39L6 40Q0 40 -1 32Z',
    'M11 31H31M12 35H30M47 20L43 25L51 37','M15 28H31'],['iron',disc(6,33,3)],band('iron',37,27,10,10,'M40 30H45M40 34H45')),
  130:sketch(-41,shaft('steel',12,64),band('iron',1,23,10,18,'M5 24V40','M3 25H8'),band('bark',46,25,11,14),
    ['ink','M60 26Q68 27 64 39L60 38Z']),
  131:sketch(-38,['ink','M5 27H27L29 25H62Q70 33 62 39H28L25 36H5Z','M29 34H59','M32 28H61'],
    band('navy',19,22,6,19),binding),
  132:sketch(-41,shaft('iron',8,65),band('steel',42,28,26,8,'M62 29V35','M44 30H60'),
    band('navy',24,26,17,12,'','M25 28H37'),binding),
  133:sketch(-32,shaft('ink',10,65),band('iron',21,6,10,29,'M22 21H30','M24 8V18'),
    band('ink',18,4,16,7),band('steel',21,27,10,10),binding),
  134:sketch(-17,['gold','M5 18Q11 6 21 14Q28 4 35 12Q46 5 50 15Q62 11 61 25L54 34L47 51L37 48L20 48L11 52L6 35Z',
    'M15 35Q30 26 49 35L41 44L35 41L27 40L21 44Z','M9 17L12 15M22 15L26 13M37 14L41 13'],
    ['ink',holes],['copper','M17 46L23 42H40L47 48L43 54H20Z','M24 47H39']),
  135:sketch(-17,['iron','M6 13Q10 5 19 9L24 5L33 7L37 6L44 10L51 11L55 22L51 30L60 31L51 47L43 56L18 58L8 40Z',
    'M18 10L20 23M33 9L32 23M45 11L43 24M47 38L52 30','M11 15L14 12M24 12L28 10'],
    ['steel',disc(15,24,5)+disc(26,22,5)+disc(37,23,5)+disc(47,24,5)],
    ['ink','M15 30L40 31L47 42L20 46Z','M22 35L38 35M23 39H35'],band('navy',14,46,32,10,'M21 47V55','M25 49H40')),
  136:sketch(-39,shaft('iron',11,60),binding,band('sky',30,24,26,16,'M35 25V39M43 25V39M51 25V39','M32 27H54'),
    ['gold','M62 18L54 31H60L55 44L70 27H64L68 18Z']),
  137:sketch(-41,shaft('copper',7,51),dGrip,['iron','M38 18H61Q73 32 61 46H38Z','M43 21H58M43 43H58','M41 23V39'],
    ['steel','M34 27H44L58 32L44 37H34Z','M44 32H51','M36 29H43']),
  138:sketch(-36,shaft('pine',10,48),dGrip,['sage','M32 17H54L67 32L54 47H32Z','M38 20L53 21L63 32L53 42H38','M35 21V43'],
    ['iron','M28 27H43L54 32L43 37H28Z'],['steel',disc(37,32,3)]),
  139:sketch(-39,shaft('leather',7,46),binding,['steel','M35 13L67 13L60 18H42V25H66L60 30H42V35H66L60 40H42V46H66L60 51H35Z',
    'M36 22V43','M40 15H58'],band('iron',30,26,9,12)),
  140:sketch(-41,shaft('steel',7,59),['iron','M53 29L66 26V38L53 35Z'],
    ['orange','M4 21H23L30 26L34 22L37 26V38L34 42L30 38L24 43H4L0 37V27Z','M7 32H23M29 29V35','M5 25H20'],
    band('ink',5,35,17,5)),
  141:sketch(-39,['iron','M1 27H47V9H57V32L52 37H1Z','M45 29H51V15','M4 30H41'],
    band('steel',0,24,12,16,'M8 26V38','M3 27H7'),band('steel',44,5,16,12,'','M47 8H57')),
  142:sketch({turn:-39,aspect:1.25},shaft('steel',6,58),binding,['iron','M53 29L61 25L70 41Q67 54 53 51Z','M58 40L65 39M58 44L66 43','M57 30L59 29']),
  143:sketch({turn:-34,aspect:1.21},shaft('leather',7,52),band('navy',3,27,16,10),['wheat','M41 28H54L64 52L58 59L49 37L41 36Z','M53 34L61 52','M50 30H52'],
    ['ink','M53 46L62 43L65 56L59 60Z','M56 50L63 47']),
  144:sketch({turn:-42,aspect:1.42},['wheat','M1 26L70 30V34L1 39Z','M20 28V37M40 29V35','M21 30L55 31'],
    ['bark','M0 26L26 28L17 33L26 36L0 39Z','M7 28V37','M10 29H17'],
    band('sky',65,29,6,6)),
  145:sketch(-30,['iron','M24 23H59Q73 30 60 41H24Z','M36 24V40M43 24V40M50 24V40M57 24V40','M37 25H57'],
    ['steel','M28 27H60Q67 33 59 37H28Z','M45 32H56','M35 30H59'],
    ['ink','M0 39L2 17H16V12H33L37 21H28L23 16H20V41H9V31H6V43Z','M5 20H12'],
    ['orange','M11 23H31L39 35L32 46H9Z','M13 29H19M13 34H18M13 39H18','M15 26H27'],
    ['iron',disc(27,35,6),'','M25 33L28 32']),
  146:sketch(-36,['steel',teeth(7)],band('iron',23,29,45,7,'M32 32H61','M35 30H58'),
    ['ink','M-1 25L12 20L26 22L32 11L38 15L33 25L31 42L9 43L4 39H-1Z','M4 28H10V35H4Z','M20 24H27'],
    ['pine','M11 27H29V39H11Z','M16 29V36M21 29V36M26 29V36','M13 29H15'],band('gold',6,22,9,5)),
  147:sketch(-35,['pine','M1 26H21L31 19H55L51 26L68 23L54 32L64 40L48 38L44 46H31L21 38H1Z',
    'M24 27L31 24M49 30L56 25','M7 29H19M33 23H45'],
    band('paper',28,19,16,27,'','M31 22H41'),band('scarlet',32,20,6,25),band('gold',0,24,6,16)),
  148:sketch(-31,...Array.from({length:6},(_,i)=>{
    const x=i*10+6,y=32+Math.round(Math.sin(i*1.21)*9)
    return [i%2?'steel':'iron',`M${x-6} ${y-6}q6 -4 13 -1l5 6l-4 7h-13l-5 -5Z`,
      disc(x,y,2.6)+disc(x+7,y+1,2.5),`M${x-4} ${y-5}h8`]
  })),
  149:sketch(-39,shaft('iron',9,38),binding,['iron',disc(44,32,22),disc(44,32,17),'M30 24Q37 13 49 16'],
    ['ink',disc(44,32,14),'M34 35L46 22M41 39L51 29','M37 33L43 26']),
  150:sketch(-20,['ink','M12 45L5 27L10 14L29 9L45 14L47 27L42 31L40 17L28 14L15 17L11 26L19 41Z','M13 15L23 12','M8 25L11 19'],
    ['scarlet','M21 56V29Q21 20 33 20H42Q54 20 54 30V56Z','M24 30H50','M26 27L30 24M25 32V48'],
    band('paper',28,33,22,15,'M32 38H46M31 42H44'),band('iron',19,52,36,7),band('steel',30,10,13,12),
    ['ink','M22 7L49 6L54 13H22Z'],['gold',disc(30,15,5),'M30 15L32 12'])
}
