import {advanceCalendar} from '../contract.js'

// Compare wire data without invoking accessors or accepting hidden fields.
// The trusted proposal bounds traversal even if the packet contains cycles.
function same(expected,actual) {
  if(expected===null||typeof expected!=='object')return Object.is(expected,actual)
  if(actual===null||typeof actual!=='object')return false
  const array=Array.isArray(expected)
  if(array!==Array.isArray(actual))return false
  if(array) {
    if(Object.getPrototypeOf(actual)!==Array.prototype||actual.length!==expected.length)return false
  }else if(![Object.prototype,null].includes(Object.getPrototypeOf(actual)))return false
  const keys=Object.keys(expected)
  if(Reflect.ownKeys(actual).length!==keys.length+(array?1:0))return false
  for(const key of keys) {
    const descriptor=Object.getOwnPropertyDescriptor(actual,key)
    if(!descriptor?.enumerable||!Object.hasOwn(descriptor,'value')||!same(expected[key],descriptor.value))return false
  }
  return true
}

function recover(next,reason,field) {
  return {ok:false,next,events:[],reason,receipt:{field,previous:null},recovery:true}
}

// state and context are the saved local checkpoint and authenticated host
// context. Only the versioned result crosses the untrusted wire. Replaying
// the pure owner also checks the grant, history, mode and admitted clock.
// Return its detached proposal so packet edits cannot alter a decoded save.
export function receiveAdvanceCalendar(state,input,context,packet) {
  if(!packet||typeof packet!=='object'||Array.isArray(packet)||
    ![Object.prototype,null].includes(Object.getPrototypeOf(packet))) {
    return recover(state,'invalid_packet','packet')
  }
  const version=Object.getOwnPropertyDescriptor(packet,'version')
  if(!version?.enumerable||version.value!==1)return recover(state,'unknown_version','packet.version')
  const result=Object.getOwnPropertyDescriptor(packet,'result')
  if(Reflect.ownKeys(packet).length!==2||!result?.enumerable||!Object.hasOwn(result,'value')) {
    return recover(state,'invalid_packet','packet')
  }
  const proposal=advanceCalendar(state,input,context)
  if(!same(proposal,result.value))return recover(state,'result_mismatch','packet.result')
  return proposal
}
