import {seedClimate} from './climate.js'

// Each link opens a new Explore run on a surveyed pavement. Store only
// named streets here. Query strings cannot supply coordinates or change
// the position or clock of an existing survivor.
const defaultSeed='Salt-1XQQGTC'
const streets=[
  ['district-zh','高湾','上岭南路',3725679.62384,-4977928.32333,-2.37702,-.695],
  ['district-ru','Малинка','Новая улица',3968171.81446,-1348931.26781,-1.97249,-.403],
  ['district-ar','بئر الجبل','طريق الزيتون',-12171397.50027,3331127.79105,-2.21333,-.416],
  ['skyline-zh','高湾','建设南路',3725905.55609,-4977337.13545,-0.392,-.096],
  ['skyline-ru','Малинка','проспект Верхновск',3968540.39210,-1348741.60575,-1.345,-.096],
  ['skyline-ar','بئر الجبل','طريق وادي السرو',-12170833.43209,3330550.85738,-1.534,-.096],
  ['village-zh','柳城','老街路',-7274341.682562,-20088526.672898,2.70808,-0.064124],
  ['rail-zh','江浦','松海路',-7364960.955395,-19688650.157298,0.85294,-0.185944],
  ['waterfront-zh','清陵','兴溪路',10725252.428297,-2338382.759892,1.043807,-0.041888],
  ['pavilion-zh','清陵','福海里',10724784.199756,-2338290.839798,-0.223315,-0.041888],
  ['garden-ru','Малинка','Советская улица',3967483.30405,-1349071.966387,-2.262679,-0.041888],
  ['avenue-ru','Степанино','проспект Степанино',-11500320.67131,14953462.776966,2.500305,-0.244346],
  ['market-ru','Липовский','улица Северино',18579502.30743,8961810.533967,2.6e-05,-0.244346],
  ['lane-ru','Липовский','улица Родников',18579192.014746,8962200.420202,-0.899651,-0.244346],
  ['square-ar','برج الرمل','شارع الاستقلال',-107963.13976,-6644112.02806,1.977222,-0.231781],
  ['souk-ar','بئر الجبل','شارع تل الزيتون',-12171400.223192,3331055.699936,-2.796702,-0.243875],
  ['metro-ar','رأس الورد','درب روضة الربيع',18746448.176443,-11164721.273986,-0.206961,-0.083283,'Elsewhere'],
  ['terrace-ar','سوق السرو','شارع دار الصفا',1524316.862143,-11834542.035627,1.366008,-0.120597,'Halcyon'],
  ['village-en','Goldstead','Winstead Way',-8496.839482,154435.855328,-1.776563,-.075049,'Poppy'],
  ['thatch-en','Langbury','The Limes',-120956.274799,15696.231989,1.550409,-.174533,'Halcyon'],
  ['parish-en','Hencastle','The Batch',-86872.396345,28046.199874,-.48385,-.154259,'Halcyon'],
  ['inn-en','Northead','Westwall Road',-122059.025911,15.276936,-1.962768,-.191986,'Halcyon'],
  ['bridge-en','Goldley','Church Lane',-2891.464747,-72679.952656,-.697815,-.034907,'Halcyon'],
  ['green-en','Longfell','Brierstone Road',-19439.968934,20115.444743,-1.568945,-.069813,'Willow']
]
export const districtVisits=new Map()
for(const [visit,town,street,x,z,yaw,pitch,seed=defaultSeed] of streets){
  for(const night of [false,true]){
    const key=visit+(night?'-night':'')
    districtVisits.set(key,{seed,town,street,point:[x,z],yaw,pitch,night})
  }
}

export function enterDistrict(g,key){
  const arrival=districtVisits.get(key)
  if(!arrival)return false
  if(g.mode!=='explore'||g.benchmark)throw Error('Expected an Explore visit')
  const {point,yaw,pitch,night,street}=arrival
  const p=point.slice(),y=g.space.height(p)
  if(!g.space.get(p)||!Number.isFinite(y)||g.space.solid(p,y,.42)||g.space.water(p)||g.space.room(p,y))
    throw Error('Street approach obstructed · '+street)
  g.p=p;g.y=y;g.room=null;g.walkView=true;g.street=street
  g.yaw=g.camYaw=g.skyYaw=yaw;g.pitch=pitch
  g.postcard=key
  g.clock=night?0:720
  g.climateControl={sky:'Clear',rate:0}
  // Clear the previous launch forecast before the first visible frame.
  // Otherwise rain can linger for seconds after a clear arrival.
  seedClimate(g)
  g.updateContext()
  return true
}
