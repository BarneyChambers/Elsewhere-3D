import {add,at,basis,normal,scale} from './geo.js'
import {T} from './surfaces.js'

const ends=[-1,1],silver=0x87857a,iron=0x373831,oak=0x8b7857

// Five rails between the hanging stile and shutting stile. The thick heel
// carries both straps. The short mortices and the dark tar at the foot of
// each square post only need drawing from the near side of the paddock.
export function fieldGate(tile,f){
  const {base:m,near:n}=tile,u=f.shire.u,v=normal(u)
  const [a,b]=f.posts,foot=tile.h(a),q=basis(a,v)
  for(const p of [a,b]){
    const y=tile.h(p),tall=p===a?1.49:1.288
    m.box(p,y-.22,.213,tall+.22,.213,oak,T.woodwork,u)
    n.box(p,y-.096,.218,.354,.218,0x433c33,T.woodwork,u)
    const cap=basis(p,u),high=y+tall
    for(const d of ends){
      const left=at(cap(-.107,d*.107),high),right=at(cap(.107,d*.107),high)
      m.quad(left,right,at(cap(.107,0),high+.073),at(cap(-.107,0),high+.073),scale(oak,1.16),T.woodwork)
      m.tri(at(cap(d*.107,-.107),high),at(cap(d*.107,.107),high),at(cap(d*.107,0),high+.073),oak,T.woodwork)
    }
    tile.solid(p,p,y-.06,tall+.13,null,.136)
  }
  const catchPost=add(b,u,-.145),bolt=tile.h(b)+.921
  n.box(catchPost,bolt,.094,.085,.076,iron,T.metal,u)
  n.pole(catchPost,bolt,.144,.021,silver,T.metal,5)
  // A rigid leaf swung into the field. Rising ground can catch the
  // underside, so survey the whole swing before placing the open leaf.
  const toe=3.62
  let high=foot
  for(let i=1;i<=5;i++)high=Math.max(high,tile.h(q(toe*i/5,0)))
  if(high>foot+.26)return
  const y=high+.116,upper=y+.898,len=toe-.22
  for(const [x,w,h] of [[.229,.144,1.087],[toe,.103,.973]]){
    m.box(q(x,0),y-.037,w,h,.079,oak,T.woodwork,v)
    for(let j=0;j<5;j++)for(const d of ends){
      n.box(q(x,d*.042),y+.212*j+.032,.038,.028,.015,iron,T.metal,v)
    }
  }
  for(let i=0;i<5;i++){
    const h=i===4?.096:.064
    m.box(q(.22+len/2,0),y+i*.212,len,h,.062,scale(oak,.87+i*.046),T.woodwork,v)
  }
  m.box(q(1.9,0),y,.063,.924,.095,oak,T.woodwork,v)
  for(const d of ends){
    const left=d<0?.24:1.9,right=d<0?1.9:toe
    for(const s of ends){
      m.beam(at(q(left,.057*s),y+(d<0?.032:.897)),at(q(right,.057*s),y+(d<0?.897:.032)),.047,oak,T.woodwork,4)
    }
    const h=d<0?y+.039:upper
    n.pole(q(.133,0),h-.082,.17,.026,iron,T.metal,6)
    n.box(q(.395,-.057),h-.034,.576,.071,.027,iron,T.metal,v)
    for(const x of [.305,.584])n.box(q(x,-.078),h-.011,.024,.022,.019,silver,T.metal,v)
  }
  n.box(q(toe,.056),upper-.046,.251,.037,.03,iron,T.metal,v)
  tile.solid(q(.155,0),q(toe,0),y-.053,1.106,null,.091)
}
