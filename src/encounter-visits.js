import {dist2,heading,sub} from './geo.js'
import {MINUTES_PER_SECOND,seedClimate} from './climate.js'
import {nightWatch} from './night-watch.js'
import {coveringLight} from './camp-light.js'
import {keyName} from './key-bindings.js'
import {assaultSize,deploy,launchAssault} from './military-encounters.js'
import {roundSeat} from './military-horde.js'

// A visit supplies a known destination. The ordinary New game screen owns
// the survivor, kit and rules. Only direct links allocate a nonce here.
export function visitPicker(sites){
  const has=key=>Object.hasOwn(sites,key)
  // Looking up an existing opening must never roll another gameplay nonce.
  function lookup(visit){
    if(!has(visit))return
    const site=sites[visit]
    return {...site,point:site.point.slice(),mode:site.mode??'explore',visit}
  }
  function run(visit){
    const site=lookup(visit)
    if(site)return {...site,nonce:crypto.getRandomValues(new Uint32Array(1))[0]}
  }
  function choose(app,visit){
    if(app.game||app.loading||app.online||app.panelId&&app.panelId!=='new'||!has(visit))return false
    const {seed,point,mode='explore'}=sites[visit]
    app.seed=seed;app.mode=mode;app.siege=false;app.point=point.slice()
    app.link={seed,point:app.point,visit}
    app.show('new')
    return true
  }
  function open(app,params,hash){
    if(hash||app.panelId||params.get('survivor')!=='choose')return false
    return choose(app,params.get('visit'))
  }
  // A new Atlas link, even a pin at the very same coordinates, must not
  // carry a scripted arrival into the next run.
  function selected({link,point,seed,mode,panelId,game,online}){
    if(panelId!=='new'||game||online||!point||point!==link?.point||!has(link.visit))return
    const site=sites[link.visit]
    if(seed!==site.seed||mode!==(site.mode??'explore')||point[0]!==site.point[0]||point[1]!==site.point[1])return
    return {visit:link.visit,seed,point,mode,destination:site.destination}
  }
  return {run,choose,open,selected,has,lookup}
}

const halcyon={seed:'Halcyon',mode:'survival'}
const pad=[-21782.34,-11677.98],lane=[-21926,-11520]
const rounds={
  'sentinel-horde':{seed:'Halcyon',mode:'horde',point:lane,destination:'Glenfield · MX-4 Sentinel'},
  'gunship-horde':{seed:'Halcyon',mode:'horde',point:pad,destination:'Glenfield · Kestrel gunship'}
}
export const roundPostings=Object.keys(rounds)
const sites={
  ...rounds,
  military:{...halcyon,point:[-21760,-11461],destination:'Glenfield · Military command'},
  airlift:{...halcyon,point:pad,destination:'Glenfield · Airlift'},
  motorpool:{...halcyon,point:[-21912.23,-11542],destination:'Glenfield · Motor pool'},
  sentinel:{...halcyon,point:lane,destination:'Glenfield · MX-4 Sentinel'},
  gunship:{...halcyon,point:pad,destination:'Glenfield · Kestrel gunship'},
  nightfall:{...halcyon,point:[-56.40016312120415,-32.088414769751616],destination:'Nightfall · 16 Crowood Place'},
  raiders:{...halcyon,point:[-37.82295055629098,37.32250744345478],destination:'Raider house · 19 Hartwick Way'},
  getaway:{...halcyon,point:[-20.96,-30.02],destination:'Getaway · Marham Road'}
}
const house='raid/5lxw75/1qa9jzs'
export const encounters=visitPicker(sites)
export const postingLabels={
  military:['camp','Command'],airlift:['plane','Airlift'],motorpool:['car','Motor pool'],
  sentinel:['crosshair','Sentinel horde'],gunship:['crosshair','Gunship horde']
}
export const postings=Object.keys(postingLabels)
export const needsPursuit=(visit,rules)=>rules?.population===0&&
  (visit==='getaway'||visit==='nightfall'||assaultSize(visit)>0)

const address='16 Crowood Place'
export const shelterSeconds=75
const front=g=>g.space.get(sites.nightfall.point)?.doors.find(d=>d.name===address)

