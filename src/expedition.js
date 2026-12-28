import {button,esc} from './icons.js'
import {decay,dist,dist2,facing,readableDistance,turn} from './geo.js'
import {shareViewLink} from '../Elsewhere/app/view-link.js'
import {codeLimit,ExpeditionLink,readDescription} from './expedition-link.js'
import {validDNA,publicHuman,validPublicHuman,humanWear,readHumanWear} from './dna-format.mjs'
import {peerAppearance,readPeerAppearance} from './wardrobe/gameplay.js'

// A connection belongs to one live game. Descriptions, network addresses
// and peer positions never enter the survivor or the exported world.
const sessions=new WeakMap()
const point=(x,z)=>[x,z].every(n=>Number.isFinite(n)&&Math.abs(n)<=2**39)
const suits=['hiker','female-mechanic','fisherman']
const styles=['walk','crouch','swim','travel']
const stopped=()=>{}
const radians=a=>Math.atan2(Math.sin(a),Math.cos(a))
const locationCode=g=>shareViewLink('',{seed:g.seed,x:g.p[0],y:g.p[1],z:17})
const style=g=>g.flight||g.pilot||g.helm||g.driving||g.trainTrip?'travel':g.swimming?'swim':g.crouch?'crouch':'walk'
const height=y=>Number.isFinite(y)&&y>= -20000&&y<=40000
const arrived=(goal,p,y,mode)=>(mode==='walk'||mode==='crouch')&&dist2(p,goal.p)<=8**2&&
  (goal.y===null||Math.abs(goal.y-y)<=2.6)
export function teammate(g){return sessions.get(g)?.actor}
export function rallyPoint(g){return sessions.get(g)?.goal}
export function closeExpedition(g){
  const s=sessions.get(g)
  if(!s)return
  sessions.delete(g)
  s.link?.close()
}
function checkRally(g,s){
  const goal=s.goal
  if(!goal||goal.done)return
  const local=goal.local
  if(arrived(goal,g.p,g.y,style(g)))goal.local=true
  if(goal.local&&goal.remote){
    goal.done=true
    g.message('Rally complete · both teammates visited the point',5)
    s.refresh()
  }else if(local!==goal.local){
    g.message('You reached the rally · waiting for your teammate')
    s.refresh()
  }
}
function broadcast(g,s,idle=false){
  if(!s.link?.open)return
  if(g.dead||g.seed!==s.link.seed){closeExpedition(g);return}
  checkRally(g,s)
  const [x,z]=g.p
  if(!point(x,z)||!Number.isFinite(g.y)||!Number.isFinite(g.yaw))return
  if(s.link.human){
    const tag=g.human?humanWear(g.humanState):''
    if(g.human!==s.sentHuman){
      if(s.link.send(['human',publicHuman(g.human)||'',tag])){
        s.sentHuman=g.human
        s.sentWear=tag
      }
    }else if(tag&&tag!==s.sentWear&&s.link.send(['human',tag]))s.sentWear=tag
  }
  if(s.link.wardrobe){
    // Older Team builds accept exactly two entries. Negotiate the optional
    // Studio code separately, and send it only with appearance changes.
    const code=peerAppearance(g,!!s.link.humanLayers),dna=s.link.survivor?g.dna??'':''
    if(code!==(s.appearance??'')||dna!==(s.sentDNA??'')){
      if(s.link.send(s.link.survivor?['wardrobe',code,dna]:['wardrobe',code])){
        s.appearance=code
        s.sentDNA=dna
      }
    }
  }
  s.link.send(['position',x,z,g.y,radians(g.yaw),idle?0:Math.min(12,Math.max(0,g.speed||0)),style(g),
    suits.includes(g.outfit)?g.outfit:'hiker',s.goal?.id??0])
}
function receive(g,s,m){
  if(m[0]==='human'){
    if(!s.link.human||m.length!==2&&m.length!==3)return false
    const code=m.length===3?m[1]:s.human,tag=m.at(-1)
    if(code===''&&tag===''&&m.length===3){
      s.human=s.humanState=undefined
    }else{
      const state=readHumanWear(tag)
      if(!state||!validPublicHuman(code))return false
      s.human=code
      s.humanState=state
    }
    if(s.actor){
      s.actor.human=s.human
      s.actor.humanState=s.humanState
    }
    return true
  }
  if(m[0]==='wardrobe'){
    if(!s.link.wardrobe||m.length!==(s.link.survivor?3:2))return false
    if(s.link.survivor&&m[2]!==''&&!validDNA(m[2]))return false
    s.wardrobe=readPeerAppearance(m[1],s.link.humanLayers&&!!s.human)
    s.dna=m[2]||undefined
    if(s.actor){
      s.actor.wardrobe=s.wardrobe
      s.actor.dna=s.dna
    }
    return true
  }
  if(m[0]==='rally'){
    const [,id,x,z,y]=m,last=s.goal?.id??0
    // Guest uses even numbers, host uses odd. Concurrent pings converge
    // on the host's choice without writing to either local route.
    if(m.length!==5||!Number.isSafeInteger(id)||id<2||id>last+3||id%2!==Number(!s.link.host)||
      !point(x,z)||y!==null&&!height(y))return false
    if(id<=last)return true
    s.goal={id,p:[x,z],y}
    g.message('New rally point · Journal → Team',5)
    broadcast(g,s)
    s.refresh()
    return true
  }
  const [kind,x,z,y,yaw,speed,mode,outfit,id]=m
  if(m.length!==9||kind!=='position'||!point(x,z)||!height(y)||
    !Number.isFinite(yaw)||Math.abs(yaw)>Math.PI||!Number.isFinite(speed)||speed<0||speed>12||
    !styles.includes(mode)||!suits.includes(outfit)||!Number.isSafeInteger(id)||id<0||
    s.actor&&s.actor.outfit!==outfit)return false
  const first=!s.actor
  s.target={p:[x,z],y,yaw,speed,mode,outfit,wardrobe:s.wardrobe,dna:s.dna,
    ...s.human&&{human:s.human,humanState:s.humanState}}
  if(first||dist2(s.actor.p,s.target.p)>25**2){
    s.actor={...s.target,p:[x,z],velocity:[0,0],attack:0,stagger:0,health:100,vertical:0}
  }
  const goal=s.goal
  if(goal&&goal.id===id&&arrived(goal,s.target.p,y,mode)&&!goal.remote){
    goal.remote=true
    checkRally(g,s)
    s.refresh()
  }
  if(first)s.refresh()
  return true
}

