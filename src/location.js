import {viewSeed} from '../Elsewhere/app/view-link.js'

// A rounded zero has no direction. Keep full signed precision in links.
export function metres(value,places=1){
  const label=value.toFixed(places)
  return Number(label)===0?Math.abs(value).toFixed(places):label
}

// Accept both the original viewer's #seed=…&x=…&y=…&z=… fragment and
// a complete URL. Only read the fields, never navigate to pasted content.
export function readLocation(input){
  const value=input.trim()
  const i=value.indexOf('#')
  if(i<0&&!value.startsWith('seed='))return null
  const params=new URLSearchParams(value.slice(i+1))
  const seed=viewSeed(params.get('seed'))
  if(!seed)return null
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
  if(!/^(?:[a-z][a-z0-9+.-]*:\/\/|www\.|[?#]?(?:seed|x|y|z)=)/i.test(value)&&!/[?#]seed=/.test(value))return false
  const link=readLocation(value)
  return !link||(!link.point&&/[#?&](?:x|y)=/i.test(value))
}
