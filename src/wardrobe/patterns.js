import {tint,limit} from './tailor.js'
import {garments} from './catalogue.js'
import {stageCuts,stageSkirts,stageBottoms,stageTorso,stageSkirt,stageLegTrim,stageWaist,fishnet} from './stagewear.js'

export const sides=[-1,1],bone=s=>s===1?'Left':'Right'
export const onSide=(g,s)=>g.side!==(s===1?'right':'left')
const chest='Spine02',hip='Hips',ink=0x23282c,ivory=0xeee8d6,gold=0xe4b55c,steel=0xb7c2c7
const reflective=0xe3ec98
// Ease at the seam, hem height and details at the neck and placket.
// Flat front panels sit on a rounded rectangular cut.
export const cuts={
  ...stageCuts,
  tank:[-4,941,'round'],thermal:[-3,935,'rib'],
  tee:[0,923,'round'],graphicTee:[2,909,'round','print'],polo:[1,949,'shirt','half'],
  dressShirt:[1,965,'shirt','buttons'],rolledShirt:[4,954,'shirt','pocket'],
  blouse:[3,932,'wing','buttons'],stringer:[-6,902,'scoop'],
  clericalShirt:[0,955,'band','buttons'],flannel:[6,914,'shirt','flap'],
  hawaiian:[8,896,'wing','buttons'],satinShirt:[0,931,'wing','buttons'],
  workShirt:[5,943,'shirt','flap'],uniformShirt:[3,970,'shirt','rank'],
  jersey:[11,938,'rib','number'],refereeShirt:[2,942,'rib','half'],
  scrubTop:[6,881,'v','pocket'],tunic:[7,779,'band','toggle'],
  hoodie:[13,852,'hood','kangaroo'],cardigan:[9,890,'v','buttons'],
  jumper:[11,917,'rib','knit'],poncho:[43,752,'hood','toggle'],
  waistcoat:[8,951,'v','buttons'],fleece:[8,919,'band','zip'],
  highVis:[10,900,'v','hiVis'],blazer:[13,830,'lapel','tailored'],
  dressJacket:[14,874,'band','brass'],bikerJacket:[19,894,'lapel','studs'],
  designerJacket:[13,910,'band','designer'],chefJacket:[14,850,'band','double'],
  gi:[17,805,'wrap','wrap'],fieldJacket:[17,852,'shirt','flap'],
  fireJacket:[22,775,'band','hiVis'],rescueJacket:[15,871,'band','hiVis'],
  ghillieJacket:[21,819,'hood','leaves'],varsityJacket:[16,890,'rib','number'],
  skiJacket:[18,856,'hood','zip'],tuxedo:[12,867,'lapel','tailored'],
  trench:[24,495,'lapel','double'],tailcoat:[21,600,'lapel','tailored'],
  labCoat:[18,615,'lapel','pocket'],raincoat:[24,676,'hood','toggle'],
  parka:[28,713,'hood','flap'],robe:[21,251,'hood','wrap'],greatcoat:[26,515,'band','brass'],
  maidDress:[2,950,'wing','apron'],weddingDress:[-2,950,'scoop','lace'],hospitalGown:[7,948,'v','half'],
  coveralls:[7,954,'shirt','zip'],hazmatSuit:[22,894,'band','zip'],
  flightSuit:[8,955,'shirt','flap'],wetsuit:[-5,940,'band','dive'],
  eodSuit:[44,803,'seal','blast'],spaceSuit:[34,882,'seal','console'],
  powerSuit:[12,904,'seal','dive'],prisonSuit:[6,959,'shirt','serial'],
  raceSuit:[4,953,'band','race'],clownSuit:[23,843,'round','pom']
}
const tattered=g=>Math.max(g.condition.torn||0,g.condition.burned||0,g.condition.deteriorated||0)
const shot=g=>Math.max(g.condition.punctured||0,tattered(g))
function cutaway(b,g,part,s=0){
  const zone=g.zone||'',side=zone.startsWith('left')?1:zone.startsWith('right')?-1:0
  if(side&&s&&s!==side)return false
  if(zone&&!(part==='arm'?/Elbow|Shoulder|Sleeve/.test(zone):part==='leg'?/Knee/.test(zone):zone===part))return false
  return shot(g)>.34
}
export function leaves(b,j,x,y,z,width,height,count){
  const c=b.g.color
  b.flex=.25
  for(let i=0;i<count;i++){
    const u=x+((i*.618)%1-.5)*width,v=y-height*((i*7.33)%count)/count,h=68+Math.cos(i)*42
    b.patch(j,tint(c,.56+((i*1.42)%1)),[[u-22,v,z],[u+22,v,z],[u+17*Math.sin(i),v-h,z+37]])
  }
  b.flex=0
}
function jacketDetails(b,g,z,hem,neck,trim,inner){
  const c=g.color,dark=tint(c,.68),light=tint(c,1.21)
  const tab=(col,x,y,w,h,d=9,rz=0)=>b.box(chest,col,x,y,z+6,w,h,d,0,0,rz)
  const line=(col,r,...p)=>b.tube(chest,col,p,r)
  const bib=neck==='lapel'||neck==='v'||neck==='wrap'||neck==='wing'
  if(bib){
    b.patch(chest,inner,[[0,neck==='lapel'?1114:1331,z+9],[-82,1410,z],[0,1457,79],[82,1410,z]])
  }
  if(['shirt','lapel','wing','wrap'].includes(neck)){
    for(const s of sides){
      const w=neck==='lapel'?128:96
      b.patch(chest,neck==='lapel'?dark:light,[[0,1404,z+11],[s*58,1481,51],[s*w,1408,z-11],
        [s*(w-39),neck==='wing'?1303:1337,z+14]])
      if(neck==='lapel'||neck==='wrap'){
        b.patch(chest,neck==='wrap'?ivory:dark,[[s*80,1388,z+8],[s*136,1342,z-7],
          [-s*(neck==='wrap'?124:9),neck==='wrap'?1024:1115,z+16]])
      }
    }
  }else if(neck==='hood'){
    b.loft(chest,dark,[[1260,104,52,0,-138],[1363,162,86,0,-132],[1472,139,94,0,-83],[1502,95,58,0,-63]])
    if(!b.lod)for(const s of sides)line(ivory,4,[s*45,1444,99],[s*42,1370,z+7],[s*53,1248+s*18,z+12])
  }else{
    const seal=neck==='seal',high=neck==='band'||seal
    b.loft(chest,seal?ink:dark,[[1420,seal?153:103,seal?128:95],[high?1497:1459,seal?154:95,seal?132:85]],16)
  }
  if(!trim||b.far)return
  if(['flap','pocket','rank','hiVis','zip','serial'].includes(trim)){
    for(const s of sides){
      if(trim==='pocket'&&s<0)continue
      tab(dark,90*s,1284,107,89,19);tab(c,90*s,1288,100,83,23)
      if(trim!=='pocket')tab(light,90*s,1320,112,26,27)
      if(trim==='rank'){
        b.box(chest,ink,147*s,1417,45,83,21,80,0,0,-s*.16)
        tab(gold,s*90,1350,56,15,21)
      }
    }
  }
  if(trim==='hiVis'){
    for(const y of [1060,1150])b.loft(chest,reflective,[[y,198,151],[y+46,198,151]],16,.72,0)
    for(const s of sides)line(ivory,19,[s*103,1140,z],[s*118,1331,z],[s*117,1437,55],[s*109,1424,-83],[s*110,1126,-z])
  }
  if(['zip','dive','studs','designer','hiVis'].includes(trim)){
    const x=trim==='studs'?75:0
    line(ink,8,[0,hem+5,z-4],[0,1095,z],[x,1371,z+12],[x,1435,98])
    tab(steel,x,1340,14,42,25)
  }
  if(['buttons','half','rank','tailored','brass','double','toggle','flap','pocket'].includes(trim)){
    const n=trim==='half'?2:trim==='tailored'?3:6
    for(const x of trim==='double'||trim==='brass'?[-68,68]:[0])for(let i=0;i<n;i++){
      const y=(n===3?1145:1353)-i*67
      if(trim==='toggle')tab(0x896042,x,y,68,13)
      else b.ball(chest,trim==='brass'?gold:trim==='double'?ink:ivory,x,y,z+4,9,9,6,6)
    }
  }
  if(trim==='studs')for(const s of sides)for(let i=0;i<6;i++)
    b.ball(chest,steel,s*(103-i*14),1334-i*33,z+20,8,8,9,5)
  if(trim==='kangaroo')b.patch(chest,dark,[[-151,958,z],[151,958,z],[142,1021,z+20],[86,1122,z+12],[-86,1122,z+12],[-142,1021,z+20]])
  if(trim==='print'||trim==='designer'){
    tab(ivory,0,1267,149,149,6,.785)
    b.box(chest,0xc9563f,0,1267,z+13,113,113,6,0,0,.785)
    b.patch(chest,ink,[[-76,1230,z+18],[15,1318,z+20],[77,1230,z+18]])
  }
  if(trim==='number'){
    for(const x of [-42,43]){tab(ivory,x,1277,28,126);tab(ivory,x-11,1339,50,23)}
  }
  if(trim==='pom')for(let i=0;i<3;i++)b.ball(chest,[0xe1263b,gold,0x73bedf][i],0,1330-i*141,z,46,47,44)
  if(trim==='serial'||trim==='race'){
    tab(ink,82,1284,99,57,32)
    for(let i=0;i<6;i++)b.box(chest,ivory,44+i*15,1284,z+24,8,22,6)
    if(trim==='race')for(const x of [-90,93])tab(ivory,x,1163,126,58)
  }
  if(trim==='apron'||trim==='lace'){
    b.patch(chest,ivory,[[-105,986,z+4],[105,986,z+4],[77,1378,z],[0,1354,z+8],[-77,1378,z]])
    if(!b.lod)for(let i=0;i<9;i++)tab(trim==='apron'?ink:gold,0,1324-i*34,30,7,14,(-1)**i*.53)
  }
  if(trim==='blast'||trim==='console'){
    const heavy=trim==='blast'
    tab(heavy?dark:ink,0,heavy?1194:1284,heavy?364:221,heavy?470:157,95)
    if(heavy){
      b.loft(chest,c,[[1320,229,209],[1470,240,212],[1548,206,194]],12,.53)
      b.box(hip,dark,0,861,204,232,290,70,-.12)
    }else{
      b.box(chest,0x426577,0,1306,z+62,182,62,15)
      for(let i=-2;i<=2;i++)b.ball(chest,i===2?0xc9472d:ivory,i*35,1239,z+62,10,11,10)
    }
  }
  if(trim==='leaves')leaves(b,chest,0,1426,z,422,490,b.close?84:23)
  if(trim==='knit'||trim==='tailored'||trim==='dive')for(const s of sides)
    tab(trim==='dive'?0x4993b5:dark,111*s,1050,98,18,11,.16*s)
}
export function torso(b,g,inner,skin=false){
  if(!skin&&stageCuts[g.id])return stageTorso(b,g,inner)
  const c=g.color
  const [allowance,end,neck,trim]=skin?[-14,942]:cuts[g.id]
  const pad=allowance+(skin?0:((g.fit||1)-1)*89)
  const w=165+pad,d=129+pad,z=d+10,hem=Math.min(993,end>=750?end:815)
  const flare=hem<902?38:22
  const hole=!skin&&cutaway(b,g,'torso')
  const rows=[[hem,w+flare,d+11],[hem+16,w+flare+1,d+11],[997,w+7,d+3],[1080,w-7,d-9],
    [1153,w,d-4],[1245,w+16,d+3],[1320,w+27,d+8],[1385,w+29,d-2],[1427,w+7,d-26],[1454,76,70]]
  if(skin||b.far)rows.splice(1,1)
  const skip=hole?(r,k,n)=>r===5&&(k===0||k===n-1&&shot(g)>.69)||r===6&&k===1&&shot(g)>.83:null
  b.loft(chest,c,rows,16,.76,3,skip)
  if(skin)return
  if(hole&&tattered(g)>.58){
    b.flex=.52
    b.patch(chest,tint(c,.78),[[2,1251,z],[65,1249,z],[37,1096,z+34]])
    b.flex=0
  }
  if(g.condition.patched>.15)b.box(chest,0x987561,-91,1171,z,85,103,11,0,0,-.17)
  if(end<750)skirt(b,g,end,true)
  jacketDetails(b,g,z,hem,neck,trim,inner)
  if(!b.far)b.loft(chest,tint(c,.8),[[hem,w+flare+2,d+13],[hem+13,w+flare+3,d+13]],16,.76,0)
}

