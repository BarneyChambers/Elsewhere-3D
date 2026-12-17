import {limit,tint} from './tailor.js'

// All dimensions follow Tailor's millimetre bind frame. Pieces are selected
// by garment ID. No recipe needs to know the actor, slot order or preset ID.
const chest='Spine02',hip='Hips',sides=[-1,1]
const white=0xfff5e5,ink=0x201d29,gold=0xeab948,red=0xc92234,mint=0x9df7b7
const joint=(s,part)=>(s===1?'Left':'Right')+part
const wear=g=>Math.max(g.condition.torn||0,g.condition.deteriorated||0,g.condition.burned||0)

// Ease, lower edge, top edge, and construction. Open panels use a
// skipped arc on a tailored shell instead of painting a neckline onto it.
export const stageCuts={
  bunnyLeotard:[2,963,1337,'satin'],devilLeotard:[5,955,1364,'flame'],
  catLeotard:[3,947,1382,'zip'],rescueSwimsuit:[2,961,1353,'rescue'],
  orbitSuit:[7,945,1401,'foil'],mankini:[2,1205,1348,'sling'],
  furBikiniTop:[8,1187,1345,'fur'],scaleBikiniTop:[3,1183,1365,'scales'],
  patrolCrop:[8,1147,1454,'badge'],ranchCrop:[6,1125,1454,'knot'],
  pirateCorset:[4,948,1337,'lace'],openVest:[19,981,1450,'vest'],
  openTurnout:[31,896,1453,'turnout'],nurseMini:[11,950,1454,'clinic'],
  shortHabit:[13,922,1454,'habit'],angelMini:[6,941,1372,'angel'],
  velvetMini:[7,961,1377,'velvet'],harlequinDress:[5,942,1402,'diamond']
}
export const stageBottoms={
  bunnyLeotard:[809,-2,86],devilLeotard:[797,0,88],catLeotard:[794,-1,85],
  rescueSwimsuit:[805,-3,84],orbitSuit:[789,3,88],mankini:[813,-4,84],
  furBikiniBottom:[779,4,95],scaleBikiniBottom:[796,0,88],
  patrolShorts:[733,2,94],turnoutShorts:[716,8,96],denimHotpants:[747,0,91],
  danceTrousers:[122,-5,53,'crease'],
  thighHighs:[770,-5,45],whiteStockings:[735,-4,44],fishnets:[764,-6,45]
}
export const stageSkirts={
  nurseMini:[637,257,'piped'],shortHabit:[611,266,'pleat'],angelMini:[638,337,'feather'],
  velvetMini:[628,298,'fur'],harlequinDress:[686,322,'points'],
  buccaneerSkirt:[668,299,'tattered'],gladiatorKilt:[647,249,'strips']
}
export const stageShoes={
  thighBoots:[757,67,219,26],furBoots:[427,82,211,23],
  pointedShoes:[181,60,221,18],orbitPlatforms:[277,78,233,79]
}
const bust=[
  [888,183,131],[945,177,128],[1000,166,124],[1080,151,113],[1153,158,118],
  [1245,174,126],[1320,186,131],[1385,187,121],[1427,166,96],[1454,78,72]
]
function contour(y,pad){
  const k=Math.max(1,bust.findIndex(row=>row[0]>=y))
  const [a,u,v]=bust[k-1],[d,w,h]=bust[k],f=limit((y-a)/(d-a))
  return [y,u+(w-u)*f+pad,v+(h-v)*f+pad]
}
function trim(b,c,y,h,pad,skip){
  b.loft(chest,c,[contour(y,pad),contour(y+h,pad)],20,.76,0,skip)
}
function strap(b,c,s,y,width){
  b.tube(chest,c,[[s*103,y,119],[s*112,1374,114],[s*125,1427,83],[s*119,1445,8],
    [s*111,1428,-84],[s*107,1372,-108],[s*99,y,-116]],width)
}
function collar(b,c,rise,y){
  for(const s of sides)b.patch(chest,c,[[0,y,152],[s*62,1469,65],[s*124,1418,85],[s*94,y-rise,141]])
}
function tuft(b,j,c,x,y,z,w,d,count,size){
  if(b.far)return
  for(let k=0;k<count;k++){
    const a=2*Math.PI*k/count
    b.ball(j,tint(c,k%2?.93:1.03),x+w*Math.sin(a),y+4*Math.sin(5*a),z+d*Math.cos(a),size,size*.9,size,6)
  }
}
function diamond(b,j,c,x,y,z,w,h){
  b.patch(j,c,[[x-w,y,z],[x,y-h,z+3],[x+w,y,z],[x,y+h,z+3]])
}
function badge(b,x,y,z){
  b.patch(chest,gold,[[x,y-43,z],[x+32,y-13,z],[x+25,y+29,z],[x-25,y+29,z],[x-32,y-13,z]])
  diamond(b,chest,ink,x,y,z+3,12,17)
}
function bandage(b,x,y,z,size){
  b.box(chest,red,x,y,z,size,size*.28,11)
  b.box(chest,red,x,y,z,size*.28,size,11)
}
export function stageTorso(b,g){
  const c=g.color,[extra,bottom,top,kind]=stageCuts[g.id],pad=extra+(g.fit-1)*33
  const dark=tint(c,.58),bright=tint(c,1.35),open=kind==='vest'||kind==='turnout'
  const gap=(r,k,n)=>Math.min(k,n-1-k)<Math.max(1,Math.round(n*.095))
  const hole=wear(g)>.53||g.condition.punctured>.56
  const ys=[bottom,...bust.map(row=>row[0]).filter(y=>y>bottom+18&&y<top-13),top]
  const rows=ys.map(y=>contour(y,pad))
  b.loft(chest,c,rows,20,.76,open?0:3,(r,k,n)=>
    open&&gap(r,k,n)||hole&&r===2&&k===Math.round(n*.28))
  if(g.condition.patched>.21)b.box(chest,tint(c,.72),132,1283,109,62,47,10,0,.51,-.17)
  if(open){
    const turnout=kind==='turnout'
    for(const s of sides){
      const path=rows.map(([y,w,d])=>[s*w*.68,y,d*.88])
      b.tube(chest,ink,path,11)
      b.tube(chest,white,[[s*127,998,123],[s*145,1284,119],[s*156,1412,91],
        [s*128,1443,-32],[s*135,1375,-134],[s*116,961,-131]],17)
      if(turnout){
        b.patch(chest,dark,[[s*114,1410,117],[s*199,1391,69],[s*132,1266,147]])
        b.box(chest,c,s*163,1040,128,88,112,25,0,s*.35)
        b.box(chest,dark,s*163,1083,145,96,29,19,0,s*.35)
      }
    }
    // A fitted under-band is part of the open costume cut.
    trim(b,ink,1208,136,4)
    for(const y of turnout?[969,1136]:[1035,1110])trim(b,0xe5fc89,y,37,pad+5,gap)
    return
  }
  trim(b,dark,bottom,17,pad+4)
  if(top<1430)trim(b,kind==='velvet'?white:bright,top-16,16,pad+4)
  if(['badge','knot','clinic'].includes(kind)){
    const accent=kind==='badge'?ink:kind==='clinic'?red:white
    collar(b,kind==='knot'?bright:c,57,1375)
    b.tube(chest,accent,[[0,bottom,143],[0,1184,138],[0,1320,147],[0,1390,135]],5)
    if(!b.far)for(let y=1367;y>bottom+26;y-=63)b.ball(chest,kind==='badge'?gold:white,0,y,150,8,8,6,6)
    if(kind==='badge'){
      badge(b,-98,1309,136)
      for(const s of sides)b.box(chest,ink,s*147,1413,67,93,22,74,0,0,-s*.19)
      b.box(chest,gold,97,1307,139,68,18,8)
    }else if(kind==='knot'){
      b.ball(chest,c,0,bottom,145,38,29,24)
      for(const s of sides)b.patch(chest,c,[[0,bottom+7,160],[s*61,bottom-88,170],[s*86,bottom-27,142]])
    }else{
      trim(b,red,1006,31,pad+6)
      bandage(b,91,1302,145,70)
      for(const s of sides)b.box(chest,red,s*147,1404,80,66,12,43,0,0,-s*.2)
    }
  }
  if(kind==='habit'){
    b.loft(chest,white,[[1339,213,157],[1408,198,139],[1465,105,86],[1495,89,82]],20,.81,0)
    trim(b,white,989,31,pad+4)
    for(const s of sides)b.tube(chest,white,[[0,997,148],[s*29,961,167],[s*45,848,174]],9)
  }
  if(kind==='velvet'){
    tuft(b,chest,white,0,1371,0,192,122,18,34)
    trim(b,ink,990,64,pad+8)
    b.box(chest,gold,0,1021,146,96,66,16)
    b.box(chest,ink,0,1021,156,68,39,12)
    for(const y of [1130,1211,1289])b.ball(chest,white,0,y,143,25,25,23,7)
  }
  if(kind==='sling'){
    // Wide diagonal sling panels continue over the shoulders to the
    // nape. The short base and the chest band remain opaque on every rig.
    for(const s of sides){
      const path=[[s*29,958,139],[s*46,1094,126],[s*81,1229,143],[s*108,1340,148],
        [s*96,1424,101],[s*71,1470,-13],[s*53,1442,-82],[0,1350,-137],[0,1144,-118],[0,951,-132]]
      b.tube(chest,c,path,30,8)
      b.tube(chest,bright,path.map(([x,y,z])=>[x+s*15,y,z+Math.sign(z)*26]),4)
    }
    trim(b,c,954,44,10)
    return
  }
  if(['satin','flame','zip','rescue','foil','fur','scales','lace','angel'].includes(kind)){
    for(const s of sides)strap(b,kind==='angel'?gold:c,s,Math.min(1323,top-22),kind==='rescue'?23:15)
  }
  if(kind==='fur'){
    tuft(b,chest,0xe6c398,0,1331,0,191,136,16,36)
    b.ball(chest,gold,0,1247,145,37,37,15)
    trim(b,0x68492f,1189,23,pad+5)
  }
  if(kind==='scales'){
    for(let i=-3;i<=3;i++){
      const u=i*46
      b.patch(chest,i%2?0xbcde5b:0x83bb52,[[u-25,1206,143-i*i*3],[u,1155,146-i*i*3],[u+25,1206,143-i*i*3]])
    }
    for(const s of sides)diamond(b,chest,0xc6ea71,s*79,1284,140,36,47)
  }
  if(['satin','lace','flame','rescue','zip','foil'].includes(kind)){
    for(const s of sides){
      const strip=kind==='rescue'?white:kind==='foil'?mint:kind==='flame'?ink:bright
      b.tube(chest,strip,[[s*138,968,101],[s*79,1081,116],[s*107,1227,119],[s*141,top-24,116]],kind==='rescue'?11:6)
    }
  }
  if(kind==='satin'||kind==='lace'){
    for(let i=0;i<(b.far?3:6);i++){
      const y=1276-i*49,z=152-Math.min(i,4)*4
      if(kind==='lace')for(const s of sides)b.tube(chest,gold,[[s*45,y,z],[-s*45,y-46,z-3]],5)
      else b.ball(chest,white,0,y,z,11,11,9,7)
    }
    if(kind==='lace')trim(b,ink,969,44,pad+6)
  }
  if(kind==='flame')for(const s of sides)
    b.patch(chest,ink,[[s*9,1370,143],[s*98,1328,131],[s*117,1359,123],[s*157,1347,102],[s*41,1243,139]])
  if(kind==='zip'){
    b.tube(chest,0xa1adb7,[[0,960,139],[0,1090,125],[0,1320,142],[0,1379,134]],4)
    b.ball(chest,gold,0,1343,150,14,21,7)
  }
  if(kind==='rescue'){
    bandage(b,71,1291,135,70)
    for(const s of sides)b.tube(chest,white,[[s*16,1053,126],[s*109,1123,107],[s*158,1193,83]],10)
  }
  if(kind==='foil'||kind==='angel'){
    const trimColor=kind==='foil'?mint:gold
    for(const s of sides)b.tube(chest,trimColor,[[s*159,1346,101],[s*71,1291,133],[0,1231,148]],9)
    diamond(b,chest,trimColor,0,1248,151,31,46)
    trim(b,trimColor,989,32,pad+5)
    if(kind==='foil'){
      b.loft(chest,dark,[[1390,187,120],[1434,141,98],[1489,83,80]],16,.8)
      for(const s of sides)b.ball(joint(s,'Arm'),c,s*197,1398,-9,103,82,107)
    }
  }
  if(kind==='diamond'){
    for(const s of sides)strap(b,s>0?gold:ink,s,1320,20)
    // Project each corner onto the changing chest contour so the outer
    // diamonds follow the waist without sticking out into the sleeves.
    function point(x,y){
      const [,w,d]=contour(y,pad+8)
      const z=d*Math.pow(1-Math.pow(Math.abs(x)/w,2/.76),.76/2)
      return [x,y,z]
    }
    for(let i=0;i<7;i++)for(let k=-2;k<=2;k++){
      if((k+i)%2)continue
      const x=k*45,y=1050+48*i
      b.patch(chest,i%2?gold:ink,[point(x-42,y),point(x,y-45),point(x+42,y),point(x,y+45)])
    }
    trim(b,ink,958,42,pad+7)
  }
}

