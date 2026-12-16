// Each costume is keyed to its permanent outfit ID. Colours are in display
// space, like the rest of the world materials. Coverage and patterns are
// evaluated in bind space so they stay put during a cross-fade or fall.
const paints={
  milk:0xb6ab94,snow:0xb8beb7,sand:0xae9871,ink:0x262931,navy:0x2c3c4d,slate:0x52626a,
  teal:0x456e70,mint:0x85ab9e,sky:0x7391a0,blue:0x3c5770,jade:0x49695c,fir:0x2f4942,
  moss:0x6d714e,lime:0x9d9e63,lemon:0xc5953f,amber:0xb58144,rust:0x954c38,fire:0xd77336,
  ruby:0xa3433b,wine:0x633844,rose:0xb37e80,plum:0x614960,bark:0x564035,clay:0x906b52,
  stone:0x8a8880,silver:0xafbab8,gold:0xe1b36d
}
const patterns=['coat','bib','braces','reflect','stripe','check','vest','quilt','short','gloves',
  'boots','trainers','shorts','knees','cuffs','belt','tunic','piping','tails','sash','buttons','pads']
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
KIT-07 bark slate sand knit cross mug bib cuffs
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
GAR-01 slate navy clay - knot tools short boots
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
BLD-04 rust slate sand - ruler tools check bib short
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

// One octagonal crown and brim and a few short prisms per body region.
// Numbers here are millimetres in the neutral pose. Broad shapes come first
// so the same design can shed its finer details in the two distance bands.
const {milk,snow,navy,ink,slate,sky,ruby,lemon,amber,fire,teal,silver,bark,clay,sand,gold}=paints
function headwear(key,top,trim,crown,brim,box){
  const cap=(color=top,band=ink)=>{
    crown(0,105,0,245,116,274,color,.76)
    brim(0,53,85,210,14,232,band,.95)
  }
  const hat=(color,width=342,height=116)=>{
    crown(0,57+height/2,-6,253,height,266,color,.81)
    brim(0,52,0,width,17,width+12,color,.97)
    box(-61,77,121,57,24,15,trim)
  }
  const hood=()=>{
    crown(0,75,-25,309,214,300,top,.55)
    brim(0,-28,-83,274,208,204,top,1.15)
  }
  const ears=()=>{
    for(const s of [-1,1])box(s*121,-11,-8,56,141,111,trim)
    box(0,148,-20,230,39,51,ink)
  }
  const glasses=(color=ink)=>{
    for(const s of [-1,1])box(s*48,0,125,79,51,17,color)
    box(0,8,128,31,13,18,gold)
  }
  const visor=()=>box(0,43,154,228,99,24,slate)
  switch(key){
    case '-':break
    case 'toque':
      crown(0,106,-6,243,113,268,snow,.97)
      brim(0,176,-19,262,65,278,milk,.85)
      for(const s of [-1,1])box(s*47,125,116,10,99,14,silver)
      break
    case 'puff':crown(0,96,0,251,98,276,trim,.87);brim(0,163,-12,288,88,295,top,.73);break
    case 'scrub':case 'net':case 'wrap':
      crown(0,102,-6,251,128,269,key==='net'?milk:top,.76)
      brim(0,49,-5,251,23,276,key==='wrap'?trim:top)
      if(key!=='net')box(-45,3,-137,95,123,55,top,.38)
      break
    case 'police':case 'peaked':case 'master':case 'captain':
      brim(0,53,81,212,14,231,ink,.94)
      crown(0,104,0,245,107,271,key==='captain'?snow:top,1.12)
      box(0,88,140,201,30,32,key==='police'?milk:trim)
      box(0,123,159,45,55,14,gold)
      if(key==='police')for(const s of [-1,1])box(51*s,88,159,30,31,8,ink)
      if(key==='master')for(const s of [-1,1])box(54*s,117,159,73,18,8,gold,.33*s)
      break
    case 'flat':case 'cap':cap(key==='flat'?trim:top);break
    case 'pill':crown(0,126,-8,258,116,282,top,.94);brim(0,77,-8,264,25,287,trim);break
    case 'knit':crown(0,152,0,268,174,283,top,.46);brim(0,72,0,276,71,296,top);break
    case 'hood':case 'hoodmask':case 'lamp':
      hood()
      if(key==='hoodmask')glasses(sky)
      if(key==='lamp')box(0,75,139,86,74,59,lemon)
      break
    case 'veil':hat(milk,373);box(0,-53,0,325,29,338,milk)
      for(const s of [-1,1])box(162*s,24,67,13,159,15,ink)
      break
    case 'straw':hat(sand,349,107);break
    case 'ranger':hat(bark,337,124);break
    case 'top':hat(ink,319,212);break
    case 'rain':hat(amber,321);box(0,-54,-124,286,233,89,amber);break
    case 'beret':crown(-35,112,-12,283,129,298,trim,1.12);break
    case 'mortar':crown(0,103,0,265,111,264,ink);box(0,171,0,355,29,355,ink);box(166,89,145,17,177,24,gold);break
    case 'shade':case 'visor':
      brim(0,70,54,285,28,313,trim)
      if(key==='visor'){crown(0,106,0,268,129,285,top,.91);visor()}
      break
    case 'shield':case 'comms':case 'hard':case 'brimhard':case 'fireman':case 'rescue':
      {
        const color=key==='fireman'?ruby:key==='rescue'?snow:key==='brimhard'?lemon:trim
        crown(0,103,-6,263,126,281,color,.76)
        brim(0,54,12,key==='brimhard'?309:282,20,key==='fireman'?351:314,color,.97)
        if(key==='shield'||key==='fireman')visor()
        if(key==='comms'||key==='rescue')ears()
        box(0,163,-11,36,19,142,color)
      }
      break
    case 'cycle':cap(trim,top);glasses();break
    case 'goggles':brim(0,6,0,236,38,252,ink);glasses(sky);break
    case 'specs':case 'shades':glasses(key==='specs'?slate:ink);break
    case 'loupe':box(41,-3,138,62,61,56,ink);box(41,-3,167,44,44,8,sky);break
    case 'mask':box(0,-51,96,153,81,68,milk);break
    case 'band':brim(0,47,0,256,44,272,trim);break
    case 'phones':case 'muffs':ears();if(key==='phones')box(92,-51,65,27,22,156,ink);break
    case 'weld':cap(slate);box(0,141,135,231,224,72,ink);box(0,115,173,173,66,11,teal);break
    default:throw Error('Unknown headwear '+key)
  }
}

