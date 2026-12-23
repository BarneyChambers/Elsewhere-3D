import {at,scale} from './geo.js'
import {T} from './surfaces.js'
import {russianTrade} from './russian-signs.js'
import {officeAxis,officePortal} from './russian-office-bays.js'
import {solidRuns} from './russian-timber.js'

export const exchangeOffice=q=>q?.region==='ru'&&q.district==='exchange'&&q.form==='office'

export function exchangeFinish(a,d){
  const {variant:v,block,seed}=a
  const early=!a.glazed&&(d?.year??1998)<1995
  const trim=early?0xd9d0be:a.trim
  const granite=[0x624b48,0x4c4542,0x464e56,0x5a5854][(block>>>4)%4]
  const stone=early?scale(a.c,.986-(d?.wear??.26)*.29):a.c
  const ink=a.glazed?a.ink:early?0x3c3838:[0x243647,0x3f4c51,0x364959,0x293a4d][v]
  const metal=early?0xae926b:[0x8195a5,0x75858b,0xafbdc7,0x657886][v]
  const lamp=early?0xffda8a:[0xc3d9f5,0x87d4fb,0xe1e6ed,0x8da5df][(seed>>>6)%4]
  return {early,trim,stone,ink,granite,metal,lamp}
}

// An offset ventilated screen stands outside the existing plant room.
// Its pitch follows the street face, without moving the roof reservation.
function parapet(a,w,t,face,close){
  if(w.index!==0||w.levels<4||w.len<7.83||w.gap<.773)return
  const {q,top,len}=w,{ink,metal,trim}=t
  const left=a.seed%2===0
  const x0=len*(t.early?.138:left?.045:.363),x1=len*(t.early?.862:left?.637:.955)
  const h=1.069+Math.min(1.31,(len-7.8)*.068)
  const high=left?.41:1.0,low=1.41-high
  const end0=t.early?h*.664:h*high,end1=t.early?h*.664:h*low
  const z=.31
  const p=(i,b,d=z)=>at(q(i?x1:x0,d),top+b)
  const strip=(lo,hi,c,mat)=>face(p(0,end0+lo),p(1,end1+lo),p(1,end1+hi),p(0,end0+hi),c,mat)
  face(p(0,-.203),p(1,-.203),p(1,end1-.217),p(0,end0-.217),ink,T.louver)
  strip(-.217,0,trim,T.metal)
  face(p(0,end0,.009),p(0,end0),p(1,end1),p(1,end1,.009),metal,T.metal)
  if(!close)return
  face(p(0,-.196,.009),p(0,end0,.009),p(1,end1,.009),p(1,-.196,.009),ink,T.louver)
  for(const i of [0,1]){
    const e=i?end1:end0
    face(p(i,-.19,.009),p(i,-.19),p(i,e),p(i,e,.009),metal,T.metal)
  }
}

export function exchangeOutline(a,w,t,origin,vertex,indices){
  const face=(b,c,d,e,col)=>{
    const put=p=>vertex(p[0]-origin[0],p[1],p[2]-origin[1],col,78)
    const i=put(b),j=put(c),k=put(d),l=put(e)
    indices.push(i,j,k,k,l,i)
  }
  parapet(a,w,t,face,false)
  officePortal(a,w,t,officeAxis(a,w,t),face)
}

export function exchangeCap(tile,a,w,t,axis=officeAxis(a,w,t)){
  const face=(...args)=>tile.base.quad(...args)
  parapet(a,w,t,face,true)
  officePortal(a,w,t,axis,face,tile.base)
}

// The directory hangs above the display windows, clear of both the
// public entrance and the shop's own fascia, lamps and drain line.
function directory(tile,w,t,runs){
  const {q,u,mid,y,flip,dw}=w
  const tags=w.door?.tags
  if(!tags||!tile.label)return
  const type=tags.shop||tags.amenity||w.type
  const title=russianTrade(!type||type==='commercial'?'office':type,tags,0)
  const number=tags['addr:housenumber']||w.number
  const span=Math.max(.917,Math.min(1.414,title.length*.118))
  let x,distance=Infinity
  for(const [l,r] of runs){
    const centre=(l+r)*.5
    const d=Math.abs(centre-mid)
    if(r-l<span+.396||d>distance||d<dw*.5+span*.5+.392)continue
    x=centre
    distance=d
  }
  if(x==null)return
  w.posts?.push([x-span*.5,x+span*.5])
  const n=tile.near,base=y+1.886
  tile.base.box(q(x,.151),base,span,.403,.156,t.ink,T.metal,u,true)
  tile.label(q(x,.242),u,base+.059,span-.068,.287,title,t.ink,flip,{ink:t.trim})
  n.panel(q(x,.251),u,base+.363,span,.038,t.lamp,T.tube)
  if(number){
    tile.base.box(q(x,.155),base-.411,.444,.38,.128,t.metal,T.metal,u,true)
    tile.label(q(x,.234),u,base-.381,.394,.319,number,t.ink,flip,{ink:t.trim})
  }
}

