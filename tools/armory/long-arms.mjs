import {sketch,disc,band} from './plate.mjs'

// A diagonal silhouette leaves the count free at the bottom right. Dark
// pieces use large planes of blue steel and a bright bevel along the top.
const wood=['bark','copper','cocoa','rust','leather']
const rear={
  panel:'M0 26L23 26L23 33L4 41H0Z',
  web:'M1 25L24 28L23 34L12 33L10 36H5V39H1Z',
  wire:'M0 25H23V30L4 29V36L19 32L22 35L0 42Z',
  short:'M8 27H22V33L13 38L8 36Z',
  square:'M0 25H23V36L10 37L6 41H0Z',
  sport:'M0 27L14 26L18 29H26L22 35H16L3 43H0Z',
  high:'M0 26L7 26L11 22H25V35L14 34L5 41H0Z',
  compact:'M13 24H28V34L19 38H13Z',
  frame:'M0 25H26V34L21 38H16L11 34L5 38L0 37Z'
}
function stock(style,dye){
  if(!style)return []
  const short=style==='short'||style==='compact'
  const ridge=style==='wire'?'M6 27H18':short?'M14 29H20':'M6 29H15'
  const grain=wood.includes(dye)?'M6 36L13 32L20 32':short?'M16 31L17 34':style==='wire'?'':'M6 33L14 31'
  return [[dye,rear[style],grain,ridge],!short&&band('ink',0,25,3,15)]
}
const grips={
  black:['ink','M23 34L30 36L26 49L18 47Z','M22 42L25 43','M22 38L24 37'],
  wood:['cocoa','M23 34H30L27 49L19 48Z','M22 45H26','M23 41L25 37'],
  bent:['iron','M22 35L30 34L26 43L29 46L23 50L18 46Z','M21 43L25 44','M22 40L24 38'],
  tan:['wheat','M23 35L29 34L28 50L20 48Z','M23 42H26M22 45H26'],
  loop:['iron','M23 34H40Q40 48 30 49L20 46Z','M29 36Q26 44 34 43L36 37Z'],
  thumb:['ink','M18 33L36 34L30 42H23L21 45L16 40Z','M23 35Q21 40 28 39L30 35Z']
}
const clips={
  steel:['iron','M34 34L42 35L41 49L33 47Z','M35 44L40 45','M36 38V42'],
  box:['ink','M32 34H44V50H31Z','M33 45H43M35 37V42','M34 38H40'],
  long:['iron','M32 33L39 34L43 53L35 54Z','M36 49L41 48','M35 38L37 45'],
  bent:['iron','M32 35L41 34Q42 45 50 49L43 55Q34 51 32 35Z','M38 36Q38 47 46 51','M35 38L37 45'],
  wood:['copper','M32 34H41Q43 45 49 48L41 53Q34 47 32 34Z','M37 36Q37 43 43 49','M39 38L41 43'],
  west:['iron','M34 34H43L46 50H37Z','M37 45H44M38 39H43','M36 37L38 43'],
  rear:['iron','M11 32L21 33L20 49L10 48Z','M13 44L18 45','M14 36L13 41'],
  back:['bark','M12 33H22L25 49L15 50Z','M16 46L23 45','M15 36L17 43'],
  drum:['iron',disc(38,44,11),disc(38,44,6),'M31 41Q32 36 39 36'],
  belt:['pine','M28 33H45L46 50H26Z','M29 44H44M31 37H40','M29 39H43'],
  field:['sage','M30 31H43V45L33 48H29Z','M33 37L40 43M33 43L40 37','M31 35H40'],
  slim:band('iron',32,33,7,9,'M34 40H38')
}
const sight={
  scope:[band('ink',25,20,13,8),band('navy',15,14,31,8,'M25 16V20M37 16V20','M18 16H32'),
    band('iron',12,13,8,10,'','M14 15H18'),band('iron',41,11,9,13,'M47 12V22','M43 13H46'),
    band('sky',48,13,3,8)],
  high:[band('iron',21,14,20,10,'M26 18H37V21H26Z','M24 16H36')],
  carry:[['iron','M19 27L23 16H36L38 21H49V28Z','M25 23L27 19H33L34 23Z','M24 18H32']],
  dot:[['iron','M25 27V18L33 17L39 25Z','M29 19V24','M33 20H35'],band('sea',34,18,4,6)],
  tube:[band('ink',24,17,16,8,'M31 17V24','M26 19H37'),band('sea',39,16,4,9)],
  short:[band('iron',26,18,9,7,'','M28 20H32')],
  notch:[band('ink',20,21,5,5),band('iron',46,20,4,5)]
}
const muzzle=band('ink',60,26,7,9,'M63 27V34','M60 28H64')
const stand=['steel','M47 34H52L46 48H42L48 38L55 44H58L53 35Z']
const sling=['leather','M6 36Q19 55 49 32L51 36Q20 60 4 38Z','M14 45L22 46']
const red=band('scarlet',24,29,6,4)
const brass=band('gold',28,28,7,5)
const shoulder=band('steel',6,30,8,4)
const blade=['iron','M47 26L51 19H55V27Z','M52 23H54']
const cap=band('ink',53,25,15,10,'M57 27V33M63 27V33','M55 27H65')
const hanger=['iron','M41 34L48 33L47 44H41Z','M43 38H46M43 41H46']
const top=band('iron',15,22,33,5,'M21 23V26M30 23V26M39 23V26')
const ribs='M40 28V34M44 28V34M48 28V34M52 28V34'
const port=band('ink',27,27,8,4)
const lever=['steel','M27 36H39Q33 47 22 42Z','M28 38L34 38L27 41Z']
const pad=['ink','M3 23L19 23L21 28H3Z','M8 25H16']
const tip=['steel','M57 26L71 27V34L57 35Z','M62 28V32M67 28V32','M59 28H69']
const longTube=band('iron',39,27,30,6,'M66 28V32','M49 29H64')

