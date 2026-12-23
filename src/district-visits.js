// Each link opens a new Explore run on a surveyed pavement. Store only
// named streets here. Query strings cannot supply coordinates or change
// the position or clock of an existing survivor.
const seed='Salt-1XQQGTC'
const streets=[
  ['district-zh','高湾','上岭南路',3725679.62384,-4977928.32333,-2.37702,-.695],
  ['district-ru','Малинка','Новая улица',3968171.81446,-1348931.26781,-1.97249,-.403],
  ['district-ar','بئر الجبل','طريق الزيتون',-12171397.50027,3331127.79105,-2.21333,-.416],
  ['skyline-zh','高湾','建设南路',3725905.55609,-4977337.13545,-0.392,-.096],
  ['skyline-ru','Малинка','проспект Верхновск',3968540.39210,-1348741.60575,-1.345,-.096],
  ['skyline-ar','بئر الجبل','طريق وادي السرو',-12170833.43209,3330550.85738,-1.534,-.096]
]
export const districtVisits=new Map()
for(const [visit,town,street,x,z,yaw,pitch] of streets){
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
  g.clock=night?0:720
  g.climateControl={sky:'Clear',rate:0}
  g.updateContext()
  return true
}
