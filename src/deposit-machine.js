import {add,at,dist2,HALF,hash,intersection,segDist2} from './geo.js'
import {T} from './mesh.js'
import {depositSites} from './world-depth/id/client/deposit.js'

// One local frontage survey per loaded world, including the no-site case.
// Ignore distant terrain and streets without a public shop door. The atlas
// and the game may refit a lot differently, so verify the final door too.
const surveys=new WeakMap()
function localSurvey(sector){
  const {world,origin,entrances}=sector
  if(!world||!entrances?.length||sector.isles)return
  if('worldPlan' in world||'roleSource' in world)return
  const saved=surveys.get(world)
  if(saved&&saved.seed===world.seed&&saved.generator===world.generatorId&&
    saved.stage===world.lakeStage)return saved
  const home=world.home?.p
  if(!home||Math.abs(origin[0]-home[0])>HALF+324||Math.abs(origin[1]-home[1])>HALF+324)return
  if(!entrances.some(f=>f.tags.access==='customers'&&f.tags.entrance==='main'&&
    f.id.endsWith('/door')&&sector.ids.has(f.id.slice(0,-5)+'/business')))return
  const {sites}=depositSites(world)
  // Share only the fields needed to find an earlier reservation when its
  // sector has streamed out. Do not carry another terminal's commands.
  const approaches=Object.freeze((sites??[]).map(({role,siteId,at,branch,mount})=>
    Object.freeze({role,siteId,at,branch,stand:mount.stand})))
  const result={seed:world.seed,generator:world.generatorId,stage:world.lakeStage,sites,approaches}
  surveys.set(world,result)
  return result
}

// Local x runs to the right as seen from the pavement. Positive z faces
// the customer. All detail goes into the existing static street batch.
function kiosk(m,site,y,u){
  const {center,normal,width,height,depth}=site.mount
  const point=(x,z)=>add(add(center,u,x),normal,z)
  const xyz=(x,h,z)=>at(point(x,z),y+h)
  const box=(x,h,z,w,b,d,c,t=T.metal)=>m.box(point(x,z),y+h,w,b,d,c,t,u)
  const panel=(x,h,z,w,b,c,t=T.solid)=>m.panel(point(x,z),u,y+h,w,b,c,t)
  const slate=0x203437,ink=0x101a20,silver=0xbfc9c6,ivory=0xe6e4d8,amber=0xffc961
  const paint=[0x146a64,0x295972,0x285754,0x485375][hash(site.siteId)>>>30]

  // Anchored plinth, enamel shell, lockable safe and recessed note shutter.
  box(0,-.05,-.025,.8,.16,.46,slate)
  box(0,.11,-.095,width,1.48,.33,paint,T.enamel)
  box(0,.11,.13,.83,.675,.12,ink)
  box(0,.13,.19,.78,.625,.026,paint,T.enamel)
  for(let i=0;i<4;i++)panel(0,.225+i*.033,.206,.47,.014,slate)
  box(-.292,.57,.213,.04,.085,.026,silver)
  panel(-.292,.586,.227,.009,.036,ink)
  box(0,.785,.132,.83,.14,.125,slate)
  box(0,.801,.21,.47,.089,.055,silver)
  panel(0,.817,.239,.428,.046,ink)
  panel(0,.852,.241,.39,.007,amber,T.display)
  box(0,.785,.22,.49,.016,.08,ink)
  // Sloping keypad shelf. Caps stand proud of the deck and the last
  // column has a distinct cancel, correction and confirm key.
  m.quad(xyz(-.41,.925,.255),xyz(.41,.925,.255),xyz(.41,1.066,.073),xyz(-.41,1.066,.073),slate,T.metal)
  for(const x of [-.41,.41]){
    const tip=xyz(x,.925,.255),back=xyz(x,.925,.073),top=xyz(x,1.066,.073)
    m.tri(x<0?back:tip,x<0?tip:back,top,slate,T.metal)
  }
  box(0,.889,.218,.82,.036,.075,slate)
  for(let row=0;row<4;row++)for(let col=0;col<4;col++){
    const z=.101+row*.04,h=1.066-(z-.073)*(.141/.182)
    const color=col===3?[0xc95845,amber,0x50ae8b,ink][row]:silver
    box(-.235+col*.069,h-.014,z,.055,.035,.031,color,T.solid)
  }
  box(-.166,1.033,.141,.019,.006,.008,ivory,T.solid)
  // Trim, display well, card reader and a short paper receipt slot.
  box(0,1.066,.078,.815,.423,.038,ink)
  box(-.085,1.103,.103,.467,.317,.028,slate)
  panel(-.085,1.12,.119,.426,.283,0x143a44,T.display)
  panel(-.085,1.374,.121,.426,.029,0x52bdb1,T.display)
  panel(-.085,1.157,.121,.198,.018,ivory,T.display)
  panel(-.085,1.25,.121,.045,.093,amber,T.display)
  m.tri(xyz(-.166,1.27,.124),xyz(-.085,1.191,.124),xyz(-.004,1.27,.124),amber,T.display)
  for(let i=0;i<3;i++)box(-.355,1.152+i*.087,.113,.041,.041,.032,silver)
  box(.266,1.238,.14,.176,.1,.09,paint,T.enamel)
  panel(.266,1.27,.187,.14,.021,ink)
  panel(.266,1.3,.187,.119,.009,0x62eeae,T.display)
  box(.266,1.12,.111,.186,.052,.035,silver)
  panel(.266,1.139,.13,.161,.011,ink)
  for(let i=0;i<4;i++)panel(.247+i*.016,1.377,.099,.008,.035,silver)

  // Deep side cheeks, rain hood and an illuminated banknote mark.
  for(const x of [-.428,.428]){
    box(x,.11,.121,.044,1.415,.112,ivory,T.enamel)
    box(x,1.047,.211,.044,.478,.068,paint,T.enamel)
  }
  box(0,1.489,.105,.815,.036,.29,slate)
  m.box(center,y+1.525,width,height-1.525,depth,paint,T.enamel,u,true)
  panel(0,1.53,.262,.86,.014,amber,T.display)
  panel(0,1.562,.262,.19,.068,ivory,T.display)
  panel(0,1.572,.264,.162,.048,paint)
  panel(0,1.577,.266,.038,.038,amber,T.display)
}

