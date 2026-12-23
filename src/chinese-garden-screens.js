import {scale} from './geo.js'
import {T} from './surfaces.js'

const sides=[-1,1]

// The middle light is genuinely open, including at street distance. Cut
// the adjacent fretwork to its stiles. Every joint belongs to this span.
export function gateScreen(tile,point,len,low,high,finish,paint){
  const {water,work,motif}=finish,m=tile.base
  const mid=len*.5,gap=Math.min((high-low)*.617,len*.182,.336)
  const trim=work?0x264d49:water?0x392d24:0x582d21
  const rect=(l,r,b,t,c,skin=T.woodwork,w=1)=>
    m.quad(point(l,b),point(r,b),point(r,t),point(l,t),c,skin,w,1)
  const count=Math.max(1,Math.round((mid-gap)/.283))
  for(const s of sides){
    const a=mid+s*gap,edge=s>0?len:0,b=a+s*.043
    rect(Math.min(edge,b),Math.max(edge,b),low,high,paint,motif,count)
    rect(Math.min(a,b),Math.max(a,b),low,high,trim)
  }
  const y=(low+high)*.5,dy=(high-low)*.5
  if(water||work){
    // A pair of half-lapped returns in the timber. On the older work
    // units these become straight enamel pickets with a common mid rail.
    const x=gap*(work?.38:.516),lift=dy*(work?0:.54)
    for(const s of sides){
      const k=mid+s*x,h=y+s*lift
      rect(k-.019,k+.019,low,high,trim)
      rect(s>0?k+.019:mid-gap,s>0?mid+gap:k-.019,h-.018,h+.018,paint)
      if(s>0||!work)rect(mid-x+.019,mid+x-.019,h-.018,h+.018,paint)
    }
  }else{
    // Four mitred battens engage the upper and lower rails and side stiles.
    const dx=[0,gap,0,-gap],dz=[dy,0,-dy,0]
    const corner=(i,t)=>point(mid+dx[i]*t,y+dz[i]*t)
    for(let i=0;i<4;i++){
      const j=(i+1)%4
      m.quad(corner(j,1),corner(i,1),corner(i,.743),corner(j,.743),trim,T.woodwork)
    }
  }
}

// A shallow carved panel in the plaster. Retain the solid wall behind
// the eight-sided grille. The grille follows the grade of its own span.
export function plasterWindow(tile,point,len,w,top,finish,v){
  const mid=len*.5,y=(top+.129)*.5
  const h=Math.min((top-.271)*.5,.183),half=Math.min(len*.236,h*2.274,.386)
  const cut=Math.min(h*.54,.139)
  function insert(m,side,depth,edge,c,skin){
    const x=half-edge,z=h-edge,start=m.n,normal=[v[0]*side,0,v[1]*side]
    const contour=[[-x+cut,-z],[x-cut,-z],[x,-z+cut],[x,z-cut],
      [x-cut,z],[-x+cut,z],[-x,z-cut],[-x,-z+cut]]
    const count=Math.max(2,Math.round(half*7))
    for(let i=0;i<8;i++){
      const [a,b]=contour[i]
      m.vertex(point(mid+a*side,y+b,depth*side),normal,(a/x+1)*count*.5,(b/z+1)*.5,skin,c)
      if(i>1)m.indices.push(start,start+i-1,start+i)
    }
  }
  for(const side of sides){
    insert(tile.base,side,w+.003,0,finish.trim,T.dressedStone)
    insert(tile.near,side,w+.009,.027,scale(finish.stone,.842),finish.motif)
    // Pale mullions separate the central light from the narrower returns.
    const foot=(x,t)=>point(mid+x*side,y+t,w*side+.014*side)
    for(const sign of sides){
      const a=half*sign*.344,b=h-.024
      tile.base.quad(foot(a-.017,-b),foot(a+.017,-b),foot(a+.017,b),foot(a-.017,b),finish.stone,T.dressedStone)
    }
  }
}

// The return on the garden side needs the same upward normals as the
// street pitch. The first UV runs along the wall, the second drains out.
export function clayVerge(m,point,len,width,base,c){
  const crest=base+.109,edge=base+.047
  for(const s of sides){
    const a=s>0?len:0,b=len-a
    m.quad(point(a,crest,s*.026),point(b,crest,s*.026),
      point(b,edge,s*width),point(a,edge,s*width),c,T.greyTile,len/2.13,.117)
  }
  m.quad(point(0,crest,-.026),point(0,crest,.026),point(len,crest,.026),point(len,crest,-.026),
    scale(c,.809),T.greyTile,.042,len/2.25)
}