// The hem follows both hips and the nearest thigh. Every point of the
// binding and ornaments shares those weights, including alternate pleats.
function drape(b,start,strength){
  for(let i=start;i<b.points.length;i++){
    const p=b.points[i],y=p.y*990/b.anchor.Hips.y
    // Let each side lift with its advancing knee. Share the centre
    // seam between thighs to keep the skirt continuous on long strides.
    const f=limit((964-y)/217)*strength
    b.uv[i*2]=limit((985-y)/330)*strength
    const centre=Math.abs(p.x)<.045*b.width
    const weights=centre&&y<846?b.bone('LeftUpLeg','RightUpLeg',.5):
      b.bone(hip,joint(p.x>=0?1:-1,'UpLeg'),centre?f*.5:f)
    for(let k=0;k<4;k++)b.rig[i*4+k]=weights[k]
  }
}
export function stageSkirt(b,g){
  const [end,w,kind]=stageSkirts[g.id],c=g.color,d=w*.81,trim=tint(c,.63)
  const hem=998-(998-end)*Math.max(.82,g.length),start=b.points.length
  const ragged=kind==='tattered',strip=kind==='strips',points=kind==='points'
  const split=wear(g)>.61
  const edge=b.loft(hip,c,[[hem,w,d],[hem+42,w-5,d-4],[819,229,187],[962,193,145],[1017,181,134]],
    24,.86,0,(r,k,n)=>strip&&r<=2&&k%3===1||split&&r===1&&k===Math.ceil(.69*n))
  const shape=(row,f)=>row.forEach((index,k)=>{
    const p=b.points[index]
    const notch=k%2===1
    if(notch){
      p.x*=1-.09*f
      p.z*=1-.08*f
    }
    if(points||kind==='feather')p.y-=f*(notch?0:points?109:54)*b.scale
    if(ragged)p.y+=f*62*Math.sin(k*1.93)*b.scale
  })
  edge.forEach((row,r)=>shape(row,1-r/4))
  if(!b.far){
    const colour=kind==='piped'?red:kind==='pleat'||kind==='fur'?white:kind==='feather'?gold:trim
    if(!strip&&!points){
      b.loft(hip,colour,[[hem,w+5,d+5],[hem+(kind==='fur'?51:19),w+3,d+3]],24,.86,0)
        .forEach((row,k)=>shape(row,1-k*.15))
    }
    if(kind==='fur')tuft(b,hip,white,0,hem+21,0,w,d,22,43)
    if(kind==='piped'){
      for(const s of sides)b.box(hip,white,s*96,836,180,107,92,15,0,s*.23)
      for(let k=0;k<4;k++)b.ball(hip,red,0,905-k*72,176+13*k,8,8,6,6)
    }
    if(strip||points){
      const n=points?12:16
      for(let k=0;k<n;k++){
        const a=k*2*Math.PI/n,x=Math.sin(a),z=Math.cos(a)
        if(split&&k===2)continue
        const p=(r,y,offset)=>[x*r+z*offset,y,z*r*.84-x*offset]
        const col=points?(k%2?ink:gold):tint(c,.78+.27*(k%2))
        const low=hem-(points?114:35)
        b.patch(hip,col,[p(209,959,-35),p(209,959,35),p(w+11,hem+22,37),p(w+23,low,0),p(w+11,hem+22,-37)])
        b.ball(hip,gold,...p(w+21,points?low:hem+31,0),13,14,13,6)
      }
    }
    if(strip||ragged){
      b.loft(hip,strip?trim:ink,[[922,215,168],[1017,199,153]],16,.78,0)
      b.box(hip,gold,0,964,177,92,67,13)
      b.box(hip,trim,0,964,188,67,44,11)
    }
  }
  drape(b,start,strip?.73:.86)
}
export function stageWaist(b,g){
  if(b.far)return
  const {id,color:c}=g
  if(id==='furBikiniBottom')tuft(b,hip,0xe4bc86,0,986,0,174,126,17,35)
  if(id==='denimHotpants'||id==='patrolShorts'||id==='danceTrousers'){
    for(const s of sides){
      b.tube(hip,id==='denimHotpants'?0xffda97:ink,[[s*49,950,128],[s*97,891,117],[s*159,916,77]],5)
      b.box(hip,tint(c,1.23),s*112,996,115,22,54,12,0,s*.32)
    }
    b.ball(hip,gold,0,992,138,11,11,7)
  }
  if(['devilLeotard','catLeotard','orbitSuit','rescueSwimsuit'].includes(id)){
    const rim=id==='orbitSuit'?mint:id==='rescueSwimsuit'?white:ink
    for(const s of sides)b.tube(hip,rim,[[s*24,876,122],[s*92,928,118],[s*161,970,72]],8)
  }
}
function legBand(b,j,c,s,y,r,h){
  const row=(v,w)=>[v,w,w*1.21,s*98,16*limit(1-Math.abs(v-517)/421)]
  b.loft(j,c,[row(y,r),row(y+h,r+1)],12,.85,0)
}
export function stageLegTrim(b,g,s,y,w){
  const j=joint(s,'UpLeg'),id=g.id,c=g.color,x=s*98
  if(id==='thighHighs'||id==='whiteStockings'){
    legBand(b,j,id==='thighHighs'?ink:white,s,y-42,w(y)+6,45)
    legBand(b,j,id==='thighHighs'?0xb98773:0xd5c7b7,s,y-25,w(y)+8,6)
    if(id==='thighHighs')for(const d of sides)b.ball(j,red,x+s*46+d*16,y-21,106,21,13,11,7)
  }
  if(id==='denimHotpants'){
    legBand(b,j,tint(c,1.3),s,y,w(y)+4,37)
    for(let k=0;k<4;k++)b.tube(j,0xe6c9a8,[[x-45+k*29,y,106],[x-42+k*29,y-13-k*5,109]],3,4)
  }
  if(id==='patrolShorts'||id==='danceTrousers'){
    const path=[y,...[247,433,535,680,796,843].filter(h=>h>y+20),893]
    b.tube(j,id==='patrolShorts'?gold:tint(c,1.8),path.map(v=>[s*(101+w(v)),v,10]),7)
  }
  if(id==='turnoutShorts')legBand(b,j,0xe6f572,s,y+17,w(y)+9,33)
  if(id==='furBikiniBottom')legBand(b,j,0xd9ae78,s,y,w(y)+9,23)
  if(id==='scaleBikiniBottom')for(let k=0;k<3;k++)diamond(b,j,0xace552,x+(k-1)*47,853,122,23,29)
}
export function fishnet(b,g,s){
  const j=joint(s,'UpLeg'),c=g.color
  legBand(b,j,c,s,724,88,53)
  legBand(b,j,c,s,96,52,24)
  const lines=b.count(8,5,3),steps=b.count(25,15,9)
  for(const d of sides)for(let i=0;i<lines;i++){
    const points=[]
    for(let k=0;k<=steps;k++){
      const f=k/steps,y=101+634*f,t=limit((y-67)/434)
      const r=y<500?46+21*t+10*Math.sin(t*Math.PI):66+21*limit((y-500)/286)
      const a=(i/lines+d*f*1.53)*2*Math.PI
      const power=v=>Math.sign(v)*Math.abs(v)**.87
      points.push([s*98+r*power(Math.sin(a)),y,16*limit(1-Math.abs(y-517)/421)+r*1.21*power(Math.cos(a))])
    }
    if(wear(g)>.53&&i===2)points.length=Math.floor(points.length*.64)
    b.tube(j,c,points,b.close?3.5:5,4)
  }
}
export function stageFoot(b,g,s){
  const {id,color:c}=g,j=joint(s,'Foot'),leg=joint(s,'UpLeg'),x=s*99
  const [h,w,l,t]=stageShoes[id],z=(l-78)*.5,d=l-z
  const orbit=id==='orbitPlatforms',fur=id==='furBoots',point=id==='pointedShoes'
  const sole=orbit?mint:point?gold:ink
  b.loft(j,sole,[[4,w,d,x,z],[t,w+3,d+1,x,z]],12,.69)
  b.loft(j,c,[[t,w,d,x,z],[t+47,w,d*.91,x,z+4],[t+72,w*.93,d*.68,x,z-18],[t+94,w*.84,76,x,8]],12,.76,3,
    g.condition.torn>.7?(r,k,n)=>r===2&&(k===0||k===n-1):null)
  if(point){
    b.tube(j,c,[[x,47,167],[x,56,239],[x,89,277],[x,141,266]],28)
    b.ball(j,gold,x,150,262,23,24,23,8)
    legBand(b,leg,ink,s,103,67,51)
    for(const q of sides)b.patch(j,gold,[[x+q*66,167,6],[x+q*91,188,61],[x+q*59,100,47]])
    return
  }
  if(fur){
    b.loft(leg,c,[[71,79,87,x],[149,89,104,x],[302,96,106,x,8],[h,111,114,x,14]],14,.8)
    tuft(b,leg,0xe9c697,x,h-11,14,93,98,10,41)
    for(const q of sides)b.tube(leg,0x573b25,[[x+q*68,157,84],[x,251,111],[x-q*67,347,99]],12)
  }else if(orbit){
    b.loft(leg,c,[[123,w-5,96,x],[208,w+5,97,x],[h,w,99,x]],12,.74)
    legBand(b,leg,mint,s,h-37,w+7,37)
    b.loft(j,ink,[[31,w+4,d+4,x,z],[55,w+5,d+4,x,z]],12,.7,0)
    diamond(b,leg,mint,x,211,103,36,31)
  }else{
    b.loft(leg,c,[[81,57,69,x],[144,59,72,x],[312,78,94,x,7],[470,72,86,x,14],
      [534,71,87,x,15],[620,82,101,x,13],[h,95,117,x,9]],14,.87)
    legBand(b,leg,tint(c,1.45),s,h-47,101,56)
    if(!b.far){
      b.tube(leg,tint(c,1.6),[[x+s*54,112,30],[x+s*73,302,38],[x+s*67,511,41],[x+s*91,732,37]],4)
      b.box(leg,gold,x+s*77,h-27,91,25,27,12,0,s*.47)
    }
  }
}
export const stageExtras={
  wristCuffs(b,g){
    for(const s of sides){
      if(g.side===(s===1?'right':'left'))continue
      const j=joint(s,'ForeArm')
      b.loft(j,g.color,[[846,46,53,s*366,24],[851,53,56,s*364,22],[917,49,52,s*345,10],[924,44,47,s*343,7]],10,.72)
      b.ball(j,ink,s*394,882,53,14,14,12,7)
    }
  },
  suspenders(b,g){
    const c=g.color
    for(const s of sides){
      b.tube(chest,c,[[s*82,973,132],[s*86,1121,126],[s*91,1284,142],[s*111,1388,139],
        [s*129,1442,69],[s*129,1444,-76],[s*102,1322,-163],[-s*91,997,-148]],18)
      b.box(chest,gold,s*82,1008,151,45,38,9)
      b.box(chest,ink,s*82,1008,157,29,19,7)
    }
  },
  arenaHarness(b,g){
    const c=g.color
    for(const s of sides){
      b.tube(chest,c,[[s*118,991,94],[s*111,1115,101],[0,1270,144],[-s*115,1399,111],
        [-s*141,1441,26],[-s*128,1387,-111],[s*99,987,-125]],31,8)
      b.ball(joint(s,'Arm'),gold,s*185,1428,38,56,34,69,7)
    }
    b.ball(chest,gold,0,1267,164,60,63,20)
    diamond(b,chest,red,0,1268,186,22,31)
  }
}