// The first course follows the shop's punched ground-floor windows.
// Existing support posts, real doors and forecourt lights remain in place.
export function exchangeBase(tile,w,t){
  if(w.dock||w.gap<.356)return
  const {q,u,front,y,dy,len,windows,gap}=w
  const m=tile.base,n=tile.near
  const depth=Math.min(gap*.46,.322),runs=solidRuns(w,true)
  const colour=t.early?t.granite:t.ink
  if(front)directory(tile,w,t,runs)
  for(const [l,r] of runs){
    const width=r-l
    if(width<.161)continue
    const x=(l+r)*.5
    const top=front?2.369:dy-.27
    m.panel(q(x,.114),u,y-.163,width,top+.163,t.granite,T.dressedStone,width*.43,top*.47)
    for(const side of [l,r])m.wall(q(side,.012),q(side,.114),y-.163,top+.163,t.ink,T.metal)
    if(width<.483)continue
    const strip=Math.min(width-.132,.467)
    if(!front){
      n.panel(q(x,depth),u,y+.227,strip,top-.229,t.trim,T.dressedStone)
      n.flat(q(x,depth*.5),u,y+.227,strip,depth,t.ink,T.metal)
    }
    m.panel(q(x,.126),u,y+.091,width,.146,colour,T.metal)
  }
  for(const {x,level,base,w:b,h} of windows){
    if(level)continue
    n.panel(q(x,.177),u,base+h+.017,b+.109,.083,t.metal,T.metal)
    if(!front)n.panel(q(x,.174),u,base-.156,b+.106,.138,colour,T.dressedStone)
  }
  // A recessed metal soffit and illuminated trim cap the glazed entrance.
  // The narrow slot sits below the first office sill even on a curtain wall.
  const lip=Math.min(gap*.691,front?1.016:.479)
  const z=y+dy+.261
  m.panel(q(len*.5,lip),u,z,len,.153,t.metal,T.metal)
  m.flat(q(len*.5,lip*.5),u,z,len,lip,t.ink,T.metal)
  m.flat(q(len*.5,lip*.5),u,z+.153,len,lip,t.metal,T.metal)
  if(!front)return
  const extent=Math.min(w.mid,len-w.mid)*2
  const span=Math.min(6.871,extent-.062)
  if(span>2.463)n.panel(q(w.mid,lip+.028),u,z+.026,span,.067,t.lamp,T.tube)
}

// On a vacant poster pier, show the mapped street and the range of real
// floors. The cut metal arrow points toward the door in either winding.
export function exchangeNotice(tile,tags,w,{centre:x,w:span}){
  const {q,u,y,mid,levels,flip}=w
  const m=tile.base,b=y+1.42-span*.612,field=0x243749,white=0xe2e6df
  const text=tags['addr:street']?.toUpperCase()||'ОФИСЫ'
  const label=(h,dh,s)=>tile.label(q(x,.258),u,b+h*span,span-.043,span*dh,s,field,flip,{ink:white})
  m.box(q(x,.126),b,span+.067,1.224*span,.24,field,T.metal,u,true)
  label(.941,.242,text)
  label(.668,.237,'ЭТАЖИ')
  label(.316,.352,'1–'+levels)
  const dir=mid>x?1:-1
  const p=(dx,h)=>at(q(x+dir*dx*span,.262),b+h*span)
  m.tri(p(.314,.164),p(.043,.042),p(.043,.286),white,T.metal)
  m.panel(q(x-.112*dir*span,.262),u,b+.119*span,span*.346,span*.091,white,T.metal)
  return true
}