// A body base is part of the actor, never granted loot. It closes the
// openings when a top is removed or torn, without hiding the shoulders
// and abdomen of open or cropped cuts. Follow the same stations as skin.
export function foundation(b,exposed){
  b.loft(chest,ink,[[1199,164,120],[1245,170,121],[1320,181,129],[1334,182,126]],16,.76,0)
  if(!exposed)return
  b.loft(chest,0x434650,[[1194,166,123],[1212,169,125]],16,.76,0)
  for(const s of sides)b.tube(chest,ink,[[s*112,1313,115],[s*126,1392,101],[s*119,1445,34],
    [s*118,1434,-69],[s*109,1315,-113]],15)
}
export function skirt(b,g,end,open=false){
  if(stageSkirts[g.id])return stageSkirt(b,g)
  const c=g.color,id=g.id
  const bottom=end??({kilt:507,skirt:569,tutu:691,weddingDress:73,maidDress:591,hospitalGown:476}[id])
  const w=({kilt:267,tutu:395,weddingDress:455,maidDress:321}[id]||286)
  const d=w*.83
  b.flex=.68
  const bands=b.loft(hip,c,[[bottom,w,d],[bottom+36,w-4,d-6],[Math.max(810,bottom+46),237,192],[940,201,153],[998,191,147]],24,.92,0,
    open?(r,k,n)=>k===0||k===n-1||id==='tailcoat'&&(k<n/4||k>=3*n/4):null)
  // Pleats, binding and hem must follow the very same leg weights.
  const pleat=(row,f)=>row.forEach((i,k)=>{
    const p=b.points[i]
    b.uv[i*2]=f
    if(k%2===1&&!b.far){p.x*=1-.052*f;p.z*=1-.06*f}
    const side=p.x>0?'Left':'Right'
    b.rig.splice(i*4,4,...b.bone(hip,side+'UpLeg',f*.49))
  })
  bands.forEach((row,r)=>pleat(row,1-r/4))
  if(!open&&!b.far){
    const trim=b.loft(hip,id==='maidDress'?ivory:tint(c,.74),[[bottom,w+3,d+3],[bottom+29,w,d-1]],24,.92,0)
    trim.forEach((row,r)=>pleat(row,1-r*.2))
    if(id==='maidDress')b.patch(hip,ivory,[[-130,936,146],[130,936,146],[173,662,248],[0,623,268],[-173,662,248]])
  }
  b.flex=0
}

