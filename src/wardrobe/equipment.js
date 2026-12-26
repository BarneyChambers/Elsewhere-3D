import {bareHand,gloveFinger} from './hands.js'
import {heroHand} from './hero-hands.js'
import {softVest} from './load-vest.js'
import {onChest} from './panels.js'
import {fitNecklace} from './necklace.js'
import {lastMesh,pump,barefoot,sandal,heelRim,fittedShaft} from './footwear.js'
import {bone,onSide,sides} from './patterns.js'
import {tint} from './tailor.js'
import {stageShoes,stageFoot,stageExtras} from './stagewear.js'
const cream=0xf4ecdb,black=0x222930,gold=0xe8ae46,metal=0xafb8bf
const hip='Hips',chest='Spine02'

// Ankle height, half width, length in front of the ankle, sole and construction
export const shoes={
  ...stageShoes,
  trainers:[122,61,197,24,'lace'],highTops:[204,65,198,29,'lace'],loafers:[101,63,208,17,'strap'],
  sandals:[105,66,204,13,'open'],workBoots:[232,72,212,32,'steel'],cowboyBoots:[353,61,242,24,'western'],
  runners:[116,58,203,31,'mesh'],designerShoes:[163,72,221,44,'stripe'],
  combatBoots:[312,67,204,31,'lace'],platforms:[331,68,215,73,'lace'],dressShoes:[119,57,232,13,'welt'],
  tacticalBoots:[262,75,215,35,'steel'],heels:[heelRim,54,214,36,'heel'],slippers:[82,69,199,13,'soft'],
  flipFlops:[62,64,201,11,'thong'],clogs:[104,73,204,32,'vent'],wellies:[409,78,215,24,'gum'],
  fireBoots:[356,83,212,36,'fire'],flippers:[109,67,197,15,'fin'],skates:[237,61,199,56,'blade'],
  cleats:[136,63,203,16,'stud'],skiBoots:[326,80,226,43,'ski'],boxingBoots:[285,61,209,13,'lace'],
  clownShoes:[139,97,349,33,'bulb'],sabatons:[155,70,238,27,'plate']
}
export function foot(b,g,s,skin=false,rise=0){
  if(!skin&&stageShoes[g.id])return stageFoot(b,g,s)
  const j=bone(s)+'Foot',x=99*s,c=g.color
  const [h,w,l,t,kind]=skin?[98,55,188,2,'skin']:shoes[g.id]
  const open=kind==='open'||kind==='thong'
  if(b.close){
    if(skin)return barefoot(b,g,s,rise)
    if(open)return sandal(b,g,s,t,kind==='thong')
  }
  const shaft=kind==='western'||kind==='fire',calf=bone(s)+'UpLeg'
  const torn=g.condition.torn>.7&&g.zone===(s===1?'leftFoot':'rightFoot')
  const sole=['lace','mesh','stripe'].includes(kind)?cream:kind==='plate'?metal:black
  if(skin||['lace','mesh','stripe','stud','strap','steel','western','fire','welt','soft','gum'].includes(kind)&&g.id!=='platforms'){
    lastMesh(b,g,s,[h,w,l,t,kind],skin,sole)
    if(kind==='stud'&&!b.far)for(const q of sides)for(const v of [-26,73,142])b.box(j,cream,x+q*30,4,v,12,11,15)
    return
  }
  const z=(l-76)/2,d=l-z
  if(kind==='heel')return pump(b,g,s)
  if(!skin)b.loft(j,sole,[[kind==='blade'?39:2,w*.94,d,x,z],[t,w+2,d+2,x,z],[t+5,w,d,x,z]],12,.66)
  if(!open){
    const base=[t,w,d,x,z],ankle=[Math.max(t+70,Math.min(120,h)),w*.8,74,x,7]
    const hole=torn?(r,k,n)=>r<3&&(k===0||k===n-1):null
    if(b.cuff){
      // The joined shaft has more sides than the rigid last. One
      // bevel between toe and instep keeps it within the same budget.
      const instep=b.far?[base,ankle]:[base,[t+45,w*.94,d*.94,x,z*.91],ankle]
      fittedShaft(b,j,c,instep,.74,hole)
    }else{
      const path=[base,[t+36,w*.98,d*.97,x,z],[t+58,w*.87,d*.86,x,z*.76],ankle]
      if(h>130&&!shaft)path.push([h,w*.94,76,x,0])
      b.loft(j,c,path,12,.74,3,hole)
    }
  }
  if(shaft){
    // Skin tall boots to the calf. A rigid foot-mounted tube lets the
    // shin protrude through its front and swings away on ankle flexion.
    const r=kind==='fire'?86:78
    b.loft(calf,c,[[75,w*.9,76,x],[157,r-14,89,x],[254,r-4,96,x,6],[h,r,101,x,11]],12,.75)
    if(!b.far)b.loft(calf,kind==='fire'?gold:tint(c,.7),[[h-27,r+4,105,x,10],[h+5,r+5,107,x,12]],12,.74,0)
  }
  if(skin)return
  if(kind==='fin')b.loft(j,c,[[4,126,189,x,306],[24,101,170,x,297]],10,.44)
  if(kind==='bulb')b.ball(j,c,x,95,239,111,85,137)
  if(kind==='blade')b.box(j,metal,x,24,58,13,46,299)
  if(open){
    if(kind==='thong')b.tube(j,c,[[x-w,19,53],[x,75,147],[x+w,19,53]],12)
    else for(const v of [63,134])b.tube(j,c,[[x-w,18,v],[x-53,82,v],[x+53,82,v],[x+w,18,v]],17)
  }
  if(b.far)return
  if(h>140&&!shaft&&!b.cuff)b.loft(j,tint(c,.7),[[h-27,w,81,x],[h+5,w,82,x]],12,.74,0)
  if(kind==='western')for(const q of sides)b.tube(calf,tint(c,1.5),[[x+q*42,324,101],[x,258,107]],7)
  if(['plate','ski','fire','strap'].includes(kind))for(let k=0;k<(kind==='strap'?1:3);k++){
    b.box(j,kind==='fire'?gold:tint(c,1.28),x,t+59+k*13,145-k*35,w*1.68,18,29,.18)
  }
  if(kind==='steel')b.loft(j,tint(c,.71),[[t,73,56,x,l-58],[t+58,60,51,x,l-58]],10,.71)
  if(kind==='stud')for(const q of sides)for(const v of [-26,73,142])b.box(j,cream,x+q*37,4,v,16,14,19)
  if(kind==='vent')for(const q of [-1,0,1])b.ball(j,black,x+q*28,91,129,5,4,8)
  if(['lace','mesh','stripe','stud','blade','steel','welt'].includes(kind)){
    const tie=kind==='welt'||g.id==='combatBoots'?black:cream
    for(let k=0;k<(b.close?4:2);k++)b.box(j,tie,x,t+65+6*k,145-k*20,67,7,9,.29,(-1)**k*.18)
    if(kind==='stripe'||kind==='mesh')b.box(j,gold,x+s*w,t+41,70,8,14,98,.45)
  }
}

