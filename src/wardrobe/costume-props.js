import {tint} from './tailor.js'
import {bone,onSide,sides} from './patterns.js'
import {attach} from './luggage.js'

const skull='Head',hips='Hips',chest='Spine02'
const ink=0x211f26,ivory=0xffefd2,pink=0xe7a3ab,gold=0xe6b048,pearl=0xfaf5e9,
  leather=0x674230,ruby=0xc52c32,silver=0xbfc8cc,jade=0x7bedad

// Dimensions in the same millimetre bind frame as the base head and body.
// Keep a rigid root at the headband, with motion on the tips only.
function band(b,c){
  b.tube(skull,c,[[-88,1644,-17],[-90,1717,0],[-51,1760,5],[0,1772,9],
    [51,1760,5],[90,1717,0],[88,1644,-17]],10,7)
}
function loop(b,j,c,x,y,z,w,h,r,n=14){
  const count=b.far?8:n
  b.tube(j,c,Array.from({length:count+1},(_,i)=>{
    const t=2*Math.PI*i/count
    return [x+w*Math.sin(t),y+h*Math.cos(t),z]
  }),r)
}
function bell(b,j,x,y,z,r){
  b.ball(j,gold,x,y,z,r,r,r,8)
  if(!b.close)return
  b.loft(j,0xffda70,[[y-4,r+1,r+1,x,z],[y+3,r+1,r+1,x,z]],10,1,0)
  b.ball(j,leather,x,y-r*.47,z+r*.86,r*.21,r*.27,r*.12,6)
}
function bunnyEars(b,c){
  band(b,c)
  for(const s of sides){
    const bend=s===1?31:-7,tip=1966-13*s
    b.flex=.32
    b.loft(skull,c,[[1742,17,18,s*49,3],[1811,40,25,s*62,2],
      [1887,44,19,s*77,7],[tip-17,27,15,s*(80+bend),17],[tip,9,6,s*(88+bend),26]],12)
    b.loft(skull,pink,[[1776,6,5,s*54,21],[1827,22,7,s*66,23],[1884,25,7,s*77,22],
      [tip-30,9,6,s*(79+bend),28]],10)
  }
}
function catEars(b,c){
  band(b,c)
  for(const s of sides){
    b.loft(skull,c,[[1711,54,33,s*73,0],[1757,53,29,s*78,3],[1837,4,5,s*105,1]],8,.75)
    b.loft(skull,pink,[[1734,32,8,s*77,30],[1754,27,8,s*81,31],[1811,4,4,s*100,14]],8)
  }
}
function devilHorns(b,c){
  band(b,ink)
  for(const s of sides){
    b.loft(skull,c,[[1728,44,39,s*67,6],[1767,43,38,s*82,0],[1817,30,29,s*114,-4],
      [1866,17,18,s*117,1],[1907,2,3,s*94,16]],11)
    if(!b.far)b.loft(skull,tint(c,.69),[[1753,48,41,s*79],[1765,47,40,s*83]],12,1,0)
  }
}
function antennae(b,c){
  band(b,c)
  for(const s of sides){
    b.flex=.58
    b.tube(skull,ink,[[46*s,1757,1],[59*s,1824,6],[101*s,1887,12],[149*s,1904,14]],8)
    b.ball(skull,c,s*149,1904,14,37,37,37)
    b.ball(skull,jade,s*149,1904,40,26,26,16)
    if(b.close)b.ball(skull,pearl,s*143,1913,56,6,7,4)
  }
}
function halo(b,c){
  b.tube(skull,gold,[[0,1731,-63],[0,1801,-122],[0,1837,-130]],4)
  const n=b.count(28,18,12)
  b.tube(skull,c,Array.from({length:n+1},(_,i)=>{
    const a=i*Math.PI*2/n
    return [146*Math.sin(a),1861+25*Math.cos(a),132*Math.cos(a)]
  }),12,8)
}
function moustache(b,c){
  // Upper lip, then two raised tips tapering towards the cheeks.
  for(const s of sides){
    b.loft(skull,c,[[1572,9,5,s*37,91],[1582,23,9,s*25,98],
      [1590,22,9,s*19,104],[1598,9,5,s*13,104]],10)
    b.tube(skull,c,[[s*24,1585,105],[s*43,1580,95],[s*56,1583,83],[s*62,1594,75]],5)
    if(b.close)b.tube(skull,tint(c,1.42),[[s*11,1590,114],[s*29,1587,110],[s*43,1583,100]],1.5)
  }
}
function nunVeil(b,c){
  b.loft(skull,pearl,[[1662,96,122,0,-4],[1714,93,121,0,-8],[1754,63,71]],16,.85)
  b.loft(skull,c,[[1705,119,155,0,-22],[1758,107,135,0,-22],[1795,54,83,0,-14]],16)
  b.loft(skull,c,[[1491,158,73,0,-103],[1644,122,66,0,-110],[1738,102,63,0,-94]],14)
  for(const s of sides){
    b.loft(skull,c,[[1450,69,114,s*121,-46],[1567,47,112,s*94,-39],
      [1655,29,104,s*92,-27],[1726,32,98,s*76,-24]],11)
    b.tube(skull,pearl,[[s*86,1688,64],[s*77,1632,36],[s*73,1573,44],[s*40,1535,57],[0,1524,62]],9)
  }
  const mark=b.rig.length
  b.flex=.38
  b.loft(chest,c,[[1092,191,34,0,-182],[1287,203,46,0,-155],[1462,180,71,0,-108],
    [1601,117,68,0,-98]],16,.8)
  attach(b,mark,'Spine')
}
function eyePatch(b,c){
  b.tube(skull,c,[[-60,1611,-88],[-82,1617,-45],[-83,1621,24],[-42,1639,103],
    [25,1662,112],[83,1696,29],[79,1697,-46],[55,1689,-105],[-7,1656,-129],[-60,1611,-88]],6)
  b.loft(skull,c,[[1609,11,6,-41,99],[1622,30,12,-40,97],[1658,34,13,-40,97],[1665,28,11,-42,95]],10,.67)
  if(b.close)b.tube(skull,tint(c,1.95),[[-67,1628,103],[-43,1613,108],[-21,1627,107]],2)
}
function tricorn(b,c){
  b.loft(skull,c,[[1664,111,127],[1767,105,112],[1801,73,79]],14)
  b.loft(skull,ruby,[[1727,110,122],[1744,111,120]],14,1,0)
  // A triangular brim turned up in three scallops around the crown.
  for(let i=0;i<3;i++){
    const angle=i*2*Math.PI/3
    const v=(x,y,z)=>[x*Math.cos(angle)+z*Math.sin(angle),y,z*Math.cos(angle)-x*Math.sin(angle)]
    const lip=[v(-226,1811,130),v(-131,1776,148),v(0,1758,153),v(131,1776,148),v(226,1811,130)]
    const low=[v(-149,1672,86),v(-83,1669,118),v(0,1661,133),v(83,1669,118),v(149,1672,86)]
    for(let j=0;j<4;j++)b.patch(skull,c,[low[j],low[j+1],lip[j+1],lip[j]])
    b.tube(skull,gold,lip,7)
  }
  b.ball(skull,gold,-102,1715,139,28,28,14)
  if(!b.far){
    for(const s of sides)b.tube(skull,ivory,[[-43*s,1683,145],[43*s,1737,158]],5)
    b.ball(skull,ivory,0,1718,155,22,22,14,8)
    for(const s of sides)b.ball(skull,ink,9*s,1719,167,5,7,4,6)
  }
  b.flex=.48
  b.loft(skull,ivory,[[1712,6,9,-102,118],[1813,31,13,-157,77],[1881,19,10,-237,27],
    [1897,2,3,-289,7]],10)
  b.tube(skull,leather,[[-103,1715,132],[-149,1807,93],[-218,1868,51]],4)
}
function hornedHelm(b,c){
  b.loft(skull,c,[[1651,118,144],[1716,113,134],[1781,81,94],[1815,25,45]],16)
  b.loft(skull,leather,[[1648,121,149],[1687,121,146]],16,1,0)
  b.tube(skull,gold,[[0,1648,149],[0,1709,139],[0,1774,102],[0,1816,25],[0,1814,-36],[0,1759,-113]],9)
  for(const s of sides){
    b.loft(skull,ivory,[[1693,46,42,110*s],[1714,64,58,134*s],[1747,53,51,180*s],
      [1800,34,33,213*s],[1861,16,18,215*s],[1916,2,2,193*s,-2]],12)
    b.tube(skull,gold,[[s*84,1726,0],[s*132,1727,0]],63,12)
    b.loft(skull,leather,[[1557,24,43,s*91,-11],[1612,30,78,s*92,-19],[1673,29,82,s*88,-9]],10)
    if(!b.far)for(const x of [39,82])b.ball(skull,gold,x*s,1666,144-x*x*.006,8,8,8,6)
  }
}
function laurel(b,c){
  for(const s of sides){
    const path=Array.from({length:10},(_,i)=>{
      const t=i*.313
      return [s*95*Math.sin(t),1691+23*i/9,-119*Math.cos(t)]
    })
    b.tube(skull,c,path,6)
    for(let i=1;i<path.length;i++){
      const [x,y,z]=path[i],t=i*.313,lean=i%2?1:-1
      const dx=s*Math.cos(t),dz=Math.sin(t)
      const tip=[x+41*dx,y+30+24*lean,z+41*dz]
      const peak=[x+21*dx+s*7,y+15+12*lean,z+23*dz]
      b.patch(skull,c,[[x,y,z],[x+8*dx,y+38+12*lean,z+8*dz],tip,peak])
      b.patch(skull,tint(c,.74),[[x,y,z],peak,tip,[x+33*dx,y-4+13*lean,z+33*dz]])
    }
  }
}
function jesterHat(b,c){
  const alt=0x63387e
  b.loft(skull,c,[[1655,105,131,0,-12],[1747,113,132,0,-11],[1794,77,87]],16)
  b.loft(skull,gold,[[1654,111,126],[1675,108,132]],16,.84,0)
  for(const s of sides){
    const col=s===1?alt:c
    b.loft(skull,col,[[1721,68,88,58*s],[1807,65,76,105*s],[1855,44,48,132*s],
      [1872,23,27,181*s]],11)
    b.flex=.38
    b.loft(skull,col,[[1763,6,7,236*s],[1811,21,21,227*s],[1864,37,38,193*s],[1881,21,24,151*s]],10)
    b.ball(skull,col,s*163,1852,0,43,38,42,8)
    bell(b,skull,s*237,1741,0,26)
    b.flex=0
  }
  b.loft(skull,alt,[[1747,73,71,0,-44],[1843,57,62,0,-41],[1901,40,41,3,12],
    [1911,11,17,27,86]],10)
  bell(b,skull,27,1892,97,23)
  if(b.close)for(let i=-2;i<=2;i++)b.box(skull,ivory,42*i,1697,122-i*i*8,28,28,9,0,i*.31,.79)
}
function dinosaurHead(b,c){
  const dark=tint(c,.54)
  b.loft(skull,c,[[1498,129,137,0,-15],[1582,168,173,0,6],
    [1764,188,192,0,4],[1854,163,163,0,-4],[1913,98,113,0,-4]],16,.82)
  b.loft(skull,ivory,[[1494,106,121,0,81],[1530,148,178,0,150],[1561,151,179,0,164]],14,.68)
  b.loft(skull,0x672937,[[1552,129,129,0,162],[1666,143,157,0,153]],14,.71)
  b.loft(skull,c,[[1654,162,183,0,159],[1712,163,193,0,158],
    [1756,136,154,0,172],[1771,88,121,0,173]],14,.64)
  for(const s of sides){
    b.ball(skull,dark,s*71,1742,320,21,15,17)
    b.ball(skull,ivory,s*109,1795,145,59,65,55)
    b.ball(skull,ink,s*115,1791,191,25,37,15)
    if(b.close)b.ball(skull,pearl,s*111,1803,206,8,11,6,6)
    b.tube(skull,dark,[[s*41,1855,145],[s*106,1857,141],[s*160,1827,99]],18)
    for(let i=0;i<3;i++){
      const z=334-i*i*7,x=s*(20+i*42)
      b.loft(skull,ivory,[[1601-i*7,2,3,x,z],[1662,19,19,x,z]],6)
      if(!b.far)b.loft(skull,ivory,[[1553,15,14,x,z-9],[1592,2,3,x,z-7]],6)
    }
  }
  for(const [y,z] of [[1802,-129],[1865,-52],[1895,21]])
    b.loft(skull,dark,[[y,28,56,0,z],[y+99,3,4,0,z-54]],7)
}

