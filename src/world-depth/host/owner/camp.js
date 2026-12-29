import {GENERATOR_ID} from '../../../../Elsewhere/src/revision.js'
import {action,menuAction,packAction} from '../../../server-actions.js'
import {makeFrame} from '../../../server-frame.js'
import {applyCommand} from '../contract.js'
import {actionKeys,bindable} from '../../../action-bar.js'
import {vicinity} from '../../../vicinity.js'
import {inScope,neededItems,validScope} from '../../../transfer-plan.js'

const source='drop/camp-kit'
const taking=new WeakSet()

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

// The co-located room supplies a single world store, an already resolved
// binding, its live clock and the existing SharedState. Never create a grant
// from a pickup or infer an actor from the contents of the replica's pack.
export function campSeat({room,connection},canRead){
  const {shared,state:initial,id}=room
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
    let checkpoint
    function commit(){
      if(retry!==undefined&&!canRead?.(session,retry,data,pending))return
      if(!current(session)||taking.has(shared)||room.tick!==tick||room.gameMs!==gameMs||
        room.binding!==binding||session.dedicated!==true||session.game.serverReplica!==true||
        Object.hasOwn(session.game,'savedGenerator')&&session.game.savedGenerator!==GENERATOR_ID)return
      const before=room.state
      const result=applyCommand(before,input,authority)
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
        taking.add(shared)
        try{
          // Bind through the normal action bar to preserve its layout.
          if(bulk&&!includesWall(game,scope,panel))return
          // Search must still have this exact container open on the host.
          const message=panel?menuAction('take',cargo,{id:source},count):
            shortcut?packAction('bind',cargo,{id:source},true,undefined,index):
            packAction('take',cargo,{id:source},false,count)
          if(!action(game,message))return
          room.state=result.next
          // Only a new commitment can collect other stacks.
          if(bulk)action(game,panel?menuAction('all',scope,{id:source}):packAction('all',scope))
        }finally{taking.delete(shared)}
      }
      return {id:input.id,version:1,session:pending,result}
    }
    function frame(last){
      return structuredClone(makeFrame(game,{seq:last||0}))
    }
    return {state,request:{input,authority,pending},commit,frame,get checkpoint(){return checkpoint}}
  }
  return {current,prepare,owns:data=>campTake(data,game),observed(){revision=room.state.target.revision}}
}
