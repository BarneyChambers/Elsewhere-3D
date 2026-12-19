import {dist2,heading,sub} from './geo.js'

// A visit supplies a known destination. The ordinary New game screen owns
// the survivor, kit and rules. Only direct links allocate a nonce here.
export function visitPicker(sites){
  const has=key=>Object.hasOwn(sites,key)
  function run(visit){
    if(!has(visit))return
    const site=sites[visit]
    return {...site,point:site.point.slice(),mode:site.mode??'explore',visit,
      nonce:crypto.getRandomValues(new Uint32Array(1))[0]}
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
  return {run,choose,open,selected,has}
}

const halcyon={seed:'Halcyon',mode:'survival'}
const sites={
  raiders:{...halcyon,point:[-37.82295055629098,37.32250744345478],destination:'Raider house · 19 Hartwick Way'},
  getaway:{...halcyon,point:[-20.96,-30.02],destination:'Getaway · Marham Road'}
}
const house='raid/5lxw75/1qa9jzs'
export const encounters=visitPicker(sites)
export const needsPursuit=(visit,rules)=>visit==='getaway'&&rules?.population===0

// The player may have arrived at setup from a bookmark. Keep that exact
// pin and mode on the way back, while retaining edits to their survivor.
export function chooseEncounter(app,visit){
  const {seed,point,link,mode,siege}=app
  if(app.panelId!=='new'||app.fitting?.draft||mode!=='survival'&&mode!=='explore'||link?.visit)return false
  if(!encounters.choose(app,visit))return false
  app.link.previous={seed,point,link,mode,siege}
  return true
}

export function unpinEncounter(app){
  const visit=encounters.selected(app)?.visit
  if(!visit||!app.link.previous)return
  Object.assign(app,app.link.previous)
  return visit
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
    throw Error('Choose this encounter in a new offline Survival game.')
  const y=g.space.height(p)
  if(!g.space.get(p)||g.space.room(p,y)||g.space.water(p,y)||g.space.solid(p,y,.36))
    throw Error('The street at this starting point is blocked.')
  const site=key==='raiders'&&g.raids.sites.get(house)
  if(key==='raiders'&&!site)throw Error('19 Hartwick Way is unavailable.')
  g.p=p;g.y=y;g.room=null;g.walkView=false
  g.yaw=g.camYaw=g.skyYaw=site?heading(sub(site.p,p)):-.4633
  g.pitch=site?.094:.065
  g.firstVisit=null
  g.raids.update(0)
  g.horde.seedArea()
  if(site){
    if(!g.raids.groups.get(house)?.members.length)throw Error('The raiders could not reach 19 Hartwick Way.')
  }else if(!g.traffic.requestGetaway(g,{showcase:true})||!g.traffic.cars.get(g.traffic.escape?.id)?.driverHP)
    throw Error('The getaway route is blocked.')
  g.horde.count=g.enemies.filter(z=>z.hp>0).length
  g.updateContext()
  return true
}
