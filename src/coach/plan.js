import {fitHistory} from './history.js'
import {coachLayout,upperDeck} from './proportions.js'
import {bikeBounds} from '../cycles/balance.js'
import {cyclePlan} from '../cycles/plan.js'
import {cycleIndex,isBike} from '../cycles/catalogue.js'
import {dropAt,roofCurve} from './passenger.js'
import {clamp} from '../../Elsewhere/src/math.js'
import {cabins} from '../cabin.js'
import {carBounds,series} from '../range.js'
import {vehicleFit,fittedGear,hingeMounts} from './mounts.js'
import {bodyIndex,coachID,factoryOrder,customOrder} from './catalogue.js'
import {generation,refine,seedPart as stream} from './design.js'
import {outfit} from './fittings.js'
import {payload,sentinelRing} from './clearance.js'

// Dimensions in metres in a right-handed vehicle frame (+X forward, +Y up).
// Full-length commissions have space for a stretcher, tandem bogie or extra
// rows of seats. Stock street cars must respect the bay allocated by the atlas.
const sizes={
  sedan:[4.46,.88],executive:[4.9,.92],limousine:[6.91,.96],estate:[4.63,.89],
  woodie:[4.82,.93],liftback:[4.31,.88],taxi:[4.83,.91],hatch:[3.91,.85],mpv:[4.52,.9],
  kei:[3.35,.752],keivan:[3.39,.76],keitruck:[3.39,.76],micro:[2.91,.73],mini:[3.22,.756],
  roadster:[3.68,.816],supercar:[4.43,.992],hypercar:[4.65,1.014],speedster:[4.31,.95],
  targa:[4.23,.93],gt:[4.68,.913],fastback:[4.58,.91],muscle:[4.85,.958],tuner:[4.56,.937],
  rally:[4.02,.921],prototype:[4.81,1.04],formula:[4.89,1.01],brass:[3.87,.83],
  runabout:[3.64,.804],hotrod:[3.98,.89],streamline:[4.83,.911],belair:[5.17,.987],
  convertible:[5.44,.996],hearse:[5.41,.943],surf:[4.33,.874],
  pickup:[5.01,.944],stepside:[4.76,.93],ute:[4.63,.902],dually:[5.93,1.068],
  suv:[4.81,.971],overland:[4.67,.949],scout:[3.99,.923],safari:[4.02,.935],
  crawler:[4.17,1.012],desert:[5.18,1.03],buggy:[3.79,.935],
  police:[4.86,.946],pursuit:[4.62,.929],sheriff:[4.82,.978],ambulance:[5.95,1.078],
  medic:[4.73,.913],fire:[6.94,1.156],rescue:[4.72,.95],military:[4.95,1.124],
  field:[3.86,.881],convoy:[6.97,1.154],patrol:[4.19,.927],
  panel:[5.2,.961],minibus:[5.73,1.006],camper:[5.71,1.017],plumber:[5.08,.967],
  post:[4.83,.946],food:[5.69,1.06],box:[6.17,1.132],reefer:[5.68,1.087],
  flatbed:[5.95,1.057],wrecker:[5.86,1.041],linesman:[6.16,1.049],tipper:[6.33,1.116],
  tanker:[7.04,1.172],mixer:[7.32,1.172],refuse:[7.49,1.162],tractor:[5.68,1.155],
  citybus:[9.43,1.19],school:[8.63,1.146],tourbus:[10.11,1.21],double:[9.29,1.187],
  brake:[4.66,.959],lowrider:[5.33,.982],cab:[4.74,.91],trike:[3.041,.697],cart:[2.68,.677],
  stock:[4.82,.974],hillclimb:[4.15,.964],dragster:[6.39,1.008],racer:[4.37,.913],depot:[4.631,.867],
  monster:[5.876,1.09],motorhome:[6.84,1.156],farm:[3.93,1.035],cash:[5.57,1.013],
  ladder:[8.861,1.204],plough:[7.571,1.213],logs:[8.141,1.177],carrier:[7.696,1.108],
  airport:[7.273,1.124],sweeper:[5.647,1.075],forklift:[3.991,.716],
  sightseeing:[9.551,1.202],trolley:[7.337,1.137],jeepney:[6.371,1.005]
}
const oneOf=(value,list)=>list.split(' ').includes(value)
const faceTypes={
  square:['stack','quad','sealed','wrap','split'],
  classic:['round','twin','round','quad'],
  sport:['swept','blade','pop','projector','split'],
  heavy:['quad','stack','sealed','twin','split']
}
function nosePlan(o,r){
  const {form,key,sport,utility,era}=o
  const family=oneOf(form,'brass fins pontoon')||era<1972?'classic':
    sport||era>2003&&!utility?'sport':utility?'heavy':'square'
  const lamp=oneOf(key,'brass runabout hotrod military field surf micro')?'round':
    key==='prototype'?'projector':r.pick(faceTypes[family])
  const grille=key==='military'||key==='field'?'slot':key==='limousine'?'vertical':
    key==='pickup'||key==='police'||o.fins?r.pick(['grid','bars','grid']):
    sport?r.pick(['split','mesh','duct']):r.pick(['grid','split','vertical','bars','bars','mesh','slot'])
  return {lamp,grille,bars:r.int(4,9),grilleHeight:r(.75,1.12),headWidth:r(.83,1.12),
    visor:r()>.5,hood:r.int(0,4),vent:r.int(0,3),lip:r(.026,.073),badge:r.int(0,3),
    tail:r.int(0,4),light:r.int(0,3),offset:r(-.027,.028)}
}
function chronology(key,form,r,i){
  if(key==='depot')return r.int(1913,1931)
  if(key==='racer')return r.int(1919,1938)
  if(key==='dragster')return r.int(1964,1995)
  if(key==='stock')return r.int(1976,2008)
  if(key==='lowrider')return r.int(1963,1982)
  if(key==='brake')return r.int(1961,1993)
  if(key==='cab')return r.int(1956,1994)
  if(key==='trolley')return r.int(1920,1957)
  if(key==='trike')return r.int(1950,1973)
  if(key==='hotrod')return r.int(1924,1936)
  if(form==='brass')return r.int(1907,1926)
  if(form==='pontoon')return r.int(1935,1949)
  if(form==='fins')return r.int(1955,1962)
  if(oneOf(key,'woodie surf stepside field mini micro'))return r.int(1950,1974)
  if(oneOf(key,'gt fastback muscle'))return r.int(1962,1976)
  if(oneOf(key,'hypercar prototype'))return r.int(2002,2026)
  if(oneOf(key,'supercar police executive limousine tuner'))return r.int(1978,1999)
  if(key==='kei')return r.int(1984,2024)
  if(oneOf(form,'saloon hatch estate bed'))return [r.int(1965,1978),r.int(1978,1994),r.int(1995,2011),r.int(2001,2024)][i]
  return r.int(1971,2018)
}
function equipment(o,r){
  const {key,form,era,rugged,sport}=o
  const wings=oneOf(key,'supercar tuner prototype formula')||oneOf(key,'rally fastback muscle hypercar')&&r()>.28
  const rollbar=oneOf(key,'desert crawler buggy safari')||oneOf(key,'pickup dually')&&r()<.31
  const spare=oneOf(key,'field safari overland crawler')||oneOf(key,'scout patrol rescue')&&r()<.65
  const rack=oneOf(key,'plumber overland rescue patrol')||oneOf(key,'estate woodie surf scout panel suv')&&r()<.37
  const guard=oneOf(key,'police pursuit sheriff military rescue wrecker field overland')||rugged&&r()>.52
  const spot=oneOf(key,'rally desert rescue')||guard&&r()<.46
  const scoop=oneOf(key,'tuner rally hotrod desert')||oneOf(key,'muscle supercar fastback gt')&&r()>.46
  const aero=sport||oneOf(key,'rally tuner')
  const wheel=form==='brass'&&key!=='hotrod'?'wood':
    form==='fins'||form==='pontoon'||oneOf(key,'mini surf stepside woodie')?'moon':
    rugged?r.pick(['steel','bead','bead','star']):
    aero?r.pick(['blade','turbine','star','split','disc']):era<1988?r.pick(['steel','moon','star']):r.pick(['disc','star','steel','split'])
  return {wings,rollbar,spare,rack,spot,guard,scoop,wheel,spokes:r.pick([5,6,7,8,10,12]),
    rim:r.pick([0xbcc0bd,0x7e8282,0xc6ae76,0x596067,0xe4d8bc]),whitewall:wheel==='moon'&&r()<.83,
    luggage:r.int(0,4),cargo:r.int(0,4),spoiler:r.int(0,3),exhaust:r.int(1,3),
    mirrors:r.int(0,2),visor:r()>.5,bumpers:r.int(0,2),aerial:r()>.5,
    spareCover:r()>.47,sidepipes:r()>.6,sunroof:era>1981&&r()<.27}
}

