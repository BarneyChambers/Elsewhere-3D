import {carriesOnBack} from './infected-kit.js'
import {weave} from './infected-fabric.js'

// Each costume is keyed to its permanent outfit ID. Colours are in display
// space, like the rest of the world materials. Coverage and patterns are
// evaluated in bind space so they stay put during a cross-fade or fall.
const paints={
  milk:0xb6ab94,snow:0xb8beb7,sand:0xae9871,ink:0x262931,navy:0x2c3c4d,slate:0x52626a,
  teal:0x456e70,mint:0x85ab9e,sky:0x7391a0,blue:0x3c5770,jade:0x49695c,fir:0x2f4942,
  moss:0x6d714e,lime:0x9d9e63,lemon:0xc5953f,amber:0xb58144,rust:0x954c38,fire:0xd77336,
  ruby:0xa3433b,wine:0x633844,rose:0xb37e80,plum:0x614960,bark:0x564035,clay:0x906b52,
  taupe:0x796352,stone:0x8a8880,silver:0xafbab8,gold:0xe1b36d,safety:0xe7d73a
}
const patterns=['coat','bib','braces','reflect','stripe','check','vest','quilt','short','gloves',
  'boots','trainers','shorts','knees','cuffs','belt','tunic','piping','tails','harness','buttons','pads','covered','brewer']
