import {compressed} from '../files.js'
import {decodeCore} from './core.js'
import {createLibrary} from './avatar.js'

// The body, rig and outfit are shared between previews and actors. An offline
// HTML payload is inflated only on demand. Keep the optional extension out
// of the HTML entirely, including its base64 representation.
const read=id=>compressed(GAME_FILES.human[id]).arrayBuffer()
let pending,assets,extra,base,owners=0,expiry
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
    assets?.outfit.dispose()
    pending=assets=base=extra=null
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
  const {size,sha256}=GAME_FILES.human.extension
  if(!file||file.size!==size||size>262144)throw Error('Use this release’s Adult tailoring.bin file.')
  if(!globalThis.crypto?.subtle)throw Error('Extension checks require a local file or HTTPS.')
  const bytes=await file.arrayBuffer()
  const hash=await crypto.subtle.digest('SHA-256',bytes)
  const actual=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')
  if(actual!==sha256)throw Error('This extension does not match the installed game.')
  const pack=await humanLibrary()
  const raw=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  extra=decodeCore(await read('core'),raw)
  pack.core=extra
}
export function disableAdult(){
  if(assets)assets.core=base
  extra=null
}
