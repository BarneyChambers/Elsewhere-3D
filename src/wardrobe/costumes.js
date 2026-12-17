import {scale} from '../geo.js'
import {attach} from './luggage.js'

const head='Head',chest='Spine02',hip='Hips',both=[-1,1]
const ink=0x26272a,cream=0xffebaf,enamel=0xfaf2df,rose=0xd55d61,red=0xc83227,
  bark=0x593b2f,steel=0x8d999a,lemon=0xf5c621,teal=0x67d7d0

function eyes(b,j,x,y,z,r){
  for(const s of both){
    b.ball(j,enamel,s*x,y,z,r,r*1.12,r*.58)
    b.ball(j,ink,s*(x-r*.09),y,z+r*.44,r*.57,r*.74,r*.29,8)
    if(b.close)b.ball(j,enamel,s*(x-r*.09)+r*.15,y+r*.28,z+r*.72,r*.15,r*.15,r*.09,6)
  }
}
function tooth(b,x,y,z,up,size){
  const base=[y,size*.4,size*.45,x,z],tip=[y+up*size,3,3,x,z+8]
  b.loft(head,enamel,up>0?[base,tip]:[tip,base],6)
}

// The actor's armature moves the inflated legs. The tiny forelimbs
// and teeth remain attached to the costume, even on a hunched infected.
function dinosaur(b,c){
  const dark=scale(c,.57),light=scale(c,1.21)
  b.loft(chest,c,[[729,152,141,0,-33],[829,236,217,0,-22],[1029,278,261],
    [1196,267,235,0,16],[1390,225,199,0,16],[1525,183,162,0,12],[1688,162,151]],18)
  b.loft(chest,cream,[[810,113,58,0,133],[996,183,97,0,185],[1188,174,90,0,176],
    [1362,128,72,0,162],[1514,78,47,0,136]],16)
  if(!b.far)for(let i=0;i<4;i++){
    const y=942+i*108,z=[269,284,274,254][i]
    b.tube(chest,0xcfaf69,[[-121,y+14,z-23],[0,y,z],[121,y+14,z-23]],5)
  }
  b.flex=.42
  b.loft(hip,c,[[311,21,21,0,-945],[352,53,106,0,-851],[448,85,184,0,-697],
    [604,134,219,0,-499],[795,175,193,0,-282],[988,184,117,0,-176]],12)
  for(const [y,z,h] of [[521,-697,85],[663,-521,110],[814,-371,120],[989,-245,112],
    [1149,-211,123],[1292,-184,113],[1435,-157,103],[1567,-143,94]]){
    b.loft(y<950?hip:chest,dark,[[y-56,31,63,0,z],[y+26,23,48,0,z-22],[y+h,4,6,0,z-99]],6)
  }
  b.flex=0
  for(const s of both){
    const leg=s>0?'LeftUpLeg':'RightUpLeg',foot=s>0?'LeftFoot':'RightFoot'
    b.loft(leg,c,[[85,103,105,99*s],[142,118,136,106*s],[438,103,106,111*s,22],
      [589,127,137,118*s,28],[766,137,153,122*s],[880,132,132,109*s]],12)
    b.ball(foot,c,113*s,72,72,127,76,178)
    if(!b.far)for(const i of [-1,0,1])
      b.ball(foot,cream,116*s+60*i,46,222-26*Math.abs(i),30,34,65,7)
    b.tube(chest,c,[[s*164,1364,46],[s*259,1244,175],[s*239,1253,302]],61,10)
    for(const i of [-1,1])b.tube(chest,cream,[[s*234+i*19,1249,296],[s*233+i*28,1202,339]],14)
    if(!b.far)for(let i=0;i<3;i++)b.ball(chest,dark,s*258,1007+i*76,-85+i*51,20,29,35)
  }
  b.loft(head,c,[[1507,132,126,0,14],[1604,178,157,0,32],[1781,204,206,0,35],
    [1949,194,198,0,34],[2021,141,154,0,24],[2049,83,99,0,18]],16,.84)
  // Upper and lower muzzle and the visible red lining between them.
  b.loft(head,c,[[1740,189,215,0,234],[1834,192,219,0,235],
    [1901,168,192,0,232],[1921,109,137,0,229]],16,.58)
  b.loft(head,0x652c39,[[1568,162,148,0,219],[1743,182,165,0,215]],14,.62)
  b.loft(head,light,[[1506,126,138,0,195],[1549,173,201,0,213],[1584,181,209,0,217]],14,.64)
  b.ball(head,rose,0,1586,324,123,23,98)
  if(!b.far)for(let i=-3;i<=3;i++){
    tooth(b,48*i,1749,439-3*i*i,-1,63+11*(i%2))
    tooth(b,45*i,1579,413-3*i*i,1,41)
  }
  for(const s of both){
    tooth(b,133*s,1747,419,-1,94)
    b.ball(head,dark,s*89,1866,424,27,17,16)
    if(!b.far)for(let i=0;i<3;i++)tooth(b,176*s,1741,188+i*65,-1,57)
  }
  eyes(b,head,116,1954,200,69)
}
function banana(b,c){
  const shadow=scale(c,.74)
  const peel=b.loft(chest,c,[[489,33,39,0,216],[557,95,95,0,162],[725,179,165,0,68],
    [974,233,205,0,6],[1318,237,199,0,-13],[1516,208,153,0,-9],[1648,161,130]],12,.78)
  attach(b,peel[4][0]*4,'Spine01','Spine',.18)
  b.loft(hip,bark,[[456,29,27,0,238],[514,62,56,0,195]],10)
  const hood=b.rig.length
  b.loft(head,c,[[1491,186,161,0,-2],[1615,199,187,0,-3],[1784,162,146,0,-4],
    [1947,107,103,0,-60],[2050,66,67,0,-107],[2131,43,46,0,-155]],12,.72)
  b.loft(head,bark,[[2110,44,47,0,-143],[2151,47,49,0,-163],[2180,35,38,0,-164]],8,.65)
  b.ball(head,shadow,0,1682,143,153,144,73,16)
  b.ball(head,ink,0,1679,159,133,123,68,16)
  eyes(b,head,51,1708,223,30)
  b.tube(head,enamel,[[-54,1657,222],[-25,1632,222],[22,1632,222],[55,1657,222]],8)
  attach(b,hood,'Spine01','Spine',.18)
  const trim=b.rig.length
  b.ball(chest,0x316696,-81,1151,180,65,88,11)
  b.box(chest,enamel,-81,1151,191,92,23,7,0,0,.3)
  for(const s of both){
    b.tube(chest,shadow,[[s*42,531,241],[s*131,728,197],[s*167,1011,178],
      [s*171,1314,158],[s*156,1512,129]],6)
  }
  const top=b.bone('Spine01','Spine',.18)
  for(let i=trim;i<b.rig.length;i+=4)if(b.points[i/4].y>b.anchor.Spine01.y)
    b.rig.splice(i,4,...top)
  for(const s of both){
    b.flex=.67
    b.loft(chest,c,[[768,24,38,s*421,-111],[907,56,79,s*377,-46],[1148,84,107,s*319,-42],
      [1331,71,111,s*246,-34],[1395,29,94,s*181,-18]],10)
    b.patch(chest,cream,[[s*421,757,-65],[s*352,943,38],[s*275,1187,86],[s*211,1333,101],
      [s*305,1271,67],[s*414,896,14]])
    b.flex=0
  }
}
function burger(b,c){
  const shell=b.rig.length
  const leaf=0x63963b,toast=scale(c,.66)
  b.loft(chest,c,[[715,281,238],[737,372,291],[798,415,314],[882,414,321],
    [902,381,292,0,0,toast]],24)
  b.loft(chest,0x633c2b,[[885,379,291],[927,423,338],[1031,428,341],[1069,383,304]],24)
  b.loft(chest,lemon,[[1046,411,306],[1079,414,311]],12,.5)
  for(let i=0;i<6;i++){
    const a=i*Math.PI/3,s=Math.sin(a),z=Math.cos(a)
    b.patch(chest,lemon,[[424*s-99*z,1078,336*z+77*s],[424*s+103*z,1078,336*z-77*s],[451*s,949,384*z]])
    b.ball(chest,red,296*s,1117,204*z,143,45,153)
  }
  b.loft(chest,leaf,[[1158,446,356],[1201,423,343],[1239,404,312]],20,.88)
  if(!b.far)for(let i=0;i<15;i++){
    const a=i*Math.PI*2/15
    b.ball(chest,i%2?leaf:0x87a539,393*Math.sin(a),1172+17*Math.cos(i*7),305*Math.cos(a),83,42,71,7)
  }
  b.loft(chest,c,[[1207,404,338,0,0,toast],[1251,445,359],[1392,434,341],
    [1533,383,291],[1663,311,242],[1769,213,189],[1819,123,116]],24)
  eyes(b,chest,139,1545,276,88)
  b.tube(chest,ink,[[-154,1412,322],[-87,1358,346],[0,1341,349],[88,1357,346],[157,1412,323]],16)
  b.ball(chest,rose,55,1324,356,51,44,14)
  if(b.close)for(let i=0;i<29;i++){
    const angle=2.4*i,y=1644+173*((i*.31)%1),f=Math.sqrt(1-((y-1212)/620)**2)
    b.ball(chest,cream,445*f*Math.sin(angle),y,369*f*Math.cos(angle),19,11,16,6)
  }
  attach(b,shell,hip,'Spine01',.32)
}
function boxRobot(b,c){
  const edge=scale(c,.63),tape=scale(c,1.32)
  const carton=b.rig.length
  b.box(chest,c,0,1150,0,527,602,427)
  b.box(chest,edge,0,1454,0,541,23,445)
  b.box(chest,tape,0,897,0,537,50,439)
  b.box(chest,ink,0,1231,223,381,217,31)
  b.box(chest,steel,0,1231,242,351,186,19)
  b.box(chest,ink,0,1231,255,322,165,16)
  b.tube(chest,teal,[[-151,1222,272],[-92,1222,272],[-68,1267,272],[-35,1188,272],
    [11,1291,272],[42,1221,272],[148,1221,272]],8)
  for(let i=-2;i<=2;i++)b.ball(chest,[red,teal,lemon,red,teal][i+2],i*72,1023,221,25,25,21)
  for(const s of both)b.box(chest,c,s*254,795,-4,18,152,422,0,0,s*.27)
  b.box(chest,c,0,875,249,488,179,20,-.42)
  attach(b,carton,hip,'Spine01',.31)
  for(const s of both){
    const arm=s>0?'LeftArm':'RightArm'
    b.box(arm,c,259*s,1314,0,159,193,235,0,0,.26*s)
    for(let i=0;i<(b.far?2:7);i++){
      const f=i/(b.far?2:7),y=927+277*f
      b.loft(arm,steel,[[y-29,71,79,s*(345-85*f),-9],[y-9,83,88,s*(340-85*f),-11],
        [y+15,75,79,s*(336-85*f),-12]],10)
    }
  }
  b.box(head,c,0,1665,0,384,364,343)
  b.box(head,tape,0,1672,-173,66,371,8)
  b.box(head,tape,0,1850,0,66,7,352)
  b.box(head,edge,0,1512,0,394,29,352)
  for(const s of both){
    b.tube(head,steel,[[s*184,1654,0],[s*231,1654,0]],64,10)
    b.tube(head,ink,[[s*229,1654,0],[s*246,1654,0]],42,10)
    b.ball(head,ink,s*83,1714,168,68,68,34)
    b.ball(head,teal,s*83,1714,191,45,45,24)
  }
  b.box(head,ink,0,1586,173,237,58,19)
  for(let i=-3;i<=3;i++)b.box(head,steel,i*31,1586,185,14,48,9)
  b.tube(head,steel,[[0,1831,0],[0,1923,0],[72,1983,0]],11)
  b.ball(head,red,73,1984,0,46,46,46)
}
export const costumes=Object.fromEntries(Object.entries({dinosaur,banana,burger,boxRobot})
  .map(([id,draw])=>[id,(b,g)=>draw(b,g.color)]))