function handcuffs(b,c){
  b.box(hips,leather,134,978,101,56,87,32,0,.43,.09)
  b.flex=.26
  for(const s of sides){
    const x=143+s*38,y=924+(s<0?0:-89),z=158-s*27
    loop(b,hips,c,x,y,z,41,45,8)
    b.box(hips,c,x-s*33,y+29*s,z,38,27,20,0,0,-.48)
    if(b.close)b.ball(hips,ink,x-s*33,y+29*s,z+11,4,6,3,6)
  }
  b.tube(hips,c,[[133,897,185],[143,882,157],[149,865,134]],6)
}
function whistle(b,c){
  b.tube(chest,lemonCord,[[-66,1454,27],[-72,1394,135],[0,1232,162],
    [72,1394,135],[66,1454,27]],5)
  b.flex=.24
  loop(b,chest,silver,0,1226,165,12,14,3,10)
  b.box(chest,c,0,1187,174,31,55,26,-.27)
  b.tube(chest,c,[[-29,1166,188],[29,1166,188]],23,12)
  b.box(chest,ink,0,1182,204,29,9,6)
}
const lemonCord=0xffdb54
function catCollar(b,c){
  b.loft(chest,c,[[1453,68,75,0,3],[1459,79,76,0,2],[1490,77,74,0,2]],16)
  for(const x of [-46,-24,24,46])b.ball(chest,gold,x,1474,79-x*x*.007,5,6,5,6)
  loop(b,chest,gold,0,1444,81,16,19,4,10)
  bell(b,chest,0,1419,112,19)
}
function goldTorque(b,c){
  const path=Array.from({length:17},(_,i)=>{
    const t=i*.357-2.856
    return [97*Math.sin(t),1444-39*Math.sin(t*.5)**2,-130*Math.cos(t)]
  })
  b.tube(chest,c,path,14,8)
  for(const p of [path[0],path[16]]){
    b.ball(chest,c,...p,22,22,22,8)
    b.ball(chest,ruby,p[0],p[1],p[2]+20,9,9,6,6)
  }
}
function goldCuffs(b,c){
  for(const s of sides)if(onSide(b.g,s)){
    const j=bone(s)+'ForeArm'
    b.loft(j,c,[[867,49,55,360*s,19],[879,53,57,356*s,16],
      [947,57,62,335*s,4],[958,61,65,331*s,0]],12)
    b.box(j,ruby,s*344,914,65,31,31,11,-.18,0,.77)
    if(!b.far)for(const y of [874,948]){
      const x=s*(362-(y-860)*.296),z=20-(y-860)*.2,w=y>900?62:54
      b.loft(j,tint(c,1.18),[[y-5,w,w+6,x,z],[y+5,w,w+6,x,z]],12,1,0)
    }
  }
}
function dinoClaws(b,c){
  for(const s of sides)if(onSide(b.g,s)){
    const j=bone(s)+'Hand'
    for(const k of [-1,0,1]){
      const z=31+44*k,x=396*s
      b.ball(j,c,x,750,z,38,55,30,8)
      b.loft(j,ivory,[[624+11*k*k,3,5,x-41*s,z+23],[657,14,16,x-12*s,z+15],
        [703,22,21,x+9*s,z+6],[734,17,19,x,z]],8)
    }
  }
}
function bells(b,c){
  b.loft(chest,c,[[1402,163,129],[1454,90,97],[1476,74,84]],16,.85)
  const n=b.far?6:12
  for(let i=0;i<n;i++){
    const a=i*Math.PI*2/n
    const at=(u,y,r,d)=>[r*Math.sin(u),y,d*Math.cos(u)]
    const tip=at(a,1330,202,164)
    b.patch(chest,i%2?0x673e83:c,[at(a-.32,1415,157,127),at(a+.32,1415,157,127),tip])
    if(!b.far)bell(b,chest,...tip,15)
  }
}