export function stepExpedition(g,dt){
  const s=sessions.get(g)
  if(!s?.link?.open)return
  if(g.dead||g.seed!==s.link.seed){closeExpedition(g);return}
  s.elapsed+=dt
  if(s.elapsed>=.1){s.elapsed=0;s.sent=Date.now();broadcast(g,s)}
  const a=s.actor,b=s.target
  if(!a||!b)return
  const t=Math.min(.2,Math.max(0,dt))
  for(let i=0;i<2;i++)a.p[i]=decay(a.p[i],b.p[i],19,t)
  a.y=decay(a.y,b.y,19,t)
  a.yaw=radians(a.yaw+turn(a.yaw,b.yaw)*(1-Math.exp(-19*t)))
  a.mode=b.mode;a.speed=b.speed
  a.velocity=facing(a.yaw).map(n=>n*a.speed)
  a.immersion=a.mode==='swim'?1:0
}

function setup(g,s,address,offer){
  const notify=status=>{
    if(sessions.get(g)!==s)return
    s.code=''
    if(status==='connected'){
      s.stage='live';s.note=''
      g.message('Teammate joined · Open Journal → Team to set a rally',5)
    }else{
      sessions.set(g,{note:status})
      g.message(status)
    }
    s.refresh()
  }
  s.link=new ExpeditionLink(g.seed,address,offer,notify,m=>receive(g,s,m),()=>{
    if(!s.sent||Date.now()-s.sent>500)broadcast(g,s,true)
  })
}
async function copyCode(field){
  if(!field)return
  try{
    await navigator.clipboard.writeText(field.value)
    const el=globalThis.document?.getElementById('teamFeedback')
    if(el)el.textContent='Copied'
  }catch{
    field.focus();field.select()
    const el=globalThis.document?.getElementById('teamFeedback')
    if(el)el.textContent='Text selected · use Ctrl+C or ⌘C'
  }
}
export async function expeditionAction(g,action,refresh=stopped,doc=globalThis.document){
  if(!g||g.dead||g.benchmark||g.mode==='horde')return
  const el=id=>doc?.getElementById(id)
  if(action==='copy'||action==='location')return copyCode(el(action==='copy'?'teamOutput':'teamLocation'))
  let s=sessions.get(g)
  if(action==='leave'){
    closeExpedition(g);refresh();return
  }
  if(s?.link?.open){
    if(action==='ping'){
      const [x,z]=g.marker||g.p,y=g.marker?null:g.y
      const id=2*(Math.floor((s.goal?.id??0)/2)+1)+Number(s.link.host)
      if(point(x,z)&&(y===null||height(y))&&s.link.send(['rally',id,x,z,y])){
        s.goal={id,p:[x,z],y}
        broadcast(g,s)
      }else g.message('Rally not sent · try again in a moment')
    }else if(action==='mark'||action==='follow'){
      const p=action==='mark'?s.goal?.p:s.target?.p
      if(p){
        g.marker=p.slice();g.route=null;g.directions=null
        g.message('Waypoint set · '+readableDistance(dist(g.p,p)))
      }
    }
    refresh()
    return
  }
  const incoming=el('teamInput')?.value?.trim()||''
  if(action==='accept'&&s?.stage==='invite'){
    let answer
    try{answer=readDescription(incoming,g.seed,s.link.room)}
    catch(e){s.note=e.message;refresh();return}
    s.stage='connecting';s.note='';refresh()
    try{await s.link.accept(answer)}
    catch{s.link.close('Could not use that answer. Start a fresh invitation.')}
    return
  }
  if(s?.link||!['invite','join'].includes(action))return
  const address=el('teamServer')?.value?.trim()||''
  let offer
  try{
    if(action==='join')offer=readDescription(incoming,g.seed)
    s={stage:'gathering',elapsed:0,refresh}
    sessions.set(g,s)
    setup(g,s,address,offer)
  }catch(e){
    sessions.set(g,{note:e.name==='Error'?e.message:'This browser cannot start a direct connection.'})
    refresh()
    return
  }
  refresh()
  try{
    const code=await s.link.describe(offer)
    if(sessions.get(g)!==s||s.link.open)return
    s.code=code
    s.stage=offer?'answer':'invite'
    refresh()
  }catch{s.link.close('Could not gather a direct connection. Check your network and try again.')}
}

