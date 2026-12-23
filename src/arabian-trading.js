import {at} from './geo.js'
import {T} from './surfaces.js'

// The narrow glass offices inserted among the older shops have a single
// street front. Keep the party walls, forecourt and rear roof signs free.
export function tradingOffice(f,a,levels){
  const q=a?.quarter
  return q?.region==='ar'&&q.district==='souk'&&q.form==='office'&&a.glazed&&
    a.family==='glass'&&!a.publicHall&&levels>=3&&levels<=10&&
    f.tags['roof:shape']==='flat'&&f.p.length===4&&!f.holes?.length
}

const ochre=[0xa95c37,0x99683f,0xb17a43,0xb18357]
const glazed=[0x1a5953,0x683725,0x1e5168,0x705236]
const coping=[0xf3d6a4,0xe1d3bb,0xf2dfbd,0xe6c399]

// Divide the cornice at real columns. Above the busiest part of the
// street the large frame can rise in the middle, towards one end or at
// both ends. The entire screen is outside the occupied roof and below
// the smallest service cap for each height class.
function screen(a,w){
  const {gap,len,cols,levels,dy}=w
  if(cols<2||dy<3.17||gap<.472)return
  const {seed,block,city}=a,phase=(seed>>>12)%4
  const cold=city.frozen||city.mountain
  const reach=cold?.748:city.hot||city.arid?1.371:1.117
  const d=Math.min(1.464,gap-.109,reach+.047*phase)
  const count=Math.min(cols,phase===1||phase===3?3:cols>6?4:2)
  const edges=Array.from({length:count+1},(_,i)=>Math.round(i*cols/count))
  const peak=levels<5?.967:1.624
  const heights=edges.slice(1).map((_,i)=>{
    if(phase===0||phase===2)return i%2===phase/2?peak:peak*.296
    if(count===2)return phase===1?peak*.847:peak*(i?.951:.553)
    const outer=i===0||i===count-1
    return outer===(phase===1)?peak*.938:peak*.323
  })
  const light=coping[(block>>>9)%4],metal=ochre[phase]
  const dark=city.port&&phase%2?0x195158:glazed[(phase+(block>>>7))%4]
  return {d,phase,edges,heights,light,dark,metal}
}

function cornice(w,s,quad,tile){
  const {q,u,len,cols,top}=w,{edges,heights,d,light,dark,metal,phase}=s
  const step=len/cols,bottom=top-.361
  for(const [i,rise] of heights.entries()){
    const a=edges[i]*step+.012,b=edges[i+1]*step-.012
    const end=top+rise,width=b-a,high=rise>.57
    const z=d-(high?0:.197),l=q(a,z),r=q(b,z)
    const c=high?light:metal
    if(!tile){
      quad(l,r,bottom,end,c)
      continue
    }
    const m=tile.base,n=tile.near,beam=top-.116
    m.wall(l,r,bottom,beam-bottom,dark,T.metal)
    // The repeating diagonal screen can span several rows. The curved
    // grille is cut only once vertically, between its bottom and top rails.
    const rows=high?Math.max(2,Math.round(rise/.494)):1
    m.wall(l,r,beam,end-beam-.143,c,high?T.screen:T.fret,Math.ceil(width/.489),rows)
    m.wall(l,r,end-.143,.143,light,T.ashlar)
    // Fold the flashing over the lattice, with a drain behind the lip.
    m.flat(q((a+b)*.5,z*.5),u,bottom,width,z,dark,T.metal)
    m.flat(q((a+b)*.5,z-.081),u,end,width,.162,metal,T.brass)
    for(const x of [a,b]){
      m.wall(q(x,.023),q(x,z),bottom,beam-bottom,metal,T.metal)
      m.wall(q(x,z-.162),q(x,z),beam,end-beam,c,T.ashlar)
      const post=x+(x===a?.048:-.048)
      n.panel(q(post,z+.009),u,beam,.096,end-beam,c,T.ashlar)
    }
    n.panel(q((a+b)*.5,z+.013),u,bottom+.032,width,.074,metal,T.brass)
    if(high){
      const bays=edges[i+1]-edges[i]
      for(let j=0;j<bays;j++){
        const x=a+(j+.5)*width/bays
        const p=(dx,y)=>at(q(x+dx,z+.024),y)
        const y=end-.128
        if(phase%2){
          const span=y-beam,r=Math.min(.468,span*.391),mid=(y+beam)*.5
          n.panel(q(x,z+.013),u,beam,.121,span,metal,T.brass)
          n.quad(p(-r,mid),p(0,mid-r),p(r,mid),p(0,mid+r),dark,T.azulejo)
        }else{
          const span=width/bays*.443
          for(const side of [-1,1]){
            const h=side*span
            n.quad(p(0,y),p(h,beam),p(h-side*.162,beam),p(0,y-.134),metal,T.brass)
          }
        }
      }
    }
  }
}

