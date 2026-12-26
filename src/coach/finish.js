import {CanvasTexture,DataTexture,FloatType,RGBAFormat,LinearMipmapLinearFilter,RepeatWrapping} from 'three'
import {random} from '../../Elsewhere/src/math.js'
import {companies} from '../companies.js'
import {branchName} from '../regional-signs.js'
import {schemes} from '../paint-range.js'
import {plates,plateIndex} from '../motor-record.js'
import {lampBits,wiperAngle} from '../vehicle-electrics.js'
import {lever} from '../gearbox.js'
import {wheelSteer} from '../tyres.js'
import {redline} from '../cycles/transmission.js'
import {wheelTurns} from '../cycles/rig.js'
import {vehicleFit,fittedGear,sideHinge} from './mounts.js'
import {fleetArt} from './fleet-art.js'
import {fleetBody,fleetPanel} from './fleet-identity.js'

// Each town uses the same body and decal geometry. These are the station
// numbers on the police doors, destination blinds, lorry sides and bumpers.
// Rows 40–47 are racing numbers. Rows 48–55 match the local shopfronts.
function sheet(lang,service,route,freight,plant,small){
  return [...service.split('|'),...route.split('|'),...freight.split('|'),...plant.split('|'),
    '24','17','08','55','37','92','11','63',
    ...companies.map(({name},index)=>branchName(lang,index)??name),...small.split('|')]
}
export const coachSheets=[
  sheet('en','POLICE|SHERIFF|PARAMEDIC|RESCUE|AMBULANCE|FORESTRY|FIRE & RESCUE|EXPRESS|TAXI|PLUMBING|STREET EATS|COLD STORAGE|FUEL|SCHOOL BUS|E • 351|RECOVERY',
    '32  DOWNTOWN|7  HIGH STREET|17  SEAFRONT|2  AIRPORT|11  CENTRAL|47  HARBOUR|3  STATION|8  NIGHT LINE',
    'NORTHLINE|MOOR & CO.|AURORA|HARBOUR|PENN FREIGHT|BAY EXPRESS|VALLEY|RIVERLAND',
    'SHUTTLE|RECYCLING|POWER|READY MIX|E • 702|HAULAGE|QUARRY|SPECIAL',
    'CITY TRANSIT|ELSEWHERE|TOURS|FIRST AID|HOT DOGS|FRESH|DIESEL|ROAD CREW'),
  sheet('zh','公安警察|治安巡逻|医疗急救|应急救援|救护车|森林巡护|消防救援|邮政速递|出租汽车|水暖维修|流动餐车|冷链运输|成品油|校车|东 • 351|道路救援',
    '32路 市中心|7路 商业街|17路 滨海路|2路 机场|11路 中心广场|47路 码头|3路 火车站|夜班8路',
    '北线物流|远山货运|极光物流|海港运输|鹏程货运|海湾快递|山谷物流|江河运输',
    '接驳车|再生资源|电力抢修|商品混凝土|东 • 702|长途货运|采石场|特种作业',
    '城市公交|远方|观光巴士|急救|烤肠|生鲜|柴油|道路养护'),
  sheet('ru','ПОЛИЦИЯ|ПАТРУЛЬ|МЕДИЦИНА|СПАСАТЕЛИ|СКОРАЯ ПОМОЩЬ|ЛЕСНАЯ ОХРАНА|ПОЖАРНАЯ ОХРАНА|ЭКСПРЕСС|ТАКСИ|САНТЕХНИК|БИСТРО|ХОЛОД|ТОПЛИВО|ШКОЛЬНЫЙ|Е • 351|ЭВАКУАТОР',
    '32  ЦЕНТР|7  ГЛАВНАЯ|17  НАБЕРЕЖНАЯ|2  АЭРОПОРТ|11  ПЛОЩАДЬ|47  ПОРТ|3  ВОКЗАЛ|8  НОЧНОЙ',
    'СЕВЕРТРАНС|ЛУГ И КО|АВРОРА|ГАВАНЬ|ГРУЗОВИК|ПОРТ ЭКСПРЕСС|ДОЛИНА|ЗАРЕЧЬЕ',
    'МАРШРУТКА|ВТОРСЫРЬЁ|ЭЛЕКТРОСЕТИ|БЕТОН|Е • 702|ГРУЗОПЕРЕВОЗКИ|КАРЬЕР|СПЕЦТРАНС',
    'ГОРТРАНС|ДАЛЬ|ЭКСКУРСИИ|ПЕРВАЯ ПОМОЩЬ|ХОТ-ДОГИ|СВЕЖЕЕ|ДИЗЕЛЬ|ДОРОЖНАЯ СЛУЖБА'),
  sheet('ar','الشرطة|الدوريات|الإسعاف|الإنقاذ|سيارة إسعاف|حماية الغابات|الدفاع المدني|البريد السريع|أجرة|خدمات السباكة|مأكولات|نقل مبرد|وقود|حافلة مدرسية|ن • ٣٥١|سحب السيارات',
    '٣٢  وسط المدينة|٧  السوق|١٧  الكورنيش|٢  المطار|١١  الميدان|٤٧  الميناء|٣  المحطة|٨  الخط الليلي',
    'نقليات الشمال|شركة المروج|الشفق|المرفأ|الريشة للشحن|سريع الخليج|الوادي|بلاد النهر',
    'نقل داخلي|إعادة التدوير|الكهرباء|خرسانة جاهزة|ن • ٧٠٢|نقل البضائع|المحاجر|خدمات خاصة',
    'النقل العام|مكان آخر|رحلات|إسعافات أولية|نقانق|طازج|ديزل|صيانة الطرق')
]
export function coachSheet(lang){
  return lang==='zh'?1:lang==='ru'?2:lang==='ar'?3:0
}

