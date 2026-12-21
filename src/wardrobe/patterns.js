import {armPanels,legPanels,bareWidth} from './limbs.js'
import {fitUnderwear} from './underwear.js'
import {binding,cargo,drawstring,panelPoint,sew,snap,toggle} from './stitch.js'
import {onChest} from './panels.js'
import {printPanel} from './fabric.js'
import {bodice} from './bodice.js'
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
export function cutaway(b,g,part,s=0){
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
// A turned facing closes the distance from the hood to the neck.
// Both edges follow the actual pattern points and joints, including
// on the narrower skin panels. Keep a separate print inside the coat.
function neckFacing(b,grid,c){
  for(let side=0;side<2;side++){
    const neck=b.base.grid[side][0],coat=grid[side].at(-1)
    const band=(row,lift,depth,shade,v)=>row.map((i,k)=>{
      const p=b.points[i].clone(),n=b.normals[i]
      p.x+=depth*n.x
      p.z+=depth*n.z
      p.y+=lift
      const j=b.pin(p,b.rig.slice(4*i,4*i+4),0,1,0,b.offset)
      b.normals[j].copy(n).multiplyScalar(.55).setY(.84).normalize()
      b.paint(c,shade)
      printPanel(b,j,'jersey',.16+.68*k/(row.length-1),v)
      return j
    })
    const edge=band(neck,0,0,.46,.09)
    const welt=band(neck,3,5,.95,.112)
    const inside=band(neck,-1,10,.59,.13)
    const outside=band(coat,0,0,.4,.23)
    b.join(edge,welt,true)
    b.join(welt,inside,true)
    // Ease the two extra coat segments over the facing.
    const m=inside.length-1,n=outside.length-1
    let i=0,j=0
    while(i<m||j<n){
      const a=inside[i],d=outside[j]
      const next=(i+.5)*n<(j+.5)*m?inside[++i]:outside[++j]
      b.triangles.push(a,d,next)
    }
  }
}
// The hood is cut from the neckline, including the upper chest
// and shoulder weights. Ease two edges into each fold of the rim.
function foldedHood(b,grid,c){
  const facing=grid[0].at(-1).slice(),back=grid[1].at(-1)
  const n=facing.length-1,mid=n/2
  const join=(base,rim)=>{
    for(let k=0;k<mid;k++)b.fan([base[k*2+1],base[k*2],rim[k],rim[k+1],base[k*2+2]])
  }
  // Split the atlas seam where the placket meets the collar.
  facing[mid]=panelPoint(b,grid,0,.5,1466,c,0)
  printPanel(b,facing[mid],'jersey',.5,.036)
  const row=fn=>Array.from({length:mid+1},(_,k)=>fn(k,k/mid,k*2/mid-1))
  const front=fold=>row((k,u,s)=>{
    const a=Math.abs(s)
    const i=panelPoint(b,grid,0,u,1466,fold?tint(c,.61):c,0)
    const p=b.points[i]
    p.y+=22+20*a*a+2*s+(fold?6:0)
    p.x+=s*(fold?4:11)
    p.z+=(1-a)*(fold?1:9)
    b.normals[i].set(s,fold?.75:.06,1-a).normalize()
    // Continue the grain of the coat through the turn at the lip.
    const edge=facing[k*2]
    b.texels[2*i]=b.texels[2*edge]
    b.texels[2*i+1]=b.texels[2*edge+1]+Math.round((fold?15:11)*65535/2048)
    return i
  })
  const lip=front(false),rim=front(true)
  join(facing,lip)
  b.join(lip,rim,true)
  const lining=row((k,u,s)=>{
    if(!k||k===mid)return rim[k]
    const i=panelPoint(b,grid,1,u,1466,tint(c,.51),0)
    const p=b.points[i]
    p.y+=45+18*(1-s*s)
    p.x+=10*s
    p.z-=24*(1-s*s)
    b.normals[i].set(-s,.5,1-s*s).normalize()
    printPanel(b,i,'jersey',.125+.75*u,.065)
    return i
  })
  join(back,lining)
  let last=lining
  for(const [level,drop,rise,shade] of [[1449,0,58,1.13],[1384,37,69,.92],[1353,109,16,.79],[1346,112,3,.45]]){
    const next=row((k,u,s)=>{
      const f=1-s*s,y=level-f*drop
      const i=panelPoint(b,grid,1,.5+s*.295,y,tint(c,shade),rise*f+1.8)
      const p=b.points[i]
      if(level===1449)p.y+=32*f
      b.normals[i].set(s,level===1449?.72:level===1384?.04:-.54,s*s-1).normalize()
      printPanel(b,i,'jersey',.12+.76*u,(1502-y)/372)
      return i
    })
    if(level===1449)for(const k of [0,mid])b.fan([lip[k],rim[k],next[k],back[k*2]])
    b.join(last,next,true)
    last=next
  }
}
function jacketDetails(b,g,z,hem,neck,trim,inner){
  const c=g.color,dark=tint(c,.68),light=tint(c,1.21)
  const tab=(col,x,y,w,h,d=9,rz=0)=>b.box(chest,col,x,y,z+6,w,h,d,0,0,rz)
  const grid=b.outer.grid
  const fitted=b.sleeveTop===g.id
  const field=fitted&&g.id==='fieldJacket'
  // Use the cut edge for ribbed and V-neck garments. A stiff raised
  // collar is reserved for a sealed or band collar.
  const bib=neck==='lapel'||neck==='wrap'||neck==='wing'
  if(bib){
    b.patch(chest,inner,[[0,neck==='lapel'?1114:1331,z+9],[-82,1410,z],[0,1457,79],[82,1410,z]])
  }
  if(neck==='shirt'){
    // Pick up the shirt's own surface and joint weights at the two
    // collar folds. A fixed plate leaves the body on narrow shoulders.
    for(const s of sides){
      const at=(u,y,rise,col)=>panelPoint(b,grid,0,.5+s*u,y,col,rise)
      const tip=field?[at(.081,1342,7,dark),at(.092,1345,9,light)]:
        [at(.077,1341,4,dark),at(.094,1346,5,light)]
      const fold=[at(.019,1401,9,tint(c,1.39)),at(.159,1404,12,light)]
      const rim=[at(.084,1466,3,c),at(.176,1466,4,light)]
      if(field){
        const edge=tint(c,.45)
        const low=[at(.081,1337,2,edge),at(.097,1341,2,edge)]
        const under=[at(.012,1399,2,edge),at(.166,1402,3,edge)]
        b.join(low,tip,true)
        for(let k=0;k<2;k++)b.join([low[k],under[k]],[tip[k],fold[k]],true)
      }
      b.join(tip,fold,true)
      b.join(fold,rim,true)
    }
  }else if(bib){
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
    if(b.close)for(const s of sides){
      const u=.5+s*.084,y=1248+s*18
      sew(b,grid,ivory,[[y,u-.007,u+.007,5,ink],[y+13,u-.006,u+.006,7],
        [1363,u-.012,u+.002,6],[1430,u-.006,u+.008,5],[1466,u-.007,u+.007,3,c]])
    }
  }else if(neck==='seal'||neck==='band'){
    const seal=neck==='seal',high=neck==='band'||seal
    b.loft(chest,seal?ink:dark,[[1420,seal?153:103,seal?128:95],[high?1497:1459,seal?154:95,seal?132:85]],16)
  }
  if(!trim||b.far)return
  if(['flap','pocket','rank','zip','serial'].includes(trim)){
    for(const s of sides){
      if(trim==='pocket'&&s<0)continue
      const u=.5+s*.177
      if(field){
        sew(b,grid,c,[[1227,u-.069,u+.069,2,dark],[1240,u-.094,u+.094,7],[1283,u-.094,u+.094,9],
          [1304,u-.094,u+.094,5,tint(c,.49)],[1320,u-.094,u+.094,3,dark]])
        sew(b,grid,light,[[1286,u-.018,u+.018,9,tint(c,.46)],[1294,u-.076,u+.076,13],
          [1304,u-.098,u+.098,13],[1336,u-.098,u+.098,4,c]])
        snap(b,grid,u,1304,14)
        continue
      }
      sew(b,grid,c,[[1234,u-.068,u+.068,3,dark],[1243,u-.098,u+.098,6],[1303,u-.101,u+.101,7],
        [1325,u-.101,u+.101,3]])
      if(trim!=='pocket')sew(b,grid,light,[[1299,u-.084,u+.084,8,dark],[1306,u-.105,u+.105,11],[1337,u-.105,u+.105,3]])
      if(trim==='rank'){
        b.box(chest,ink,147*s,1417,45,83,21,80,0,0,-s*.16)
        tab(gold,s*90,1350,56,15,21)
      }
    }
  }
  if(trim==='hiVis'){
    for(const y of [1035,1131])binding(b,grid,reflective,y,43)
    for(const s of sides)for(const face of [0,1]){
      const u=.5+.218*s
      sew(b,grid,ivory,[[1171,u-.048,u+.048,4],[1358,u-.046,u+.046,4],
        [1430,u-.066,u+.066,4],[1466,u-.072,u+.072,3]],face)
    }
  }
  if(['zip','dive','studs','designer','hiVis'].includes(trim)){
    const u=trim==='studs'?.635:.5
    sew(b,grid,ink,[[hem,.484,.516,6],[1095,.484,.516,6],[1371,u-.016,u+.016,6],[1466,u-.021,u+.021,5]])
    sew(b,grid,steel,[[hem,.496,.504,7],[1095,.496,.504,7],[1371,u-.004,u+.004,7],[1466,u-.006,u+.006,6]])
    sew(b,grid,steel,[[1340,u-.014,u+.014,12],[1371,u-.014,u+.014,12]])
  }
  if(['buttons','half','rank','tailored','brass','double','toggle','flap','pocket'].includes(trim)){
    const n=trim==='half'?2:trim==='tailored'?3:6
    if(field)sew(b,grid,tint(c,.86),[[hem,.466,.534,3,dark],[1298,.469,.531,5],[1416,.473,.527,5]])
    if(trim==='buttons')sew(b,grid,tint(c,.8),[[hem,.470,.526,3],[1298,.474,.525,3],[1466,.466,.533,2]])
    for(const x of trim==='double'||trim==='brass'?[-68,68]:[0])for(let i=0;i<n;i++){
      const y=(n===3?1145:1353)-i*67
      if(y<hem+7)continue
      if(field)snap(b,grid,.5,y,6)
      else if(trim==='toggle')sew(b,grid,0x896042,[[y-7,.448,.552,4,dark],[y+1,.445,.555,10],[y+7,.448,.552,5]])
      else b.ball(chest,trim==='brass'?gold:trim==='double'?ink:ivory,...onChest(b,x,y,6),7,7,3,6)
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
export function torso(b,g,inner,skin=false,collar=false){
  if(!skin&&stageCuts[g.id])return stageTorso(b,g,inner)
  const [allowance,end,neck,trim]=skin?[0,collar||925]:cuts[g.id]
  const pad=allowance+(skin?0:((g.fit||1)-1)*72)
  const vent=g.id==='raincoat'||g.id==='parka'
  const hem=vent?end:b.cropped&&!skin?Math.min(1155,end+553*(1-g.length)):
    b.tucked&&!skin?981:Math.min(skin?1466:993,end>=750?end:815)
  const hole=!skin&&cutaway(b,g,'torso')
  const oilskin=g.id==='raincoat'&&b.sleeveTop===g.id&&b.sleeveSides?.length===2
  const surface=bodice(b,g,hem,pad,neck,skin,hole,vent?{vent:true,oilskin}:null)
  if(skin)return surface
  const {fabric}=surface
  b.outer=surface
  const z=133+pad
  if(g.condition.patched>.15)sew(b,surface.grid,0x987561,[[Math.max(hem,1120),.206,.417],[1222,.247,.447]])
  if(oilskin){
    const {grid}=surface
    if(b.base?.ys[0]===1466)neckFacing(b,grid,g.color)
    foldedHood(b,grid,g.color)
    for(const s of sides)drawstring(b,grid,s,ivory,ink,steel)
    // The second clasp lies on the compressing fold above the belly.
    for(const y of [1384,1198,1076,956])toggle(b,grid,y,y===1198)
    return
  }
  if(end<750&&!vent)skirt(b,g,end,true)
  if(['hide','uniform','satin','wrap','formal','rib','knit'].includes(fabric))return
  if(!trim&&['round','scoop','rib'].includes(neck))return
  if(!b.far&&fabric==='fleece')jacketDetails(b,g,z,hem,'hood',null,inner)
  else jacketDetails(b,g,z,hem,neck,trim,inner)
}

// A body base is part of the actor, never granted loot. It closes the
// openings when a top is removed or torn, without hiding the shoulders
// and abdomen of open or cropped cuts. Follow the same stations as skin.
export function foundation(b,{grid,ys},exposed){
  if(exposed){
    const layer={id:'tank',color:ink,condition:{},quality:1,fit:1,sleeve:0}
    b.start(layer)
    bodice(b,layer,1175,-2,'scoop',false,false)
    return
  }
  // A torn shirt reveals opaque cloth right on the underlying surface.
  // It has identical skin weights and cannot push through the outer layer.
  for(const rows of grid)for(let r=0;r<ys.length;r++){
    if(ys[r]<1165||ys[r]>1335)continue
    for(const i of rows[r]){
      b.color[3*i]=.116
      b.color[3*i+1]=.132
      b.color[3*i+2]=.158
      b.finishData[4*i]=0
    }
  }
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
// Pull exposed tissue towards the limb centre along an irregular seam.
// Reuse the original skin rings and joint weights underneath torn clothing.
function waste(b,[rings,rear],s,arm){
  const {loss,part,broken}=b.person
  const woundSide=s===part
  for(let i=1;i<rings.length-1;i++){
    const row=rings[i],n=row.length
    const k=Math.max(1,Math.min(n-2,Math.floor(n*.39)+broken-2+(i%3===1?1:0)))
    const center=arm?4:5
    const depth=Math.max(0,1-Math.abs(i-center+broken*.5)*.31)*loss
    const index=row[k],opposite=rear[i][k]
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
  const hem=Math.max(1405-546*len,b.glove?.hem||0)
  const fluff=bulky[id]??(skin?-9:Math.max(-4,(cuts[id]?.[0]||0)*.59)+(g.fit-1||0)*60)
  const hole=!skin&&cutaway(b,g,'arm',s)
  const panels=armPanels(b,{...g,color:c},j,s,skin,hem,covered,fluff,hole)
  if(!panels)return
  if(hem===b.glove?.hem&&!b.glove.rim){
    // Retain the outermost sleeve, or bare forearm where exposed.
    const front=panels[0][0],rear=panels[1][0],n=front.length-1
    const loop=front.concat(rear.slice(1,-1).reverse())
    b.glove.rim=loop.map((_,k)=>loop[(Math.floor(n/2)+s*k+2*n)%(2*n)])
  }
  if(skin&&b.close){
    b.wrists??={}
    b.wrists[s]=[panels[0][0],panels[1][0]]
  }
  if(skin&&b.person?.loss)waste(b,panels,s,true)
  if(skin||b.far)return
  if(id==='rolledShirt')binding(b,panels,tint(c,.85),hem,44)
  if(g.pattern==='reflective'||id==='spaceSuit'||id==='jersey'){
    const y=Math.max(hem+51,978)
    binding(b,panels,id==='spaceSuit'?0xb63429:id==='jersey'?ivory:reflective,y,39)
  }
  if(id==='eodSuit'||id==='powerSuit'||id==='spaceSuit'){
    for(let i=0;i<4;i++)binding(b,panels,tint(c,.7),1050+29*i,16)
    b.ball(j,tint(c,.82),s*213,1380,0,105,99,109)
  }
  if(id==='ghillieJacket')leaves(b,j,s*273,1401,57,135,429,25)
}
export function lower(b,g,isSkin=false){
  const c=g.color,id=g.id
  const trim=bottoms[id]?.[3]
  const stage=!!stageBottoms[id]
  if(isSkin){
    b.loft(hip,c,[[824,142,92],[883,159,107],[970,150,106]],16,.94)
    return
  }
  // The upper halves of both legs meet at this band. Keep its outline
  // inside the outer shirt even when a raised knee drives the side seam.
  if(b.waistband){
    const ink=tint(c,.72),edge=tint(c,1.09)
    b.loft(hip,c,[[984,170,118,0,-1,ink],[989,170,119],[1009,165,117],[1022,161,114,0,0,edge],
      [1027,159,113,0,0,ink]],26,.977)
    if(!b.far&&id!=='leggings'&&id!=='gymShorts'){
      for(const s of sides){
        b.tube(hip,tint(c,.76),[[s*69,986,111],[s*68,1007,111],[s*65,1028,106]],6)
      }
      b.ball(hip,steel,2,1010,119,6,6,4,6)
    }
  }else if(!b.far)b.loft(hip,tint(c,.85),[[971,161,109,0,-3],[985,158,108,0,-3],[997,155,105,0,-3]],20,.94)
  if(stage)stageWaist(b,g)
  if(trim==='bib'&&b.bibExposed){
    b.box(chest,c,0,1147,150,239,344,19)
    for(const s of sides){
      b.tube(chest,c,[[s*87,1245,155],[s*124,1418,81],[s*90,1440,-61],[s*58,963,-130]],23)
      b.ball(chest,gold,s*97,1280,166,11,11,6)
    }
  }
  if(trim==='draw'||trim==='piping')for(const s of sides)b.tube(hip,ivory,[[0,975,130],[s*27,887,148]],5)
}
// The closest cut follows the same knee, ankle and thigh stations as
// skin, with a minimum clearance for movement and turned hems.
export function hemAt(b,g,skin=false){
  const sock=garments[g.id]?.slot==='socks'
  const end=skin?67:bottoms[g.id]?.[0]??132
  const length=g.length||1
  const rise=skin||sock||end>210?end:Math.max(85,end-53)
  const boot=b.boot>170?b.boot-40:b.boot?Math.min(108,b.boot-15):0
  return Math.max(boot,sock?61:Math.min(845,rise+(1-length)*(913-end)))
}
export function leg(b,g,s,skin=false,underHem=0,lo=0){
  if(!skin&&g.id==='fishnets')return fishnet(b,g,s)
  const c=g.color,id=g.id,j=bone(s)+'UpLeg'
  const [end,ease,cuff,trim]=skin?[67,-10,39]:bottoms[id]||[132,bulky[id]||4,64+(bulky[id]||0),id==='flightSuit'?'cargo':'']
  const sock=garments[id]?.slot==='socks'
  const hem=b.cuff?.item===g?b.cuff.hem:Math.max(lo,skin&&b.bareAnkle?42:hemAt(b,g,skin))
  const top=underHem||(sock?end:997)
  if(hem>=top)return
  const fit=(g.fit||1)-1
  const clearance=Math.max(sock?3:5.2,11+ease+fit*45)
  const turn=Math.max(0,cuff-bareWidth(hem)-clearance)
  const easeAt=(y,bare=bareWidth(y))=>{
    if(skin)return bare
    const tapered=limit((484-y)/Math.max(50,484-hem))
    const relaxed=limit((y-706)/151)
    const allowance=clearance*(1-.32*relaxed)
    const straight=hem>400?Math.max(0,cuff-bare-clearance)*limit((top-y)/(top-hem)):0
    return bare+allowance+tapered*turn+straight
  }
  const hole=!skin&&cutaway(b,g,'leg',s)
  const start=b.triangles.length
  const panels=legPanels(b,g,j,s,skin,hem,top,sock,easeAt,hole)
  if(skin&&b.person?.loss)waste(b,panels,s,false)
  if(skin&&b.stringBottom)fitUnderwear(b,panels,start,false)
  if(skin||b.far)return
  if(sock){
    for(const side of panels)for(const i of side.at(-1))for(let k=0;k<3;k++)b.color[i*3+k]*=.76
  }
  if(stageBottoms[id]&&(!sock||top>=end))stageLegTrim(b,g,s,sock?end:hem,easeAt)
  if(trim==='cargo'||trim==='tool')cargo(b,panels,c,hem)
  if(trim==='pad')b.ball(j,tint(c,.8),s*130,697,65,74,166,73)
  if(trim==='hiVis')for(const y of [260,336]){
    // A tall boot can cover all or part of a reflective strip.
    const start=Math.max(y,hem+4),height=y+37-start
    if(height>8)binding(b,panels,reflective,start,height)
  }
  if(trim==='leaves')leaves(b,j,s*100,852,116,171,612,b.close?61:14)
  if(trim==='stripe'||trim==='pleats'||trim==='zip'||trim==='rib'){
    const [front,back]=panels
    const lines=trim==='pleats'||trim==='rib'?[1,2,3]:[0]
    for(const offset of lines){
      const outer=row=>row[Math.max(0,row.length-1-offset)]
      for(let r=1;r<front.length;r++){
        const row=[outer(front[r-1]),outer(front[r]),outer(back[r]),outer(back[r-1])]
        for(const i of row){
          const k=i*3
          if(trim==='stripe'){b.color[k]=.89;b.color[k+1]=.86;b.color[k+2]=.78}
          else {b.color[k]*=.91;b.color[k+1]*=.91;b.color[k+2]*=.91}
        }
      }
    }
  }
  if(bulky[id])for(const y of [457,497,537])binding(b,panels,tint(c,.7),y,24)
  if(g.condition.patched>.31&&hem<486)sew(b,panels,tint(c,.75),[[484,.262,.74],[572,.319,.78]])
}
