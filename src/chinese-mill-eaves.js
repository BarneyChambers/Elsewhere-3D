import {fabricFor} from '../Elsewhere/src/fabric.js'
import {at,dot,intersection,scale,segDist2,street,sub,unit,width} from './geo.js'
import {T} from './surfaces.js'

// The signed yard drive ends at the existing low company awning. A
// canopy above the same door still needs to miss every passing road.
export function millRoad(tile,w,l,r,depth,access){
  const a=w.q(l,depth*.5),b=w.q(r,depth*.5)
  for(const road of tile.paths||[]){
    if(access&&road.id===access&&road.tags.service==='driveway')continue
    if(!street(road.tags)||road.tags.bridge||road.tags.tunnel)continue
    const clearance=(width(road.tags)*.5+depth*.5+.269)**2
    for(let i=1;i<road.p.length;i++){
      const p=road.p[i-1],q=road.p[i]
      if(segDist2(p,a,b)<clearance||segDist2(q,a,b)<clearance||
        segDist2(a,p,q)<clearance||segDist2(b,p,q)<clearance||intersection(a,b,p,q))return true
    }
  }
  return false
}

function clear(tile,f,w,d,high){
  const {len,q,top}=w
  if(millRoad(tile,w,0,len,d,w.index===0?f.id+'/access':undefined))return false
  if(!tile.h)return true
  // At a hillside end the whole floor can be below the uphill pavement.
  const limit=top-(high?.725:.264)-2.341,count=Math.ceil(len/1.284)
  for(let i=0;i<=count;i++){
    const x=i*len/count
    if(Math.max(tile.h(q(x,0)),tile.h(q(x,d*.5)),tile.h(q(x,d)))>limit)return false
  }
  return true
}

// Only the entrance and its opposite loading wall have this beam. Long
// side walls may belong to a folded wing or face their own enclosed court.
export function millFrame(f,a,w,tile){
  const {index,len,u,top,y,gap,roof}=w
  if(!w.out||!u||!roof||roof.main||roof.reservation||w.store||len<9.04||gap<1.37||
    !(top-y>=3.36)||!f.p||f.p.length<4||!Number.isFinite(a.ink))return
  if(index!==0&&dot(unit(sub(f.p[1],f.p[0])),u)>-.997)return
  // An off-centre vehicle shutter or a wide opening may consume one
  // of the end bearings. Retain the ordinary metal drip in that case.
  const blocked=o=>Math.min(o.x,len-o.x)<o.w*.5+.671
  if(w.windows?.some(blocked)||w.holes?.some(blocked)||
    w.bay&&blocked({x:w.mid+w.bay.offset,w:w.bay.w})||
    w.dock&&(!w.dock.first||w.dock.last===w.cols))return
  const high=top-y>5.42,metal=a.tex===T.seam,brick=a.tex===T.brick
  const year=brick&&(w.fabric??fabricFor(f.tags))?.year
  const old=brick&&year<1982,cold=a.city.frozen||a.city.mountain
  const body=old?0xd5c8ab:metal?scale(a.roof,.78):a.trim
  const cap=old?0x4b534d:metal?a.ink:a.roof
  const truss=old?0x853d30:metal?0xe5e4d7:a.block&1?0xb73827:0x235f62
  const span=high?(cold?.804:old?.912:1.03):cold||!roof.rise?.531:.684
  // Two neighbouring workshops can each own a face of the same alley.
  const d=Math.min(span,gap*.46)
  if(tile&&!clear(tile,f,w,d+.011,high))return
  const step=old?1.096:metal?.351:.712
  return {high,metal,old,body,cap,truss,d,step}
}

