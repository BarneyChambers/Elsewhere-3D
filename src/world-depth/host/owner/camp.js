import {GENERATOR_ID} from '../../../../Elsewhere/src/revision.js'
import {action,menuAction,packAction} from '../../../server-actions.js'
import {makeFrame} from '../../../server-frame.js'
import {applyCommand} from '../contract.js'
import {campJournal} from './camp-journal.js'
import {SharedState,restoreState} from '../../../shared-state.js'
import {Game} from '../../../game.js'
import {Land} from '../../../tiles.js'
import {tile} from '../../../geo.js'
import {World} from '../../../../Elsewhere/src/world.js'
import {actionKeys,bindable} from '../../../action-bar.js'
import {vicinity} from '../../../vicinity.js'
import {inScope,neededItems,validScope} from '../../../transfer-plan.js'

const source='drop/camp-kit'
const taking=new WeakSet()

// A trusted room can cross the safe-integer boundary while a client is
// saving its claim. Compare canonical wide clocks without rounding them.
export function validCampClock(value){
  return Number.isSafeInteger(value)&&value>=0||
    typeof value==='string'&&/^[1-9][0-9]{15,19}$/.test(value)&&
    BigInt(value)>9007199254740991n&&BigInt(value)<=18446744073709551615n
}

function monotone(from,to){
  return validCampClock(from)&&validCampClock(to)&&BigInt(to)>=BigInt(from)
}

// The native action uses the same live inventory objects as the simulation.
// Keep every affected container reversible and withhold sounds and messages
// until the single synchronous database write returns. Never yield mid-take.
function stagePickup(g){
  const fields=['bag','perishable','fabrics','stats','actionBar','cache','storedExpiry',
    'storedFabrics','drops','equip','loaded','messages','skills','shopping','deck','mission',
    'keepsakes','bonus','letters','loan','loanCount']
  // A still-open Search and nearby players retain references to entries
  // inside the shared drops and caches. Restore those exact objects too.
  const contents=new Map()
  function remember(value){
    if(!value||typeof value!=='object'||contents.has(value)||Object.isFrozen(value))return
    const type=Object.getPrototypeOf(value)
    if(type!==Object.prototype&&type!==null&&!Array.isArray(value))return
    const before=new Map(Object.entries(value))
    if(Array.isArray(value))before.set('length',value.length)
    contents.set(value,before)
    for(const child of before.values())remember(child)
  }
  const values=fields.map(key=>[key,Object.hasOwn(g,key),g[key]])
  for(const [,,value]of values)remember(value)
  const effects=[]
  const hooks=['sound','message'].map(key=>[key,Object.hasOwn(g,key),g[key]])
  for(const [key] of hooks)g[key]=(...args)=>effects.push([key,args])
  return committed=>{
    for(const [key,own,method]of hooks){
      if(own)g[key]=method
      else delete g[key]
    }
    if(committed){
      for(const [key,args]of effects)g[key](...args)
      return
    }
    for(const [key,own,value]of values){
      if(!own)delete g[key]
      else if(g[key]!==value)g[key]=value
    }
    for(const [value,before]of contents){
      for(const key of Object.keys(value))if(!before.has(key))delete value[key]
      for(const [key,old]of before)
        if(!Object.hasOwn(value,key)||!Object.is(value[key],old))value[key]=old
    }
  }
}


function includesWall(game,scope,panel=false){
  return !!game&&validScope(scope)&&inScope('wall',scope,scope==='needed'?neededItems(game):null)&&
    (panel?!!game.cache[source]?.wall:vicinity(game).some(s=>s.f.id===source&&s.bag.wall))
}

// Decide ownership before the UI predicts a local transfer. Invalid commands
// for the protected item still belong here and must fail without falling back.
export function campTake(data,game){
  if(data?.source===source&&(data.cmd==='take'||data.cmd==='all'))
    return data.cmd==='take'?data.k==='wall':includesWall(game,data.k,true)
  if(data?.cmd!=='pack')return false
  if(data.kind==='all')return includesWall(game,data.k)
  return data.source===source&&data.k==='wall'&&['take','pocket','bind','wear'].includes(data.kind)
}