// Looped tails are anchored at the sacrum. Sway increases towards the
// tip so the attachment follows the hips in a roll or fall.
function tail(b,c,path,r){
  for(let i=1;i<path.length;i++){
    b.flex=.83*i/path.length
    b.tube(hips,c,path.slice(i-1,i+1),r,8)
    if(i<path.length-1&&!b.far)b.ball(hips,c,...path[i],r,r,r,7)
  }
}
function bunnyTail(b,c){
  b.flex=.21
  b.ball(hips,c,0,904,-167,91,87,81,12)
  if(b.close)for(let i=0;i<8;i++)b.ball(hips,tint(c,1+i%3*.033),62*Math.sin(i*.786),904+58*Math.cos(i*.786),-213,28,31,29,7)
}
function devilTail(b,c){
  tail(b,c,[[0,945,-93],[-52,869,-249],[-139,714,-323],[-320,615,-335],
    [-482,687,-311],[-563,832,-269],[-545,958,-216]],17)
  b.loft(hips,c,[[921,79,23,-552,-226],[979,64,29,-534,-197],
    [1114,3,6,-467,-152]],8,.78)
  for(const s of sides)b.loft(hips,c,[[866,3,5,-565+s*89,-239],[942,23,18,-552+s*58,-218]],7)
}
function catTail(b,c){
  const p=[[0,917,-91],[51,892,-237],[223,788,-316],[391,798,-345],
    [504,908,-327],[521,1102,-297],[467,1171,-257],[404,1157,-231]]
  tail(b,c,p,28)
  b.ball(hips,c,...p.at(-1),31,32,30,8)
}
function dinoTail(b,c){
  b.flex=.49
  b.loft(hips,c,[[398,15,18,536,-720],[435,51,93,493,-661],[511,84,143,392,-548],
    [626,115,158,254,-437],[777,139,169,101,-296],[929,121,97,0,-146]],14)
  for(const [x,y,z] of [[23,925,-202],[101,819,-330],[205,736,-441],[317,644,-520],[423,570,-611]]){
    b.loft(hips,tint(c,.58),[[y-68,33,68,x,z],[y+44,4,5,x+4,z-71]],6)
  }
}
function rescueFloat(b,c){
  b.tube(chest,ink,[[-151,1314,-178],[-126,1444,-62],[-102,1454,61],
    [-42,1333,151],[133,1078,131],[178,1033,30],[198,1069,-166]],15)
  const mark=b.rig.length
  b.loft(chest,c,[[781,29,29,262,-199],[856,87,58,213,-199],[1434,104,62,-144,-199],
    [1530,86,52,-199,-199],[1591,28,28,-229,-199]],12,.65)
  for(const s of sides){
    b.tube(chest,c,[[-108+s*73,1401,-200],[-99+s*131,1379,-200],
      [113+s*134,1021,-200],[141+s*68,986,-200]],18)
    const x=-136*s,y=1181+220*s
    b.box(chest,pearl,x,y,-251,191,37,23,0,0,.55)
  }
  b.box(chest,pearl,-5,1180,-264,98,29,8,0,0,.55)
  b.box(chest,pearl,-5,1180,-264,29,98,8,0,0,.55)
  attach(b,mark,'Spine01')
}
function featherWings(b,c){
  const mark=b.rig.length
  b.box(chest,gold,0,1324,-123,153,124,66)
  for(const s of sides){
    const spine=[[0,1255,-141],[154*s,1430,-193],[293*s,1663,-224],[451*s,1762,-267]]
    b.tube(chest,tint(c,.83),spine,51,10)
    b.loft(chest,c,[[992,41,37,s*131,-183],[1156,134,74,s*174,-188],
      [1420,177,97,s*234,-222],[1628,122,83,s*326,-252],[1778,37,31,s*434,-269]],14)
    // Long flight feathers, then shorter overlapping coverts. Each
    // pointed vane has a raised central ridge and a contrasting root.
    for(let layer=0;layer<(b.far?1:2);layer++){
      const n=b.count(11,8,5)-2*layer
      for(let i=0;i<n;i++){
        const f=i/(n-1),root=(92+290*f)*s,tip=(266+356*f-121*layer)*s
        const y=1237+527*f,end=y-(389-138*f-131*layer),z=-235+layer*92-61*f
        const mid=(tip+root)*.5,shade=tint(c,.84+f*.13+.046*(i%2))
        b.flex=.12+f*.26
        b.loft(chest,shade,[[end,5,5,tip,z-52],[end+83,42,23,tip-20*s,z-41],
          [(y+end)*.5,56,33,mid+37*s,z-28],[y-19,61,37,root,z],[y+28,41,25,root-7*s,z]],8)
        if(b.close)b.tube(chest,tint(c,1.12),[[root,y,z+32],[mid+36*s,(y+end)*.5,z+7],[tip,end+34,z-36]],4)
      }
    }
  }
  attach(b,mark,'Spine01','Spine',.69)
}

const props={bunnyEars,bunnyTail,moustache,handcuffs,nunVeil,devilHorns,devilTail,
  featherWings,halo,catEars,catCollar,catTail,tricorn,eyePatch,hornedHelm,laurel,
  goldCuffs,goldTorque,whistle,rescueFloat,antennae,dinosaurHead,dinoClaws,dinoTail,jesterHat,bells}
export const costumeProps=Object.fromEntries(Object.entries(props).map(([id,draw])=>[id,(b,g)=>{
  draw(b,g.color)
  b.flex=0
}]))
