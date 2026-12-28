import {compressed} from '../files.js'
import {extendCore} from './core.js'
import {createLibrary} from './avatar.js'

// The body, rig and outfit are shared between previews and actors. An offline
// HTML payload is inflated only on demand. Keep the optional extension out
// of the HTML entirely, including its base64 representation.
const read=id=>compressed(GAME_FILES.human[id]).arrayBuffer()
let pending,assets,extra,base,owners=0,expiry,activation=0
export function availableHumans(){
  return typeof GAME_FILES!=='undefined'&&!!GAME_FILES.human?.core
}
export function humanLibrary(){
  if(!availableHumans())return Promise.reject(Error('Character data not installed'))
  pending??=createLibrary(read).then(result=>{
    base=result.core
    assets=result
    expire()
    return result
  }).catch(error=>{pending=null;throw error})
  return pending
}
// Public consumers hold an immutable view even when a private local bank is enabled.
export async function publicLibrary(){
  const pack=await humanLibrary()
  return {...pack,core:base}
}
function expire(){
  clearTimeout(expiry)
  if(owners||!assets)return
  expiry=setTimeout(()=>{
    disableAdult()
    assets?.outfit.dispose()
    pending=assets=base=null
  },45000)
  expiry.unref?.()
}
export function retainLibrary(){
  owners++
  clearTimeout(expiry)
}
export function releaseLibrary(){
  if(owners>0)owners--
  expire()
}
export const adultEnabled=()=>!!extra
export async function enableAdult(file){
  const ticket=++activation
  try{
    return await activate(file,ticket)
  }catch(error){
    if(ticket!==activation)return false
    throw error
  }
}
async function activate(file,ticket){
  const {size,sha256}=GAME_FILES.human.extension
  if(!file||file.size!==size||size>262144)throw Error('Use this release’s Adult tailoring.bin file.')
  if(!globalThis.crypto?.subtle)throw Error('Extension checks require a local file or HTTPS.')
  const bytes=await file.arrayBuffer()
  if(ticket!==activation)return false
  if(bytes.byteLength!==size)throw Error('This extension does not match the installed game.')
  const hash=await crypto.subtle.digest('SHA-256',bytes)
  const actual=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')
  if(actual!==sha256)throw Error('This extension does not match the installed game.')
  if(ticket!==activation)return false
  const raw=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  if(ticket!==activation)return false
  const pack=await humanLibrary()
  if(ticket!==activation)return false
  extra=extendCore(base,raw)
  pack.core=extra
  return true
}
export function disableAdult(){
  activation++
  if(assets)assets.core=base
  extra=null
}