const control=(id,label,ico,css)=>button('expedition:'+id,label,ico,css)
const input=label=>'<label>'+label+'<textarea id="teamInput" dir="ltr" translate="no" autocapitalize="off" spellcheck="false" autocomplete="off" maxlength="'+codeLimit+'"></textarea></label>'
export function expeditionPanel(g){
  if(g.mode==='horde'||g.benchmark)return '<p>Start Survival or Exploration to form a team.</p>'
  const s=sessions.get(g)||{},goal=s.goal
  const finish=control('leave',s.stage==='live'?'Leave team':'Cancel','x')
  const live=s.stage==='live'
  let content
  if(live){
    const player=s.target
    const state=goal?.done?'Rally complete':goal?.local?'Waiting for teammate':goal?.remote?'Teammate has arrived':'Both players travelling'
    content='<div class="split"><h3>Two survivors connected</h3>'+finish+'</div>'+
      (player?'<p>Teammate · '+readableDistance(dist(g.p,player.p))+' away</p>'+control('follow','Mark teammate','compass'):'<p>Receiving position…</p>')+
      (goal?'<hr class="rule"><h3>'+state+'</h3><p>'+readableDistance(dist(g.p,goal.p))+' to the rally</p>'+
        control('mark','Mark rally','pin'):'')+
      '<p class="note">Visit within 8 m on foot. Rally here also matches your level. Marking a destination replaces your personal waypoint.</p>'+
      control('ping',g.marker?'Rally at waypoint':'Rally here','signal','primary')
  }else if(!s.link){
    content='<h3>Travel together</h3><p>First send this location to a friend. They can paste it into New game, then open Journal → Team in the same world.</p>'+
      '<div class="teamLocation"><input aria-label="Start location" id="teamLocation" dir="ltr" translate="no" spellcheck="false" type="text" readonly value="'+esc(locationCode(g))+'">'+
      control('location','Copy location','link')+'</div>'+
      '<p class="note">Only exchange codes privately with someone you trust. A direct connection can reveal network addresses. No microphone or camera access.</p>'+
      '<details><summary>Connecting over the internet</summary><p>Some networks need a trusted STUN service to discover your public address. Leave blank for a local connection. Networks requiring a relay cannot connect.</p>'+
      '<label>Optional STUN host and port<input type="text" id="teamServer" dir="ltr" translate="no" autocapitalize="off" spellcheck="false" maxlength="260" placeholder="host:port" autocomplete="off"></label></details>'+
      control('invite','Create invitation','link','primary')+
      '<hr class="rule">'+input('Or paste an invitation')+control('join','Join team','arrow')
  }else if(s.stage==='gathering'||s.stage==='connecting'){
    content='<p>'+(s.stage==='gathering'?'Gathering network addresses…':'Connecting to teammate…')+'</p>'+finish
  }else{
    const host=s.stage==='invite'
    content='<h3>'+(host?'Send your invitation':'Send your answer')+'</h3>'+
      '<textarea aria-label="Your code" id="teamOutput" dir="ltr" translate="no" readonly spellcheck="false">'+esc(s.code)+'</textarea>'+
      control('copy',host?'Copy invitation':'Copy answer','link','primary')+
      (host?input('Paste the answer from your friend')+control('accept','Connect','arrow'):
        '<p>Keep this game open while the host accepts your answer.</p>')+finish
  }
  return '<section class="teamPanel"><p id="teamFeedback" role="status">'+esc(s.note)+'</p>'+content+
    '<p class="note">Your appearance, live position and rally points are shared. Time, supplies, hazards and saves stay local. Leaving the game ends the link.</p></section>'
}
