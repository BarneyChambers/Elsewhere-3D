import {at,dot,scale,sub} from './geo.js'
import {T} from './surfaces.js'

// A short hip can terminate halfway along a folded building. Only replace
// the box cornice if the entire outside wall carries the ends of hips.
function supported(w,roof){
  const {q,out,u,len}=w,p=q(0),runs=[]
  for(const part of roof.parts||[roof]){
    if(!part.ps||part.pyramid||!(part.inset>=.43&&part.rise>=.864))continue
    const s=dot(part.u,out)
    if(Math.abs(s)<.9999)continue
    const j=s>0?1:0
    const a=sub(part.ps[j],p),b=sub(part.ps[3-j],p)
    if(Math.abs(dot(a,out))>.011||Math.abs(dot(b,out))>.011)continue
    const x=dot(a,u),z=dot(b,u)
    runs.push([Math.min(x,z),Math.max(x,z)])
  }
  let end=0
  for(const [x,z] of runs.sort((a,b)=>a[0]-b[0])){
    if(Math.abs(x-end)>.011)return false
    end=z
  }
  return Math.abs(end-len)<.011
}

export function hipReturn(a,w,roof,tile,sky){
  if(!a.lane||a.lane==='village'||w.front||!w.open||w.gap<1.639||w.len<5.01||
    w.levels<2||w.bay||w.dock||w.plaza||!roof?.finish||!roof.rise||!roof.inset||
    roof.shell||roof.utility||roof.main||roof.fireWalls||roof.pyramid||
    a.lane!=='shikumen'&&w.facing*w.facing>.41||!supported(w,roof))return false
  if(w.windows?.some(o=>o.base+o.h>w.top-.391))return false
  const {q,u,out,len,top}=w
  const hand=u[0]*out[1]-u[1]*out[0]>0?1:-1
  const wood=a.lane!=='shikumen',metal=roof.finish.skin===T.seam
  const cold=a.city?.frozen||a.city?.mountain
  const form=(a.block>>>8)%3
  const depth=Math.min(w.gap-1.099,(wood?.929:.837)+(form-1)*.062-(metal?.138:0))
  const lift=metal?.154:(wood?.544:cold?.381:.454)+(form-1)*.054
  const cover=roof.finish.colour??a.roof,beam=wood?a.ink:scale(a.trim,.878)
  const edge=metal?scale(cover,1.257):a.roof,skin=metal?T.seam:roof.finish.skin
  const end=Math.min(len*.205,1.58),bend=end*.423
  const m=tile?.base,n=tile?.near
  const row=(x,turn)=>{
    const station=(z,h)=>at(q(hand>0?x:len-x,z*depth),top+h)
    const shoulder=turn*.244-.112,tip=turn-.176
    return [station(0,.022),station(.56,shoulder),station(1,tip),station(1,tip-.158),
      station(.56,shoulder-.142),station(0,-.125)]
  }
  const point=(p,c)=>sky.point([p[0],p[2]],p[1],c)
  const quad=(i,j,k,l)=>sky.indices.push(i,j,k,k,l,i)
  // A rolled edge sits on each free corner, tapering into the first
  // roof course. Its inward foot follows the adjoining bent sheet.
  const roll=(x,side,r)=>{
    const d=.169,base=row(x+side*d,lift*(1-.713*d/bend))
    const offsets=metal?[.038,.064,.103]:[.062,.113,.251]
    const high=(p,i)=>[p[0],p[1]+offsets[i],p[2]]
    const tip=offsets.map((_,i)=>high(r[i],i)),inside=offsets.map((_,i)=>high(base[i],i))
    if(!tile){
      quad(point(r[2],edge),point(base[2],edge),point(inside[2],edge),point(tip[2],edge))
      return
    }
    // Let the inside edge into the tile bed. The upper sheet is folded
    // across a diagonal at this corner and rises between its two knees.
    const bed=base.slice(0,3).map(p=>[p[0],p[1]-.068,p[2]])
    const l=side>0?tip:inside,h=side>0?inside:tip
    for(let i=0;i<2;i++){
      m.quad(r[i],tip[i],tip[i+1],r[i+1],edge,T.slab)
      m.quad(l[i+1],h[i+1],h[i],l[i],edge,skin,.091,.283)
      n.quad(bed[i],inside[i],inside[i+1],bed[i+1],edge,T.slab)
    }
    n.quad(r[0],base[0],inside[0],tip[0],edge,T.slab)
    m.quad(r[2],base[2],inside[2],tip[2],edge,T.slab)
  }
  let last
  const stations=[[0,lift],[bend,lift*.287],[end,0],[len-end,0],[len-bend,lift*.287],[len,lift]]
  for(const [x,h] of stations){
    const r=row(x,h)
    if(!x||x===len)roll(x,x?-1:1,r)
    if(!tile){
      const i=point(r[0],cover),j=point(r[2],cover),k=point(r[3],a.ink)
      if(last){
        quad(last.i,last.j,j,i)
        quad(last.k,k,j,last.j)
      }
      last={i,j,k}
      continue
    }
    if(last){
      const p=last.row,du=(x-last.x)/2.73,uv=last.x/2.73
      m.quad(p[1],r[1],r[0],p[0],cover,skin,du,depth*.24,null,uv)
      m.quad(p[2],r[2],r[1],p[1],cover,skin,du,depth*.19,null,uv,depth*.24)
      m.quad(p[3],r[3],r[2],p[2],edge,T.seam,du*9.4,1)
      m.quad(p[4],r[4],r[3],p[3],a.ink,T.wood,du,.27)
      m.quad(p[5],r[5],r[4],p[4],beam,wood?T.wood:T.slab,du,.24)
    }
    if(!x||x===len){
      m.quad(r[0],r[1],r[4],r[5],beam,T.slab)
      m.quad(r[1],r[2],r[3],r[4],beam,T.slab)
    }
    last={x,row:r}
  }
  const floor=top-w.dy
  const ledge=w.levels>2&&!w.store&&!sky?.far&&
    !w.windows?.some(o=>o.base<floor+.102&&o.base+o.h>floor-.236)
  if(ledge)drip(a,w,hand,depth,skin,cover,beam,tile,sky)
  if(!tile&&!sky.detail)return true
  const grain=wood?T.wood:T.ashlar
  if(tile){
    m.panel(q(len*.5,.204),u,top-.348,len,.216,beam,grain,len/2.25,.118)
    m.quad(at(q(0,.002),top-.348),at(q(len,.002),top-.348),
      at(q(len,.204),top-.348),at(q(0,.204),top-.348),beam,grain,len/2.25,.116)
    for(const x of [0,len])n.wall(q(x,.002),q(x,.204),top-.348,.216,beam,grain)
  }
  for(let i=0;i<=w.cols;i++){
    const outer=i===0||i===w.cols
    const x=i===0?.463:i===w.cols?len-.463:i*len/w.cols
    if(w.windows?.some(o=>o.base+o.h>top-w.dy-.45&&Math.abs(o.x-x)<o.w*.5+.216))continue
    if(ledge&&(!wood||outer||i%2)){
      // The timber frame already has a full-height post at alternate bays.
      const b=floor+.026,t=top-.221
      if(!tile)sky.quad(q(x-.088,.128),q(x+.088,.128),b,t,beam)
      else{
        m.panel(q(x,.128),u,b,.176,t-b,beam,grain,.11,1.72)
        for(const dx of [-.088,.088])n.wall(q(x+dx,.009),q(x+dx,.128),b,t-b,beam,grain,.067,1.72)
        for(const h of [b,top-.53])n.panel(q(x,.154),u,h,.251,.178,beam,grain)
      }
    }
    if(!tile)continue
    corbel(w,x,stations,hand,depth,wood,beam,n)
    if(ledge){
      const y=floor,z=depth*.541
      const leg=dx=>at(q(x+dx,.004),y-.417)
      const tip=dx=>at(q(x+dx,z),y-.112-.081*(z-.037)/(depth*.631-.037))
      for(const dx of [-.079,.079])n.tri(leg(dx),tip(dx),at(q(x+dx,.004),y-.129),beam,grain)
      n.quad(leg(-.079),leg(.079),tip(.079),tip(-.079),beam,grain)
    }
  }
  return true
}