// ID, top, trousers, trim, head, chest, carry, then optional pattern flags.
const styles=`
MED-01 snow blue teal - scope pass coat
MED-02 sky navy milk - watch pocket short tunic trainers
MED-03 jade fir lime - sling kit reflect boots knees
MED-04 teal mint snow scrub mask - coat gloves trainers
MED-05 milk slate sky specs buttons pocket tunic
MED-06 stone navy blue - radio keys bib
MED-07 snow slate teal - badge - short trainers cuffs piping
MED-08 mint teal milk visor wrap - tunic piping
MED-09 sky fir sand - paw towel bib braces boots
MED-10 blue blue fire rescue wings roll braces belt cuffs
CIV-01 navy ink silver police radio keys short belt
CIV-02 lime ink silver police sling - reflect gloves coat
CIV-03 sand bark wine - tie badge coat buttons
CIV-04 navy navy lemon fireman yoke - reflect cuffs boots tunic
CIV-05 navy navy ruby phones patch - piping
CIV-06 blue navy gold peaked cape till tunic
CIV-07 slate ink blue - pass torch vest
CIV-08 lemon slate ruby straw chevron - gloves cuffs
CIV-09 fire stone lemon hard coil kit bib vest
CIV-10 sky navy lemon hard tie tube
KIT-01 snow ink slate toque buttons towel stripe bib
KIT-02 milk slate navy scrub collar towel short belt
KIT-03 milk sand rose puff bow pocket bib piping
KIT-04 milk clay ruby wrap scarf - gloves cuffs
KIT-05 snow ink blue - sling - stripe bib boots gloves
KIT-06 sky navy amber net bib - bib boots cuffs
KIT-07 bark slate clay knit cross mug bib cuffs brewer
KIT-08 snow ink ink - bow towel vest
KIT-09 slate ink lemon hood bib bottles gloves bib
KIT-10 ruby slate amber shade sling till bib cuffs
OFC-01 sky navy wine - tie pass short cuffs
OFC-02 milk bark moss specs calculator - vest stripe
OFC-03 navy slate rose phones scarf - tunic
OFC-04 sky ink navy - pen - stripe vest
OFC-05 sand slate bark - sling folio coat trainers
OFC-06 slate ink wine - tie square coat vest
OFC-07 blue slate silver hood coil tools
OFC-08 mint navy teal - wrap bottles bib gloves
OFC-09 ink slate sand - straps folio braces
OFC-10 clay ink stone - bib tray cuffs
GAR-01 taupe navy clay - knot tools short boots
GAR-02 ink slate ruby - gauge pocket bib knees
GAR-03 milk milk sky hoodmask mask - gloves
GAR-04 amber navy silver - yoke chain reflect gloves boots
GAR-05 ruby slate amber shade patch till vest
GAR-06 blue blue lemon - wire meter belt
GAR-07 clay bark sand - square keys check gloves
GAR-08 ruby ink slate - wrap tools short bib shorts
GAR-09 blue slate lemon hood towels - bib boots
GAR-10 ruby ruby snow muffs racing board quilt cuffs belt
BLD-01 clay sand bark - bib tools bib boots
BLD-02 slate navy lemon hard straps pass braces
BLD-03 moss clay ink - patch pocket belt knees
BLD-04 safety slate silver brimhard ruler tools reflect gloves boots belt
BLD-05 milk stone blue flat spatter brush
BLD-06 fire slate snow brimhard yoke tripod vest
BLD-07 slate ink lemon comms collar - gloves
BLD-08 navy ink ruby shield yoke pass
BLD-09 sky slate navy - bib sponge shorts knees cuffs
BLD-10 milk slate lime - tie tube vest reflect
UTL-01 blue navy amber hard coil tools belt cuffs
UTL-02 slate clay sand - bib wrench boots
UTL-03 blue ink silver cap patch meter
UTL-04 teal slate amber mask yoke sack boots
UTL-05 fire navy lime - bib pocket reflect gloves boots
UTL-06 lemon fir sky shield bib bottles coat boots
UTL-07 slate navy fire hard wire reel vest tunic
UTL-08 navy slate silver - pen torch tunic
UTL-09 milk milk fire shade spatter - braces boots
UTL-10 slate ink lemon - radio tools braces belt
TRN-01 navy ink ruby flat badge bag tunic
TRN-02 navy navy gold peaked buttons till tunic
TRN-03 sky slate navy - tie till short
TRN-04 blue navy clay pill sling keys
TRN-05 milk navy wine - pass - stripe vest cuffs
TRN-06 slate slate lime hood bib keys vest reflect
TRN-07 fire fire silver brimhard patch - reflect boots knees
TRN-08 fir ink gold peaked patch folio coat belt
TRN-09 navy slate milk pill collar towel piping
TRN-10 wine ink gold master clock keys coat buttons cuffs
SEA-01 navy ink gold captain buttons - tunic cuffs
SEA-02 blue sand fire - coil - vest boots
SEA-03 amber fir lemon rain collar - coat boots bib
SEA-04 slate navy fire knit pass folio quilt cuffs
SEA-05 milk clay sand - patch reel bib gloves
SEA-06 blue blue ruby - scarf roll
SEA-07 fire fire silver - radio folio belt boots
SEA-08 ink ink teal hood goggles - belt piping
SEA-09 mint navy snow net yoke - bib boots cuffs
SEA-10 navy ink gold knit collar lantern coat buttons
AIR-01 navy navy gold captain wings case cuffs
AIR-02 ruby navy milk pill scarf - tunic
AIR-03 navy slate fire muffs straps keys braces belt
AIR-04 lime slate ruby muffs cross batons reflect
AIR-05 blue ink sky - pass folio
AIR-06 slate slate ruby - patch meter
AIR-07 sky navy ink phones pass coil short
AIR-08 bark clay milk shades collar folio
AIR-09 moss sand bark - straps bag bib knees
AIR-10 silver silver fire hood collar - reflect boots
AGR-01 sand moss clay straw sling basket cuffs
AGR-02 blue slate milk - bib - bib boots check
AGR-03 milk milk ink veil collar pocket gloves cuffs
AGR-04 moss clay sand straw cape basket
AGR-05 jade clay sand - patch roll bib trainers
AGR-06 moss bark milk knit whistle - vest boots
AGR-07 rust sand milk - bib basket check quilt
AGR-08 slate blue ruby cap knot towel belt
AGR-09 milk sand lime lamp collar basket coat
AGR-10 fir bark gold - leaf seeds quilt piping
RNG-01 moss bark gold ranger optics - belt
RNG-02 fire moss amber shield collar - knees boots
RNG-03 blue slate amber - straps pack braces
RNG-04 moss clay bark cap camera pocket vest
RNG-05 ruby slate lemon hard coil chalk braces
RNG-06 ruby navy snow - medic kit boots
RNG-07 moss clay ruby - scarf mug tunic
RNG-08 moss moss bark cap pockets - vest boots
RNG-09 lime slate fire - collar roll belt knees
RNG-10 teal navy amber goggles peak survey piping
RTL-01 jade slate milk flat patch - bib stripe
RTL-02 blue navy lemon - badge till short belt
RTL-03 jade moss rose - flower reel bib cuffs
RTL-04 slate ink lemon - tape - vest cuffs
RTL-05 clay bark teal specs square tote
RTL-06 ruby navy sand - pockets tools belt
RTL-07 ink ink rose - scarf bottles
RTL-08 blue slate fire - pockets roll vest
RTL-09 wine bark gold - scarf chain
RTL-10 slate ink ruby phones patch record vest
HTL-01 navy ink gold - keys - vest tunic
HTL-02 ruby navy gold pill cross - piping cuffs
HTL-03 blue navy milk - bib sack bib tunic piping
HTL-04 sky slate moss - collar torch vest
HTL-05 snow slate blue - straps sack stripe short
HTL-06 wine ink gold top cape - coat buttons
HTL-07 milk ink bark - sling towel
HTL-08 teal navy milk shade towels pocket
HTL-09 bark slate milk knit collar keys vest boots
HTL-10 ink ink snow - bow folio tails
EDU-01 clay navy sand specs patch tote cuffs
EDU-02 moss bark sand specs pass bag tunic
EDU-03 milk sand clay - collar folio coat gloves
EDU-04 slate navy ruby beret brushes tube tunic
EDU-05 snow slate ruby goggles pass pocket coat
EDU-06 moss clay amber rain knot tools bib
EDU-07 plum ink gold - radio flag
EDU-08 milk clay sand loupe brushes - bib cuffs
EDU-09 navy navy amber - coil pass short
EDU-10 ink ink plum mortar cape chain coat
STG-01 ink ink slate phones coil - cuffs
STG-02 ruby ink gold peaked buttons torch vest
STG-03 rose ink milk - wrap case boots
STG-04 sky navy silver shades sling reel short
STG-05 clay bark moss - patch violin coat gloves
STG-06 plum slate sand - tape tube bib
STG-07 ink slate fire - yoke pocket braces
STG-08 ink ink rose band brushes tools tunic
STG-09 ink ink lime lamp patch folio
STG-10 ink navy gold phones festival reel piping
REC-01 blue milk snow - number - shorts pads trainers
REC-02 ink ink snow - whistle - shorts cuffs trainers
REC-03 lime ink blue cycle yoke - shorts piping trainers
REC-04 ruby ruby lemon shade whistle float shorts short
REC-05 ruby slate milk - watch pads piping
REC-06 sky ink snow - race bottles shorts trainers
REC-07 milk milk navy - collar - pads piping
REC-08 snow milk jade band sling racket cuffs shorts
REC-09 ruby navy snow goggles medic pack vest
REC-10 blue slate lemon goggles bib bottles bib boots
PST-01 ruby navy silver peaked number sack vest
PST-02 amber slate bark hood patch meter braces
PST-03 milk slate blue - tie pocket bib cuffs
PST-04 fire ink silver cycle sling pack shorts
PST-05 slate navy amber hard sling keys quilt
PST-06 ruby slate navy cap collar mug check
PST-07 lime navy amber - number basket short
PST-08 sky navy lime phones bib folio vest
PST-09 slate ink clay - straps pad gloves
PST-10 blue navy gold master wings mail tails cuffs
MFG-01 bark slate amber weld bib - bib gloves
MFG-02 slate navy silver specs gauge - tunic
MFG-03 rose slate plum wrap bib reel bib
MFG-04 clay slate sand - ruler wrench tunic
MFG-05 bark ink fire goggles bib - bib cuffs
MFG-06 sand clay rust - cross sponge bib cuffs
MFG-07 slate navy milk shade spatter tools bib
MFG-08 mint slate snow - pass meter stripe
MFG-09 milk ink navy loupe bib case stripe cuffs
MFG-10 milk clay sand hood scarf sack knees
NBR-01 jade slate amber - whistle coil vest
NBR-02 sky moss rose straw flower basket bib
NBR-03 rust navy sand - pen tools check braces
NBR-04 teal navy mint - paw - bib boots
NBR-05 ink ink milk - camera square vest
NBR-06 sand slate rose - flower tote tunic
NBR-07 clay slate milk flat sling tray gloves
NBR-08 milk slate blue straw spatter tube bib braces
NBR-09 plum wine rose - cape bag quilt coat
NBR-10 sky sand amber straw patch pack check short
`.trim().split('\n')