// A blade bears on the opaque 320 mm strip between neighbouring panes.
// At a corner only half that width is available. Fold the return back
// to the wall instead of carrying a post down through the storefront.
function blades(w,s,quad,tile){
  const {q,u,cols,len,y,dy,top}=w,{edges,d,metal,light,dark,phase}=s
  const low=y+dy+.422,high=top-.361
  for(let j=0;j<=cols;j++){
    const x=j*len/cols
    if(!edges.includes(j)){
      if(tile)tile.base.panel(q(x,.126),u,low,.117,high-low,dark,T.metal)
      continue
    }
    const a=j?x-.143:.012,b=j===cols?len-.012:x+.143
    const z=d-.202,c=phase%2?metal:light
    quad(q(a,z),q(b,z),low,high,c)
    if(!tile)continue
    for(const t of [a,b]){
      const side=t===a?1:-1
      tile.base.wall(q(t+side*.048,.024),q(t,z),low,high-low,dark,T.metal)
    }
    tile.near.panel(q((a+b)*.5,z+.009),u,low,(b-a)*.39,high-low,phase%2?light:metal,T.brass)
  }
}

// Each shade aligns with the solid slab between two rows of glazing.
// Raise the first one clear of the merchants' boards and their lamps.
function courses(w,s,quad,tile){
  const {q,u,len,y,dy,levels}=w,{d,dark,light,metal,phase}=s
  const width=len-.024
  for(let level=1;level<levels;level++){
    const first=level===1,major=first||level%(phase%2?2:3)===0
    const line=y+dy*level,z=d+(first?.047:major?0:-.124)
    const b=line+(first?.236:major?-.357:-.195)
    const t=line+(first?.422:major?.316:.178)
    if(!tile&&!first&&level!==levels-1)continue
    const c=first?metal:major?light:dark
    quad(q(.012,z),q(len-.012,z),b,t,c)
    if(!tile)continue
    const p=q(len*.5,z*.5)
    tile.base.flat(p,u,b,width,z,dark,T.metal)
    tile.near.flat(p,u,t,width,z,metal,T.metal)
    for(const x of [.012,len-.012])tile.near.wall(q(x,.021),q(x,z),b,t-b,dark,T.metal)
    if(first){
      tile.near.panel(q(len*.5,z+.01),u,b+.047,width,.053,0xffca7b,T.tube)
    }else if(major){
      const trim=phase===2?T.azulejo:phase===3?T.screen:T.fret
      tile.near.panel(q(len*.5,z+.01),u,b+.091,width,t-b-.182,dark,trim,Math.ceil(width/.456),1)
    }else tile.near.panel(q(len*.5,z+.01),u,t-.09,width,.063,metal,T.brass)
  }
}

export function tradingWall(tile,a,w,gap){
  const s=screen(a,{...w,gap})
  if(!s)return false
  const quad=(p,q,b,t,c)=>tile.base.wall(p,q,b,t-b,c,T.metal)
  cornice(w,s,quad,tile)
  blades(w,s,quad,tile)
  courses(w,s,quad,tile)
  return true
}

export function tradingOutline(a,w,quad){
  const s=screen(a,w)
  if(!s)return
  cornice(w,s,quad)
  blades(w,s,quad)
  courses(w,s,quad)
}
