import {modifiers,decodeAppearance,encodeAppearance,stateDefaults,
  APPEARANCE_VERSION,ASSET_VERSION,MAX_APPEARANCE_LENGTH} from '../Elsewhere/characters/appearance.js'

// The release bundles these same checks into its standalone WebSocket lobby.
export const validDNA=code=>typeof code==='string'&&(
  code.length===53&&/^A[0-9a-f]{8}[\w-]{44}$/.test(code)||
  code.length===55&&/^B[0-9a-f]{8}[\w-]{45}[01]$/.test(code))

export const humanContract='H'+APPEARANCE_VERSION+'.'+ASSET_VERSION
const localOnly=modifiers.filter(row=>row.adult).map(row=>row.id)
const publicCodes=new Set()
const conditions=Object.keys(stateDefaults)

// Share identity independently of symptoms. No network option requests
// local-only geometry. Keep the cache bounded and hold only public values.
export function publicHuman(code){
  if(typeof code!=='string'||code.length>MAX_APPEARANCE_LENGTH)return
  if(publicCodes.has(code))return code
  let person
  try{person=decodeAppearance(code)}catch{return}
  let changed=conditions.some(k=>person.state[k]!==stateDefaults[k])
  for(const id of localOnly)if(Object.hasOwn(person.morphs,id)){
    delete person.morphs[id]
    changed=true
  }
  if(changed)code=encodeAppearance({...person,state:stateDefaults})
  if(publicCodes.size>=64)publicCodes.delete(publicCodes.values().next().value)
  publicCodes.add(code)
  return code
}
export const validPublicHuman=code=>typeof code==='string'&&publicHuman(code)===code

// One fixed-width tag replaces the whole visual state, so a skipped pose
// never leaves a client waiting for an incremental chain to be repaired.
const digits='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
export function humanWear(state=stateDefaults){
  let tag=''
  for(const key of conditions){
    const v=state[key]??stateDefaults[key]
    const n=key==='infection'?v+1:key==='weightDelta'?Math.round(v*31)+31:Math.round(v*63)
    tag+=digits[n]
  }
  return tag
}
export function readHumanWear(tag){
  if(typeof tag!=='string'||tag.length!==conditions.length)return
  const state={}
  for(let i=0;i<tag.length;i++){
    const key=conditions[i],n=digits.indexOf(tag[i])
    if(n<0||key==='infection'&&n>6||key==='weightDelta'&&n>62)return
    state[key]=key==='infection'?n-1:key==='weightDelta'?(n-31)/31:n/63
  }
  return state
}
