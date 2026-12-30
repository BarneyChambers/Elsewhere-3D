import {setResidency} from '../contract.js'

// The request, generation and previous sector are local. Only reply came
// over the wire. Geometry has no role. A bound sector uses the requested
// logical role, even when its physical handle belongs to an alias target.
const record=x=>x!==null&&typeof x==='object'&&[Object.prototype,null].includes(Object.getPrototypeOf(x))
const natural=x=>Number.isSafeInteger(x)&&x>=0
const header=['id','generation','schema','planKey','role','data']
const field=(object,key)=>{
  const entry=Object.getOwnPropertyDescriptor(object,key)
  return entry?.enumerable&&Object.hasOwn(entry,'value')?entry.value:undefined
}

// Walk only the locally expected shape. No JSON conversion, getters, extra
// properties, sparse lists or handles supplied solely by the peer.
function matches(packet,expected){
  const pairs=[[packet,expected]]
  while(pairs.length){
    const [a,b]=pairs.pop()
    if(b===null||typeof b!=='object'){
      if(a!==b||!(b===null||typeof b==='boolean'||typeof b==='string'||Number.isFinite(b)))return false
      continue
    }
    const list=Array.isArray(b)
    if(list){
      if(!Array.isArray(a)||Object.getPrototypeOf(a)!==Array.prototype||a.length!==b.length)return false
    }else if(!record(a)||!record(b))return false
    const keys=Object.keys(b)
    if(list&&keys.length!==b.length||Reflect.ownKeys(a).length!==keys.length+Number(list))return false
    for(const key of keys){
      const value=field(a,key)
      if(value===undefined)return false
      pairs.push([value,b[key]])
    }
  }
  return true
}

export function receiveSetResidency(state,input,context){
  const fail=(reason,path,actual)=>({
    ok:false,next:state,events:[],reason,
    receipt:reason==='version_conflict'
      ?{field:path,recovery:'reload_matching_world',supportedSchema:1,actualSchema:natural(actual)?actual:null}
      :{field:path}
  })
  const packet=record(context)&&field(context,'reply')
  if(!record(packet)||Reflect.ownKeys(packet).length!==header.length||
     header.some(key=>field(packet,key)===undefined))return fail('invalid_reply','context.reply')
  if(packet.schema!==1)return fail('version_conflict','reply.schema',packet.schema)
  const {requestId,generation,role,reply,...request}=context
  if(!natural(requestId)||packet.id!==requestId)return fail('stale_reply','reply.id')
  if(!natural(generation)||packet.generation!==generation)return fail('stale_reply','reply.generation')
  if(typeof state?.planKey!=='string'||packet.planKey!==state.planKey)return fail('world_conflict','reply.planKey')
  // A retry of the final release still names the previous visit. Only a
  // new generation can start a geometry-only visit after a bound one.
  const entering=state.stream?.status==='released'&&input?.epoch>state.stream.epoch
  const logical=request.binding?.role??(entering?null:state.stream?.binding?.role??null)
  if(role!==logical||packet.role!==logical)return fail('role_conflict','reply.role')
  // A refusal can discard a fresh, obsolete bundle, never the installed
  // one. Recompute from the trusted request before returning any effects.
  const checked=setResidency(state,input,request)
  if(!checked.ok)return checked
  if(!matches(reply.data,checked))return fail('result_mismatch','reply.data')
  return checked
}
