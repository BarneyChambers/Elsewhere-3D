import {dist2} from './geo.js'
import {bookRadius} from './shopbook.js'
import {cars} from './car-models.js'
import {range,series} from './range.js'

export function hasListings(g){
  const v=g.vehicles[g.driving]
  return g.mode==='explore'||!!g.bag.roadbook||!!(v&&!v.sealed&&g.cache['boot/'+v.id]?.roadbook)
}

// The old advertisement stops being relevant when a vehicle is moved,
// disabled, or already recorded. Live and saved entities take precedence
// over the position and model the generator would have given them.
export function adverts(g,results,exact=false){
  const groups=(exact?range:cars).map(()=>[])
  const ids=new Set()
  for(const a of results){
    if(!cars[a.model]||ids.has(a.id)||dist2(g.p,a.p)>bookRadius**2)continue
    const v=g.vehicles[a.id]
    if(v&&(v.id===g.driving||v.tripTime!=null||v.parked||v.metres>0||v.hp<=0||v.model!==a.model||exact&&series(v)!==series(a)||dist2(a.p,v.p)>.16))continue
    groups[exact?series(a).number:a.model].push(a)
    ids.add(a.id)
  }
  for(const row of groups)row.sort((a,b)=>dist2(a.p,g.p)-dist2(b.p,g.p)||a.id.localeCompare(b.id))
  return groups
}
export function advertAt(book,step=0){
  const {model}=book
  const row=book.ads?.[model]
  if(!row?.length)return
  const pages=book.pages??={}
  pages[model]=((pages[model]||0)+row.length+step)%row.length
  return row[pages[model]]
}
export async function readClassifieds(app,render){
  const {motors,game}=app
  if(!hasListings(game)||motors.status==='loading'||motors.ads)return
  motors.status='loading'
  render(app)
  try{
    const data=await app.world.ask('classifieds',{p:game.p.slice()})
    if(app.motors!==motors||app.game!==game)return
    motors.ads=adverts(game,data,true)
    motors.status='ready'
  }catch{
    motors.status='retry'
  }
  if(app.motors===motors&&app.game===game&&app.group==='Cars'&&app.panelId==='journal')render(app)
}
