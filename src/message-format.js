// Authored messages are plain text with named fields. Place names, keys and
// player text are values. Never use a rendered string as a translation key.
const field=/\{([a-zA-Z][a-zA-Z0-9_]*)\}/g
export function placeholders(pattern){
  if(typeof pattern!=='string'||/[{}]/.test(pattern.replace(field,'')))
    throw new Error('Invalid message placeholder')
  return Array.from(pattern.matchAll(field),m=>m[1])
}

export function compatible(source,candidate){
  if(typeof candidate!=='string'||!candidate.trim()||/[<>\u202a-\u202e]/u.test(candidate))return false
  try{
    return placeholders(source).sort().join('|')===placeholders(candidate).sort().join('|')
  }catch{return false}
}

export function formatMessage(pattern,values={}){
  return pattern.replace(field,(_,name)=>{
    if(!Object.hasOwn(values,name))throw new Error('Missing message value '+name)
    // A replacement function keeps literal dollar signs and braces intact.
    return String(values[name])
  })
}

export function phrase(id,source,values,language=globalThis.GAME_FILES?.language){
  const table=language?.messages
  const candidate=table&&Object.hasOwn(table,id)?table[id]:null
  const pattern=candidate&&compatible(source,candidate)?candidate:source
  return values?formatMessage(pattern,values):pattern
}

// Add 40% to the authored letters across whole words. A long run of padding
// at the end would introduce a different wrapping problem. Reverse the field
// order to find sentences assembled from pieces in a fixed grammatical order.
export function pseudoMessage(pattern){
  const names=placeholders(pattern)
  const accent={a:'å',e:'ë',i:'ï',o:'õ',u:'û',A:'Å',E:'Ë',I:'Ï',O:'Õ',U:'Û'}
  let letters=0
  const expanded=pattern.replace(/\{[a-zA-Z][a-zA-Z0-9_]*\}|[a-zA-Z]/g,token=>{
    if(token.startsWith('{'))return '{'+names.pop()+'}'
    const repeats=Math.ceil((letters+1)*.4)>Math.ceil(letters*.4)
    letters++
    return (accent[token]||token).repeat(repeats?2:1)
  })
  return '⟦'+expanded+'⟧'
}