const {milk,snow,navy,ink,slate,sky,ruby,lemon,amber,fire,teal,silver,bark,clay,sand,gold}=paints
function headwear(key,top,trim,crown,brim,box){
  const visor=(c=ink)=>brim(0,42,86,157,9,145,c,.968)
  const cap=(color=top,t=.876)=>{
    crown(0,88,-5,197,95,227,color,t)
    visor(color)
  }
  const hat=(color,width=283,height=106)=>{
    crown(0,42+height*.5,-5,195,height,223,color,.926)
    brim(0,39,-2,width,9,width+20,color,.978)
    box(0,59,103,89,18,9,bark)
  }
  const muffs=()=>{
    for(const s of [-1,1])box(s*94,-11,-8,24,54,47,trim,-.114*s)
    if(key==='phones'||key==='muffs')brim(0,54,-11,181,13,153,ink)
  }
  const glasses=(c=ink)=>{
    for(const s of [-1,1])box(s*36,-1,99,46,20,6,c,-.045*s)
    box(0,6,107,27,4,5,ink)
  }
  const soft=(c=top)=>{
    crown(0,87,-7,193,93,228,c,.904)
    brim(0,42,-6,195,23,231,c,.994)
  }
  switch(key){
    case '-':break
    case 'toque':
      crown(0,94,-6,188,103,224,snow,1.132)
      brim(0,147,-9,217,48,241,milk,.87)
      break
    case 'puff':
      crown(0,84,-5,193,94,225,milk,1.055)
      brim(0,122,-8,221,61,249,top,.791)
      break
    case 'scrub':case 'net':case 'wrap':
      soft(key==='net'?milk:top)
      if(key!=='net')box(-42,4,-111,44,63,32,top,.431)
      break
    case 'police':case 'peaked':case 'master':case 'captain':
      visor()
      crown(0,89,-6,198,102,229,key==='captain'?snow:top,1.214)
      if(key!=='master'&&key!=='police')box(0,65,112,74,13,9,trim)
      box(0,92,119,23,29,9,gold,.036)
      if(key==='police')for(const s of [-1,1])box(23*s,65,111,28,11,5,milk)
      if(key==='master')for(const s of [-1,1])box(26*s,83,119,31,6,4,gold,.25*s)
      break
    case 'flat':cap(trim,1.052);break
    case 'cap':cap();break
    case 'pill':crown(0,91,-13,191,102,237,top,1.21);brim(0,56,-10,197,17,241,trim);break
    case 'knit':
      crown(0,89,-4,192,92,227,top,.847)
      brim(0,49,-5,192,35,231,top,.981)
      box(-49,48,103,23,19,6,clay,-.09)
      break
    case 'hood':case 'hoodmask':case 'lamp':
      crown(0,83,-19,223,121,255,top,.933)
      brim(0,-31,-69,211,174,148,top,1.061)
      if(key==='hoodmask')glasses(slate)
      if(key==='lamp'){
        box(0,63,109,61,29,21,ink)
        box(0,64,121,37,19,8,milk)
      }
      break
    case 'veil':hat(milk,281);break
    case 'straw':hat(sand,304,94);break
    case 'ranger':hat(bark,279,101);break
    case 'top':hat(ink,243,156);break
    case 'rain':
      hat(amber,261,98)
      for(const s of [-1,1])box(42*s,-24,-123,84,134,7,amber)
      break
    case 'beret':
      crown(-9,86,-7,214,113,232,trim,.969)
      brim(0,44,-3,192,17,224,ink)
      break
    case 'mortar':crown(0,85,-7,195,107,227,ink,.91);box(0,139,-7,235,12,246,ink);break
    case 'shade':case 'visor':case 'cycle':
      cap(key==='cycle'?trim:top)
      if(key==='visor'||key==='cycle')glasses(key==='cycle'?ink:slate)
      break
    // Keep the face guard in the first box, the only head detail
    // sampled by all three crowd meshes. All heights use the eye pivot.
    case 'support':
      crown(0,99,-6,253,165,293,top,.754)
      brim(0,42,-1,264,39,310,ink,.96)
      box(0,49,151,115,39,22,ink)
      box(0,-33,13,265,125,68,top)
      box(0,-31,18,273,61,49,ink)
      break
    case 'blast':
      crown(0,27,4,334,372,351,top,.737)
      brim(0,-143,-2,397,63,419,trim,.859)
      box(0,5,179,262,183,44,0x3c514e)
      box(0,13,23,358,155,149,top)
      box(0,-116,181,132,38,31,ink)
      break
    case 'engineer':
      crown(0,13,6,294,317,327,top,.924)
      brim(0,-92,17,257,115,299,ink,.88)
      box(0,3,165,217,78,46,0x465857)
      box(0,-75,121,203,93,88,ink)
      box(0,-91,161,69,88,31,trim)
      break
    case 'shield':case 'comms':case 'hard':case 'brimhard':case 'fireman':case 'rescue':
      {
        const c=key==='fireman'?ruby:key==='rescue'?snow:key==='brimhard'?lemon:trim
        crown(0,89,-7,214,109,243,c,.845)
        brim(0,43,11,key==='brimhard'?247:223,10,key==='fireman'?287:268,c,.97)
        if(key==='shield'||key==='fireman')glasses(slate)
        if(key==='comms'||key==='rescue')muffs()
        if(key==='hard'||key==='brimhard')box(0,140,-8,20,10,113,c)
      }
      break
    case 'goggles':brim(0,18,-9,188,19,216,ink);glasses(slate);break
    case 'specs':
      box(0,8,108,27,3.5,4,ink)
      for(const s of [-1,1])box(73*s,7.4,43,4,4,91,ink)
      break
    case 'shades':glasses(ink);break
    case 'loupe':box(31,-4,94,34,36,18,ink);box(32,-4,105,24,24,7,slate);break
    case 'mask':
      brim(0,-28,-8,176,6,214,milk)
      box(0,-59,128,36,73,5,milk)
      for(const s of [-1,1])box(38*s,-59,128,40,73,5,milk)
      break
    case 'band':brim(0,45,-4,191,27,223,trim);break
    case 'phones':case 'muffs':muffs();break
    case 'weld':cap(slate);box(0,102,113,143,72,29,ink);box(0,99,129,97,27,4,teal);break
    default:throw Error('Unknown headwear '+key)
  }
}

