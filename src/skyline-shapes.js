import earcut from 'earcut'

// Append solid silhouettes to the existing horizon buffer, in its local coordinates.
export function skylineShapes(origin,vertex,indices){
  const put=(p,h,c,k=4)=>vertex(p[0]-origin[0],h,p[1]-origin[1],c,k)
  function quad(a,b,c,d){indices.push(a,b,c,a,c,d)}
  function block(ring,low,high,color,roof=0xabb3b6,kind=4){
    const top=[],floor=[]
    for(const p of ring){
      top.push(put(p,high,color,kind));floor.push(put(p,low,color,kind))
    }
    for(let i=0;i<ring.length;i++)quad(top[i],floor[i],floor.at(i-1),top.at(i-1))
    const deck=ring.map(p=>put(p,high,roof))
    for(const i of earcut(ring.flat()))indices.push(deck[i])
  }
  return {put,quad,block}
}