export const gloves={dinoClaws:[54,87,51],leatherGloves:[42,58,35],workGloves:[49,84,48],medicalGloves:[38,95,28],
  boxingGloves:[85,92,82],gauntlets:[52,149,56],mittens:[56,52,44],tacticalGloves:[46,53,39],rubberGloves:[43,193,38]}
// Join the palm to the real cuff. Both ends retain their own resolution.
// Duplicate the seam for glove fabric but keep the sleeve skin weights.
function joinCuff(b,palm,color){
  const cuff=b.glove.rim.map(i=>{
    const k=b.pin(b.points[i].clone(),b.rig.slice(4*i,4*i+4),0,1,0,b.offset)
    b.normals[k].copy(b.normals[i])
    b.paint(color,.75)
    return k
  })
  const n=palm.length,m=cuff.length
  for(let i=0,k=0;i<n||k<m;){
    const a=palm[i%n],d=cuff[k%m]
    if((i+1)*m<=(k+1)*n)b.triangles.push(palm[++i%n],a,d)
    else b.triangles.push(a,d,cuff[++k%m])
  }
}

export function hand(b,g,s,skin=false){
  const j=bone(s)+'Hand',c=g.color,id=g.id
  if(b.hero&&(skin||b.glove?.rim))return heroHand(b,g,s,j,!skin)
  if(skin&&b.close)return bareHand(b,g,s,j)
  const [w,h,d]=skin?[26,9,35]:gloves[id],big=id==='boxingGloves'
  const loss=skin&&b.person?.loss
  const tendon=loss?tint(c,1.12):c
  const knuckle=loss?tint(c,.76-loss*.18):c
  const fitted=b.glove?.rim
  if(!skin&&!fitted)b.loft(bone(s)+'ForeArm',tint(c,.77),[[833,w,46,s*362,21],[860+h,w+9,h*.11+47,s*(362-h*.296),20-h*.2]],10)
  if(b.far&&!big){
    const palm=b.loft(j,c,[[706,13,19,s*389,35],[765,29,39,s*390,27],[858,28,32,s*363,20]],10,1,fitted?1:3)
    if(fitted)joinCuff(b,palm.at(-1),c)
    return
  }
  const slim=skin&&b.person?.female?.91:1
  const hard=big||id==='mittens'
  // Move resolution from the broad palm into the fingertips on
  // close survivor gloves. Keep mittens and reaching hands intact.
  const tailored=b.close&&!hard&&!skin&&!(b.person?.loss>0)
  const thickness=hard?w:skin?22*slim:w*.79
  const breadth=hard?d:skin?41*slim:Math.max(42,d)
  const palm=b.loft(j,c,[[752,thickness*.62,breadth*.84,s*391,26,knuckle],
    [763,thickness*.86,breadth,s*388,27,knuckle],[784,thickness,breadth*1.01,s*381,27,tendon],
    [808,thickness*1.08,breadth*.92,s*373,23],[835,thickness*1.1,breadth*.83,s*367,20],
    [862,skin?27:Math.min(w,46),skin?31:41,s*362,20]],tailored?10:b.close?14:8,.86,fitted?1:3)
  if(fitted)joinCuff(b,palm.at(-1),c)
  // The thenar pad joins the palm and first finger. The opposable thumb
  // bends in toward the index instead of hovering beside the wrist.
  if(tailored){
    b.loft(j,c,[[747,6,7,s*350,81],[757,11,12,s*347,78],[775,14,15,s*348,69],
      [795,19,20,s*354,56],[820,15,17,s*363,42]],6)
  }else if(!hard&&b.close){
    b.loft(j,c,[[752,8,9,s*344,79],[763,12,14,s*346,76],[779,13,14,s*349,68],
      [796,17,18,s*354,56],[819,18,22,s*361,44],[832,14,17,s*367,38]],9)
  }
  if(big||id==='mittens')b.ball(j,c,s*390,751,35,w,79,d*1.18)
  else if(b.close||loss&&!b.far)for(let k=0;k<4;k++){
    if(b.person?.loss>0){
      // A reaching hand leaves the index extended while the smaller
      // fingers hook in. Offset the grip on the two wrists independently.
      const flex=(s===b.person.part?1:.58)+b.person.loss*.24
      const curl=[13,21,29,33][k]*flex
      const tip=[675,670,682,695][k]+curl*.44
      const x=401-curl,z=62-k*23
      if(!b.close){
        // A pair of bent planes keeps the hooked silhouette at medium range.
        const base=48-k*14
        b.patch(j,c,[[s*387,755,base-9],[s*387,755,base+9],[s*x,tip,z+6],[s*x,tip,z-6]])
        b.patch(j,knuckle,[[s*398,755,base],[s*405,726,base],[s*x,tip,z],[s*380,755,base]])
        continue
      }
      const r=(skin?9.7:11.6)*(k===3?.84:1)*slim
      const joints=[[s*389,766,56-k*19],[s*399,742+k*1.5,58-k*20],
        [s*(407-curl*.18),717+k*3,61-k*22],[s*(405-curl*.54),tip+16,z],[s*x,tip,z]]
      b.tube(j,loss?tint(c,.87):c,joints,r,7)
    }else gloveFinger(b,j,c,s,k)
    if(id==='gauntlets'||id==='tacticalGloves')b.ball(j,metal,s*417,758,61-20*k,11,16,10,6)
  }
  if(big)b.box(j,cream,s*365,842,81,81,39,9)
}
const padding={
  pauldrons:[1424,117,3],spaulders:[1383,98,4],scrapShoulder:[1378,122,2],powerShoulder:[1407,127,3],sode:[1369,107,5],
  elbowPads:[1110,74,2],bracers:[979,64,1],vambraces:[976,70,3],kote:[991,67,5],
  kneePads:[526,86,2],poleyns:[531,94,3],greaves:[297,85,2],shinPads:[306,91,1]
}
export const plates={plateCarrier:[173,1030,145],heavyPlate:[205,943,184],vest:[164,993,132],
  flakVest:[188,947,155],scrapPlate:[194,976,168],footballPads:[192,1178,188],cuirass:[195,985,171],
  lamellar:[189,891,169],poweredChest:[210,1016,199]}