// Coordinates run across the chest in millimetres and up the shirt
// from hem (0) to nape (1). Cloth features are woven into the panel.
// Only small, rigid articles need geometry outside the garment.
function chestwear(key,top,trim,box){
  const patch=(x,t,w,h,c=trim)=>box(x,t,0,w,h,5,c)
  const card=(x=68,t=.523,c=trim)=>{
    patch(x,t,46,61,milk)
    box(x,t+.041,4,44,10,3,c)
    box(x-9,t-.017,4,14,19,2,slate)
    box(x,t+.073,4,14,12,5,bark)
  }
  const pins=(x,t,c=gold)=>{
    for(let i=0;i<3;i++)box(x+11*i,t+.013*i,0,5,37+i*4,5,i===1?c:ink,-.064*i)
  }
  switch(key){
    case 'cross':case 'knot':case 'plate':break
    case 'badge':patch(77,.573,29,36);box(77,.578,4,18,7,2,milk);break
    case 'pass':card();break
    case 'festival':card(-68,.562,ruby);break
    case 'patch':patch(79,.696,52,18);box(79,.697,3,32,5,3,milk);break
    case 'scope':box(58,.474,3,31,29,13,silver);box(58,.474,11,21,19,6,slate);break
    case 'watch':box(74,.545,0,24,25,9,silver);box(74,.548,5,19,19,4,milk);break
    case 'buttons':patch(-37,.721,8,8);patch(36,.721,8,8);break
    case 'radio':
      box(-92,.607,9,53,78,31,ink,-.106)
      box(-113,.731,12,6,51,6,slate,-.106)
      box(-93,.642,27,35,10,3,slate)
      break
    case 'sling':box(83,.703,2,37,18,11,bark,.572);box(83,.706,9,18,8,4,gold,.572);break
    case 'mask':patch(-69,.664,56,24,milk);break
    case 'paw':patch(79,.545,25,23,bark);for(const x of [67,79,91])patch(x,.585,7,9);break
    case 'wings':for(const s of [-1,1])box(79+s*15,.68,0,29,8,6,gold,.136*s);break
    case 'chevron':box(84,.56,0,43,11,5,milk,.317);break
    case 'tie':box(0,.806,7,31,33,18,trim,.031);box(0,.431,7,39,6,6,silver,.031);break
    case 'wrap':patch(56,.693,44,17);break
    case 'yoke':patch(-83,.695,62,13);break
    case 'cape':box(-74,.798,0,19,17,9,gold);break
    case 'wire':box(-79,.518,0,21,37,11,ink);break
    case 'coil':box(-57,.457,6,42,32,19,ink);box(-57,.457,16,23,15,3,slate);break
    case 'collar':box(0,.592,1,11,12,5,trim);break
    case 'bow':for(const s of [-1,1])box(s*21,.805,8,41,22,19,trim,.118*s);break
    case 'scarf':box(45,.765,7,24,21,13,trim,.174);break
    case 'bib':box(-74,.742,0,18,13,7,bark);box(74,.742,0,18,13,7,bark);break
    case 'calculator':box(81,.585,2,41,57,13,ink);box(81,.641,9,30,12,3,slate);break
    case 'pen':box(67,.665,2,7,59,8,gold,.057);break
    case 'straps':for(const x of [-96,96])box(x,.663,2,33,19,7,bark);break
    case 'gauge':box(86,.497,1,31,42,17,ink);box(86,.51,12,24,21,7,milk);break
    case 'square':box(81,.655,0,38,15,5,milk,.214);break
    case 'towels':patch(-80,.623,67,29,milk);break
    case 'racing':patch(97,.686,67,26,milk);break
    case 'ruler':box(82,.659,1,14,82,5,amber,.119);break
    case 'spatter':patch(78,.55,28,12,milk);break
    case 'clock':box(-61,.586,7,26,24,11,gold);break
    case 'goggles':box(0,.722,13,93,34,38,ink);for(const x of [-24,24])box(x,.722,33,36,21,7,slate);break
    case 'whistle':box(4,.491,3,13,23,10,silver);break
    case 'leaf':box(72,.638,0,11,26,6,gold,-.35);break
    case 'optics':for(const x of [-22,22])box(x,.46,23,39,72,49,ink,.076);break
    case 'camera':box(0,.487,24,109,68,53,ink);box(0,.478,66,49,47,37,slate);box(0,.478,85,39,37,4,ink);break
    case 'medic':patch(76,.579,39,12,milk);box(76,.579,3,13,37,4,milk);break
    case 'pockets':patch(-78,.613,58,21);patch(78,.613,58,21);break
    case 'peak':box(64,.67,0,21,9,5,milk,.541);break
    case 'flower':box(77,.647,5,26,21,17,trim,.41);break
    case 'tape':patch(-81,.445,21,66);break
    case 'keys':pins(56,.526);break
    case 'brushes':pins(63,.644,trim);break
    case 'number':patch(64,.651,41,23,milk);break
    case 'race':patch(0,.479,123,71,milk);for(const x of [-22,-3,20])box(x,.479,5,7,39,5,ink);break
    default:throw Error('Unknown chestwear '+key)
  }
}