// Carry the two reinforced end piers up through a sloping steel visor.
// The new apron stays above the fixed high lights. At the foot only a
// facing on the outer 59 cm of solid wall touches the original plinth.
export function millEaves(f,a,w,tile,far){
  const style=millFrame(f,a,w,tile)
  if(!style)return
  const {body,cap,truss,step,d,high,old,metal}=style
  const {len,top,y,u,out}=w,flip=u[0]*out[1]<u[1]*out[0]
  const q=(x,z)=>w.q(flip?len-x:x,z)
  const m=tile?.base,n=tile?.near
  const face=(a,b,c,d,colour,tex=T.slab,width=1,height=1)=>{
    if(tile)m.quad(a,b,c,d,colour,tex,width,height)
    else{
      const v=p=>far.point([p[0],p[2]],p[1],colour)
      far.face(v(a),v(b),v(c),v(d))
    }
  }
  const p=(x,z,h)=>at(q(x,z),h)
  const panel=(l,r,z,h,t,c,tex)=>face(p(l,z,h),p(r,z,h),p(r,z,t),p(l,z,t),c,tex,(r-l)/1.86,(t-h)/1.86)
  const beam=(l,r,z,back,h,t,c,tex)=>{
    panel(l,r,z,h,t,c,tex)
    if(!tile&&far.far)return
    face(p(l,z,t),p(r,z,t),p(r,back,t),p(l,back,t),c,tex,(r-l)/2,.19)
    if(!tile)return
    for(const x of [l,r])n.wall(q(x,back),q(x,z),h,t-h,c,tex)
    n.quad(p(l,back,h),p(r,back,h),p(r,z,h),p(l,z,h),c,tex)
  }
  for(const side of [-1,1]){
    const x=side<0?.329:len-.329
    // Leave the first and last clerestory lights above their own sills.
    const l=x-.254,r=x+.254,low=y+.386,neck=top-(high?.567:.264)
    panel(l,r,.217,low,neck,body,old?T.ashlar:T.precast)
    if(tile){
      for(const s of [l,r])n.wall(q(s,.012),q(s,.217),low,neck-low,body,T.slab)
      n.wall(q(l,.226),q(r,.226),low,.493,cap,T.seam)
      n.wall(q(x-.073,.226),q(x+.073,.226),low+.689,neck-low-.792,truss,T.enamel)
    }
    beam(l,r,.404,.059,neck,top+step,body,T.slab)
    beam(l-.062,r+.062,.484,.028,top+step,top+step+.154,cap,T.seam)
    if(tile){
      m.wall(q(l,.059),q(r,.059),top,step,body,T.slab)
      n.wall(q(l-.062,.028),q(r+.062,.028),top+step,.154,cap,T.slab)
      n.wall(q(l,.413),q(r,.413),top+step-.134,.084,cap,T.metal)
    }
  }
  // A pair of folded terminal sheets sheds runoff to the centre gutter.
  const bend=Math.min(2.668,len*.164),lift=old?.243:metal?.107:.178
  const brow=high?top-.194:top-.054
  const depth=high?.186:.152
  const leftPost=.329,rightPost=len-leftPost
  let left
  for(const [x,rise] of [[leftPost,lift],[bend,0],[len-bend,0],[rightPost,lift]]){
    const t=brow+rise
    const lip=p(x,d,t),front=p(x,d,t-depth),rear=p(x,.139,top-.018)
    if(left){
      const w=x-left.x
      face(left.lip,lip,rear,left.rear,a.roof,T.seam,w/2,d*.51)
      face(left.front,front,lip,left.lip,cap,T.enamel,w/2,.153)
      if(tile){
        const h=left.t-depth+.031,k=t-depth+.031
        n.quad(p(left.x,d+.011,h),p(x,d+.011,k),p(x,d+.011,k+.038),p(left.x,d+.011,h+.038),a.trim,T.metal)
        m.quad(p(left.x,.139,top-.183),p(x,.139,top-.183),front,left.front,a.edge,T.metal,w/2,.531)
      }
    }
    left={x,front,lip,rear,t}
  }
  if(!tile&&far.far)return style
  if(tile){
    for(const x of [leftPost,rightPost]){
      m.quad(p(x,.139,top-.018),p(x,d,brow+lift),p(x,d,brow+lift-depth),p(x,.139,top-.183),cap,T.metal)
    }
  }
  if(!high)return style
  const h=top-.714,z=d-.069
  panel(leftPost,rightPost,z,h,h+.089,truss,T.metal)
  if(!tile)return style

  // Each diagonal and upright meets the underside of its own folded
  // sheet. The hip is triangulated from the inner left to the outer right.
  const seat=(x,e)=>{
    const v=(e-.139)/(d-.139),back=(1-v)*(top-.183)
    if(x<bend)return back+v*(brow-depth)+Math.max(0,v-(x-leftPost)/(bend-leftPost))*lift
    if(x>len-bend)return back+v*(brow-depth)+Math.min(v,(x-len+bend)/(bend-leftPost))*lift
    return back+v*(brow-depth)
  }
  const posts=Math.max(2,Math.floor(len/4.5)),count=posts*3,dx=(rightPost-leftPost)/count
  for(let k=0;k<count;k++){
    const x=leftPost+k*dx,r=x+dx,edge=z-.012
    const a=k%2?h+.083:seat(x,edge),b=k%2?seat(r,edge):h+.083
    n.quad(p(x,edge,a-.076),p(r,edge,b-.076),p(r,edge,b),p(x,edge,a),truss,T.metal)
  }
  for(let k=0;k<=posts;k++){
    const x=leftPost+k*3*dx+(k===0?.055:k===posts?-.055:0),edge=z+.018
    n.tri(p(x,.13,h-.011),p(x,z,h),p(x,.13,top-.116),a.edge,T.slab)
    m.quad(p(x-.054,edge,h),p(x+.054,edge,h),
      p(x+.054,edge,seat(x+.054,edge)),p(x-.054,edge,seat(x-.054,edge)),body,T.metal)
  }
  return style
}