// Room activation is synchronous, before a first seat can send a command.
// Restore the entire group from the last applicable checkpoint. Never mix
// a restored bag with a fresh cache or rewind a live room on a later join.
const opened=new WeakMap()
function openCampRoom(room){
  const {database,shared,state}=room
  if(!database)return
  const active=opened.get(room)
  if(active){
    if(active.database!==database||active.shared!==shared)throw Error('Camp host changed')
    return active.journal
  }
  const settings=shared.settings
  const journal=campJournal(database,settings,state)
  const progress=journal.read(true)
  if(progress){
    const {seed}=settings,{personal,host}=progress
    if(Object.keys(personal).length!==shared.games.size||
       ![...shared.games.keys()].every(role=>Object.hasOwn(personal,role))||
       room.binding?.entity!==host.target.id||room.binding?.planKey!==host.world)
      throw Error('Different camp roster')
    // read(true) accepts only the exact admission or the full posted HOST
    // state. A later room save can include the pickup and additional moves
    // without changing that receipt, its revision or the simulation clock.
    if(state.worldRevision===host.worldRevision){
      const saved=shared.checkpointGroup()?.shared
      if(!saved?.issuedCamp||saved.clock<progress.shared.clock||saved.cache[source]?.wall)
        throw Error('Conflicting camp checkpoint')
      opened.set(room,{database,journal,shared})
      return journal
    }
    const fresh=new SharedState(settings,progress.shared)
    const world=new World(seed),land=new Land(world),home=world.home
    const start={seed,p:home.p,centre:home.p,town:home.name,yaw:0}
    const sectors=new Map()
    for(const role of shared.games.keys()){
      const saved=restoreState(settings,personal[role],progress.shared)
      if(!saved)throw Error('Missing camp survivor')
      const game=new Game(start,{...settings,testKit:false,saved})
      fresh.bind(role,game)
      const [x,z]=saved.p.map(tile),key=x+':'+z
      if(!sectors.has(key))sectors.set(key,land.generate(x,z,0))
      game.integrate(structuredClone(sectors.get(key)))
      game.readyAtSpawn(true)
    }
    fresh.sync()
    if(!Object.getOwnPropertyDescriptor(room,'shared')?.writable||
       !Object.getOwnPropertyDescriptor(room,'state')?.writable)
      throw Error('Closed camp room')
    room.shared=fresh
    room.state=host
  }
  opened.set(room,{database,journal,shared:room.shared})
  return journal
}

