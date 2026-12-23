import {T} from './surfaces.js'

// Regional builders work in the same absolute metres as the surrounding
// ring. Keep the structural frame on the main batch. Smaller joints can
// use the last flag to stay in the street detail mesh.
export function raisedFrame(tile,accent,base){
  accent.frame(accent,base,(a,b,c,d,colour,mat,w,h,near)=>{
    const target=near?tile.near:tile.base
    if(d)target.quad(a,b,c,d,colour,mat,w,h)
    else target.tri(a,b,c,colour,mat,w,h)
  },true)
}

export function distantFrame(accent,base,origin,vertex,indices){
  const put=(p,colour,kind)=>vertex(p[0]-origin[0],p[1],p[2]-origin[1],colour,kind)
  accent.frame(accent,base,(a,b,c,d,colour,mat,w,h,near)=>{
    if(near)return
    const kind=mat===T.tube?79:78
    const i=put(a,colour,kind),j=put(b,colour,kind),k=put(c,colour,kind)
    indices.push(i,j,k)
    if(d)indices.push(i,k,put(d,colour,kind))
  },false)
}
