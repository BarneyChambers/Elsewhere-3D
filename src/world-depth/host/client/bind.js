import {GENERATOR_ID} from '../../../../Elsewhere/src/revision.js'
import {receiveApplyCommand} from './receive.js'

const own=(object,key)=>object&&typeof object==='object'?
  Object.getOwnPropertyDescriptor(object,key)?.value:undefined

// game and context are held locally. Only packet comes from the frame.
// A connection may have been replaced between submission and display.
// Never infer payment from an ACK number, bag delta or the age of the UI.
export function bindApplyCommand(game,state,packet,context){
  const reset=(reason,field,recovery='rejoin')=>({
    ok:false,next:state,events:[],reason,receipt:{field,recovery},ui:'reset',pending:false
  })
  const seed=own(game,'seed'),authority=own(context,'authority')
  if(typeof seed!=='string'||!seed||seed.length>80||seed.trim()!==seed||/[\r\n]/.test(seed)||
     own(state,'world')!==JSON.stringify([GENERATOR_ID,seed,'world',1]))
    return reset('world_conflict','game.seed','reload_matching_world')
  if(Object.hasOwn(game,'savedGenerator')&&own(game,'savedGenerator')!==GENERATOR_ID)
    return reset('world_conflict','game.savedGenerator','reload_matching_world')
  if(own(authority,'generator')!==GENERATOR_ID)
    return reset('world_conflict','context.authority.generator','reload_matching_world')

  const mode=own(state,'mode')
  if(mode==='trusted-host'){
    if(own(game,'serverReplica')!==true)return reset('wrong_mode','game.serverReplica')
    const actor=own(game,'roadSeat')
    if(typeof actor!=='string'||!actor||actor!==own(authority,'actor'))
      return reset('wrong_actor','game.roadSeat')
  }else if(mode==='solo'){
    if(Object.hasOwn(game,'serverReplica')&&own(game,'serverReplica')!==false||
       Object.hasOwn(game,'roadSeat')||Object.hasOwn(game,'coopWorld'))
      return reset('wrong_mode','game')
    if(own(own(context,'pending'),'invite')!==null)return reset('session_conflict','context.pending.invite')
  }else return reset('wrong_mode','state.mode')

  // The strict receiver checks the exact session, retained request, grant,
  // optional independently restored checkpoint and the full owner decision.
  // Only the inventory owner can publish a returned proposal.
  const result=receiveApplyCommand(state,packet,context)
  return {...result,pending:result.ui==='keep'}
}

