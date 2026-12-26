// Fixed approaches checked against the same streamed buildings.
// Open a fresh Explore game. Visits never relocate an existing survivor.
const routes=[
  ['bell-gable','Halcyon',58552.62779,53114.24867,3.0877,-0.203,'p1/4/3/b1g7532l~aabaa/main'],
  ['stave','Halcyon',2890.51557,78502.87228,-2.521001,-0.207,'p1/0/5/b1lzqmo5~baaa/main'],
  ['parish','Halcyon',11620.55432,34829.26056,0.0552,-0.259,'p1/1/2/b1bw6vff~abbaa/main'],
  ['basilica','Halcyon',1183.58456,90911.72659,2.07236,-0.306,'p1/0/6/b1u3dvgr~aba/main'],
  ['onion','Halcyon',887.18741,89698.03328,1.7959,-0.292,'p1/0/6/b1xq028y~aaaab/main'],
  ['folded','Halcyon',32088.37154,-35.63796,2.73833,-0.288,'p1/2/0/b1c08i85~aaa/main'],
  ['friday','Salt-1XQQGTC',-107963.13976,-6644112.02806,1.9585,-0.31,'p1/-7/-423/b1g3qt64~bbaaa/main'],
  ['square-minaret','Salt-1XQQGTC',-120060.75705,-6637682.92958,0.7607,-0.269,'p0/-2/-124/b1btyadx~abaab/main'],
  ['pagoda','Elsewhere',18626.68406,13226.56333,1.1621,-0.271,'p1/1/1/b18z8quh~aaba/main'],
  ['carved-temple','Salt-1XQQGTC',13669907.47247,1506032.89972,-1.81575,-0.308,'p1/871/96/b1106sm3~ababaa/main'],
  ['observatory','Salt-1XQQGTC',-706.23387,-749.7714,0.494266,-0.14,'p0/0/0/ward/2m~baaba/main'],
  ['ateliers','Salt-1XQQGTC',372236.58606,1155647.82986,-1.291116,-0.14,'p0/7/22/be8rq7d~bbbbabab/main'],
  ['conservatoire','Salt-1XQQGTC',568.38982,481.39821,1.3079,-0.1618,'p0/0/0/ward/39~ab/main'],
  ['botanical','Salt-1XQQGTC',-121358.72256,-6638743.30684,2.96066,-0.119,'p0/-2/-124/b13v34ql~bbbb/main'],
  ['emergency','Halcyon',2168.15395,113906.16869,-0.5638,-0.1915,'p1/0/7/b13hq1pz~bbab/main'],
  ['children','Halcyon',47504.52704,68417.83063,0.289168,-0.1774,'p1/3/4/b1wdg5vd~abbaa/main'],
  ['practice','Halcyon',-96.01877,178.22258,2.1491,-0.3495,'p0/0/0/ward/2l~abaabba/lot1-2'],
  ['dental','Halcyon',128.02613,440.19175,0.7266,-0.3489,'p0/0/0/ward/2l~aabaaa/lot5-2'],
  ['optician','Halcyon',500.55332,-614.50709,-0.3047,-0.2782,'p0/0/0/ward/3a~abb/lot3-11'],
  ['chemist','Salt-1XQQGTC',-624.0993,-671.99075,-2.28466,-0.35,'p0/0/0/ward/2l~bbaab/lot6-9'],
  ['reading','Halcyon',1467.50512,127.19182,-0.5109,-0.323,'p0/0/0/ward/40~abbbbaaab/lot3-0'],
  ['cinema','Halcyon',620.85863,948.73201,0.1037,-0.323,'p0/0/0/ward/49~bbaaab/lot2-1'],
  ['courthouse','Halcyon',1931.76763,242.08171,1.7508,-0.323,'p0/0/0/ward/40~baaaabab/lot5-2'],
  ['planetarium','Halcyon',736.24403,-360.5014,-0.4357,-0.323,'p0/0/0/ward/3a~aaba/lot4-1'],
  ['aquarium','Halcyon',-41.42586,2030.2105,-0.7791,-0.323,'p0/0/0/ward/2m~babbbbaa/lot6-2'],
  ['studio','Salt-1XQQGTC',-327.63775,1059.45331,-2.0052,-0.323,'p0/0/0/ward/35~bbbaaaaab/lot3-0'],
  ['art-house','Survey-ae7c4dfd',-765.41397,-1514.18541,2.3201,-0.2364,'p0/0/0/ward/4n~ababbbab/lot3-9'],
  ['pottery','Hollow-18PWFT0',1719.56066,-812.20916,1.4713,-0.323,'p0/0/0/ward/ll~bbaaaab/lot3-1'],
  ['bath','barney',-1098.93967,-134.48558,1.2979,-0.323,'p0/0/0/ward/56~babbbbb/lot4-1'],
  ['theatre','Elsewhere 3D',-635.29773,579.27499,-0.5233,-0.323,'p0/0/0/ward/1z~bababa/lot2-1'],
  ['gymnasium','Ash-3RZBLT',-22.51845,159.45585,-1.582,-0.323,'p0/0/0/ward/3d~babbababa/lot3-1'],
  ['climbing','barney',1952.83985,370.75954,-0.4491,-0.323,'p0/0/0/ward/3w~bbbbbbbbaba/lot4-2'],
  ['boxing','Halcyon',-197.15473,-1410.01931,-1.03634,-0.207,'p0/0/0/ward/2z~bbaaabaab/lot0-3'],
  ['bowling','Halcyon',1228.11445,-810.54401,2.7549,-0.323,'p0/0/0/ward/4a~bbbaaabbab/lot7-0'],
  ['dance','Hollow-18PWFT0',-950.92445,-232.09611,-0.28,-0.2448,'p0/0/0/ward/lj~b/lot2-3'],
  ['arcade','barney',-5.04479,-2134.56138,-2.593,-0.323,'p0/0/0/ward/4c~bbbaababa/lot5-2'],
  ['skate','Salt-1XQQGTC',1267.79879,-193.79573,-2.279,-0.323,'p0/0/0/ward/2u~bbbba/lot3-0'],
  ['swimming','Halcyon',802.99296,1009.39893,1.235,-0.323,'p0/0/0/ward/md~ba/lot10-0'],
  ['billiards','Survey-ae7c4dfd',78.80699,-848.60214,-3.0498,-0.323,'p0/0/0/ward/3m~baaaa/lot6-6'],
  ['fitness','Ash-3RZBLT',896.37098,-576.93176,-0.5295,-0.323,'p0/0/0/ward/38~babbab/lot8-2'],
  ['paint-works','Ash-3RZBLT',4174742.47851,7536802.16747,-0.0032,-0.1864,'p0/78/141/bpvamit~ababbb/lot1-0'],
  ['spares','Hollow-18PWFT0',-3721419.20184,8772278.43486,-1.4101,-0.14,'p1/-237/559/b3hvwav~aaaba/lot4-2'],
  ['frame-shop','Hollow-18PWFT0',-3721110.40096,8772617.49889,-1.4325,-0.14,'p1/-237/559/b1kd36hy~baaa/lot2-2'],
  ['cycle-depot','Salt-1XQQGTC',2239664.4665,445846.51953,2.94,-0.2182,'p0/42/8/b6p71pd~bbaabaa/lot5-0'],
  ['sorting','Salt-1XQQGTC',2239425.65082,445973.02693,2.8864,-0.2664,'p0/42/8/b1mwvj09~abbba/lot0-0'],
  ['freight','Ash-3RZBLT',4174477.94741,7536549.76935,-3.0965,-0.1808,'p0/78/141/bpvamit~abbbbab/lot0-0'],
  ['cannery','Hollow-18PWFT0',-3721007.29118,8772520.52781,0.0048,-0.14,'p1/-237/559/b14vugkh~aaa/lot3-0'],
  ['cold-store','Salt-1XQQGTC',3968885.02626,-1348054.67993,1.15192,-0.144,'p0/74/-25/budbxa7~abbbbbaa/lot1-1'],
  ['coil-shop','Salt-1XQQGTC',-5464580.17063,837133.77034,-0.962,-0.1733,'p0/-102/16/b5h5dzf~abbab/lot3-0'],
  ['signal-depot','Ash-3RZBLT',4175275.85876,7537312.45119,1.9626,-0.2553,'p0/78/141/b1xq4xs8~aabababb/lot0-0'],
  ['gambrel','Elsewhere',21674.11034,-13394.18631,0.5563,-0.14,'p1/1/-1~p1/2/0/farm37/barn'],
  ['oast','Halcyon',-25274.31995,-9828.99867,-1.961367,-0.1473,'p2/-6/-2~p2/-6/-3/farm22/barn'],
  ['dairy','Halcyon',-22684.55832,-2979.18863,-0.470316,-0.14,'p0/0/0/river/0/1/bank1/farm35/barn'],
  ['elevator','Elsewhere',21463.05991,-13732.57894,0.7919,-0.14,'p1/1/-1~p1/2/0/farm34/barn'],
  ['stable','barney',16452.33304,18146.03093,-3.0093,-0.14,'p0/0/0/river/0/1/bank1/farm46/barn'],
  ['press','Survey-ae7c4dfd',-32901.35564,-25598.30153,-0.2154,-0.1491,'p2/-8/-6~p2/-9/-6/farm7/barn'],
  ['mill','Halcyon',-23364.43832,-2987.63209,-0.3862,-0.14,'p0/0/0/river/0/1/bank1/farm40/barn'],
  ['honey','Survey-ae7c4dfd',-32711.82575,-25537.97838,-3.0719,-0.2296,'p2/-8/-6~p2/-9/-6/farm5/house'],
  ['nursery','Halcyon',-22294.20352,-3133.23015,-0.4466,-0.1507,'p0/0/0/river/0/1/bank1/farm33/house'],
  ['smokehouse','barney',15895.49673,17655.55225,-2.4472,-0.1829,'p0/0/0/river/0/1/bank1/farm41/house'],
  ['bunker','Halcyon',-1120.85541,371.82773,-1.2528519,-0.041,'p0/0/0/underworld/8/bore0/branch/shelter',73.47342],
  ['mall','Halcyon',-1033.47627,86.59943,1.0516,-0.2785,'p0/0/0/ward/2k~baaaaaaaa/lot4-0'],
  ['police','Halcyon',343.84029,-1950.11666,1.2383,-0.1865,'p0/0/0/ward/2z~bbabaaa/lot4-0'],
  ['firehouse','Salt-1XQQGTC',1044.65834,204.29935,-1.4128,-0.315,'p0/0/0/ward/2u~aabbaba/lot3-1'],
  ['post-office','Survey-ae7c4dfd',181.30048,-803.42446,-2.4649,-0.334,'p0/0/0/ward/3m~baaaa/lot6-10'],
  ['bank','barney',867.45343,578.84952,0.493,-0.334,'p0/0/0/ward/3w~bbbaaabab/lot5-3'],
  ['chalet','barney',-1096.96949,275.22211,1.112,-0.2545,'p0/0/0/ward/56~bbbbbbba/lot6-1'],
  ['cottage','Salt-1XQQGTC',13674421.38897,1433026.17725,-0.0897,-0.1792,'p1/871/91/b1gswe7v~bba/lot3-0'],
  ['villa','Salt-1XQQGTC',-5463785.60319,835673.72157,2.8283,-0.334,'p0/-102/16/b1nt86vc~bbaaa/lot1-0'],
  ['townhouse','Halcyon',-1555.57579,-189.43807,-1.0444,-0.334,'p0/0/0/ward/2k~bbbababba/lot5-2'],
  ['seed-bank','barney',29104.13108,19108.0157,-2.2349,-0.1868,'p1/2/1~p1/2/2/farm36/shed'],
  ['wind-power','Survey-ae7c4dfd',-33032.1369,-25573.09664,-2.6074,-0.1898,'p2/-8/-6~p2/-9/-6/farm8/shed'],
  ['solar-power','Survey-ae7c4dfd',-24804.67941,-26932.77022,1.2118,-0.1477,'p2/-6/-6~p2/-6/-7/farm2/shed'],
  ['weather-station','barney',20005.99383,22339.24239,1.0659,-0.14,'p1/1/1~p1/2/2/farm15/shed'],
  ['sawmill','barney',20311.49319,22676.7476,-2.0966,-0.2195,'p1/1/1~p1/2/2/farm16/shed'],
  ['air-cargo','Halcyon',20442.49461,-1539.15831,2.91851,-0.096,'p0/0/0/cargo/warehouse4'],
  ['motel','Survey-8d8afa50',-11034.56266,-18399.22669,-0.358,-0.1699,'highway/p0/-1/0~p0/0/0:45/stop/0/room/01'],
  ['service-station','Survey-8d8afa50',-11061.97125,-18398.49939,-0.358,-0.1725,'highway/p0/-1/0~p0/0/0:45/stop/0/kiosk'],
  ['refuge','Survey-76b9edeb',-455112.18199,157095.38921,-2.3606,-0.1444,'peak/-422/145/buildings/refuge'],
  ['tickets','Halcyon',5411.94506,-96618.43576,1.2449,-0.1529,'p0/0/-2/station/buildings/tickets'],
  ['ferry','Ash-JHQNUG',-10684094.57746,909817.45774,-1.2706,-0.14,'p0/-200/17/waterfront/landing0/buildings/ferry'],
  ['keeper','Ash-JHQNUG',-10684080.66456,909823.91078,1.5228,-0.1417,'p0/-200/17/waterfront/landing0/buildings/keeper'],
  ['bakery','Halcyon',160.86236,462.42084,-1.6877,-0.334,'p0/0/0/ward/2l~aababb/lot1-2'],
  ['butcher','Ash-3RZBLT',-27.59427,1893.05077,1.6374,-0.334,'p0/0/0/ward/4f~abaabba/lot1-2'],
  ['florist','Halcyon',25.07697,27.60342,-1.7467,-0.334,'p0/0/0/ward/2l~ababa/lot1-2'],
  ['greengrocer','Salt-1XQQGTC',-121094.0184,-6638157.96731,-0.1178,-0.334,'p0/-2/-124/bclnyer~babbb/lot2-5'],
  ['supermarket','Survey-ae7c4dfd',-797.82193,-1145.4061,0.0944,-0.334,'p0/0/0/ward/2u~aaabbb/lot0-1'],
  ['gelato','barney',-802.03644,1388.50868,0.0561,-0.334,'p0/0/0/ward/5v~abba/lot2-3'],
  ['bookshop','barney',1413.11527,-70.22358,3.1123,-0.2812,'p0/0/0/ward/3w~bbbbbbaabaa/lot2-8'],
  ['tailor','Ash-3RZBLT',630.17228,838.27344,-2.4292,-0.334,'p0/0/0/ward/3x~babbbbb/lot1-0'],
  ['barber','Salt-1XQQGTC',-2087.3534,-480.83694,-0.1762,-0.334,'p0/0/0/ward/2s~bbbbabaaab/lot3-1'],
  ['jeweller','Hollow-18PWFT0',207.35582,-1855.33139,-0.8529,-0.334,'p0/0/0/ward/3i~ababbbbaaaab/lot0-3'],
  ['electronics','Halcyon',1381.24414,253.7478,2.3373,-0.334,'p0/0/0/ward/40~abaaaaa/lot7-3'],
  ['laundrette','Survey-ae7c4dfd',-1419.78088,-808.86716,-2.6776,-0.2608,'p0/0/0/ward/2m~babbbababab/lot7-5'],
  ['cycle-shop','Elsewhere 3D',-293.21946,1765.07051,0.2427,-0.334,'p0/0/0/ward/1z~bbabbababa/lot4-0'],
  ['hotel','barney',-134.05918,2057.98441,0.1363,-0.334,'p0/0/0/ward/5y~bbab/lot3-1'],
  ['pub','Halcyon',-1644.55918,-421.76991,-1.5442,-0.334,'p0/0/0/ward/2k~bbbaabbba/lot1-3'],
  ['coffeehouse','Salt-1XQQGTC',2240371.65986,446612.34532,-1.5755,-0.334,'p0/42/8/biupyqw~babbb/lot5-1'],
  ['restaurant','Ash-3RZBLT',-1022.51489,789.92619,-0.6356,-0.334,'p0/0/0/ward/3d~babaabaabbba/lot2-0'],
  ['jazz-bar','Hollow-18PWFT0',-1486.51548,734.82961,2.3407,-0.2574,'p0/0/0/ward/2s~abaababa/lot2-1']
]

export const buildingVisits=new Map(routes.map(([id,seed,x,z,yaw,pitch,parcel,floor])=>
  ['building-'+id,{seed,point:[x,z],yaw,pitch,parcel,floor}]))

export function enterBuildingVisit(g,key){
  const visit=buildingVisits.get(key)
  if(!visit)return false
  if(g.mode!=='explore'||g.benchmark)throw Error('Expected an Explore visit')
  const p=visit.point.slice()
  const floor=visit.floor===undefined?null:g.space.publicFloor(p,visit.floor)
  if(visit.floor!==undefined&&floor?.kind!=='metro')throw Error('Bunker floor unavailable')
  const y=floor?.y??g.space.height(p)
  if(!g.space.get(p)||g.space.solid(p,y,.33))throw Error('Building approach obstructed · '+key)
  // Two visits can start on the same street. Save the card name with the
  // run, independently of where the player walks or saves afterwards.
  g.postcard=key
  g.p=p;g.y=y;g.room=null;g.walkView=true
  g.yaw=g.camYaw=g.skyYaw=visit.yaw;g.pitch=visit.pitch
  if(floor)g.torch=true
  g.updateContext()
  return true
}