function install(sector,site,approaches){
  const {center:p,normal:facing,stand,width,depth,height}=site.mount
  if(!sector.owns(p)||!sector.ids.has(site.siteId))return
  const parent=site.doorId.slice(0,-5)
  if(!sector.doors.some(d=>d.id===parent&&dist2(d.p,site.approach.door)<1e-6))return
  // Relief flattens the whole frontage. Compare the finished pavement
  // at the controls with the customer's ground in the same coordinate
  // frame. Keep the source altitude for identity and saved receipts.
  const y=sector.h(p),floor=sector.h(stand)
  if(!Number.isFinite(y)||!Number.isFinite(floor)||Math.abs(y-floor)>.45)return
  // Leave a usable player capsule in front of the finished shop, including
  // any obstacles the renderer added after surveying the source geometry.
  const path=site.approach.use
  for(const wall of sector.solids){
    if(wall.entity===site.entity)return
    if(wall.y>=y+1.68||wall.y+wall.h<=y+.02)continue
    const {a,b}=wall,r2=(.32+wall.r)**2
    for(let i=1;i<path.length;i++){
      const start=path[i-1],end=path[i]
      if(segDist2(start,a,b)<r2||segDist2(end,a,b)<r2||segDist2(a,start,end)<r2||
        segDist2(b,start,end)<r2||intersection(start,end,a,b))return
    }
  }
  const id=site.entity,u=[facing[1],-facing[0]]
  kiosk(sector.base,site,y,u)
  sector.obstacle(p,u,width,depth,y,height,id)
  return Object.freeze({type:'deposit',id,site,p,y,facing,stand,approaches,
    collision:Object.freeze({width,depth,height})})
}

// Single-site callers still ask for the original machine. The world worker
// must include all valid machines, even when two banks share one sector.
export function addDepositMachine(sector,mode){
  const survey=mode==='explore'&&localSurvey(sector)
  if(survey?.sites)return install(sector,survey.sites[0],survey.approaches)
}

export function addDepositMachines(sector,mode){
  const machines=[]
  if(mode==='explore'){
    const survey=localSurvey(sector)
    for(const site of survey?.sites??[]){
      const machine=install(sector,site,survey.approaches)
      if(machine)machines.push(machine)
    }
  }
  return machines
}