function design(line){
  const [id,shirt,legs,detail,head,chest,carry,...flags]=line.split(' ')
  if(!['-','specs','shades','loupe','mask','goggles','muffs','phones','band'].includes(head))flags.push('covered')
  if(carriesOnBack(carry))flags.push('harness')
  const top=paints[shirt],trim=paints[detail]
  const bits=flags.reduce((value,name)=>{
    const bit=patterns.indexOf(name)
    if(bit<0)throw Error('Unknown costume detail '+name)
    return value|(1<<bit)
  },0)
  const motif=[
    ['tie'],['sling','wrap'],['scope','camera','optics','pass','whistle','festival'],['scarf','cape'],
    ['braces','straps','bib','cross'],['yoke','chevron','racing'],['patch','spatter'],['buttons','bow'],
    ['tape','wire','coil'],['towels','pockets'],['number','race'],['knot']
  ].findIndex(group=>group.includes(chest))+1
  const hat=head==='knit'?1:['shield','comms','hard','brimhard','fireman','rescue'].includes(head)?2:0
  return {id,head,chest,carry,motif,hat,palette:[top,paints[legs],trim,bits],draw(crown,brim,hat,upper){
    headwear(head,top,trim,crown,brim,hat)
    chestwear(chest,top,trim,upper)
  }}
}