// This is a private client checkpoint, never a field in saveWorld. Compare
// a browser fingerprint of the original seat on recovery. It confers no
// authority. The live room must independently confirm the grant and receipt.
async function fingerprint(value){
  const bytes=new TextEncoder().encode(JSON.stringify(value))
  return Array.from(new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256',bytes)))
}

export async function campRecord(saved){
  const {input,data,pending,origin,join,room,invites,nonce,owner,epoch}=saved
  const body={v:1,generation:pending.generation,input,data}
  const seat=[origin,join,room,invites,pending.invite,pending.connection,nonce,owner,epoch,body]
  return JSON.stringify({...body,seat:await fingerprint(seat)})
}

// A new guest, invitation, world or hosting epoch gets a different
// local key. Keep the public room identity out of the storage key.
export async function campClaimKey(session,seat,world){
  const scope=[seat,session.origin,session.hello.room,session.room,session.invites,session.role,world]
  return 'elsewhere3d.camp.'+(await fingerprint(scope)).join('.')
}

// Keep private transport values local. Only the actual button fields and
// typed request may enter a client recovery record.
export function retainCampTake(waiting,data,session){
  const {camp,room,socket,invites,game,request}=waiting
  const {owner,epoch}=request.authority
  const {cmd,kind,k,source,one,count,index}=data
  return {camp,room,socket,invites,nonce:game.nonce,owner,epoch,
    origin:session.origin,join:session.hello.room,
    input:structuredClone(request.input),pending:{...request.pending},
    data:{cmd,kind,k,source,one,count,index}}
}

export function sameCampTake(saved,session,retry,data,pending){
  if(!saved||!retry)return false
  const {input,pending:old,data:prior}=saved
  return saved.origin===session.origin&&saved.join===session.hello.room&&
    saved.camp===session.camp&&saved.room===session.room&&saved.nonce===session.game?.nonce&&
    input.actor===session.role&&input.id===retry.id&&input.revision===retry.revision&&
    input.world===retry.world&&input.actor===retry.actor&&input.kind===retry.kind&&
    input.target===retry.target&&input.tick===retry.tick&&input.payload.payer===retry.payload?.payer&&
    input.payload.cargo===retry.payload.cargo&&input.payload.count===retry.payload.count&&
    Number.isSafeInteger(old.generation)&&old.generation>=0&&
    old.connection===pending.connection&&old.invite===pending.invite&&
    saved.invites===JSON.stringify(session.invites)&&Number.isSafeInteger(pending.generation)&&
    pending.generation===old.generation+(session.ws===saved.socket?0:1)&&
    data.cmd===prior.cmd&&data.kind===prior.kind&&data.index===prior.index&&data.source===prior.source&&
    (data.kind!=='all'&&data.cmd!=='all'||data.k===prior.k)
}

// A changed socket may read one existing receipt. The original logical
// buyer, room and game must all match the newly confirmed session.
export function sameCampSeat(saved,session){
  const pending=saved?.pending
  return !!pending&&Number.isSafeInteger(pending.generation)&&pending.generation>=0&&
    Number.isSafeInteger(session?.generation)&&session.generation===pending.generation+1&&
    typeof session.role==='string'&&!!session.role&&saved.actor===session.role&&pending.connection===session.role&&
    typeof session.room==='string'&&!!session.room&&pending.invite===session.room&&
    saved.invites===session.invites&&typeof session.owner==='string'&&saved.owner===session.owner&&
    typeof session.world==='string'&&saved.world===session.world&&saved.nonce===session.nonce
}

// The dedicated server owns the clock, reach and available capacity. The
// browser owns the outstanding request and the current socket generation.
// Never derive an identity, payer or quantity from an inbound decision.
export function bindRoomCamp(game,expected,decision,tick,session,frame){
  const reset=reason=>({ok:false,ui:'reset',pending:false,reason,events:[]})
  const {actor,world,owner,nonce,count,pending}=expected
  const source='drop/camp-kit',id=JSON.stringify(['camp',world,nonce,actor])
  const entity=JSON.stringify([world,'entity',source,0])
  const notice=frame?.campReply
  if(notice?.reason==='stale_revision'){
    // Accept the owner's public target only. A missing delta is not an
    // authoritative receipt and cannot be used to manufacture a revision.
    const resync=notice.resync
    if(decision!==null||notice.decision!==null||Object.keys(notice).length!==4||
       !resync||Object.keys(resync).length!==4||resync.world!==world||resync.target!==entity||
       resync.revision!==1||resync.remaining!==0||
       notice.seq!==expected.seq||!Number.isSafeInteger(tick)||tick<0||
       game.serverReplica!==true||game.roadSeat!==actor||game.nonce!==nonce||
       world!==JSON.stringify([GENERATOR_ID,game.seed,'world',1])||
       session.generation!==pending.generation||session.invite!==pending.invite||
       session.connection!==actor||pending.connection!==actor)return reset('request_conflict')
    const rows=frame.data.stock?.filter(row=>row[0]===source)
    const removed=frame.data.drops&&!frame.data.drops.some(d=>d.id===source)
    if(!rows?.length&&!removed)return {ok:false,ui:'keep',pending:true,events:[]}
    if(rows?.length>1||rows?.[0]?.[1]?.wall!==undefined||game.cache[source]?.wall!==undefined)
      return reset('request_conflict')
    return {ok:false,ui:'clear',reason:'stale_revision',pending:false,events:[],
      receipt:{field:'input.revision',recovery:'resync_target',
        resync:{...resync}}}
  }
  if(!decision)return reset('pickup_unavailable')
  const {input,state,authority,result}=decision
  const target=state?.target,grant=state?.grants?.[0]
  const binding=authority?.binding
  const prior=state?.committed?.[0]?.receipt
  if(state?.worldRevision===1&&(!prior||prior.owner!==owner||prior.epoch!==1||
     prior.actor!==actor||prior.actor!==prior.payer||prior.count!==1||prior.cargo!=='wall'||
     prior.id!==JSON.stringify(['camp',world,nonce,prior.actor])))return reset('request_conflict')
  if(!Number.isSafeInteger(tick)||!Number.isSafeInteger(input?.tick)||input.tick<0||input.tick>tick||
     input.tick!==authority?.tick||input.id!==id||input.world!==world||input.kind!=='pack.take'||
     input.target!==entity||input.actor!==actor||input.revision!==0||input.payload?.payer!==actor||
     input.payload.cargo!=='wall'||input.payload.count!==count||
     state?.mode!=='trusted-host'||state.owner!==owner||state.epoch!==1||state.world!==world||
     authority.mode!==state.mode||authority.epoch!==1||authority.owner!==owner||
     authority.actor!==actor||authority.connection!==actor||authority.payer!==actor||
     binding?.schema!==1||binding.planKey!==world||binding.role!==source||
     binding.entity!==entity||binding.siteId!==source||
     state.grants?.length!==1||grant?.actor!==actor||grant.payer!==actor||grant.connection!==actor||
     grant.roles?.length!==1||grant.roles[0]!==source||state.otherTargets?.length!==0||
     target?.id!==entity||target.kind!=='pack'||target.cargo!=='wall'||
     target.source!==source||target.role!==source||target.siteId!==source||
     ![0,1].includes(state.worldRevision)||target.revision!==state.worldRevision||
     target.stock!==1-state.worldRevision)return reset('request_conflict')
  // The socket, exact sequence and room have been matched by CoopSession.
  // Decode the saved owner result through the regular receiver. This only
  // settles the UI. Inventory has already come from an accepted game frame.
  const packet={id,version:1,session:pending,result}
  const reply=bindApplyCommand(game,state,packet,{input,authority,pending,session})
  return reply.ui==='keep'?reset(reply.reason):reply
}