// The co-located room supplies a single world store, an already resolved
// binding, its live clock and the existing SharedState. Never create a grant
// from a pickup or infer an actor from the contents of the replica's pack.
export function campSeat({room,connection},canRead){
  const journal=openCampRoom(room)
  const {shared,state:initial,id,database}=room
  const {world,owner,epoch,target}=initial
  const grant=initial.grants.find(g=>g.connection===connection)
  const actor=grant?.actor,payer=grant?.payer,game=shared.games.get(actor)
  const {role,siteId,id:entity}=target
  let revision=target.revision
  function current(session){
    const {state}=room
    const live=state?.grants?.find(g=>g.connection===connection)
    return !!game&&!!grant&&room.shared===shared&&room.id===id&&session.room===id&&
      session.role===actor&&session.game?.roadSeat===actor&&shared.games.get(actor)===game&&
      game.roadSeat===actor&&!game.serverReplica&&!game.coopWorld&&session.game!==game&&
      game.seed===session.game.seed&&game.mode==='explore'&&game.mode===session.game.mode&&game.nonce===session.game.nonce&&
      state?.mode==='trusted-host'&&state.world===world&&state.owner===owner&&state.epoch===epoch&&
      live?.actor===actor&&live.payer===payer&&Array.isArray(live.roles)&&live.roles.includes(role)&&
      state.target?.id===entity&&state.target.role===role&&state.target.siteId===siteId&&
      room.binding?.schema===1&&room.binding.planKey===world&&room.binding.entity===entity&&
      room.binding.role===role&&room.binding.siteId===siteId&&
      state.target.source===source&&state.target.cargo==='wall'
  }
  function prepare(session,data,retry){
    const panel=data.cmd==='take'||data.cmd==='all'
    if(!current(session)||taking.has(shared)||!panel&&data.cmd!=='pack'||data.dye!==undefined||
       panel&&(data.kind!==undefined||data.one!==undefined)||
       data.one!==undefined&&typeof data.one!=='boolean'||data.one&&data.count!==undefined&&data.count!==1)return
    const kind=panel?data.cmd:data.kind,index=data.index,bulk=kind==='all',shortcut=kind==='bind'
    const scope=bulk?data.k:null
    if(!['take','pocket','bind','all'].includes(kind)||kind!=='take'&&data.count!==undefined||
       data.source!==(bulk&&!panel?undefined:source)||bulk&&!validScope(scope)||
       (shortcut?!Number.isInteger(index)||index<0||index>=actionKeys.length||!bindable(data.k):index!==undefined))
      return
    const {state,tick,gameMs,binding}=room
    // The room join key is private. Public receipts name the run and grant.
    const requestId=JSON.stringify(['camp',world,game.nonce,owner,epoch,actor,
      state.worldRevision,session.commandGeneration,session.seq+1])
    const input={id:retry?.id??requestId,actor,world,kind:'pack.take',target:target.id,
      revision:retry?.revision??revision,tick,payload:{payer,cargo:bulk?'wall':data.k,count:data.count===undefined?1:data.count}}
    const authority={mode:state.mode,owner,epoch,actor,payer,connection,binding,
      generator:GENERATOR_ID,tick,gameMs}
    const pending={generation:session.commandGeneration,connection,invite:session.invites?.[0]??id}
    let checkpoint,posted,clock
    function commit(){
      if(retry!==undefined&&!canRead?.(session,retry,data,pending))return
      if(!current(session)||taking.has(shared)||
        room.binding!==binding||session.dedicated!==true||session.game.serverReplica!==true||
        Object.hasOwn(session.game,'savedGenerator')&&session.game.savedGenerator!==GENERATOR_ID)return
      // Private persistence can span a room turn. Stamp only the transport
      // clock at dispatch, preserving the original command and target revision.
      const before=room.state,now={tick:room.tick,gameMs:room.gameMs}
      if(!monotone(tick,now.tick)||!monotone(gameMs,now.gameMs))return
      clock=Object.freeze(now)
      const sent={...input,tick:clock.tick},host={...authority,...clock}
      const result=applyCommand(before,sent,host)
      // Receipt reads may resync a stale seat, never publish a fresh take.
      if(retry!==undefined&&(result.next!==before||result.events.length))return
      if(before!==state){
        // Only the committed checkpoint can settle a concurrent stale take.
        if(result.reason!=='stale_revision'||before.worldRevision!==state.worldRevision+1||
          before.target.revision!==state.target.revision+1||
          (game.cache[source]?.wall??0)!==before.target.stock)return
        checkpoint=before
      }
      if(result.ok&&result.events.length){
        const {cargo,count}=result.events[0].detail
        // Recheck reach, load and stock in the host action without yielding.
        if(game.cache[source]?.[cargo]!==state.target.stock||!Object.getOwnPropertyDescriptor(room,'state')?.writable)return
        if(!journal||room.database!==database)return
        taking.add(shared)
        let finish
        try{
          // Bind through the normal action bar to preserve its layout.
          if(bulk&&!includesWall(game,scope,panel))return
          // Search must still have this exact container open on the host.
          const message=panel?menuAction('take',cargo,{id:source},count):
            shortcut?packAction('bind',cargo,{id:source},true,undefined,index):
            packAction('take',cargo,{id:source},false,count)
          const prior=game.bag.wall??0
          finish=stagePickup(game)
          if(!action(game,message))return
          // Only a new commitment can collect other stacks.
          if(bulk)action(game,panel?menuAction('all',scope,{id:source}):packAction('all',scope))
          if(room.state!==before||room.database!==database||!current(session))return
          const progress={...shared.checkpointGroup(),host:result.next}
          posted=journal.commit(before,sent,host,progress,prior)
          if(!posted)return
          // Only the successful synchronous room transaction can notify a seat.
          room.state=result.next
        }catch{return}
        finally{
          taking.delete(shared)
          finish?.(!!posted)
        }
      }
      return {id:input.id,version:1,session:pending,result}
    }
    function frame(last){
      return structuredClone(makeFrame(game,{seq:last||0}))
    }
    return {state,request:{input,authority,pending},commit,frame,get clock(){return clock},
      get checkpoint(){return checkpoint},get posted(){return posted}}
  }
  return {current,prepare,owns:data=>campTake(data,game),observed(){revision=room.state.target.revision}}
}
