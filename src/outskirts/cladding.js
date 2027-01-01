import {add,at,dist,hash,middle,scale,sub,unit} from '../geo.js'
import {T} from '../surfaces.js'

// Rural workshops keep the real entry, windows and roof from building().
// Dress only the blind strip above those openings and the corner posts.
export function cladding(tile,f,style,y,top,e){
  const h=top-y
  if(h<4.76)return
  const palettes=[[0x9eacaa,0x36575b],[0xb9b5a8,0x864733],[0xba986a,0x52473d],[0x849687,0x373c37]]
  const [wall,trim]=palettes[hash(f.id,tile.seed)%palettes.length]
  Object.assign(style,{tex:T.seam,c:wall,trim})
  const {base:m,near:n}=tile
  for(let i=0;i<f.p.length;i++){
    const a=f.p[i],b=f.p[(i+1)%f.p.length],u=unit(sub(b,a)),p=middle(a,b),len=dist(a,b)
    m.box(a,y-.17,.21,h+.18,.21,trim,T.rust,u)
    m.box(p,top-.61,len+.22,.55,.29,trim,T.metal,u,true)
    n.box(p,top-.68,len+.27,.077,.34,scale(trim,1.32),T.enamel,u,true)
    if(i===e.wall||len<8)continue
    const count=Math.floor(len/4.4)
    for(let j=0;j<count;j++){
      const vent=add(a,u,(j+.5)*len/count)
      m.box(vent,top-1.58,2.71,.71,.18,0x495352,T.louver,u)
    }
  }
  const out=e.out,p=add(e.p,out,1.11)
  m.box(p,y+3.12,5.16,.22,2.43,trim,T.seam,e.u,true)
  m.box(add(p,out,1.18),y+2.84,5.21,.4,.18,wall,T.metal,e.u,true)
  for(const x of [-2.06,2.06]){
    const a=add(e.p,e.u,x)
    n.beam(at(a,y+3.98),at(add(a,out,2),y+3.31),.054,trim,T.metal,5)
  }
}