function long(dye,rearStyle,grip,clip,optics,forearm='rib',parts=[],turn=-38,aspect=1.13){
  const match=wood.includes(dye)?'iron':dye
  const action=forearm==='solid'||forearm==='wood'
  const nose=action?'M32 26H54L51 35L31 36Z':
    forearm==='short'?'M35 25H47V36H35Z':forearm==='slim'?'M35 27H52L49 33H36Z':'M35 24H53L56 34L35 36Z'
  return sketch({turn,aspect},...stock(rearStyle,dye),...(sight[optics]??[]),grips[grip],clips[clip],
    ['ink','M23 31H37L34 41L25 40Z','M28 35L30 38L34 36'],
    band('iron',38,27,27,7,'M61 28V32','M49 29H63'),
    [match,'M17 27L22 24H38L41 34L33 37H18Z','M22 29L21 34M28 32H36','M23 26H32'],
    [dye,nose,action?'M36 33H49':forearm==='rib'?ribs:forearm==='short'?'M39 29H44':'M40 31H47','M37 28H45'],
    ...parts)
}

// Give the shorter pieces and the long sporting silhouettes different
// proportions even when they share a sight or a stock.
const compact=(d,r,g,c,o,f,p,t=-30)=>long(d,r,g,c,o,f,p,t,.89)
const sporting=(d,r,g,c,o,f,p,t=-39)=>long(d,r,g,c,o,f,p,t,1.34)

