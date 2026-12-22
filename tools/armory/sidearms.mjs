import {sketch,disc,band} from './plate.mjs'

// Keep the line of the slide high enough to leave the grip fully visible.
// Worn enamel, grip panels and cylinder flutes survive at belt size.
const frames={
  square:'M12 25H49L46 33H34L32 41H24L22 55L9 54L14 33H10Z',
  short:'M12 24H42V32H33L30 40H24L22 49H9L15 31L9 28Z',
  curved:'M10 25H51L46 32H36Q33 45 25 40L21 54Q10 57 7 52Q14 32 10 25Z',
  sport:'M8 25H58L53 34H38L34 42H23L20 55L8 51L14 32H7Z',
  wide:'M7 23H56V32L38 34L36 41H27L22 57L8 54L13 34H7Z'
}
const panels={
  ash:['iron','M16 32H24L20 49L12 48Z','M17 36L21 37M16 40L20 41M15 44L19 45'],
  leather:['bark','M16 32Q21 30 25 35L21 50L11 48Z','M19 35H20M16 45H17','M14 43L17 34'],
  rose:['rust','M15 31L24 34L20 50L10 48Z','M18 35L21 36M15 45L17 45'],
  check:['ink','M16 32L25 35L21 49L11 48Z','M15 44L21 36M17 47L21 42','M17 36L15 41'],
  sand:['wheat','M16 32H25L21 50L10 49Z','M20 36H21M15 45H17','M14 43L17 36'],
  stub:['iron','M16 31H24L22 45H12Z','M15 37H21M15 41H19'],
  inset:['navy','M16 30L25 33L22 42L13 43Z','M18 34H21M16 39H19'],
  blue:['navy','M16 31H25L22 49H11Z','M16 44L22 39M16 40L22 35','M16 36L17 34'],
  ochre:['leather','M16 32L24 33L20 50L12 48Z','M17 35H20M15 44H18']
}
function side(frame,panel,finish,end,profile,parts=[]){
  const rail=profile==='open'?`M7 18L10 13H22L26 18H${end-8}L${end-5} 12H${end}V26H7Z`:
    profile==='round'?`M7 24Q7 14 17 14H${end-5}L${end} 18V26H8Z`:
    profile==='raked'?`M6 26L14 12H${end-4}L${end} 17V26Z`:
    profile==='high'?`M6 26L8 12H${end-8}V9H${end-4}V12H${end}V27Z`:
    `M8 26V14H${end-9}V11H${end-5}V14H${end}V26Z`
  const vents=profile==='raked'?'M18 15L14 22M22 15L18 22M26 15L22 22':'M13 17L12 23M17 17L16 23M21 17L20 23'
  return sketch(-23,
    ['iron',frames[frame],'M25 30H34L31 38L26 37ZM29 31L28 34L30 35'],
    panels[panel],['steel','M16 27H26L25 31H15Z'],
    ['ink',`M${end-5} 18h7v7h-7Z`],
    profile==='open'&&band('steel',18,13,end-19,7),
    [finish,rail,vents+`M${end-4} 18V24`,profile==='open'?'M27 22H39':`M26 16H${end-10}`],
    ...parts)
}
const detail=(tone,x)=>band(tone,x,19,10,5)
const heel=band('steel',8,50,15,4)
const longClip=['iron','M10 46L22 47L20 63L6 61Z','M9 57L20 59','M13 51V54']
const redDot=['scarlet',disc(20,38,2.3)]
const brassPin=['gold',disc(19,38,2.6)]
const port=['ink','M33 13H45L42 18H33Z']
const catchBar=band('gold',23,27,9,3)
const ribbed=band('ink',37,28,14,6,'M41 29V33M45 29V33M49 29V33','M38 29H45')
function wheel(length,tone,grip,shape,options=[]){
  const low=shape==='low'?6:0
  const handle=shape==='round'?'M17 23L29 31Q18 36 25 50Q16 56 8 52Q4 42 17 23Z':
    shape==='spur'?'M15 24L28 31Q19 42 24 53L11 56L6 51L15 35Z':'M14 24L28 30L21 38L18 55L6 52L12 32Z'
  return sketch(-27,
    [grip,handle,'M14 39L19 36M12 44L17 41M12 49H16','M11 38L14 32'],
    [tone,'M8 17L15 19L21 16L37 20L39 33L33 41L23 40L20 33H11L15 26Z','M27 33L32 38L35 33M13 26H17'],
    [tone,`M30 ${16+low}H${length-8}l3 -4h4v4h3v10l-4 2H30Z`,
      `M${length-3} ${18+low}v8M38 ${23+low}H${length-8}`,`M37 ${19+low}H${length-11}`],
    ['steel','M19 17Q25 13 32 17L34 31Q28 35 19 32L17 20Z','M18 22H31M21 26H32M21 30H29','M21 19H25'],
    ...options)
}