function armour(b,g){
  const {id,color:c}=g,[w,y,d]=plates[id],dark=tint(c,.63)
  if(b.softVest)return softVest(b,c)
  const medieval=id==='cuirass',ceramic=id==='poweredChest'
  // Follow the bend of a soft vest at the two spinal weights. Colour
  // the binding and lower adjustment band on the shell itself. No extra
  // material, decal or draw. Retain the simpler shape at a distance.
  if(id==='vest'&&b.close){
    b.loft(chest,c,[[y,w-4,d-8,0,0,dark],[y+12,w+2,d-1],[y+55,w+4,d+3],
      [1094,w+1,d,0,0,dark],[1103,w,d+2,0,0,dark],[1111,w+1,d+4],
      [1240,w+22,d+16],[1302,w+32,d+19],[1382,w+17,d+5],[1415,w-34,d-8,0,0,dark]],12,.52)
  }else b.loft(chest,c,[[y,w-9,d-13],[y+55,w,d],[1302,w+32,d+19],[1382,w+17,d+5],[1415,w-34,d-8]],12,medieval?.91:.52)
  for(const s of sides){
    b.tube(chest,dark,[[s*112,1350,d],[s*137,1442,75],[s*122,1457,-85],[s*117,1318,-d]],34)
    if(id==='footballPads')b.ball(bone(s)+'Arm',c,223*s,1412,0,132,104,135)
  }
  if(medieval||ceramic){
    for(const s of sides)b.patch(chest,tint(c,1+s*.1),[[0,1420,119],[s*176,1376,d+2],[s*199,1265,d],[0,1158,d+53],[0,1301,d+70]])
    for(let i=0;i<3;i++)b.loft(chest,tint(c,.85+i*.11),[[y+i*49,w+13,d+24],[y+52+i*49,w+6,d+9]],12,.64)
    if(ceramic){
      b.box(chest,black,0,1303,d+68,92,57,19)
      b.box(chest,0xb58144,0,1303,d+79,54,21,8)
    }
  }else if(id==='lamellar'){
    for(let k=0;k<8;k++)b.loft(chest,k%2?c:dark,[[y+k*57,w+41,d+35],[y+k*57+51,w+26,d+19]],12,.5)
    for(const s of [-3,-1,1,3])b.tube(chest,gold,[[s*43,929,d+33],[s*42,1339,d+39]],6)
  }else if(id==='scrapPlate'){
    for(const s of sides){
      b.box(chest,s===1?c:metal,s*71,1181,d+30,197,287,37,0,.12*s,s*.29)
      for(const x of [35,115])b.ball(chest,black,x*s,1288,d+58,11,11,9)
    }
  }else{
    b.box(chest,dark,0,1281,d+18,w*1.64,162,32)
    b.box(chest,id==='vest'?cream:c,0,1318,d+39,w*1.12,46,9)
    for(let i=0;i<3;i++)b.box(chest,tint(c,1.26),0,1265-24*i,d+39,w*1.42,12,13)
    if(id==='heavyPlate'||id==='plateCarrier')for(const x of [-103,0,103])pouch(b,chest,c,x,1112,d+45)
  }
}
function pouch(b,j,c,x,y,z){
  b.box(j,tint(c,.73),x,y,z,88,143,68)
  b.box(j,c,x,y+42,z+24,91,68,38)
  if(!b.lod)b.box(j,black,x,y+14,z+46,17,24,9)
}
function pad(b,g,s){
  const {id,color:c}=g,[y,w,n]=padding[id],arm=y>800,upper=y>1200
  const j=bone(s)+(arm?'Arm':'Leg'),x=s*(upper?236:arm?288+(1110-y)*.3:99),z=arm?0:56
  if(id==='sode'||id==='scrapShoulder'){
    for(let k=0;k<n;k++)b.box(j,k%2?tint(c,.73):c,x+s*(29+k*13),y+50-k*47,0,116,63,234,0,0,.19*s)
    return
  }
  if(upper||y===1110||y>480&&y<600)b.ball(j,c,x,y,z,w,w*.94,w*1.13)
  const span=upper?154:arm?159:226
  for(let k=0;k<n;k++){
    const dy=span/n*k-.51*span,t=(upper?1.06:1)+.09*k
    const u=x-(arm?dy*.29*s:0)
    b.loft(j,k%2?c:tint(c,.84),[[y+dy,w*t,w*t+14,u,z*.34],[y+dy+span/n*.94,w*t-6,w*t+7,u,z*.34]],10,.79)
  }
}
const belts={belt:34,liftingBelt:83,blackBelt:49,sash:81,championship:110,dutyBelt:54,toolBelt:68,webbing:67}
function belt(b,g){
  const {id,color:c}=g,h=belts[id]
  const pad=id==='belt'?4:id==='liftingBelt'?6:9
  const heavy=id==='championship',dark=tint(c,.61)
  const edge=(y,col=c,lip=0)=>[y,167+pad-(y-990)*.16+lip,119+pad-(y-990)*.104+lip,0,-1,col]
  const low=990-h/2,high=990+h/2
  b.loft(hip,c,[edge(low,dark),edge(low+4,c,2),edge(990),edge(high-4,c,2),edge(high,dark)],26,.954,0)
  const z=121+pad
  if(id==='sash'||id==='blackBelt'){
    for(const s of sides)b.tube(hip,c,[[0,1004,z],[s*32,960,z+16],[s*89,781+s*24,z+35]],22)
  }else if(heavy){
    b.loft(hip,gold,[[943,31,13,0,z],[957,78,19,0,z],[1023,78,19,0,z],[1038,34,13,0,z]],12,.89)
    b.ball(hip,dark,0,992,z+15,36,36,7,12)
    b.ball(hip,gold,0,992,z+19,26,26,7,12)
  }else{
    const half=Math.min(h*.51,29),w=half+11
    b.tube(hip,metal,[[-w,990-half,z+3],[w,990-half,z+3],[w,990+half,z+1],[-w,990+half,z+1],[-w,990-half,z+3]],3.5)
    b.tube(hip,metal,[[-w-2,990,z+5],[6,990,z+7]],2.4)
    if(!b.far){
      b.box(hip,dark,w+16,990,z-4,11,h+4,12)
      for(let k=1;k<=3;k++)b.ball(hip,dark,-w-k*15,990,z-k*3.3,3.1,3.1,3.1,5)
    }
  }
  if(['webbing','dutyBelt','toolBelt'].includes(id))for(const s of sides){
    pouch(b,hip,c,s*151,939,111)
    if(id==='webbing')b.tube(chest,c,[[s*87,999,174],[s*129,1370,159],[s*125,1443,46],[s*118,1349,-142],[s*139,958,-131]],21)
  }
}
function neck(b,g){
  const {id,color:c}=g
  const cord=(r,...pts)=>b.tube(chest,c,pts,r)
  if(['scarf','gorget','priestCollar','ruff'].includes(id)){
    const r=id==='priestCollar'?86:id==='scarf'?125:161
    b.loft(chest,c,[[1408,r+11,r+2],[1448,r,r],[1496,r*.81,r*.87]],16,.9)
    if(id==='ruff')for(let k=0;k<15;k++)b.ball(chest,c,Math.sin(k*.419)*152,1436,Math.cos(k*.419)*153,52,54,42,7)
    if(id==='scarf'){b.flex=.54;cord(31,[64,1447,107],[101,1369,167],[96,1133,170])}
    if(id==='priestCollar')b.box(chest,cream,0,1442,106,48,39,26)
  }else if(id==='tie'||id==='cravat'){
    const w=id==='tie'?27:52
    b.flex=.09
    const path=[1403,1375,1333,1285,1244,1199,1155,1105,1091]
    const rows=path.map(y=>[-1,0,1].map(k=>{
      const x=k*(y===1091?1:14+(w-14)*(1403-y)/298)
      const i=b.add(chest,c,...onChest(b,x,y,5+(k===0?3:0)))
      b.normals[i].set(k*.19,0,1).normalize()
      return i
    }))
    for(let r=1;r<rows.length;r++)b.join(rows[r],rows[r-1],true)
    b.box(chest,c,...onChest(b,0,1402,7),32,34,19,0,0,.76)
  }else if(id==='bowTie'){
    b.loft(chest,cream,[[1406,113,123],[1442,88,98],[1481,79,84]],14,.83,0)
    for(const s of sides){
      b.patch(chest,cream,[[0,1432,116],[s*66,1468,65],[s*105,1414,86],[s*61,1382,126]])
      b.ball(chest,c,42*s,1426,133,41,30,27,7)
    }
    b.box(chest,tint(c,.77),0,1426,136,30,40,52)
  }else if(id==='medal'){
    b.box(chest,0xa94a39,104,1324,165,45,67,11)
    b.ball(chest,gold,104,1282,173,32,35,8)
  }else{
    b.flex=.05
    const y=id==='pearls'?1366:id==='lanyard'?1167:1314
    if(b.close&&b.base&&b.neckRim&&!b.crowd&&!b.person.loss)fitNecklace(b,g,y)
    else{
      const line=Array.from({length:21},(_,i)=>{
        const t=(i-10)/10
        return onChest(b,66*t,y+(1469-y)*Math.abs(t)**1.47,4)
      })
      // Return behind the neck on coarser and detached garments too.
      const steps=b.close?10:6
      const radius=74+9*(b.person.physique.neck-1)
      for(let i=0;i<=steps;i++){
        const a=(Math.PI+.44)*i/steps-.22
        line.push([radius*Math.cos(a),1477-1.8*Math.sin(a),-7-66*Math.sin(a)])
      }
      cord(id==='silverChain'?2.3:3,...line,line[0])
      if(id==='pearls')for(const point of line)b.ball(chest,c,...point,5,5,5,5)
    }
    if(id==='cross'){
      b.box(chest,c,...onChest(b,0,y-29,6),7,61,7)
      b.box(chest,c,...onChest(b,0,y-22,6),33,7,7)
    }
    if(id==='lanyard'){
      b.box(chest,cream,...onChest(b,0,y-48,11),69,95,7)
      b.box(chest,c,...onChest(b,0,y-25,16),51,33,8)
    }
  }
  b.flex=0
}
const misc={
  watch(b,c){
    b.loft('LeftForeArm',black,[[876,45,49,357,17],[911,47,51,347,13]],10)
    b.box('LeftForeArm',c,388,893,34,16,43,44,0,0,.26)
  },
  holster(b,c){
    b.box('RightUpLeg',c,-183,803,52,77,203,107,0,0,-.17)
    b.box('RightUpLeg',black,-203,927,39,59,103,69,0,0,-.25)
  },
  pouches(b,c){for(const x of [-103,0,103])pouch(b,hip,c,x,944,174)},
  radio(b,c){
    b.box(chest,c,-152,1297,177,75,146,54)
    b.box(chest,0x699b8b,-152,1328,208,57,32,9)
    b.tube(chest,black,[[-177,1358,166],[-191,1513,158]],6)
  }
}
export function accessories(b,g){
  if(stageExtras[g.id])return stageExtras[g.id](b,g)
  if(plates[g.id])armour(b,g)
  else if(padding[g.id]){for(const s of sides)if(onSide(g,s))pad(b,g,s)}
  else if(belts[g.id])belt(b,g)
  else if(misc[g.id])misc[g.id](b,g.color)
  else neck(b,g)
}
export const accessoriesIds=[...Object.keys(stageExtras),...Object.keys(plates),...Object.keys(padding),...Object.keys(belts),
  ...Object.keys(misc),'tie','bowTie','lanyard','scarf','cravat','gorget','ruff','priestCollar','silverChain','cross','medal','pearls']