// In this encounter the first bell rings out in the street. Visitors
// investigate the sound at the original crossing, even if the player
// picks another building. The alarm never tracks the survivor indoors.
export function shelterBell(g,before){
  const watch=nightWatch(g),p=sites.nightfall.point
  if(watch?.night&&watch.evening===0&&before<watch.start&&g.space.get(p))
    g.horde.hear(p,26,2,false,g.space.height(p))
}

// Only this visit has a guided first night. Leave the town, set a
// waypoint or start the relay and the ordinary objectives take over.
export function shelterGoal(g){
  if(!g.nightfall||g.marker||g.driving||g.mission?.phase||dist2(g.p,sites.nightfall.point)>48**2)return
  const watch=nightWatch(g)
  if(!watch||watch.evening!==0)return
  const door=front(g)
  if(!door)return
  if(!g.room)return g.space.open.has(door.id)?
    {title:'Enter '+address,hint:'Move through the open door',p:door.p}:
    {title:'Get inside',hint:address+' · '+keyName('use')+' Open door',p:door.p}
  const id=g.room.stairs?.id||g.room.id
  if(g.space.open.has(id))return {title:'Close the front door',hint:'Aim at the open door · '+keyName('use')+' Close'}
  if(g.bag.board&&!g.space.blocked.has(id)&&!g.room.level)
    return {title:'Seal the entrance',hint:'Face the door · '+keyName('quickPack')+' · Door boards · Place'}
  if(!coveringLight(g)&&g.bag.lantern)
    return {title:'Light the room',hint:'Turn indoors · '+keyName('lantern')+' Lantern · '+keyName('use')+' Place'}
  return {title:'Survive until dawn',hint:'Stay quiet and watch the windows'}
}

// The direct start points to the real shared case. A waypoint, a relay
// in progress or leaving the command post restores normal navigation.
export function commandGoal(g){
  if(!g.militaryStart||g.marker||g.driving||g.pilot||g.mission?.phase)return
  const d=g.space.get(g.p)
  if(d?.garrison?.kind==='airlift'&&dist2(g.p,sites.airlift.point)<12**2){
    const heli=d.planes?.find(v=>v.type==='kestrel')
    if(heli&&!g.planes.get(heli.id)?.modified)return {title:'Pilot the Kestrel',p:heli.p,
      hint:keyName('use')+' Board  ·  Hold '+keyName('climb')+' to rise'}
  }
  if(d?.garrison?.kind==='transport'&&dist2(g.p,sites.motorpool.point)<13**2){
    const truck=d.vehicles.find(v=>v.military==='troop'&&dist2(v.p,sites.motorpool.point)<10**2)
    const car=g.vehicles[truck?.id]
    if(car&&dist2(car.p,truck.p)<3**2)return {title:'Drive the MX-6',p:car.p,
      hint:keyName('use')+' Board by the cab  ·  Drive out to the apron'}
  }
  if(d?.garrison?.kind!=='command'||dist2(d.origin,sites.military.point)>64**2)return
  const f=d.containers.find(c=>c.military==='command')
  if(!f||Object.hasOwn(g.cache,f.id))return
  const close=dist2(g.p,f.p)<2.35**2
  return {title:close?'Search the black case':'Raid bunker 00',p:f.p,
    hint:close?keyName('quickPack')+'  ·  Vicinity  ·  Wear set':'Command reserve  ·  Watch for heavy guards'}
}

// The player may have arrived at setup from a bookmark. Keep that exact
// pin and mode on the way back, while retaining edits to their survivor.
export function chooseEncounter(app,visit){
  const {seed,point,link,mode,siege}=app
  const round=roundSeat(visit),group=round?roundPostings:postings
  const change=group.includes(link?.visit)&&group.includes(visit)
  if(app.panelId!=='new'||app.fitting?.draft||link?.visit&&!change)return false
  if(round?mode!=='horde':mode!=='survival'&&mode!=='explore')return false
  if(!encounters.choose(app,visit))return false
  app.link.previous=change?link.previous:{seed,point,link,mode,siege}
  return true
}

export function unpinEncounter(app){
  const visit=encounters.selected(app)?.visit
  if(!visit||!app.link.previous)return
  Object.assign(app,app.link.previous)
  return postings.includes(visit)?'military':visit
}

