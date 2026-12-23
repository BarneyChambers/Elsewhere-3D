import {add,at,dist,dot,middle,normal,scale,sub} from './geo.js'
import {T} from './surfaces.js'

// Only a matched pair of permanent gateposts can carry the beam. The
// letterbox records the first one after its fence span has been accepted.
// A garage bay displaces one of the posts, even on a private footway.
export function wicketPair(g,block){
  if(!g.post||g.drive||g.access?.tags?.highway!=='footway'||g.access.tags.access!=='private')return
  if(g.front<3.61||Math.abs(g.aim)>.086||g.corridor>1.194)return
  const half=g.corridor+.233,o=g.q(g.gateX,g.front)
  if(g.overlaps(o,g.u,2*half+.472,.83))return
  const a=g.q(g.gateX-half,g.front),b=g.q(g.gateX+half,g.front)
  if(dist(g.post,a)>.015)return
  for(const [p,s] of [[a,-1],[b,1]]){
    const corner=add(p,g.u,s*.208)
    if(!g.clear(add(corner,g.out,-.396),.094)||!g.clear(add(corner,g.out,.396),.094))return
  }
  return {a,b,series:(block>>>18)%3}
}

// The sawmill cuts two roof pitches and one transverse ridge. Eave
// shoulders, ties and zinc cladding stay on the main fence batch. Only
// the fretwork is released with the near mesh. No roof spans a driveway.
export function wicket(tile,p,u,style,y){
  const {russian:{pair:{a,b,series},paint,cap,pattern},h}=style
  if(dist(p,b)>.015||dot(sub(p,a),u)<2.54)return
  const left=tile.h(a),o=middle(a,b),mid=tile.h(o)
  const high=Math.max(left,y,mid)
  if(high-Math.min(left,y,mid)>.164)return
  const door=high+2.728,beam=door+.154
  const m=tile.base,n=tile.near,half=dist(a,b)*.5
  const length=half+.208,reach=length-.032,width=.396,post=.168,v=normal(u)
  const q=(x,z,lift)=>at(add(add(o,u,x),v,z),beam+lift)
  const dark=scale(paint,.563),steel=[0x6e4237,0x385952,0x48535c][series]
  for(const [base,ground,sign] of [[a,left,-1],[b,y,1]]){
    const low=ground+h+.188,x=sign*half
    m.box(base,low,post,door-low,post,paint,T.wood,u)
    m.box(base,door-.147,.218,.147,.213,dark,T.wood,u,true)
    const brace=x-sign*(series===2?.321:.413)
    m.beam(q(x,0,-.518),q(brace,0,-.094),.074,paint,T.wood,4)
    n.box(base,door-.133,.224,.039,.219,cap,T.woodwork,u)
    n.box(base,low+.124,.184,.036,.184,cap,T.woodwork,u)
    for(const s of [-1,1]){
      const z=s*.086
      n.quad(q(x-.046,z,-.514),q(x,z,-.422),q(x+.046,z,-.514),q(x,z,-.606),cap,T.woodwork)
    }
  }
  m.box(o,door,2*reach,.139,.249,paint,T.wood,u,true)
  m.box(o,beam-.027,2*length,.027,2*width,dark,T.wood,u,true)
  const across=series===1,wide=across?width:length,deep=across?length:width
  const peak=across?.218:series===0?.448:.351
  const point=across?(x,z,h)=>q(-z,x,h):q
  for(const sign of [-1,1]){
    const x=wide*sign
    const eave=(z,r)=>point(x,sign*z,r),ridge=(z,r)=>point(0,sign*z,peak+r)
    m.quad(eave(-deep,.093),ridge(-deep,.093),ridge(deep,.093),eave(deep,.093),steel,T.seam,wide,deep*2)
    m.quad(eave(deep,0),ridge(deep,0),ridge(-deep,0),eave(-deep,0),dark,T.wood)
    m.quad(eave(-deep,0),eave(-deep,.093),eave(deep,.093),eave(deep,0),cap,T.woodwork)
    const z=sign*deep
    m.tri(point(-x,z,0),point(x,z,0),point(0,z,peak),paint,T.wood)
    for(const side of [-1,1]){
      const edge=(t,r,d)=>point(side*wide*t,z+sign*d,peak*(1-t)+r)
      m.quad(edge(0,0,0),edge(1,0,0),edge(1,.093,0),edge(0,.093,0),cap,T.woodwork)
      if(across)continue
      for(let j=0;j<7;j++){
        const l=j/7,r=(j+1)/7,drop=Math.min((j+pattern)%2?.063:.094,peak*(1-r))
        n.tri(edge(l,.009,.006),edge(r,.009,.006),edge((l+r)*.5,-drop,.006),cap,T.woodwork)
      }
    }
    if(!across){
      const d=sign*(width+.009),a=q(0,d,peak*.281),b=q(0,d,peak*.742)
      n.quad(a,q(.121,d,peak*.513),b,q(-.121,d,peak*.513),cap,T.woodwork)
    }
    const rim=(x,h)=>q(x,sign*.129,h)
    n.quad(rim(-reach,-.14),rim(reach,-.14),rim(reach,-.108),rim(-reach,-.108),cap,T.woodwork)
    if(across){
      for(let i=1;i<9;i++){
        const x=reach*(i-4.5)/4
        n.quad(rim(x-.079,-.054),rim(x,-.024),rim(x+.079,-.054),rim(x,-.089),cap,T.woodwork)
      }
    }
  }
}
