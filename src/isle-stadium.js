import {add,at,dist,lerp,middle,normal,sub,TAU,unit} from './geo.js'
import {T} from './mesh.js'
import {signboard,upright} from './isle-craft.js'

const white=0xeee8d0,steel=0x434b4c,gold=0xebae32,green=0x28726c,stone=0xb9b19b
const x=[1,0],z=[0,1]

function pitch(tile,p,h){
  const m=tile.base,q=(i,j)=>[p[0]+i,p[1]+j]
  const line=(i,j,w,d)=>m.flat(q(i,j),x,h+.063,w,d,white,T.mark)
  // Partition at midfield, keeping all pitch fragments near their owner.
  for(let s=-1;s<=1;s+=2){
    if(!tile.owns(q(26*s,0)))continue
    for(let i=0;i<6;i++)m.flat(q((i+.5)*8.75*s,0),x,h+.04,8.75,68,i%2?0x638743:0x72934b,T.grass,6,44)
    line(52.5*s,0,.19,68)
    if(s<0)line(0,0,.19,68)
    for(const r of [-1,1]){
      line(26.25*s,34*r,52.5,.19)
      line(44.25*s,20.16*r,16.5,.19)
      line(49.75*s,9.16*r,5.5,.19)
      upright(tile,q(52.5*s,3.66*r),h,h+2.52,.079,white,T.metal)
      m.beam(at(q(52.5*s,3.66*r),h+2.47),at(q(54.31*s,3.66*r),h),.062,white,T.metal)
    }
    line(36*s,0,.19,40.32)
    line(47*s,0,.19,18.32)
    line(41.5*s,0,.32,.32)
    m.beam(at(q(52.5*s,-3.66),h+2.47),at(q(52.5*s,3.66),h+2.47),.078,white,T.metal)
    for(let i=0;i<32;i++){
      const a=i*TAU/64,b=(i+1)*TAU/64
      const circle=(a,r)=>at(q(Math.sin(a)*r*s,Math.cos(a)*r),h+.065)
      m.quad(circle(a,9),circle(a,9.2),circle(b,9.2),circle(b,9),white,T.mark,1,1,[0,1,0])
    }
  }
}
function stand(tile,atAngle,i,h){
  const m=tile.base,n=tile.near,span=TAU/80
  const a=(i+(i%20===0?.56:0))*span,b=(i+1-(i%20===19?.56:0))*span
  const left=d=>atAngle(a,d),right=d=>atAngle(b,d)
  const centre=d=>middle(left(d),right(d))
  if(!tile.owns(centre(23)))return
  const u=unit(sub(right(24),left(24))),v=normal(u)
  const row=(d,r,y,c,t)=>m.quad(at(left(d),y),at(right(d),y),at(right(r),y),at(left(r),y),c,t,2.7,1,[0,1,0])
  // Entry openings lead to the actual radial stair slabs and the continuous
  // elevated concourse. Eight raked bands face the field.
  for(let j=0;j<8;j++){
    const d=22.32+1.7*j,y=h+8.9-j*1.05,col=j===2||j===6?gold:i%20<10?green:0x186863
    row(d,d+1.7,y,stone,T.precast)
    m.wall(left(d+1.7),right(d+1.7),y-1.07,1.07,0x948d7c,T.concrete)
    const p=centre(d+.6),len=dist(left(d+.6),right(d+.6)),count=Math.floor(len/.71)
    m.box(p,y,len,.6,.32,col,T.metal,u)
    for(let k=0;k<count;k++){
      const q=lerp(left(d+.69),right(d+.69),(k+.5)/count)
      n.box(add(q,v,.18),y+.19,.62,.15,.58,col,T.metal,u)
      n.box(q,y+.29,.6,.37,.14,k%8===0?white:col,T.solid,u)
    }
  }
  tile.solid(left(35.92),right(35.92),h,1.98,null,.16)
  m.wall(left(22.32),right(22.32),h-.3,9.22,0x978c7b,T.concrete)
  tile.solid(left(22.32),right(22.32),h,8.83,null,.13)
  m.wall(left(2),right(2),h,13.5,i%5===0?gold:green,T.louver)
  tile.solid(left(2),right(2),h,13.52,null,.19)
  row(0,27,h+15.4,0xb8b8a9,T.seam)
  m.wall(left(27),right(27),h+14.23,1.17,i%5?white:gold,T.seam)
  const q=centre(8)
  upright(tile,q,h,h+15.51,.34,steel,T.metal)
  for(const s of [0,1])m.beam(at(q,h+10),at(centre(s?26:1),h+15.32),.19,steel,T.metal,5)
  if(i%20===9){
    upright(tile,q,h+15,h+29,.38,steel,T.metal)
    m.box(q,h+27,9.4,3.7,.84,steel,T.metal,u,true)
    for(let j=-3;j<=3;j++)for(let k=0;k<3;k++)
      m.box(add(add(q,u,j*1.27),v,.48),h+27.21+1.1*k,1,.9,.2,white,T.light,u)
    tile.lights.push({p:q,y:h+29,kind:'strip'})
  }
}
export function stadium(tile,f){
  const p=f.isle.centre,h=f.structure.start
  const atAngle=(a,d)=>[p[0]+(119-d)*Math.cos(a),p[1]+(89-d)*Math.sin(a)]
  for(let i=0;i<80;i++)stand(tile,atAngle,i,h)
  for(let i=0;i<4;i++){
    const q=atAngle(i*TAU/4,1),u=i%2?x:z
    if(!tile.owns(q))continue
    tile.base.box(q,h+5,10.5,1.83,2.22,gold,T.metal,u,true)
    signboard(tile,add(q,normal(u),i===0||i===3?-1.2:1.2),u,h+5.54,'GATE  '+(i+1),0x163d44,4)
  }
  pitch(tile,p,h)
}
