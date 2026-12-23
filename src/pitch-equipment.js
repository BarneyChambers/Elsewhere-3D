import {at,basis} from './geo.js'
import {T} from './surfaces.js'
import {pitchLayout} from './pitch-layout.js'
import {basket} from './venues/basketball.js'

const white=0xe9e8dc,steel=0x4b585c,sides=[-1,1]

function tennisNet(tile,{p,q,net}){
  if(!tile.owns(p))return
  const m=tile.base,count=2*Math.ceil(net/.91)
  let low,high
  for(let i=0;i<=count;i++){
    const t=i*2/count-1,z=t*net
    const point=q(0,z),floor=tile.h(point)
    const a=at(point,floor+.046),b=at(point,floor+.914+.156*t*t)
    if(!i||i===count)m.pole(point,floor-.093,1.237,.047,steel,T.metal,7)
    if(i){
      m.quad(low,a,b,high,0x354443,T.fence,1,1)
      m.beam(high,b,.028,white,T.cloth,6)
    }
    low=a;high=b
  }
}

// Each upright reaches its own patch of ground. Keep the crossbar level
// above the higher end of a sloping goal line.
function goal(tile,{q,v,x,scale},s){
  const half=3.66*scale,base=q(s*x,0)
  const ends=sides.map(side=>q(s*x,side*half)),feet=ends.map(p=>tile.h(p))
  const y=Math.max(tile.h(base),...feet)+2.44*scale
  for(const [i,p] of ends.entries())tile.base.pole(p,feet[i]-.097,y-feet[i]+.097,.061,white,T.metal,8)
  tile.base.box(base,y-.061,2*half+.122,.122,.122,white,T.metal,v,true)
}

function basketStand(tile,{q,x,v,rim},s){
  const m=tile.base,u=[s*v[0],s*v[1]],local=basis(q(s*(x-1.2),0),u)
  const y=tile.h(q(s*rim,0)),p=local(0,-1.061),foot=tile.h(p)
  const pt=(a,b,h)=>at(local(a,b),y+h)
  const bar=(a,b,h,c,d,k,r,colour)=>m.beam(pt(a,b,h),pt(c,d,k),r,colour,T.metal,6)
  const box=(a,b,h,w,d,H,c,t)=>m.box(local(a,b),y+h,w,H,d,c,t,u,true)
  m.pole(p,foot-.13,3.628+y-foot,.094,steel,T.metal,8)
  for(const side of sides){
    bar(0,-1.061,2.696,side*.401,-.106,3.067,.054,steel)
    bar(0,-1.061,3.418,side*.461,-.106,3.613,.048,steel)
  }
  basket({box,m,pt,bar,threads:tile.near})
}

// The opposite ends of a full field may stream separately. Each end
// belongs to its baseline sector, and the single net belongs to the centre.
export function pitchEquipment(tile,f){
  const layout=pitchLayout(f)
  if(!layout)return
  const {q,x,sport}=layout
  if(sport==='tennis')return tennisNet(tile,layout)
  for(const s of sides){
    if(!tile.owns(q(s*x,0)))continue
    if(sport==='basketball')basketStand(tile,layout,s)
    else goal(tile,layout,s)
  }
}