// The gameplay nonce can repeat. Use the same independent save identity
// as an imported copy, for both the initial claim and every later write.
export function encounterSlot({visit,saved,benchmark},online){
  if(!saved&&!online&&!benchmark&&encounters.has(visit))return crypto.randomUUID()
}

// Apply after the normal street and mission are ready, before the first
// camera. The world owns the occupants, the car and every pursuer.
export function enterEncounter(g,key){
  if(!encounters.has(key))return false
  const {point,seed,mode}=sites[key],p=point.slice()
  if(g.firstVisit!==key||!g.ready||g.tick||g.aim||g.benchmark||g.serverReplica||g.trafficReplica||
    g.mode!==mode||g.seed!==seed||dist2(g.p,p)>1||needsPursuit(key,g.rules))
    throw Error('Choose this encounter in a new offline '+(mode==='horde'?'Horde':'Survival')+' game.')
  const y=g.space.height(p)
  if(!g.space.get(p)||g.space.room(p,y)||g.space.water(p,y)||g.space.solid(p,y,.36))
    throw Error('The street at this starting point is blocked.')
  const command=key==='military',post=postings.includes(key),assault=assaultSize(key,g.rules)
  const sector=g.space.get(p)
  const seat=roundSeat(key)
  if(seat){
    if(!g.round.size||g.horde.count!==g.round.size)throw Error('The opening horde could not reach the base.')
    g.firstVisit=null
    g.p=p;g.y=y;g.room=null;g.walkView=false
    deploy(g,sector,seat)
    g.log('Glenfield · Clear all '+g.round.size+' infected. Press '+keyName('mountSight')+' to track and hold '+keyName('mountFire')+' to fire.')
    g.updateContext()
    return true
  }
  const next=key==='airlift'?sector.planes?.find(v=>v.type==='kestrel'):
    key==='motorpool'?sector.vehicles.find(v=>v.military==='troop'&&dist2(v.p,p)<10**2):null
  if(post&&!command&&!assault&&!next)throw Error('The vehicle at this post is unavailable.')
  const door=key==='nightfall'&&front(g)
  if(key==='nightfall'&&!door)throw Error('16 Crowood Place is unavailable.')
  const site=key==='raiders'&&g.raids.sites.get(house)
  if(key==='raiders'&&!site)throw Error('19 Hartwick Way is unavailable.')
  g.p=p;g.y=y;g.room=null;g.walkView=false
  g.yaw=g.camYaw=g.skyYaw=command?0:next?heading(sub(next.p,p)):door?heading(sub(door.p,p)):site?heading(sub(site.p,p)):-.4633
  g.pitch=command?-.079:next?.054:site?.094:.065
  g.firstVisit=null
  if(post){
    g.militaryStart=true
    g.clock=560
    seedClimate(g)
    if(assault)launchAssault(g,key,assault)
    g.log(assault?assault+' infected at the crossing · '+keyName('mountSight')+' Track  ·  '+keyName('mountFire')+' Fire  ·  '+keyName('mountHeavy')+(key==='gunship'?' Rockets':' Grenades'):
      command?'Glenfield · Search bunker 00, then take the right-hand lift down to B-40. Heavy guards withstand five times as much damage.':
      key==='airlift'?'Airlift · Board the Kestrel and climb above the tower before turning.':
      'Motor pool · Both trucks are fuelled. Check the cargo bay before departure.')
  }
  if(door){
    // Give this independent save one set of boards. Every other item,
    // inhabitant and opening is part of the regular Survival game.
    g.clock=nightWatch(g).end-shelterSeconds*MINUTES_PER_SECOND
    seedClimate(g)
    g.nightfall=true
    g.bag.board=1
    g.log('Last light on Crowood Place. Secure the house and survive until dawn.')
  }
  g.raids.update(0)
  g.horde.seedArea()
  if(site){
    if(!g.raids.groups.get(house)?.members.length)throw Error('The raiders could not reach 19 Hartwick Way.')
  }else if(key==='getaway'&&(!g.traffic.requestGetaway(g,{showcase:true})||!g.traffic.cars.get(g.traffic.escape?.id)?.driverHP))
    throw Error('The getaway route is blocked.')
  g.horde.count=g.enemies.filter(z=>z.hp>0).length
  g.updateContext()
  return true
}