export const bottoms={
  ...stageBottoms,
  // hem, seat ease, cuff width, construction
  briefs:[825,-5,71],boxers:[723,1,82],jeans:[149,0,62,'rivets'],skinnyJeans:[139,-5,49,'seam'],
  rippedJeans:[172,0,60,'rivets'],dungarees:[185,4,77,'bib'],cargos:[146,7,78,'cargo'],
  combatPants:[178,6,69,'cargo'],chinos:[157,1,63,'welt'],cords:[145,3,68,'rib'],
  slacks:[114,3,64,'crease'],leggings:[102,-8,42],tightPants:[144,-6,48,'crease'],
  paddedPants:[386,14,84,'pad'],workPants:[152,6,71,'tool'],scrubPants:[134,4,68,'draw'],
  firePants:[130,10,84,'hiVis'],ghilliePants:[128,13,83,'leaves'],skiPants:[108,12,78,'zip'],
  giPants:[208,9,76,'draw'],hakama:[101,14,114,'pleats'],cargoShorts:[557,7,96,'cargo'],
  gymShorts:[632,1,91,'stripe'],swimShorts:[673,5,88,'draw'],trunks:[638,6,85,'piping'],
  socks:[308,-7,42],sportsSocks:[456,-4,47],stockings:[848,-7,45]
}
const bulky={eodSuit:33,spaceSuit:24,hazmatSuit:17,powerSuit:16,clownSuit:20}
const limbAt=(y,s,arm)=>arm?
  y>=1110?[s*(195+93*limit((1405-y)/295)),-30*limit((1405-y)/295)]:
    [s*(288+74*limit((1110-y)/250)),-30+50*limit((1110-y)/250)]:
  [s*(y>=517?98-4*limit((y-517)/421):98+limit((517-y)/423)),16*limit(1-Math.abs(y-517)/421)]