// Four 1024 × 768 panels fit above the original number plate sheet. Measure
// the ink as a whole so Chinese glyphs and joined Arabic stay in their cell.
function legendPanel(g,labels,id){
  const rtl=id===3
  g.save()
  g.translate(id%2*1024,(id>>1)*768)
  g.scale(.5,.5)
  g.direction=rtl?'rtl':'ltr'
  for(const [i,label] of labels.entries()){
    const x=i%4*512,y=(i>>2)*96,route=i>=16&&i<24,police=i<2,number=i>=40&&i<48
    if(i>=48&&i<56){
      fleetArt(g,x,y,companies[i-48],label,id)
      continue
    }
    g.fillStyle='#fff'
    if(police){
      g.save();g.translate(x+(rtl?461:51),y+47)
      g.fillStyle='#c59c55'
      g.beginPath();g.moveTo(-38,-28);g.lineTo(0,-42);g.lineTo(38,-28)
      g.quadraticCurveTo(38,29,0,43);g.quadraticCurveTo(-38,29,-38,-28);g.fill()
      g.fillStyle='#2c4662';g.beginPath();g.arc(0,0,25,0,Math.PI*2);g.fill()
      g.fillStyle='#f5d691';g.font='bold 33px Arial';g.fillText('★',0,2)
      g.restore()
    }
    g.save()
    g.font=number?'italic 900 102px Arial':'900 96px Arial, sans-serif'
    const {width,actualBoundingBoxAscent:a,actualBoundingBoxDescent:b}=g.measureText(label)
    const sy=(route?80:74)/Math.max(1,a+b),sx=(police?389:number?382:472)/Math.max(1,width)
    g.translate(x+256+(police?(rtl?-43:43):0),y+48)
    g.scale(id===1&&!number?Math.min(sx,1.6*sy):sx,sy)
    g.fillText(label,0,(a-b)*.5)
    g.restore()
  }
  g.restore()
}

export function transfers(){
  if(typeof document==='undefined')return new DataTexture(new Uint8Array(4),1,1)
  const c=document.createElement('canvas')
  c.width=c.height=2048
  const g=c.getContext('2d')
  g.textAlign='center';g.textBaseline='middle'
  for(const [id,labels] of coachSheets.entries())legendPanel(g,labels,id)
  for(const [i,text] of plates.entries()){
    const x=(i%16)*128,y=1536+(i>>4)*64
    g.fillStyle=i%3?'#d5b165':'#d6d8ce';g.fillRect(x,y,128,64)
    g.fillStyle='#2b2924';g.font='900 39px Arial'
    g.fillText(text,x+64,y+34,113)
  }
  const t=new CanvasTexture(c)
  t.anisotropy=4
  return t
}