function chestwear(key,top,trim,box){
  const patch=(color=trim)=>box(96,1314,106,88,87,42,color)
  const collar=(color=trim)=>box(0,1428,4,277,87,264,color)
  const sling=(color=trim)=>box(0,1237,127,55,506,46,color,.58)
  const strap=(color=trim)=>{for(const s of [-1,1])box(s*97,1247,113,46,398,64,color,.089*s)}
  const tag=(color=trim)=>{
    for(const s of [-1,1])box(s*35,1349,111,18,191,28,color,-s*.35)
    box(0,1231,151,81,99,19,milk)
    box(0,1255,163,66,24,8,color)
  }
  const cord=(color=trim,width=75)=>{
    for(const s of [-1,1])box(s*width,1330,109,21,247,47,color,s*.114)
    box(0,1215,145,2*width-15,22,26,color)
  }
  switch(key){
    case 'scope':cord(ink);box(68,1221,157,48,49,21,silver);patch(sky);break
    case 'watch':box(96,1314,109,23,119,47,milk);box(96,1244,138,43,49,22,silver);break
    case 'sling':sling();break
    case 'mask':box(0,1399,93,188,105,81,milk);break
    case 'buttons':for(const x of [-54,54])for(const y of [1326,1237,1148])box(x,y,144,23,24,30,trim);break
    case 'radio':box(-148,1374,76,99,143,92,ink);box(-175,1485,68,19,134,28,ink);patch();break
    case 'badge':box(88,1325,113,64,97,41,trim);break
    case 'wrap':sling();box(42,1395,93,154,45,71,trim,.54);break
    case 'paw':patch();box(92,1300,132,41,34,16,bark);for(const x of [69,96,123])box(x,1336,132,18,22,16,bark);break
    case 'wings':
      for(const s of [-1,1]){
        box(s*171,1428,-12,121,31,124,trim)
        box(92+s*35,1333,123,77,27,22,gold,s*.22)
      }
      box(92,1320,135,38,46,17,gold)
      break
    case 'tie':box(0,1262,146,49,309,34,trim,.088);box(-12,1405,128,69,65,71,trim);break
    case 'yoke':box(0,1393,-7,493,91,211,trim);break
    case 'patch':patch();box(97,1325,131,63,23,8,milk);break
    case 'cape':box(0,1291,-132,479,321,142,top);box(0,1404,6,533,87,257,trim);break
    case 'pass':tag();break
    case 'chevron':for(const s of [-1,1])box(93*s,1292,128,295,72,68,trim,s*.67);break
    case 'wire':case 'coil':cord(trim,117);cordBack();break
    case 'collar':collar();break
    case 'bow':for(const s of [-1,1])box(37*s,1395,105,84,58,54,trim,s*.18);break
    case 'scarf':box(0,1421,16,231,72,221,trim);box(95,1327,132,81,226,57,trim,.35);break
    case 'bib':box(0,1184,129,251,260,43,trim);strap();break
    case 'cross':sling(bark);box(0,1237,135,55,506,45,trim,-.58);break
    case 'calculator':box(96,1303,119,87,126,43,ink);box(96,1333,144,66,28,19,sky);break
    case 'pen':box(109,1312,118,24,144,48,gold);break
    case 'straps':strap();break
    case 'knot':box(0,1051,0,409,117,348,trim);box(19,1039,190,105,204,69,trim,.3);break
    case 'gauge':box(105,1311,110,99,99,55,ink);box(105,1311,137,71,63,29,milk);cord();break
    case 'square':box(114,1352,107,78,62,37,milk,.31);break
    case 'towels':for(const s of [-1,1])box(139*s,1347,91,109,265,108,milk);break
    case 'racing':
      for(const s of [-1,1])for(let i=0;i<3;i++)box(s*(99+i*54),1410,9,55,81,207,i===1?ink:milk)
      break
    case 'ruler':box(133,1187,113,68,284,53,amber,.22);break
    case 'spatter':for(let i=0;i<6;i++)box((i%3-1)*107,1331-i*37,137,44,72,26,i%2?trim:milk,.58*i);break
    case 'clock':patch(gold);box(96,1314,132,67,67,13,milk);box(96,1331,142,9,39,8,ink);box(112,1309,142,35,9,8,ink);break
    case 'goggles':box(0,1399,97,218,103,88,ink);for(const x of [-46,46])box(x,1399,143,74,71,26,sky);break
    case 'whistle':cord();box(0,1189,148,36,63,27,silver);break
    case 'leaf':for(const s of [-1,1])box(87+19*s,1333+18*s,109,37,92,46,gold,s*-.61);break
    case 'optics':strap();for(const x of [-52,52])box(x,1201,179,91,176,111,ink);break
    case 'camera':strap();box(0,1220,171,206,119,123,ink);box(0,1220,265,104,104,167,slate);break
    case 'medic':box(0,1297,136,231,72,64,milk);box(0,1297,141,72,232,61,milk);break
    case 'pockets':for(const y of [1302,1144])for(const x of [-97,97])box(x,y,126,143,138,95,trim);break
    case 'peak':for(const s of [-1,1])box(89+s*31,1336,123,25,108,49,milk,s*.61);break
    case 'flower':for(const s of [-1,1])box(99,1349,113,42,113,55,trim,s*.75);box(99,1349,151,36,37,36,lemon);break
    case 'tape':for(const s of [-1,1])box(s*84,1253,124,39,347+s*76,46,trim,.16*s);break
    case 'keys':for(const s of [-1,1])box(101,1328,113,24,108,55,gold,s*.78);break
    case 'brushes':for(let i=0;i<4;i++)box(53+23*i,1299+i*8,134,19,159,42,[ruby,ink,trim,lemon][i],-.3+.17*i);break
    case 'festival':tag(gold);box(-75,1250,165,82,119,23,ruby,-.31);break
    case 'number':box(0,1269,136,54,191,73,trim);box(0,1224,-174,55,218,57,trim);break
    case 'race':box(0,1227,142,267,172,55,milk);for(const x of [-51,0,51])box(x,1227,176,29,131,14,ink);break
    default:throw Error('Unknown chestwear '+key)
  }
  function cordBack(){
    box(-146,1348,-123,143,169,149,trim)
    box(-136,1273,-204,112,184,41,bark)
  }
}

