// Roof folds, venue trim and projecting bays repeat corners. The caller
// must use each returned index. Terrain, trees, flat roof rings, walls
// and coded windows have an implicit order or additional attributes.
export function shareRoofVertices(position,colour,vertex){
  // A small direct-mapped table bounds temporary storage per panorama.
  // The hash selects a candidate only. A collision just misses the reuse.
  const cache=new Uint32Array(256)
  return (x,y,z,c,kind,code)=>{
    if(code!==undefined||kind!==4&&kind!==78&&kind!==79)return vertex(x,y,z,c,kind,code)
    const slot=Math.imul((x*653+y*769+z*419)^c,0x9e3779b1)>>>24
    const index=cache[slot]-1
    if(index>=0){
      const p=3*index,k=4*index
      if(Object.is(position[p],x)&&Object.is(position[p+1],y)&&Object.is(position[p+2],z)&&
        colour[k]===(c>>16)&&colour[k+1]===((c>>8)&255)&&colour[k+2]===(c&255)&&colour[k+3]===kind)return index
    }
    const next=vertex(x,y,z,c,kind)
    cache[slot]=next+1
    return next
  }
}