function pocket(end,dye,handle,mag,parts){
  return sketch(-29,clips[mag],
    ['ink','M18 28H40L41 39H29L26 53L16 52L18 36L13 33Z','M29 32L32 36L36 33'],
    [handle,'M19 34L29 35L26 50L17 49Z','M20 39H26M20 44H25','M21 36H25'],
    band('iron',end-3,20,11,8,'M54 22V25','M49 22H54'),
    [dye,`M8 20H${end-9}V15H${end-4}V20H${end}V33H8Z`,'M14 23V30M18 23V30M26 27H34','M22 23H40'],
    ...parts)
}
export const longArms={
  28:compact('iron','wire','black','long','notch','short',[muzzle,port],-32),
  29:compact('iron','short','black','long','dot','short',[hanger,brass],-31),
  30:sketch(-28,['navy','M3 27L15 24L18 16L38 17L44 23H56V34H47L40 45H33L25 37H5Z',
    'M12 30Q21 26 29 34L17 34ZM34 37L38 32L39 38L36 41Z','M8 28H21'],
    band('copper',12,20,33,6,'M15 22V24M19 22V24M40 22V24','M24 22H37'),band('ink',55,26,8,7)),
  31:pocket(52,'iron','iron','',[band('ink',15,14,5,7),band('iron',36,25,15,11,ribs),band('steel',22,47,8,9)]),
  32:pocket(45,'navy','ink','',[band('iron',14,16,15,5),band('steel',36,28,8,4)]),
  33:pocket(49,'iron','navy','long',[band('ink',45,19,13,12,'M51 21V29','M48 21H56'),band('gold',23,23,7,6)]),
  34:compact('ink','wire','black','west','short','short',[
    ['iron','M29 24H45L47 42L40 46L29 33Z','M35 30L41 38L40 27Z','M34 26H41'],red],-32),
  35:compact('navy','web','bent','steel','short','short',[hanger,muzzle],-32),
  36:compact('iron','web','black','west','dot','short',[cap,red],-35),
  37:compact('navy','wire','black','','notch','slim',[band('iron',28,33,28,9,'M32 34V41M51 34V41','M36 35H48')]),
  38:compact('iron','wire','black','bent','notch','short',[blade,port]),
  39:compact('iron','panel','bent','steel','dot','short',[band('iron',36,26,11,9,'M39 27V33M43 27V33'),brass],-31),
  40:compact('navy','web','black','west','tube','rib',[muzzle,port],-33),
  41:compact('iron','panel','black','steel','short','slim',[shoulder,hanger,blade],-32),
  42:long('bark','panel','wood','bent','notch','wood',[blade,port]),
  43:long('copper','sport','wood','bent','notch','wood',[blade,brass]),
  44:long('cocoa','web','black','wood','short','wood',[muzzle,port]),
  45:long('navy','web','black','bent','dot','rib',[muzzle,port]),
  46:long('cocoa','wire','wood','bent','notch','short',[muzzle,red],-35),
  47:long('ink','panel','black','west','high','rib',[blade,brass]),
  48:long('iron','web','black','steel','high','short',[muzzle,blade]),
  49:long('navy','web','bent','steel','tube','rib',[top,muzzle]),
  50:long('wheat','panel','tan','west','dot','rib',[pad,muzzle,port]),
  51:long('sage','square','loop','rear','carry','slim',[hanger]),
  52:long('iron','square','loop','rear','carry','rib',[red,muzzle]),
  53:long('iron','wire','wood','bent','short','solid',[blade,brass]),
  54:long('ink','frame','loop','rear','tube','short',[band('navy',20,27,18,6),muzzle]),
  55:long('pine','panel','loop','back','tube','rib',[top,blade,port]),
  56:long('sage','web','black','steel','notch','rib',[muzzle,red]),
  57:long('iron','square','loop','back','carry','short',[blade,brass]),
  58:long('navy','panel','bent','west','dot','rib',[pad,brass]),
  59:long('iron','web','black','bent','tube','solid',[muzzle,red,blade]),
  60:long('iron','wire','black','steel','notch','short',[cap,band('ink',47,25,9,10)]),
  61:long('leather','web','tan','west','tube','solid',[pad,port]),
  62:long('iron','frame','black','steel','short','rib',[top,port,shoulder]),
  63:long('iron','wire','black','west','carry','rib',[muzzle,red]),
  64:long('navy','wire','bent','steel','dot','short',[top,cap,brass]),
  65:long('navy','square','loop','rear','high','rib',[pad,muzzle,red]),
  66:sporting('iron','sport','black','box','notch','slim',[sling,longTube]),
  67:sporting('pine','panel','black','steel','notch','solid',[longTube,blade,port]),
  68:sporting('copper','sport','thumb','slim','notch','wood',[longTube,port]),
  69:sporting('leather','high','black','box','dot','rib',[tip,port]),
  70:sporting('ink','web','bent','box','scope','rib',[tip,brass]),
  71:sporting('wheat','frame','tan','box','tube','rib',[longTube,pad,port]),
  72:sporting('pine','high','thumb','slim','scope','solid',[longTube,port]),
  73:sporting('iron','wire','black','box','scope','rib',[longTube,tip,stand]),
  74:sporting('navy','frame','black','rear','scope','rib',[tip,stand,red]),
  75:sporting('leather','wire','tan','steel','scope','slim',[stand,tip,brass]),
  76:sporting('bark','sport','thumb','','scope','wood',[longTube,brass]),
  77:sporting('copper','frame','wood','steel','scope','wood',[longTube,blade]),
  78:sporting('cocoa','frame','thumb','steel','tube','short',[cap,pad,port]),
  79:sporting('sage','high','bent','slim','scope','solid',[longTube,stand]),
  80:sporting('pine','sport','thumb','slim','scope','slim',[tip,sling]),
  81:sporting('rust','sport','thumb','','scope','wood',[longTube,port,sling],-34),
  82:sporting('wheat','square','black','rear','scope','rib',[tip,port]),
  83:sporting('leather','high','tan','box','scope','rib',[longTube,stand,red]),
  84:sporting('copper','sport','thumb','','short','wood',[longTube,port],-40),
  85:sporting('bark','panel','','','notch','wood',[longTube,lever,brass]),
  86:sporting('cocoa','sport','thumb','','notch','wood',[longTube,band('bark',36,31,18,8,ribs)],-36),
  87:sporting('ink','panel','thumb','','notch','rib',[longTube,band('steel',33,33,17,5)]),
  88:sporting('iron','web','black','','dot','rib',[muzzle,top,port]),
  89:sporting('navy','wire','black','','short','rib',[top,band('ink',38,33,18,7,'M41 34V39M46 34V39M51 34V39')]),
  90:sporting('iron','panel','black','bent','notch','solid',[pad,red]),
  91:sporting('ink','square','black','drum','short','solid',[band('iron',35,26,21,8,'M39 28H51','M38 31H53')]),
  92:sporting('iron','square','loop','','dot','rib',[band('navy',30,34,33,6,'','M32 36H60'),red]),
  93:sporting('copper','sport','thumb','','','wood',[band('steel',27,23,37,10,'M31 28H62','M28 25H56'),lever],-39),
  94:long('pine','wire','black','field','high','rib',[stand,brass]),
  95:long('bark','frame','wood','belt','notch','wood',[stand,tip,brass]),
  96:long('pine','panel','bent','belt','short','rib',[tip,stand,port]),
  97:long('iron','panel','black','field','tube','rib',[top,stand,tip]),
  98:long('copper','panel','wood','drum','notch','wood',[longTube,stand]),
  99:long('sage','web','black','belt','dot','solid',[top,stand,muzzle,red]),
  100:sketch(-36,['ink','M4 29L19 21H30L37 27V42L29 46Q13 52 5 42Z','M8 32V41L16 44','M7 30L16 25'],
    band('iron',16,21,17,27,'M20 22V46M26 22V47','M19 24H29'),band('steel',29,25,34,17,'M32 31H63M33 36H63','M32 27H59'),
    band('iron',37,23,7,21),band('iron',57,23,8,21),band('gold',13,32,8,7)),
  187:long('ink','short','black','belt','high','rib',[longTube,tip,brass]),
  190:sketch(-37,...stock('wire','iron'),grips.black,...sight.scope,
    ['iron','M20 28H63V34H20Z','M37 30H60','M24 29H30'],
    ['steel','M27 2L51 12L61 26V38L48 55L26 61L43 50L54 36V27L47 16Z',
      'M27 2L13 31L26 61','M51 16L58 28'],
    ['copper','M24 30L65 29L62 25L72 31L62 37L64 33L24 34Z'])
}
