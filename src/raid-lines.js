import {clamp,dist2} from './geo.js'
import {legs} from './injury.js'

// Only this fixed vocabulary can address the bank. The same literal line
// travels to peers and appears in the live region, including when muted.
export const orders=['Get out of here!','Go! Get out of here!','Go away!']
export const attackOrder='Hit ’em!'
const families=new Map([[orders[0],'getOut'],[orders[1],'goGetOut'],[orders[2],'goAway'],[attackOrder,'hitEm']])
export const spokenLine=line=>families.get(line)

// House guards also signal each other without giving away a new spoken
// order. Each listener hears one short exchange at a time, even if several
// crews react to the same noise. No chatter is stored in the save or sent
// back to the hearing model as another stimulus.
const patrol={investigate:'raidInvestigate',search:'raidSearch',return:'raidReturn'}
const listeners=new WeakMap()
export function callRaidLine(g,a,kind){
  if(!Object.hasOwn(patrol,kind)||!g.sound||!g.p||!a?.p||a.hp<=0||a.stun>0||a.role==='driver'||
    g.dead||g.photo||g.flight||g.trainTrip||g.raids?.notice?.until>g.time)return false
  const high=a.y-g.y
  if(Math.abs(high)>5||dist2(g.p,a.p)+high*high>23**2)return false
  const key=g.raids||g,t=g.time
  let ear=listeners.get(key)
  if(!ear||t<ear.last){
    ear={last:-Infinity}
    listeners.set(key,ear)
  }
  if(t-ear.last<2.8||t-(ear[kind]??-Infinity)<8)return false
  ear.last=ear[kind]=t
  g.sound(patrol[kind],a.p,1,a.y)
  return true
}

// Use the same state edges for the active simulation and a remote pose.
// Walking back a few feet during an idle circuit is not a recall signal.
export function patrolSignal(g,a,previous){
  if(!previous||previous===a.state)return
  if(a.state==='return'&&previous!=='search'&&previous!=='investigate'&&previous!=='pursue')return
  callRaidLine(g,a,a.state)
}

export function raiderStep(g,a,p=a.p){
  if(a.travel<(a.nextStep??.34)||a.speed<=.1||a.hp<=0||a.role==='driver')return
  a.nextStep=a.travel+(a.missing&legs?.49:a.speed>2.6?1.05:.73)
  const gain=clamp(.29+.13*a.speed,.29,.83)
  g.sound(g.space.room(p,a.y)?'floor':'step',p,gain,a.y,a)
}