function course(s,y,r,arm,color){
  const [x,z]=limbAt(y,s,arm)
  return [y,r,r*(arm?1.05:1.21),x,z,color]
}
function trimBand(b,j,c,s,y,r,arm,h){
  b.loft(j,c,[course(s,y,r,arm),course(s,y+h,r+2,arm)],12,.82,0)
}
// Pull exposed tissue towards the limb centre along an irregular seam.
// Reuse the original skin rings and joint weights underneath torn clothing.
function waste(b,rings,s,arm){
  const {loss,part,broken}=b.person
  const woundSide=s===part
  for(let i=1;i<rings.length-1;i++){
    const row=rings[i],n=row.length
    const k=(n+(woundSide?broken:1)-1+(i%3===1?1:0))%n
    const center=arm?4:5
    const depth=Math.max(0,1-Math.abs(i-center+broken*.5)*.31)*loss
    const index=row[k],opposite=row[(k+n/2)%n]
    b.points[index].lerp(b.points[opposite],depth*(woundSide?.16:.07))
    const c=index*3
    const bruised=b.blood&&woundSide
    b.color[c]*=1-depth*(bruised?.32:.65)
    b.color[c+1]*=1-depth*(bruised?.92:.68)
    b.color[c+2]*=1-depth*(bruised?.84:.55)
  }
}