function carrier(key,top,trim,box){
  const bag=(color=bark,w=167,h=182,z=0)=>{
    box(218,894,z,w,h,186,color)
    box(213,938,z+97,w+11,h*.43,37,trim)
    box(211,938,z+125,36,47,21,gold)
  }
  const tube=(x=152,y=1145,w=101,h=679,color=sand,tilt=.31)=>{
    box(x,y,-221,w,h,w,color,tilt)
    box(x-Math.sin(tilt)*h*.43,y+Math.cos(tilt)*h*.43,-221,w+15,39,w+16,bark,tilt)
  }
  const bundle=(color,w,h)=>{
    box(-234,927,0,w,h,192,color)
    for(const x of [-264,-193])box(x,929,103,28,h+13,22,trim)
  }
  switch(key){
    case '-':break
    case 'pass':box(-109,957,148,94,133,44,milk,.18);box(-109,975,174,77,41,16,sky);break
    case 'pocket':bag(trim,134,184,35);break
    case 'kit':bag(ink,179,214,79);for(const s of [0,1])box(209,864,183,s?33:92,s?94:31,32,milk);break
    case 'keys':for(let i=0;i<3;i++)box(201+32*i,926-i*27,66,33,107,55,i===1?gold:silver,i*.28);break
    case 'towel':box(-191,853,117,154,331,87,milk,.17);box(-211,727,166,156,39,21,trim,.17);break
    case 'roll':box(0,986,-216,482,168,133,sand);for(const x of [-147,147])box(x,986,-216,56,176,151,bark);break
    case 'badge':box(102,999,146,92,106,52,gold);break
    case 'till':bag(ink,156,147,85);break
    case 'torch':box(211,909,80,68,196,58,ink);box(211,812,80,87,51,83,silver);break
    case 'tube':tube(86,1165,97,869,trim);break
    case 'mug':box(205,917,78,129,133,113,milk);box(291,918,75,63,83,43,trim);break
    case 'bottles':for(const s of [-1,1]){box(s*196,895,88,97,223,112,trim);box(s*196,1013,88,47,39,46,sky)}break
    case 'folio':bag(bark,111,301);break
    case 'square':box(147,948,147,91,113,57,milk,.31);break
    case 'tools':
      box(-202,892,97,196,197,139,bark)
      for(let i=0;i<4;i++)box(-261+i*44,950-i*17,143,25,249,36,i===1?trim:silver,.06*i)
      break
    case 'tray':box(0,976,225,466,83,211,clay);box(0,1042,225,351,57,155,milk);break
    case 'chain':for(let i=0;i<5;i++)box(98+39*i,987-71*Math.sin(i*.8),119,42,43,44,gold);break
    case 'meter':bag(ink,122,211,88);box(215,883,197,75,56,42,sky);break
    case 'board':box(230,879,0,97,411,303,ink,.11);box(278,884,0,18,337,261,silver,.11);break
    case 'brush':box(-196,906,77,32,232,38,clay);box(-198,801,77,117,84,61,milk);break
    case 'tripod':for(const s of [-1,1])tube(-87+71*s,1177,53,977,ink,-.17);break
    case 'sponge':box(-176,901,104,116,121,159,lemon);break
    case 'wrench':box(-216,872,64,58,272,39,silver,.18);box(-194,991,64,111,74,49,ink);break
    case 'sack':bundle(top,226,353);break
    case 'reel':bundle(silver,178,205);break
    case 'bag':bag(bark,179,279);break
    case 'lantern':
      box(-234,854,53,149,234,145,gold)
      box(-234,854,53,162,158,156,amber)
      for(const x of [-291,-179])box(x,854,134,16,182,19,ink)
      box(-234,989,53,67,54,79,bark)
      break
    case 'case':bag(ink,121,334,-37);break
    case 'batons':for(const s of [-1,1])box(226*s,831,81,51,363,59,fire,s*.27);break
    case 'coil':bundle(trim,146,151);break
    case 'basket':box(-227,905,-28,204,246,303,clay);box(-227,1026,-28,232,39,328,sand);break
    case 'seeds':for(let i=0;i<5;i++)box(180+i*29,928-i*17,22,34,235,244,i%2?gold:bark,.11);break
    case 'pack':box(0,1196,-257,382,564,226,trim);box(0,1498,-243,456,141,156,sand);break
    case 'chalk':bag(milk,124,127);break
    case 'survey':tube(104,1194,125,972,sand,.19);tube(-113,1114,77,922,ink,-.27);break
    case 'tote':bundle(sand,160,315);break
    case 'record':box(-246,879,0,98,346,346,trim);box(-299,889,0,24,243,257,ink);break
    case 'flag':tube(133,1183,71,941,trim,-.31);box(309,1538,-198,157,225,56,trim);break
    case 'violin':tube(-35,1165,141,911,bark,-.27);box(-101,898,-254,277,338,161,bark,-.27);break
    case 'float':box(-221,975,-39,171,571,223,fire,.33);break
    case 'pads':for(const s of [-1,1])box(205*s,888,103,157,226,147,ink,s*.22);break
    case 'racket':tube(81,1099,46,882,bark,-.31);box(176,1384,-205,265,323,85,trim,-.33);break
    case 'pad':box(0,989,-166,389,224,112,ink);break
    case 'mail':bag(paints.blue,229,326);box(214,887,139,51,53,31,ruby);break
    default:throw Error('Unknown carry '+key)
  }
}