// Land each edge of the brace on its own triangle of the folded soffit.
// At the lifted corners the two edges can meet different roof segments.
function corbel({q,len,top},x,stations,hand,depth,wood,beam,n){
  const arm=.738,v=(arm-.56)/.44,grain=wood?T.wood:T.slab
  const tip=dx=>{
    const s=hand>0?x+dx:len-x-dx
    const j=stations.findIndex(([t])=>t>=s)
    const [l,a]=stations[j-1],[r,b]=stations[j]
    const u=(s-l)/(r-l)
    const h0=a*.244-.254,h1=b*.244-.254,h2=b-.334,h3=a-.334
    const h=u>=v?h0*(1-u)+h1*(u-v)+h2*v:h0*(1-v)+h2*u+h3*(v-u)
    return at(q(x+dx,depth*arm),top+h)
  }
  const leg=dx=>at(q(x+dx,.004),top-(wood?.738:.604))
  const left=tip(-.098),right=tip(.098)
  n.tri(leg(-.098),left,at(q(x-.098,.004),top-.327),beam,grain)
  n.tri(leg(.098),right,at(q(x+.098,.004),top-.327),beam,grain)
  n.quad(leg(-.098),leg(.098),right,left,beam,grain)
}

// A narrow pent roof sheds water above the penultimate row of windows.
// Keep both rain heads clear and stop short of the outer piers.
function drip(a,w,hand,depth,skin,tileColour,beam,tile,sky){
  const {q,len,top,dy}=w,d=depth*.631,y=top-dy
  const l=hand>0?.315:len-.315,r=len-l
  const back=q(l,.037),end=q(r,.037),left=q(l,d),right=q(r,d)
  if(!tile){
    sky.quad(left,right,y-.193,y-.086,a.ink)
    if(sky.detail){
      const i=sky.point(left,y-.086,tileColour),j=sky.point(right,y-.086,tileColour)
      const k=sky.point(end,y+.079,tileColour),t=sky.point(back,y+.079,tileColour)
      sky.indices.push(i,j,k,k,t,i)
    }
    return
  }
  const m=tile.base,n=tile.near
  const i=at(back,y+.079),j=at(end,y+.079),k=at(left,y-.086),t=at(right,y-.086)
  m.quad(k,t,j,i,tileColour,skin,(len-.63)/2.47,.235)
  m.wall(left,right,y-.193,.107,a.ink,T.seam,(len-.63)/.271,1)
  m.quad(at(back,y-.112),at(end,y-.112),at(right,y-.193),at(left,y-.193),beam,T.wood)
  n.quad(i,k,at(left,y-.193),at(back,y-.112),beam,T.slab)
  n.quad(j,t,at(right,y-.193),at(end,y-.112),beam,T.slab)
}
