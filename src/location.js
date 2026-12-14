// Accept both the original viewer's #seed=…&x=…&y=…&z=… fragment and
// a complete URL. Only read the fields, never navigate to pasted content.
export function readLocation(input){
  const value=input.trim()
  const i=value.indexOf('#')
  if(i<0&&!value.startsWith('seed='))return null
  const params=new URLSearchParams(value.slice(i+1))
  const seed=params.get('seed')?.slice(0,80)
  if(!seed)return null
  const coords=['x','y'].map(k=>params.get(k)?.trim())
  const point=coords.every(v=>v&&Number.isFinite(+v)&&Math.abs(+v)<=2**39)?coords.map(Number):null
  return {seed,point}
}

