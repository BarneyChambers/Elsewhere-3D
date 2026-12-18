// Studios keep custom names and build codes in the fragment. Only the
// player's opt-out of cursor capture can follow a launch in the query.
export function studioLink({motor,motorSeed,boat},{protocol='file:',search=''}={}){
  const path=boat||protocol==='file:'?'./Elsewhere%203D.html':'/'
  const query=new URLSearchParams(search).get('capture')==='off'?'?capture=off':''
  const hash=new URLSearchParams()
  if(boat)hash.set('boat',boat)
  else if(motor){
    hash.set('motor',motor)
    if(motorSeed)hash.set('motorSeed',motorSeed)
  }else return
  return path+query+'#'+hash
}

// Stay separate from world coordinates and room invitations. A studio
// fragment represents a single build. Ignore ambiguous combinations.
export function studioFragment(hash){
  if(!hash?.startsWith('#'))return
  const fields=new URLSearchParams(hash.slice(1))
  const size=[...fields].length
  if(fields.get('boat')&&size===1)return {boat:fields.get('boat')}
  if(fields.get('motor')&&size===(fields.has('motorSeed')?2:1))
    return {motor:fields.get('motor'),motorSeed:fields.get('motorSeed')}
}