// Tileable detail with clouds, splatter, vertical runs and fine grain in
// independent channels. A single filtered sample stays stable at a distance.
export function patina(){
  const n=512,r=random(0x5e91bac),data=new Uint8Array(n*n*4)
  const lattice=Float32Array.from({length:n*n},()=>r())
  const sample=(x,y)=>lattice[(x&511)+n*(y&511)]
  function noise(x,y,divX,divY=divX){
    const a=x-x%divX,b=y-y%divY,u=(x-a)/divX,v=(y-b)/divY
    return (sample(a,b)*(1-u)+sample(a+divX,b)*u)*(1-v)+
      (sample(a,b+divY)*(1-u)+sample(a+divX,b+divY)*u)*v
  }
  for(let y=0,j=0;y<n;y++)for(let x=0;x<n;x++){
    data[j++]=255*(noise(x,y,64)*.37+noise(x,y,32)*.23+noise(x,y,16)*.16+noise(x,y,8)*.14+noise(x,y,4)*.1)
    data[j++]=255*(noise(x,y,8)*.37+noise(x,y,4)*.31+noise(x,y,2)*.17+r()*.15)
    data[j++]=255*(noise(x,y,2,64)*.43+noise(x,y,8,128)*.35+noise(x,y,4,32)*.22)
    data[j++]=255*r()
  }
  const t=new DataTexture(data,n,n,RGBAFormat)
  t.wrapS=t.wrapT=RepeatWrapping
  t.minFilter=LinearMipmapLinearFilter;t.generateMipmaps=true;t.needsUpdate=true
  return t
}
const accents={
  citybus:0x225a98,double:0xf5d499,school:0x2b2b2a,ambulance:0xdd4222,medic:0x51ab38,
  police:0xe2dfd4,sheriff:0xe7ddbe,rescue:0xf2d546,plumber:0x336c89,fire:0xf2d377,
  patrol:0xe7db91,post:0xe3ce8b,surf:0xf6dfba,convertible:0xf7ddbc,belair:0xf4e5c9
}
const zero=[0,0,0,0]
const services=new Set(('military field convoy police sheriff limousine hearse brass runabout cab depot school double '+
  'fire ladder citybus tourbus sightseeing trolley jeepney ambulance rescue taxi medic patrol pursuit').split(' '))