export const designs=styles.map(line=>{
  const [id,shirt,legs,detail,head,chest,carry,...flags]=line.split(' ')
  const top=paints[shirt],trim=paints[detail]
  const bits=flags.reduce((value,name)=>{
    const bit=patterns.indexOf(name)
    if(bit<0)throw Error('Unknown costume detail '+name)
    return value|(1<<bit)
  },0)
  const onBack=['tube','tripod','pack','survey','flag','violin','racket'].includes(carry)
  return {id,head,chest,carry,onBack,palette:[top,paints[legs],trim,bits],draw(crown,brim,hat,upper,hip){
    headwear(head,top,trim,crown,brim,hat)
    chestwear(chest,top,trim,upper)
    carrier(carry,top,trim,hip)
  }}
})

// Generate the bit tests alongside the authoring vocabulary.
// Every panel uses opaque, lit cloth.
export const uniformCloth=`
vec3 fabricColor(float value){
  uint rgb=uint(value);
  return vec3(float(rgb>>16u),float((rgb>>8u)&255u),float(rgb&255u))*(1./255.);
}
vec3 uniformDye(vec3 original,float lightness){
  vec4 dye=texelFetch(wardrobe,ivec2(0,uniformRow),0);
  int flags=int(dye.w);
  ${patterns.map((name,i)=>'bool wear_'+name+'=(flags&'+(1<<i)+')!=0;').join('\n  ')}
  float h=rest.y/headBase.y;
  bool arm=limbMask.x>.48,leg=limbMask.y>.48;
  if(!arm&&h>.947){
    // Suppress the original construction helmet finish on a dressed rig.
    if(((uniformRow-1)&3)==2&&rest.y>1.662)return vec3(.22,.16,.124)*(.69+lightness);
    return original;
  }
  vec3 top=fabricColor(dye.x),pants=fabricColor(dye.y),trim=fabricColor(dye.z);
  vec3 ink=vec3(.139,.124,.12),milk=vec3(.92,.89,.81);
  float x=abs(rest.x);
  bool front=rest.z>.038;
  bool longCoat=wear_coat||(wear_tails&&!front);
  float hem=longCoat?.433:wear_tunic?.552:.671;
  bool jacket=h>hem||arm;
  vec3 fabric=jacket?top:pants;
  if(arm){
    float cuff=wear_short?.785:.633;
    if(h<cuff){
      if(wear_gloves&&h<.715)fabric=trim;
      else return mix(original,vec3(.46,.49,.39)*(.69+lightness),.72);
    }
    if(wear_cuffs&&h<cuff+.047)fabric=trim;
  }else if(leg&&h<.59){
    float shoe=wear_boots?.251:.117;
    if(h<shoe)fabric=wear_trainers?milk:ink;
    else if(wear_pads&&h<.328)fabric=milk;
    else if(wear_shorts&&h<.417)fabric=vec3(.511,.528,.419);
    if(wear_knees&&front&&abs(h-.333)<.068)fabric=trim;
    if(wear_reflect&&abs(h-.218)<.023)fabric=milk;
  }
  if(!arm){
    if(wear_vest&&h>.636&&h<.938&&(!front||x>(h-.763)*.63))fabric=trim;
    if(wear_bib&&front&&h>.476&&h<.849&&x<(h>.656?.145:.207))fabric=trim;
    if(wear_braces&&abs(x-.109)<.031&&h>.576&&h<.943)fabric=trim;
    if(wear_belt&&abs(h-.648)<.029)fabric=ink;
    if(wear_buttons&&front&&h>.581&&h<.91&&abs(x-.058)<.011&&fract(h*11.)<.18)fabric=trim;
    if(wear_piping&&front&&x<.015&&jacket)fabric=trim;
  }
  if(wear_reflect&&(abs(h-.756)<.025||abs(h-.843)<.019))fabric=trim;
  #ifndef DISTANT
    if(wear_check&&jacket){
      float check=mod(floor(rest.x*17.)+floor(rest.y*17.),2.);
      fabric=mix(fabric,trim,.45*check);
    }
    if(wear_quilt&&jacket&&abs(fract(h*16.)-.5)>.427)fabric*=.7;
    if(wear_stripe&&fract(rest.x*24.)<.21)fabric=mix(fabric,milk,.55);
    if(longCoat&&front&&jacket&&x<.009)fabric*=.58;
    // Anchor the durable details to the body under the clothing. Shoulder
    // reinforcement, worn cuff edges and a folded collar still read when
    // the hat is out of view. Keep the signs of the job on the chest clear.
    if(!arm&&!leg&&h>.575){
      float collar=abs(h-.916+.44*x);
      float fold=1.-smoothstep(.009,.015,collar);
      float neck=1.-smoothstep(.119,.143,x);
      fabric*=1.-.37*fold*neck;
      if(front&&jacket&&x<.006)fabric*=.77;
      if(!front&&jacket){
        float yoke=h+.031*smoothstep(.02,.145,x);
        fabric*=1.-.18*smoothstep(.816,.842,yoke);
        if(abs(yoke-.823)<.004)fabric=mix(fabric,trim,.38);
      }
    }
    if(arm&&abs(h-(wear_short?.802:.647))<.009)fabric*=.63;
    if(leg&&!wear_shorts){
      float crease=abs(h-.347+.09*rest.x);
      fabric*=1.-.161*(1.-smoothstep(.002,.019,crease));
    }
  #endif
  float age=fract(identity*51.71);
  vec3 weathered=mix(fabric,vec3(.38,.347,.297),.049+.11*age);
  return weathered*(.71+.395*lightness+.08*fract(identity*19.));
}
`