export const sidearms={
  1:side('square','ash','iron',55,'plain',[detail('steel',28)]),
  2:side('square','check','iron',58,'plain',[longClip,detail('gold',33),port]),
  3:side('square','blue','iron',48,'plain',[band('steel',26,19,8,4),heel]),
  4:side('short','stub','iron',43,'round',[band('ink',9,45,15,5)]),
  5:side('curved','rose','iron',58,'round',[brassPin,catchBar]),
  6:side('curved','check','steel',55,'open',[brassPin]),
  7:side('square','ash','steel',60,'open',[longClip,['leather','M47 26L54 27V43H47Z','M48 36H53M48 39H53']]),
  8:side('wide','check','steel',62,'raked',[band('iron',33,23,24,6),detail('ivory',34),heel]),
  9:side('square','ash','iron',53,'high',[band('ink',27,16,14,6),catchBar]),
  10:side('square','check','wheat',52,'plain',[detail('cocoa',28),band('wheat',8,50,15,5)]),
  11:side('short','stub','steel',42,'round',[redDot]),
  12:side('square','inset','navy',48,'raked',[detail('ink',30),heel]),
  13:side('sport','check','iron',58,'high',[port,ribbed]),
  14:side('curved','leather','navy',55,'raked',[brassPin]),
  15:side('curved','rose','steel',53,'raked',[detail('iron',34),heel]),
  16:side('square','ash','navy',52,'plain',[ribbed,port,redDot]),
  17:side('wide','check','iron',58,'high',[band('ink',58,15,12,9),ribbed,port]),
  18:side('short','rose','iron',43,'round',[brassPin]),
  19:side('curved','leather','iron',60,'plain',[['gold',disc(18,39,3),'M17 39H19'],detail('navy',30)]),
  20:side('sport','check','steel',63,'round',[
    band('ink',34,21,30,8),band('steel',36,15,28,9,'M60 16V23','M38 17H56')]),
  21:wheel(59,'steel','rust','round',[brassPin]),
  22:wheel(64,'iron','bark','spur',[band('steel',39,17,17,4)]),
  23:wheel(67,'steel','ink','straight',[band('iron',38,23,22,7,'M42 26H47M51 26H56')]),
  24:wheel(61,'steel','iron','spur',[band('scarlet',8,43,11,5),band('navy',42,17,10,4)]),
  25:wheel(49,'iron','ink','low',[band('iron',32,13,17,9,'M37 16V20M42 16V20','M33 15H46')]),
  26:wheel(56,'steel','cocoa','round',[['bark',disc(14,42,3)],band('gold',45,12,6,4)]),
  27:wheel(63,'navy','iron','low',[band('ink',32,13,30,9,'M39 15V21M45 15V21M51 15V21M57 15V21','M33 14H55')]),
  189:side('short','sand','gold',44,'high',[band('ink',30,14,15,13,'M36 15V25','M33 17H42'),
    ['lemon','M22 14L17 21H22L19 28L29 18H24L27 14Z']])
}
