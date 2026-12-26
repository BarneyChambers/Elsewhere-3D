import {mix} from '../infected-form.js'
import {limit} from './tailor.js'

// Atlas scan lines in pixels, with a few pixels of inset for mipmaps.
// Each line follows the actual edges of the panel. The vertical parameter
// runs from the neckline to the hem, or the waistband to the ankle.
const panels={
  jersey:[[60,65,321],[138,73,311],[206,82,300],[259,90,290],[313,87,296],[381,80,298],[456,67,310]],
  rib:[[101,494,655],[158,459,692],[210,470,679],[291,479,670],[374,465,685],[463,452,696]],
  uniform:[[82,827,1103],[150,845,1085],[212,855,1076],[295,857,1072],[407,847,1081],[452,862,1066]],
  hide:[[73,1215,1492],[157,1212,1496],[252,1217,1487],[316,1232,1477],[417,1223,1485],[459,1222,1484]],
  back:[[518,153,241],[552,67,327],[664,86,303],[738,96,290],[820,93,289],[912,72,310],[981,63,317]],
  denim:[[493,524,626],[548,518,626],[606,515,623],[692,519,616],[754,523,607],[809,524,600],[890,523,607],[947,524,602],[1009,525,600]],
  pocket:[[494,906,1010],[551,901,1014],[624,906,1013],[724,916,1004],[829,912,1000],[937,907,998],[1009,921,992]],
  sleeve:[[538,1339,1438],[592,1302,1430],[682,1286,1396],[756,1261,1366],[802,1256,1347],[884,1272,1356],[945,1290,1362],[993,1308,1362]],
  satin:[[1100,54,350],[1160,67,344],[1255,86,319],[1344,91,303],[1430,88,303],[1491,76,314]],
  wrap:[[1077,447,705],[1160,447,701],[1216,444,709],[1293,463,686],[1351,475,671],[1438,456,695],[1517,429,717]],
  fleece:[[1104,841,1090],[1180,824,1104],[1300,840,1076],[1418,820,1091],[1516,828,1090]],
  formal:[[1101,1220,1489],[1200,1224,1470],[1330,1237,1461],[1461,1229,1465],[1509,1223,1489]]
}
// The second sheet occupies the right half of the same atlas.
const tailoring={
  corset:[[60,53,319],[103,43,342],[156,56,321],[217,78,306],[269,86,296],[321,74,305],[385,48,330],[432,56,327],[457,149,241]],
  poplin:[[48,515,664],[97,450,734],[189,463,725],[265,483,705],[318,490,692],[361,499,684]],
  sport:[[97,876,1063],[146,865,1075],[209,868,1070],[272,884,1057],[335,866,1072],[403,852,1092],[457,841,1100]],
  knit:[[54,1277,1425],[131,1236,1464],[214,1236,1473],[314,1254,1449],[412,1246,1451],[422,1294,1408]],
  vest:[[531,138,257],[580,66,323],[672,55,328],[722,44,341],[799,53,327],[922,39,346],[972,37,344]],
  pleats:[[599,469,695],[633,463,708],[708,440,733],[807,417,753],[883,398,775],[917,465,687]],
  cutoff:[[627,850,1144],[687,836,1166],[766,818,1182],[828,810,1192],[845,839,1173]],
  boot:[[516,1308,1418],[560,1315,1411],[690,1335,1405],[820,1330,1393],[873,1333,1395],[907,1326,1400]]
}
const cuts={
  jersey:'tee graphicTee tankTop thermal jumper jersey scrubTop tunic',
  knit:'cardigan',
  vest:'highVis openVest openTurnout',
  sport:'rescueSwimsuit orbitSuit wetsuit powerSuit mankini scaleBikiniTop furBikiniTop',
  corset:'pirateCorset catLeotard bunnyLeotard devilLeotard angelMini velvetMini',
  poplin:'ranchCrop patrolCrop nurseMini',
  rib:'tank stringer',
  uniform:'rolledShirt dressShirt workShirt flannel uniformShirt hawaiian polo coveralls flightSuit prisonSuit',
  hide:'bikerJacket designerJacket',
  fleece:'hoodie fleece parka skiJacket',
  formal:'blazer tuxedo dressJacket',
  satin:'satinShirt blouse'
}
const fronts=Object.fromEntries(Object.entries(cuts).flatMap(([key,names])=>names.split(' ').map(name=>[name,key])))
export function frontPanel(id,female){
  const panel=fronts[id]
  return panel==='satin'&&female?'wrap':panel||'jersey'
}
export function printPanel(b,index,name,u,t){
  if(b.far)return
  const other=tailoring[name]
  const rows=other||panels[name]
  const v=mix(rows[0][0],rows.at(-1)[0],limit(t))
  let r=1
  while(v>rows[r][0])r++
  const [a,l,h]=rows[r-1],[d,x,z]=rows[r]
  const f=(v-a)/(d-a)
  b.print(index,(other?1536:0)+mix(mix(l,x,f),mix(h,z,f),limit(u)),v)
}

// A lined shell gathers at the waist. Stay clear of the tight jersey
// waistband and carry the slack back out over the thighs. Use an arc
// around the flanks so the grain meets at the same pitch on both sides.
export function shellPrint(b,index,u,side,across,y,hem,back,oilskin,lip){
  const x=lip?side*.16:mix(2*u-1,side,.26)
  const width=.92-.06*back*across
  // The back panel is cut on a small bias. Hold the shared side
  // texels still, without mirroring every diagonal fold across them.
  const bias=.61*back*across*(1-across)**2
  if(!oilskin){
    const t=(1466-y)/(1466-hem)
    printPanel(b,index,'jersey',.5+.5*x*width,.02+(.58+.073*across-.018*side-bias)*t)
    return
  }
  // Use a continuous grain down the longer coat. Folding the swatch
  // back up at the waist mirrors the darkest creases into black rings.
  if(b.hero||b.performance){
    const t=(1466-y)/(1466-hem)
    printPanel(b,index,'jersey',.5+.5*x*width,.023+(.53-.051*side-.018*across-bias)*t)
    return
  }
  const waist=962,tail=limit((waist-y)/(waist-hem))
  const pinch=.596+.042*across-.039*side-.032*back*across-bias
  const course=y<waist?mix(pinch,.159+.044*side,tail):mix(.024,pinch,(1466-y)/(1466-waist))
  printPanel(b,index,'jersey',.5+x*width*(.5-.11*tail)+.03*tail,course)
}