export const designs=styles.map(design)
export {patterns as uniformPatterns}
// Restricted to the distant representation of a military outfit selected
// by the encounter system. These are visual rows and have no loot IDs.
export const fieldKits=[
  'FIELD-1 moss fir moss comms pockets kit gloves boots belt vest',
  'FIELD-2 sand taupe sand comms pockets kit gloves boots belt vest',
  'FIELD-3 snow stone snow comms pockets kit gloves boots belt vest',
  'FIELD-4 slate ink slate comms pockets kit gloves boots belt vest'
].map(design)
// Separate field kits for the three armoured presets. The first chest
// piece and the back case remain visible in the cheapest shared band.
// Front plates use width, sternum depth and the lower/upper torso levels.
export const armouredKits={
  48:{...design('FIELD-48 moss fir ink support plate ammoFrame gloves boots belt vest knees'),plate:[410,184,-.07,.873]},
  49:{...design('FIELD-49 moss moss fir blast plate eodPack gloves boots pads quilt'),plate:[454,205,-.147,.967]},
  60:{...design('FIELD-60 slate ink amber engineer plate powerPack gloves boots pads knees'),plate:[441,199,.06,.91]}
}
export const streetFlags=['short','trainers'].reduce((bits,key)=>bits|1<<patterns.indexOf(key),0)

export const uniformCloth=weave(patterns)