export function sleeveLength(g,s){
  if(/Sleeve/.test(g.zone)&&g.zone.startsWith(s===1?'left':'right')&&tattered(g)>.56)return 0
  return g.sleeve??garments[g.id]?.sleeve??1
}
export function sleeve(b,g,s,skin=false,covered=0){
  const id=g.id,c=id==='varsityJacket'?ivory:g.color,j=bone(s)+'Arm',len=skin?1:sleeveLength(g,s)
  if(len<=0)return
  const hem=1405-546*len,fluff=bulky[id]??(skin?-9:Math.max(-4,(cuts[id]?.[0]||0)*.59)+(g.fit-1||0)*60)
  const width=y=>fluff+(y>1110?55+28*(y-1110)/295:34+21*(y-860)/250)
  const rows=[hem,hem+22,956,1044,1087,1134,1184,1282,1360,1405,1440,1462]
    .filter((y,i)=>i<2||y>hem+29).filter((y,i)=>b.close||i!==1&&![1044,1184,1440].includes(y))
  if(covered){
    const cap=1460-546*covered
    while(rows.at(-1)>cap)rows.pop()
    rows.push(cap)
  }
  const hole=!skin&&cutaway(b,g,'arm',s)
  const target=/Shoulder/.test(g.zone)?1390:1123
  const rings=b.loft(j,c,rows.map((y,i)=>course(s,y,(width(y)+(i%2?2:-1))*(y>1440?.48:y>1410?.82:1),true)),
    12,.94,3,hole?(r,k,n)=>Math.abs(rows[r]-target)<65&&(k===0||k===n-1&&shot(g)>.58):null)
  if(skin&&b.person?.loss)waste(b,rings,s,true)
  if(skin||b.far)return
  trimBand(b,j,tint(c,.77),s,hem,width(hem)+5,true,id==='rolledShirt'?54:23)
  if(g.pattern==='reflective'||id==='spaceSuit'||id==='jersey'){
    const y=Math.max(hem+51,978)
    trimBand(b,j,id==='spaceSuit'?0xb63429:id==='jersey'?ivory:reflective,s,y,width(y)+10,true,39)
  }
  if(id==='eodSuit'||id==='powerSuit'||id==='spaceSuit'){
    for(let i=0;i<4;i++)trimBand(b,j,tint(c,.7),s,1050+29*i,width(1110)+9,true,16)
    b.ball(j,tint(c,.82),s*213,1380,0,105,99,109)
  }
  if(id==='ghillieJacket')leaves(b,j,s*273,1401,57,135,429,25)
}
export function lower(b,g,isSkin=false){
  const c=g.color,id=g.id
  const [hem,extra,cuff,trim]=isSkin?[87,-12,36]:bottoms[id]||[138,bulky[id]||4,66+(bulky[id]||0),id==='flightSuit'?'cargo':'']
  const rise=isSkin?994:1017
  const stage=!!stageBottoms[id],w=stage?179+Math.max(0,extra):174+extra
  b.loft(hip,c,[[829,w-27,87],[872,w,119],[951,w+3,stage?134:126],[rise,w-10,stage?123:117]],16,.8)
  if(isSkin)return
  if(!b.far)b.loft(hip,tint(c,.76),[[969,w+3,stage?137:130],[rise,w,stage?128:121]],16,.8,0)
  if(stage)stageWaist(b,g)
  if(trim==='bib'){
    b.box(chest,c,0,1147,150,239,344,19)
    for(const s of sides){
      b.tube(chest,c,[[s*87,1245,155],[s*124,1418,81],[s*90,1440,-61],[s*58,963,-130]],23)
      b.ball(chest,gold,s*97,1280,166,11,11,6)
    }
  }
  if(trim==='draw'||trim==='piping')for(const s of sides)b.tube(hip,ivory,[[0,975,130],[s*27,887,148]],5)
}
// Keep fabric outside the same anatomical profile even at the tightest
// fit. A knee tear reveals the underlying leg mesh between the cut edges.
function legRadius(y,hem,cuff,ease){
  if(y>=500)return 70+ease+(21+(ease>8?4:0))*limit((y-500)/286)
  const t=limit((y-hem)/(501-hem))
  return cuff+(70+ease-cuff)*t+10*Math.sin(t*Math.PI)
}
export function leg(b,g,s,skin=false,underHem=0){
  if(!skin&&g.id==='fishnets')return fishnet(b,g,s)
  const c=g.color,id=g.id,j=bone(s)+'UpLeg'
  const [end,ease,cuff,trim]=skin?[67,-10,39]:bottoms[id]||[132,bulky[id]||4,64+(bulky[id]||0),id==='flightSuit'?'cargo':'']
  const sock=garments[id]?.slot==='socks'
  const hem=sock?64:Math.min(845,end+(1-(g.length||1))*(913-end))
  const top=underHem|| (sock?end:949)
  if(hem>=top)return
  const fit=(g.fit||1)-1
  const easeAt=y=>{
    const bare=legRadius(y,67,39,-10)
    if(skin)return bare
    const outer=legRadius(y,hem,cuff,ease)+fit*47
    // Leave space for the 1.8 mm folds on alternate courses. Below the
    // minimum ease, compress the fabric instead of shrinking the body.
    return Math.max(outer,bare+(sock?2.5:4.3)+fit*3)
  }
  const rows=[hem,...[hem+22,226,341,424,474,526,581,675,779,847,902].filter((y,i)=>
    y>hem+1&&y<top-12&&(i<1||y>hem+35)&&(b.close||![0,2,4,6,8,10].includes(i))),top]
  const hole=!skin&&cutaway(b,g,'leg',s)
  const rings=b.loft(j,c,rows.map((y,i)=>course(s,y,easeAt(y)+(i%2?1.8:0),false)),12,trim==='pleats'?.64:.87,3,
    hole?(r,k,n)=>Math.abs(rows[r]-529)<55&&(k===0||k===n-1||k===1&&shot(g)>.84):null)
  if(skin&&b.person?.loss)waste(b,rings,s,false)
  if(skin||b.far)return
  trimBand(b,j,tint(c,.78),s,sock?end-21:hem,easeAt(sock?end:hem)+4,false,21)
  if(stageBottoms[id])stageLegTrim(b,g,s,sock?end:hem,easeAt)
  if(hole&&tattered(g)>.68&&hem<480){
    b.flex=.78
    const x=s*98
    b.patch(j,tint(c,.83),[[x-21,531,111],[x+34,533,108],[x+19,417,120]])
    b.flex=0
  }
  if(trim==='cargo'||trim==='tool'){
    b.box(j,tint(c,.86),s*184,737,10,43,148,157)
    b.box(j,tint(c,1.1),s*188,796,8,48,46,163)
    b.box(j,ink,s*211,791,24,6,15,19)
  }
  if(trim==='pad')b.ball(j,tint(c,.8),s*130,697,65,74,166,73)
  if(trim==='hiVis')for(const y of [260,336])trimBand(b,j,reflective,s,y,99,false,37)
  if(trim==='leaves')leaves(b,j,s*100,852,116,171,612,b.close?61:14)
  if(trim==='welt'||trim==='rivets')b.tube(j,trim==='rivets'?gold:tint(c,.6),[[s*47,915,111],[s*104,863,124],[s*166,891,99]],4)
  if(trim==='crease'||trim==='pleats'||trim==='rib'||trim==='seam'||trim==='zip'||trim==='stripe'){
    const n=trim==='rib'||trim==='pleats'?5:1
    for(let i=0;i<n;i++)b.tube(j,trim==='stripe'?ivory:tint(c,.73),rows.map(y=>{
      const [x,z]=limbAt(y,s,false),a=n>1?(i-2)*.33:trim==='crease'?0:s*1.31
      return [x+Math.sin(a)*(easeAt(y)+2),y,z+Math.cos(a)*(easeAt(y)*1.21+3)]
    }),trim==='stripe'?10:3.5)
  }
  if(bulky[id])for(const y of [457,497,537])trimBand(b,j,tint(c,.7),s,y,easeAt(y)+9,false,24)
  if(g.condition.patched>.31)b.box(j,tint(c,.75),s*102,528,109,91,87,14,0,0,s*.1)
}
