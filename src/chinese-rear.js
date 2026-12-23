import {at,scale} from './geo.js'
import {T} from './surfaces.js'
import {dryingRack} from './balcony-fittings.js'
import {sweptEave} from './chinese-roofs.js'
import {lantern} from './chinese-streets.js'
import {serviceGallery} from './chinese-rear-plan.js'

const iron=0x384541
const sides=[-1,1]

// A cantilever over the back window heads. Tie every bracket to a real
// pier and keep the clothes pole below the first upper opening.
function dryingGallery(tile,a,w,{x,span,d,step,count,left,stone}){
  const m=tile.base,n=tile.near,{q,u,y,dy}=w,z=y+dy
  const trim=stone?0xcebea2:a.ink,post=stone?iron:a.ink,skin=stone?T.slab:T.wood
  const panel=stone?T.iron:a.seed%2?T.fret:T.screen
  m.box(q(x,d*.5),z-.118,span,.158,d,trim,skin,u,true)
  m.panel(q(x,d-.042),u,z+.094,span-.094,.513,post,panel,Math.round(span/(stone?.146:.327)),1)
  m.box(q(x,d-.042),z+.572,span,.083,.092,post,stone?T.metal:T.wood,u,true)
  n.panel(q(x,d+.008),u,z-.096,span-.051,.047,stone?0x835336:0xc49458,T.woodwork)
  for(const sign of sides){
    const edge=x+sign*(span*.5-.047)
    n.wall(q(edge,.033),q(edge,d-.047),z+.071,.497,post,panel,stone?5:2,1)
    n.box(q(edge,d*.5),z+.561,.076,.082,d,post,stone?T.metal:T.wood,u,true)
  }
  for(let i=0;i<=count;i++){
    const p=i&&i<count?(left+i)*step:x+(i?1:-1)*(span*.5-.081)
    n.box(q(p,d-.047),z+.036,.093,.563,.09,post,stone?T.metal:T.wood,u)
    n.box(q(p,d*.45),z-.212,.151,.101,d*.9,trim,skin,u,true)
    n.beam(at(q(p,.071),z-.496),at(q(p,d-.144),z-.169),.062,post,stone?T.metal:T.wood,4,.054)
    n.box(q(p,.105),z-.533,.159,.396,.139,trim,skin,u,true)
  }
  const bay=left+(a.seed>>>7)%count
  const centre=(bay+.5)*step,width=Math.min(step-.652,2.636)
  // The narrow posts land directly over the apron. The shared rack's
  // two mounting eyes are 216 mm behind the outer pole.
  for(const sign of sides){
    n.box(q(centre+sign*width*.431,d-.034),z+.046,.041,.671,.041,iron,T.metal,u)
  }
  dryingRack(tile,w,centre,z+.036,width,d+.182,a.seed)
}

// A low tiled eyebrow shades the work window of a single-storey wing.
// The shade and its lamp hang from the returns, away from the glass.
function workWindow(tile,a,w,o,stone){
  const {q,u,len,cols,y,gap}=w,n=tile.near
  const {x,w:width}=o,step=len/cols
  const span=Math.min(step-.279,width+1.032),d=Math.min(.763,gap-.107)
  if(span<width+.429||d<.472)return
  const trim=stone?0xbab398:a.ink
  sweptEave(tile,{q,u,cover:T.greyTile,flare:0},x,span,y+2.926,d,stone?.052:.113,a.roof,trim)
  const side=span*.5-.112
  for(const sign of sides){
    const pos=x+side*sign
    n.box(q(pos,d*.384),y+2.641,.108,.078,d*.769,trim,T.woodwork,u,true)
    n.beam(at(q(pos,.066),y+2.556),at(q(pos,d*.577),y+2.673),.048,trim,T.wood,4)
    n.box(q(pos,.136),y+2.683,.139,.093,.217,trim,T.wood,u,true)
  }
  n.panel(q(x,.192),u,y+2.66,span-.368,.087,trim,stone?T.fret:T.wood,Math.round(span/.22),1)
  if(span-width>.579){
    const post=x+side*(a.seed%2?1:-1),r=.096
    lantern(tile,w,post,d*.623,y+2.657-3.08*r,r,stone?0xb23217:0xd74822,true)
  }
}

// The planter is carried by the existing stone sill. Its furthest point
// sits inside an actor's stand-off from the wall.
function sillGarden(tile,w,o,seed,wood){
  const n=tile.near,{q,u}=w
  const span=Math.min(o.w-.164,1.247),b=o.base-.39
  if(span<.58)return
  n.box(q(o.x,.151),b,span,.129,.221,wood,T.wood,u,true)
  n.box(q(o.x,.158),b+.122,span+.043,.042,.247,0xac7247,T.ceramic,u)
  for(const sign of sides){
    n.box(q(o.x+sign*span*.332,.128),b-.068,.054,.068,.194,iron,T.metal,u,true)
  }
  const count=span>.898?5:3
  for(let i=0;i<count;i++){
    const x=o.x+span*((i+.53)/count-.5),h=b+(i%2?.201:.18)
    const c=i%2?0x4b6c34:0x647638
    const point=(dx,dz,dy)=>at(q(x+dx,.177+dz),h+dy)
    n.pole(q(x,.175),b+.154,h-b-.087,.083,c,T.hedge,6,.107)
    n.quad(point(-.134,.109,-.053),point(.124,.109,-.053),point(.113,.067,.121),point(-.119,.083,.103),scale(c,1.28),T.leaf)
    if((seed+i)%3){
      const flower=seed%3?0xde776d:0xeac886
      n.tri(point(-.038,.073,.063),point(.021,.101,.088),point(.008,.07,.124),flower,T.cloth)
      n.tri(point(-.024,.108,.083),point(.055,.108,.069),point(.043,.102,.114),scale(flower,1.124),T.cloth)
    }
  }
}

export function rearWall(tile,a,w){
  if(w.front||w.store||w.dock||w.river||!w.open||!w.windows.length||w.index<3||w.index>5)return
  const {windows,q,u,len,cols,levels}=w
  const stone=a.lane==='shikumen'||a.quay==='brick',work=!a.lane&&!a.quay
  const trim=stone?0x80513c:work?0x3b6059:a.ink
  const salt=(a.seed+w.index*19)>>>0
  const n=tile.near
  let shelf
  for(const o of windows){
    const {x,w:width,h,base,level,k}=o
    if(level>1||o.retail)continue
    if(!level&&(!shelf||k===salt%cols))shelf=o
    if(work)continue
    const room=Math.min((len/cols-width)*.5-.119,stone?.157:.114)
    if(room>.074){
      for(const s of sides){
        const p=x+s*(width*.5+room*.5+.041)
        n.panel(q(p,.166),u,base-.015,room,h+.044,trim,T.woodwork)
        n.panel(q(p,.171),u,base+.121,room*.485,h-.213,stone?0xd4c9ac:0x9f6945,T.woodwork)
      }
    }
    if(!level&&levels===1&&w.index===4)continue
    n.panel(q(x,.177),u,base+h+.128,width,.127,trim,stone?T.screen:T.fret,Math.round(width/.216),1)
  }
  if(!shelf)return
  if(w.index===4&&levels===1&&!work)workWindow(tile,a,w,shelf,stone)
  const gallery=serviceGallery(a,w)
  if(gallery)dryingGallery(tile,a,w,gallery)
  if(w.index===4||salt%3)sillGarden(tile,w,shelf,salt,trim)
}