// A single set of stations drives the body, openings, glazing, door pivots,
// wheel wells, wearable surfaces, clearance checks and the far silhouette.
export function draft(order,{street=!!order.fit,wreck=false,legacy=order.fit===2}={}){
  if(cycleIndex.has(order.key))return cyclePlan(order)
  const type=bodyIndex.get(order.key),{key,model:k,form}=type
  const line=series({model:k,variant:order.variant}),bounds=carBounds({model:k,variant:order.variant})
  const r=stream(order,'stations'),fit=vehicleFit[k],c=cabins[k],has=names=>oneOf(key,names)
  const design=generation(order,type),index=design.index
  const era=chronology(key,form,stream(order,'era'),index)
  const [length,half]=sizes[key]
  const layout=coachLayout(type,stream(order,'layout'),street,legacy),formCut=layout.cut
  const bus=form==='bus',rig=form==='rig',box=form==='box',truck=rig||box
  const high=bus||truck,panel=form==='panel',bed=form==='bed'
  const utility=high||panel||bed||form==='offroad'||form==='military'
  const rugged=oneOf(form,'offroad military buggy')||has('desert convoy dually monster farm plough logs')
  const sport=form==='sport'||form==='formula',brass=form==='brass',fins=form==='fins'
  const compact=has('kei keivan mini micro keitruck roadster trike cart')
  const open=has('speedster roadster convertible runabout safari buggy formula racer dragster cart forklift farm')||
    has('hotrod field crawler')&&r()>.58
  const modern=era>=2000
  const scale=design.length*r(.955,1.05)*(legacy?1:layout.length)
  const L=street?Math.min(bounds.w,length*scale):length*scale
  const w=clamp(half*design.width*(legacy?1:layout.width)*r(.967,1.036),.622,street?bounds.d*.5-.036:1.295)
  const F=L/2-.065,R=-F
  const stretch=Math.max(0,F-2.19)
  const cabover=bus&&(!has('school jeepney')||has('school')&&index===2)||has('keivan keitruck surf food post refuse fire ladder airport sweeper')||
    panel&&index===2||box&&(index===1||index===3||key==='box'&&index===2)||
    rig&&!has('convoy plough')&&index!==0&&index!==2
  const highCab=bus||rig&&!street&&!has('flatbed wrecker')||box&&!street&&k===3
  const centre=has('plough')?F-2.51:bus?F-(cabover?1.04:2.28):truck?F-(cabover?1.055:1.711):
    has('racer')?-.404:has('dragster')?-F+1.419:has('cart')?-.141:has('forklift')?-.516:has('farm')?-.361:
    has('keitruck keivan surf')?F-1.002:bed&&k===3?F-r(1.64,1.892):
    has('limousine')?stretch+.14:panel?F-(cabover?1.13:1.877):
    has('micro')?-.068:c.hip[0]
  const cabX=legacy?c.hip[0]:clamp(centre+design.seat+(cabover||bus?0:layout.hip)+r(-.051,.048),R+.75,F-.875)
  const lift=[layout.stance,-.064,.028,.103][order.spec?.stance||0]+(has('monster')?.671:has('farm')?.398:has('lowrider')?-.064:0)
  const dx=cabX-c.hip[0],dy=legacy?0:(highCab?(bus?.243:.224):0)+lift
  const hip=[cabX,c.hip[1]+dy,oneOf(form,'formula racer machine')?0:c.hip[2]]
  const sill=legacy?c.sill:c.sill+dy+layout.sill+r(-.033,.039)+design.lower+(form==='military'?.05:0)
  const roofMin=c.top+.048+dy
  const highPanel=has('camper')||panel&&line.style==='haul'
  const height=bus?(has('double sightseeing')?4.066:key==='tourbus'?3.207:key==='jeepney'?2.369:r(2.688,2.981)):
    brass?(key==='hotrod'?r(1.525,1.684):r(1.826,2.047)):
    highPanel?r(2.137,2.39):has('kei mpv')?r(1.594,1.781):form==='bubble'?r(1.536,1.67):
    has('cab farm cart')?r(1.742,1.861):
    highCab?r(2.284,2.502):Math.max(roofMin,line.tune.roof+r(sport?-.047:-.018,sport?.021:.087))
  const roof=Math.max(roofMin+.017,height+design.roof+(legacy?0:lift+layout.roof))
  const top=legacy?c.top:(bus?Math.min(roof,2.536):roof)-(brass?.105:utility?.113:r(.067,.099))
  const archGap=rugged?.102:utility?.075:sport?.032:.052
  const nominalRadius=brass?key==='hotrod'?.337:r(.349,.413):
    rugged?r(.398,.453):highCab?r(.414,.472):bed&&k===3?r(.361,.426):compact?r(.269,.319):
    truck||panel?r(.336,.379):fins||form==='pontoon'?r(.351,.39):fit.hub*r(1.008,1.129)
  // Leave a strip of sill between the wells even if a short chassis
  // takes the largest permitted tyres and the narrowest wheelbase.
  const radius=Math.min((F-.118)*.5-archGap,(sill-.098-archGap)*.5,nominalRadius*(legacy?1:layout.wheel)*(1+(order.spec?.tyre||0)*.00176))
  const hub=radius+.012
  const arch=radius+archGap
  const tyreWidth=brass&&key!=='hotrod'?.093:compact?.17:rugged?.294:sport?.282:high?.272:r(.203,.244)
  const track=w-tyreWidth*.5-(rugged||brass?.001:.014)
  let axleFront=bus?F-(cabover?Math.max(1.882,L*.205-layout.base*2.27):1.012):high?F-(cabover?.89:1.018):
    brass?F-arch-.036:clamp(fit.axle[1]*L/4.46+r(-.099,.103)+design.base+(legacy?0:layout.base),.67,F-arch-.109)
  const tandem=!street&&(has('convoy mixer tanker tipper refuse tractor ladder logs')&&L>5.41||
    has('double citybus tourbus sightseeing')&&L>9.53&&(formCut===3||index===2))
  let axleRear=tandem?R+radius+(bus?.815:.354):bus?R+L*.212-layout.base*2.18:bed||high?R+Math.max(arch+.166,L*r(.165,.219)):
    brass?R+arch+.125:clamp(fit.axle[0]*L/4.46+r(-.124,.128)-design.base-(legacy?0:layout.base),R+arch+.123,-.665)
  if(order.spec?.base){
    const d=order.spec.base*.00218
    const gap=arch*(tandem?4:2)+.224
    const delta=Math.max(Math.min(0,(gap-axleFront+axleRear)/2),d)
    axleRear=Math.max(R+arch+.081,axleRear-delta)
    axleFront=Math.min(F-arch-.032,axleFront+delta)
  }
  if(bus&&cabover)axleFront=Math.min(cabX-arch-.164,axleFront)
  const axles=tandem?[axleRear,axleRear+2*radius+(bus?.253:.121),axleFront]:[axleRear,axleFront]
  const floor=Math.max(.089,(rugged?r(.321,.406):high?.346:sport?r(.116,.156):brass?.385:
    bed?r(.256,.33)+(index===3?.078:0):panel?.241:r(.164,.245))+lift)
  const waist=rugged?.065:sport?.105:fins?.068:utility?.047:r(.05,.091)
  const front=Math.min(F-.071,cabX+(cabover?.91:brass?.584:sport?r(.847,1.031):r(.757,.915)))
  const crown=Math.min(front-.029,cabX+design.rake+(cabover?r(.658,.779):brass?.506:sport?r(.116,.229):
    modern&&!rugged?r(.174,.308):utility?r(.294,.477):r(.204,.434)))
  const doorB=bus&&cabover?axleFront+arch+.072:cabX-(brass?.374:sport?.544:bed?.401:r(.322,.443))
  const doorA=bus?front-.041:Math.min(front-.024,cabX+(cabover?.787:brass?.511:sport?.724:.683))
  const wagon=oneOf(form,'hatch estate offroad military panel bus')
  let rear=wagon?R+r(.065,.222):bed||truck?doorB-r(.094,.262):
    brass?R+.295:has('limousine')?R+1.12:form==='coupe'||sport?R+r(.537,.966):R+r(.686,.938)
  if(!wagon&&!bed&&!truck&&!brass)rear+=design.deck
  if(key==='micro')rear=R+.131
  rear=Math.min(doorB-.075,rear)
  const cabEnd=Math.min(doorB-.037,rear+(bus||high||bed||brass||panel?r(.008,.079):
    form==='military'?r(.48,.864):wagon?r(.118,modern?.577:.38):sport||form==='coupe'?r(.622,.995):r(.28,.551)))
  const roofW=w*(cabover||bus||brass?.932:utility?r(.831,.913):sport?r(.656,.745):r(.724,.85))
  const glassW=w-waist
  const cargoTop=key==='motorhome'?roof+r(.466,.689):box?roof+r(.205,.507):has('convoy fire refuse ladder')?roof+r(.063,.291):roof
  const bedY=bed?sill-r(.361,.468):rig?.831:0
  const over=rugged?.052:sport?.095:r(.053,.158)
  const peak=Math.max(2*radius+archGap+.034,sill-(cabover?.023:sport?r(.11,.145):r(.012,.081)))
  const nose=clamp(peak-design.dip-(sport?r(.239,.318):modern&&!utility?r(.127,.237):r(.04,.144)),floor+.345,sill+.03)
  const tail=bed?sill-.064:wagon?sill:clamp(sill+r(-.058,.075),floor+.43,sill+.126)
  const sillBase=doorB<axleRear+arch||doorA>axleFront-arch?hub+arch+.019:floor+.069
  const more={type,key,form,model:k,order,design,formCut,layout,era,modern,street,legacy,wreck,bus,rig,box,truck,panel,bed,utility,rugged,
    sport,brass,fins,compact,open,wagon,high,highCab,cabover,dx,dy,hip,sill,top,roof,front,crown,doorB,doorA,
    doorY:Math.max(floor+.05,Math.min(sill-.22,sillBase)),rear,cabEnd,roofW,glassW,cargoTop,bedY,
    L,w,F,R,floor,radius,hub,arch,tyreWidth,track,axles,tandem,peak,nose,tail,over,waist,
    single:oneOf(form,'formula racer machine'),
    crease:r(.022,.053),skirt:r(.035,.076),camber:r(.021,.047),
    crownRise:r(.022,.065),round:r(.25,1),sunshade:r(.024,.063),wear:r(.16,.78),
    fourDoor:wagon||form==='saloon'||fins&&!open&&r()<.68,contrast:r.int(0,5),trim:r.int(0,5),
    stroke:r(.7,1.26),trimHeight:r(.01,.084),embellishment:r.int(0,4),stripe:r.int(0,6)}
  more.face=nosePlan(more,stream(order,'facial'))
  more.kit=equipment(more,stream(order,'equipment'))
  more.motto=stream(order,'insignia').int(0,7)
  if(bus||key==='racer')more.coachwork=stream(order,'craft').int(0,3)
  refine(more,stream(order,'refinements'))
  fitHistory(more,stream(order,'history'))
  outfit(more,stream(order,'fittings'))
  roofCurve(more,stream(order,'canopy'))
  hingeMounts(more)
  if(key==='double')more.upstairs=upperDeck(more)
  if((key==='supercar'||key==='speedster'||key==='hypercar')&&formCut===3&&
    order.spec?.scoop!==2&&!more.kit.sunroof&&more.kit.wings)more.ramAir=true
  more.payload=payload(more)
  return more
}
const cache=new WeakMap()
export function commissioned(v){
  const id=coachID(v)
  if(!id.includes('~'))return false
  const hit=cache.get(v)
  return hit&&!hit.wreck&&hit.id===id&&hit.model===v.model&&hit.variant===v.variant?hit.custom:!!customOrder(v)
}
export function coachPlan(v,wreck=false){
  const id=coachID(v),prev=cache.get(v)
  if(prev&&prev.id===id&&prev.model===v.model&&prev.variant===v.variant&&prev.wreck===wreck&&
    prev.operator===v.operator&&prev.fleet===v.fleet&&prev.military===v.military)return prev.plan
  const custom=!wreck&&customOrder(v)
  const order=custom||factoryOrder(v,wreck)
  const plan=draft(order,{street:!custom||!!order.fit,wreck,legacy:order.fit===2||!wreck&&!Number.isInteger(v.variant)})
  // Only the issued MX-4 carries this assembly. The same body commissioned
  // through the coach book keeps its original equipment and clearance.
  if(!wreck&&v.military==='carrier'&&id.startsWith('mx/carrier/')&&plan.payload.duty?.field){
    plan.payload.duty.turret=true
    plan.payload.top=Math.max(plan.payload.top,plan.roof+sentinelRing.top)
  }
  cache.set(v,{id,model:v.model,variant:v.variant,operator:v.operator,fleet:v.fleet,military:v.military,wreck,plan,custom:!!custom})
  return plan
}
// Numbered cars share their physical contacts with the generated body.
// The old unnumbered platforms, survey and wrecks keep their original fit.
export function runningGear(v){
  if(v.wreck||!Number.isInteger(v.variant)&&!v.military||isBike(v))return vehicleFit[v.model||0]
  return fittedGear(coachPlan(v))
}
export function driverMount(v){
  return coachPlan(v).hip
}
export function doorMount(p){
  return [p.doorB,p.doorA,p.doorY,p.hingeZ??p.w]
}
export function footprint(v){
  if(!commissioned(v))return carBounds(v)
  const p=coachPlan(v)
  if(p.cycle)return bikeBounds(p,v.tip,v.crank)
  const top=v.rack?Math.max(p.payload.top,rackPosition(p).h+.343):p.payload.top
  return {w:p.L,d:p.payload.width*2+.132,h:top+.04}
}
// A long vehicle can be approached at either end. Extend interaction reach
// along its axis only, keeping the normal range across adjacent lanes.
export function reachPoint(v,p){
  if(!commissioned(v))return v.p
  const extra=Math.max(0,coachPlan(v).L*.5-2.23)
  const [x,z]=v.u,along=clamp((p[0]-v.p[0])*x+(p[1]-v.p[1])*z,-extra,extra)
  return [v.p[0]+x*along,v.p[1]+z*along]
}
export function rackPosition(p){
  if(p.cycle)return {x:p.rear,h:p.seat,length:.34}
  const b=p.cabEnd,f=p.crown
  if(p.box)return {x:(p.R+p.rear)*.5,h:p.cargoTop+.025,length:Math.min(1.92,p.rear-p.R-.27)}
  if(p.open||p.key==='targa'){
    const length=clamp(p.rear-p.R-.031,.419,1.094)
    return {x:p.R+.104+length*.5,length,h:p.tail+.082}
  }
  const length=clamp(f-b-.093,.674,2.132)
  return {x:(b+f)*.5,length,h:p.roof+p.roofLoad}
}
export function upperProfile(p){
  const {R,F,front,crown,top,roof,cabEnd,rear,sill,peak,nose,tail}=p
  if(p.cycle)return [R,p.rr,rear,2*p.rr,p.seatX,p.seat,Math.min(p.barX,front-.02),top,front,2*p.fr,F,p.fr]
  const {a,b,deck,landing,h:base}=p.payload
  if(p.key==='airport')return [R,base,a+.231,base+.021,crown-.033,landing,F,landing]
  if(p.key==='ladder')return [R,roof-.186,a+.448,roof-.186,a+.617,deck,F,deck]
  if(p.key==='plough')return [R,deck,b,deck,cabEnd,roof,crown,roof,front,sill,F-.889,nose,F-.675,.448,F,1.11]
  if(p.key==='motorhome')return [R,deck,Math.min(front+.33,F-.053),deck,F,nose]
  if(p.key==='dragster')return [R,.733,p.hip[0]+1.11,.972,p.axles[1]-.44,.346,F,.26]
  if(p.key==='racer')return [R,.691,p.axles[0],p.coachwork===2?1.169:.967,p.hip[0]-.36,p.racingTail,
    p.hip[0]+.444,p.racingScreen,p.axles[1]-.218,.981,F,.898]
  if(p.key==='trolley'&&p.formCut===3){
    const a=R+.082,b=front-.142,low=roof+.086
    return [R,low,a+(b-a)*.089,low,a+(b-a)*.11,deck,a+(b-a)*.415,deck,
      a+(b-a)*.44,low,b-(b-a)*.44,low,b-(b-a)*.415,deck,b-(b-a)*.11,deck,
      b-(b-a)*.089,low,b,low,front,sill,F,nose]
  }
  if(p.upstairs){
    const {terrace,base,a,back,wind}=p.upstairs
    return [R,terrace?base:deck,...(terrace?[a,base,back,deck]:[]),wind,deck,front,sill,F,nose]
  }
  if(p.bus&&p.cabover)return [R,deck,crown,deck,front,sill,F,nose]
  const h=p.open&&!p.kit.rollbar?sill+.017:roof
  const curve=[R,p.bed||p.truck||p.troopBed||p.bus?deck:tail]
  function add(x,y){
    if(x>curve.at(-2)+.001&&x<F-.001)curve.push(x,y)
  }
  if(p.key==='tanker'||p.key==='mixer'){
    const mixer=p.key==='mixer'
    curve[1]=deck-p.payload.radius*(mixer?.462:.312)
    add(a+(b-a)*(mixer?.34:.108),deck)
    add(a+(b-a)*(mixer?.729:.892),deck-(mixer?.197:0))
    add(b,deck-p.payload.radius*(mixer?1:.312))
  }else if(p.bed||p.truck||p.troopBed)add(rear-.036,deck)
  if(p.form==='military'&&p.design.index===1)curve[1]=roof
  if(!p.bus)add(rear,sill+(p.rise||0))
  if(p.bow)add((rear+cabEnd)*.5-p.bow,(sill+roof+p.rise-dropAt(p,cabEnd))*.5)
  add(cabEnd,h-dropAt(p,cabEnd))
  if(p.cap)add(p.cap.peak,roof)
  add(crown,p.open?top+.027:roof-dropAt(p,crown))
  if(p.bow)add((front+crown)*.5+p.bow,(sill+roof-dropAt(p,crown))*.5)
  add(front,sill);add(Math.max(front+.02,p.axles.at(-1)),peak)
  curve.push(F,nose)
  return curve
}