export function enamelIndex(p,v){
  const index=v.scheme??p.order.scheme
  return p.street&&!p.order.fit&&services.has(p.key)&&!p.type.palette.includes(index)?
    p.type.palette[index%p.type.palette.length]:index
}
export function colours(p,v,coat){
  const index=enamelIndex(p,v),role=services.has(p.key)
  const enamel=schemes[index]??schemes[p.order.scheme]
  let paint=enamel.body,accent=accents[p.key]??enamel.trim
  const standard=p.type.palette.includes(index)
  if(standard){
    if(['police','pursuit','limousine','hearse','brass','runabout','cab','depot'].includes(p.key)){
      paint=({1:0x2b2c2e,10:0x212b39,44:0x202126,5:0x462731,16:0x273931,19:0x4a3037})[index]??paint
    }
    if(p.key==='military'||p.key==='field'||p.key==='convoy')paint=({7:0x575d3d,13:0x7e764b,14:0x656659,16:0x495441})[index]
    if(p.key==='tuner'&&index===33){paint=0xc4c6ca;accent=0x2c609e}
    if(p.key==='citybus'&&index===0)paint=0xd6d3c6
    if(p.key==='pickup'||p.key==='stepside')accent=0xd2bf9e
    if(p.key==='sheriff'&&index===2)paint=0x574230
    if(p.key==='ambulance'&&index===0)paint=0xe2dfd3
  }
  if(p.order.spec?.paint!=null&&coat==null&&index===p.order.scheme){
    const {paint,accent,mask}=p.order.spec
    return {paint,accent,mask}
  }
  const solidTop=p.sport&&enamel.mask===2
  // The tuner's door flashes already cross the flanks. Apply the racing
  // stripes to the deck alone so the two layouts cannot cross at the sill.
  const mask=p.key==='tuner'&&enamel.mask===5?6:enamel.mask
  return {paint:coat??paint,accent,mask:coat!=null||standard&&role||solidTop?0:mask}
}
export const columns=16
export function stateTable(size=1){
  const data=new Float32Array(columns*4*size)
  const t=new DataTexture(data,columns,size,RGBAFormat,FloatType)
  t.needsUpdate=true
  return t
}
function rgb(data,i,c){
  data[i]=(c>>16)/255;data[i+1]=((c>>8)&255)/255;data[i+2]=(c&255)/255
}
function four(data,i,v){
  const a=v||zero
  data[i]=a[0]||0;data[i+1]=a[1]||0;data[i+2]=a[2]||0;data[i+3]=a[3]||0
}
// One 16-texel row per active chassis, shared by solid metal and windows.
// Kept separate from the immutable buffer so closing doors, cleaning, tyre
// damage, cargo and repainting never trigger geometry generation.
export function writeState(data,i,p,v,options={},plate=plateIndex(v),enamel=colours(p,v,options.coat)){
  const {paint,accent,mask}=enamel
  const base=i*columns*4
  rgb(data,base,paint);data[base+3]=mask
  rgb(data,base+4,accent);data[base+7]=options.wear??(p.wreck?1.72:p.wear)
  four(data,base+8,v.dents);four(data,base+12,v.dirt);four(data,base+16,v.flats)
  if(p.key==='trike'&&v.flats)data[base+19]=Math.max(v.flats[2],v.flats[3])
  const running=!!options.running
  const steer=running?v.wheelAngle||0:0
  const fit=steer&&!p.cycle&&Number.isInteger(v.variant)?fittedGear(p):vehicleFit[p.model]
  data[base+20]=steer?wheelSteer(steer,fit,-1):0;data[base+21]=steer?wheelSteer(steer,fit,1):0
  data[base+22]=v.steer||0;data[base+23]=.311*lever(v)
  if(v.wheelPhases)four(data,base+24,v.wheelPhases)
  else data.fill(((v.travel||0)/p.radius)%(Math.PI*2),base+24,base+28)
  four(data,base+28,v.flex)
  data[base+32]=options.left||0;data[base+33]=options.right||0
  data[base+34]=v.rack?1:0;data[base+35]=options.loaded?1:0
  data[base+36]=running?(v.headlights?2:1):0
  data[base+37]=lampBits(v,options.time||0,running,options.loaded,options.steady)
  // Keep all 128 registrations in the low bits of the existing float.
  data[base+38]=plate+128*(options.sheet??0)
  data[base+39]=v.finish!=null?(v.livery||0):v.operator!=null?3+v.operator:0
  data[base+40]=p.sill;data[base+41]=p.top;data[base+42]=p.front;data[base+43]=p.crown
  data[base+44]=p.axles[0];data[base+45]=p.axles.at(-1);data[base+46]=p.hub;data[base+47]=p.w
  data[base+48]=p.wreck?1:0;data[base+49]=v.chains?1:0;data[base+50]=v.wax>0?1:0;data[base+51]=options.still?.061:wiperAngle(v)
  if(data[base+39]>=3&&fleetBody(p,v)){
    const panel=fleetPanel(p)
    data[base+52]=panel.x;data[base+53]=panel.y;data[base+54]=panel.width
    // Within the whole-number livery, quarters 1/2 select a clear rear
    // leaf. The remaining fraction stores half the cab pictogram height.
    const leaf=panel.leaf===1?1:panel.leaf===-1?2:0
    data[base+39]+=leaf*.25+panel.badge*.5
    if(v.finish==null&&(p.key==='plumber'||p.key==='post'))rgb(data,base+4,companies[v.operator]?.trim??accent)
  }else{
    // Preserve explicit service lettering on commissioned vehicles.
    const rear=p.panel&&p.key!=='post'&&p.key!=='plumber'&&p.key!=='minibus'
    data[base+52]=rear?(p.R+p.doorB)/2:(p.doorB+p.doorA)/2
    data[base+53]=rear?(p.sill+p.top)*.5:p.sill-.323
    data[base+54]=rear?Math.min(1.33,p.doorB-p.R-.1):Math.min(.749,p.doorA-p.doorB-.08)
  }
  // A negative value carries the base opacity of the fleeing driver's
  // front glass. The same chassis reverts as soon as the seat changes.
  data[base+55]=options.cockpit?2:options.driver?1:v.getaway&&v.driverHP>0&&!p.wreck?-.27:0
  data[base+56]=p.doorB;data[base+57]=p.doorA;data[base+58]=p.floor;data[base+59]=p.arch
  four(data,base+60,p.motion??sideHinge)
  if(p.cycle){
    four(data,base+20,wheelTurns(p,v,running||options.hand))
    data[base+24]=p.front;data[base+25]=p.fr
    data[base+26]=p.crankLength;data[base+27]=p.pedal?1:0
    const kph=Math.abs(v.v||0)*3.6
    const rpm=Math.abs(v.rpm||0)/(p.pedal?108:redline(p))
    four(data,base+28,[kph,Math.min(rpm,1),v.gear||1,Math.ceil(p.max/20)*20])
    data[base+32]=options.driver||options.rolling||options.hand||v.riding||v.tip||v.fall?1:0
    data[base+55]=options.cockpit?2:0
    data[base+63]=-1
  }
}
