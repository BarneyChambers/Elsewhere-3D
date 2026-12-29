import {readViewSeed,viewSeed} from '../Elsewhere/app/view-link.js'

// The original ?siege flag selects the mode. If a seed was supplied,
// decode it exactly once. URLSearchParams silently repairs invalid UTF-8.
// Undefined means absent, null invalid and '' the original bare flag.
export function readSiege(search){
  if(typeof search!=='string')return null
  let choice
  for(const pair of search.replace(/^\?/,'').split('&')){
    const i=pair.indexOf('=')
    const name=i<0?pair:pair.slice(0,i)
    try{if(decodeURIComponent(name)!=='siege')continue}catch{continue}
    if(choice!==undefined)return null
    if(i<0){choice='';continue}
    const raw=pair.slice(i+1)
    if(/[\uD800-\uDFFF]/u.test(raw))return null
    try{choice=viewSeed(decodeURIComponent(raw.replace(/\+/g,' ')))}catch{return null}
    if(!choice)return null
  }
  return choice
}

// A rounded zero has no direction. Keep full signed precision in links.
export function metres(value,places=1){
  const label=value.toFixed(places)
  return Number(label)===0?Math.abs(value).toFixed(places):label
}

// Accept both the original viewer's #seed=…&x=…&y=…&z=… fragment and
// a complete URL. Only read the fields, never navigate to pasted content.
export function readLocation(input){
  if(typeof input!=='string')return null
  const value=input.trimStart()
  const i=value.indexOf('#')
  if(i<0&&!value.startsWith('seed='))return null
  const params=new URLSearchParams(value.slice(i+1))
  let seed
  try{seed=readViewSeed(value.slice(i+1))}catch{return null}
  const coords=['x','y'].map(k=>params.get(k)?.trim())
  const point=coords.every(v=>v&&Number.isFinite(+v)&&Math.abs(+v)<=2**39)?coords.map(Number):null
  const result={seed,point}
  const read=(key,min,max)=>{
    const raw=params.get(key)?.trim(),n=Number(raw)
    return raw&&Number.isFinite(n)&&n>=min&&n<=max?n:undefined
  }
  const alt=read('alt',-12000,32000),agl=read('agl',-20000,32000)
  if(point&&(alt!==undefined||agl!==undefined)){
    result.view={alt,agl,yaw:read('yaw',-360,360)??0,pitch:read('pitch',-90,90)??0,
      fov:read('fov',20,115),clock:read('clock',0,144000000),sky:params.get('sky')||'',level:params.get('level')==='1'}
  }
  return result
}


// A pasted address with missing or corrupt coordinates must not silently
// become the name of a new world. A seed-only fragment is still valid.
export function unrecognisedLocation(input){
  const value=input.trim()
  // A fragment may put the world after optional fields or escape a key.
  // Use the decoder's key spelling, but still validate the original bytes.
  const hash=value.indexOf('#')
  const fields=[...new URLSearchParams(value.slice(hash+1)).keys()]
  const world=k=>/^(?:seed$|ew(?:[0-9]|world))/i.test(k)
  if(!/^(?:[a-z][a-z0-9+.-]*:\/\/|www\.|[?#]?(?:seed|ew[0-9]+|ewWorld|x|y|z)=)/i.test(value)&&!/[?#]seed=/.test(value)&&
     !(value.includes('=')&&world(fields[0]))&&!((hash>=0||value.startsWith('?'))&&fields.some(world)))return false
  const link=readLocation(input)
  return !link||(!link.point&&fields.some(k=>/^(?:x|y)$/i.test(k)))
}
