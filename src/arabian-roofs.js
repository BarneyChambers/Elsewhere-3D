import {fabricFor} from '../Elsewhere/src/fabric.js'
import {roofLife} from '../Elsewhere/src/roof-life.js'
import {add,area,at,basis,contains,dist,normal,scale,segDist2,sub,unit} from './geo.js'
import {T} from './surfaces.js'

// Leave the reserved front-left terrace and central plant in place.
// Test the swept radius of the cap against every wall, including courts
// and a return wing too thin to detect with a corner sample.
function site(f,plan,r){
  const [a,b]=f.p,width=dist(a,b),u=unit(sub(b,a))
  const side=Math.sign(area(f.p)),v=normal(u)
  const spare=plan.utility
  const room=spare&&(spare.type==='plant'?spare.s*2.26:spare.r*1.21)
  for(const x of [.706,.53,.292]){
    const depth=width*x>3.18+r?r+.359:r+2.169
    const p=add(add(a,u,width*x),v,side*depth)
    if(spare&&dist(spare.p,p)<room+r)continue
    if(!contains(p,f.p)||f.holes?.some(h=>contains(p,h)))continue
    const clear=ring=>ring.every((a,i)=>segDist2(p,a,ring[(i+1)%ring.length])>r*r)
    if(clear(f.p)&&(!f.holes||f.holes.every(clear)))return {p,u}
  }
}

// A mapped wind outlet replaces the ordinary rooftop ornament. Older
// addresses without a construction record share the local cooling system
// in warm districts. Only a few roof decks acquire a raised summer room.
export function courtyardRoof(f,a,plan,levels){
  if(plan.rise||plan.main||f.split||f.wing)return
  const {city,quarter,seed,block,c,trim,ink}=a
  const d=fabricFor(f.tags)
  const mapped=d?.outlet==='wind'
  if(!mapped&&quarter.district==='hillside')return
  const cool=city.frozen||city.mountain||!city.hot&&!city.arid
  const shade=!mapped&&(seed>>>8)%4===1
  if(!mapped&&(plan.utility||cool||levels<2||d&&d.outlet!=='none'||
    !shade&&(d||seed%5!==0)||quarter.form==='office'))return
  const radius=shade?.946:.649+.047*((block>>>7)%4)
  const aspect=shade?1.55:1
  const pos=site(f,plan,Math.hypot(radius+.159,(radius+.159)*aspect))
  if(!pos)return
  const height=shade?2.294:3.337+(seed>>>9)%7*.211
  const spring=shade?.226:height*.516
  const bands=[
    [0,radius],[spring,radius,T.limewash,c],
    [spring+.127,radius+.094,T.ashlar,trim],
    [height-.198,radius+.094,T.louver,ink],
    [height,radius+.129,T.ashlar,shade?ink:trim]
  ]
  // The skyline uses the circumradius of a square, the builder its half-width.
  for(const band of bands)band[1]*=Math.SQRT2
  return {...pos,aspect,bands,sides:4,feature:shade?'summerRoom':'barjeel',outlet:mapped}
}

// Build the close view from the five heights used by distantRoof. Real
// diagonal baffles split the wind tower into four open triangular shafts.
// The timber summer room has a low seat and sliding screens on three sides.
export function courtyardCrown(tile,accent,base){
  const {p,u,bands,aspect,feature}=accent,q=basis(p,u)
  const m=tile.base,n=tile.near,shade=feature==='summerRoom'
  const [[,r],[spring,,tex,c],[sill,,stone,trim],[beam,,,ink],[height]]=bands
  const radius=r/Math.SQRT2,half=radius+.094,up=base+sill,rise=beam-sill
  const slab=(b,h,d,colour,t)=>m.box(p,base+b,2*aspect*d,h,d*2,colour,t,u,b===beam)
  slab(0,spring,radius,c,tex)
  slab(spring,sill-spring,half,trim,stone)
  slab(beam,height-beam,radius+.129,shade?ink:trim,shade?T.wood:stone)
  const post=shade?.108:.187,edge=half-post*.5
  const dark=scale(ink,.603)
  for(const i of [-1,1]){
    for(const j of [-1,1]){
      m.box(q((half*aspect-post*.5)*i,edge*j),up,post,rise,post,shade?ink:c,shade?T.wood:tex,u)
    }
    if(shade){
      m.wall(q(i*(half*aspect-.06),-edge),q(i*(half*aspect-.06),edge),up,rise,ink,T.screen,11,9)
      m.panel(q(0,i*edge),u,up,half*aspect*2,.517,ink,T.wood)
      if(i>0)n.panel(q(0,i*edge),u,up+1.434,half*aspect*2,rise-1.434,ink,T.screen,17,1)
    }else{
      const front=q(i*edge,edge),back=q(-i*edge,-edge)
      m.wall(front,back,up,rise,scale(c,.564),T.limewash)
      for(const dir of [u,normal(u)]){
        const mid=add(p,dir,i*edge)
        m.box(mid,up,.113,rise,.134,c,tex,dir)
        for(const s of [-1,1]){
          const tip=add(mid,normal(dir),s*edge*.623)
          n.beam(at(add(tip,dir,-i*.197),up+rise*.814),at(add(tip,dir,i*.263),up+rise*.814),
            .048,ink,T.wood,5,.049,true)
        }
      }
    }
  }
  if(shade){
    m.panel(q(0,-edge),u,up+.517,half*aspect*2,rise-.517,ink,T.screen,18,7)
    n.box(q(0,-.649),up,2.27,.329,.472,dark,T.wood,u)
    n.box(q(0,-.649),up+.326,2.21,.098,.443,0xa34229,T.cloth,u)
  }else{
    m.flat(p,u,up+.004,edge*2,edge*2,dark,T.dark)
    n.box(p,base+spring-.116,2*radius+.043,.086,2*radius+.043,ink,T.wood,u)
  }
}

// Preserve the breeze path at distance. The open room has two screened
// ends. A shaft has two crossing baffles. Both use the corners of the
// actual four uprights to carry the projecting lid.
export function distantCrown(accent,base,origin,vertex,indices){
  const {p,u,bands,aspect,feature}=accent,q=basis(p,u)
  const [[,r],[,,,c],[sill,,,trim],[beam,,,ink],[height,,,cap]]=bands
  const radius=r/Math.SQRT2
  const ring=(width,y,colour)=>{
    const point=(i,j)=>{
      const v=q(aspect*width*i,width*j)
      return vertex(v[0]-origin[0],base+y,v[1]-origin[1],colour,4)
    }
    return [point(-1,-1),point(1,-1),point(1,1),point(-1,1)]
  }
  const foot=ring(radius,0,c),ledge=ring(radius+.094,sill,trim)
  const posts=ring(radius+.094,beam,ink),lid=ring(radius+.129,height,cap)
  const face=(a,b,c,d)=>indices.push(a,b,c,c,d,a)
  const side=(bottom,top,i,j)=>face(bottom[i],bottom[j],top[j],top[i])
  for(let i=0;i<4;i++){
    side(foot,ledge,i,(i+1)%4)
    side(posts,lid,i,(i+1)%4)
  }
  if(feature==='summerRoom'){
    side(ledge,posts,0,3)
    side(ledge,posts,1,2)
  }else{
    side(ledge,posts,0,2)
    side(ledge,posts,1,3)
  }
  face(...ledge)
  face(...posts)
  face(...lid)
}

// A stepped screen shelters one end of a flat court roof. Leave the
// drainage mouth below it and the entire deck behind it unobstructed.
export function terraceScreen(f,a,fabric){
  if(a?.quarter?.region!=='ar'||a.quarter.district!=='courts'||
    f.tags['roof:shape']&&f.tags['roof:shape']!=='flat')return
  const clay=f.tags['building:material']==='adobe'
  if(!clay&&(!f.holes?.length||a.city.frozen))return
  const [p,b]=f.p,len=dist(p,b)
  if(len<6.4)return
  const u=unit(sub(b,p)),sign=Math.sign(area(f.p)),out=normal(u).map(x=>-x*sign)
  const q=(x,z)=>add(add(p,u,x),out,z)
  const span=Math.min(len*.579,4.2+.53*a.variant)
  const start=(len-span)*(a.seed%2?.176:.824),end=start+span
  const rise=1.294+.084*a.pattern.tier
  const steps=[[0,start,1.014],[start,end,rise],[end,len,1.014]]
  const offset=roofLife(fabric||fabricFor(f.tags)).length?.312:0
  return {q,u,steps,offset,c:a.c,trim:a.trim}
}

export function screenWall(tile,{q,u,steps,offset,c,trim},top){
  const n=tile.near,m=tile.base
  for(const [index,[l,r,h]] of steps.entries()){
    const x=(l+r)/2,mid=index===1
    const body=mid?h-.449:h-.094
    m.box(q(x,.036),top+offset,r-l,body-offset,.241,c,T.limewash,u)
    m.box(q(x,.036),top+h-.094,r-l,.094,.308,trim,T.limewash,u,true)
    if(!mid)continue
    // Each triangular vent is a through-opening with two sloped reveals.
    // The two skins share their aperture at the base of the coping.
    const count=Math.floor((r-l)/.467),b=top+body,t=top+h-.094
    for(let k=0;k<count;k++){
      const left=l+(r-l)*k/count,right=l+(r-l)*(k+1)/count
      const centre=(left+right)/2
      for(const sign of [-1,1]){
        const edge=sign<0?left:right
        const point=(z,up)=>at(q(centre+(up?0:sign*.169),z),up?t:b)
        for(const z of [-.0845,.1565]){
          const batch=z>0?m:n
          batch.quad(at(q(edge,z),b),point(z,false),point(z,true),at(q(edge,z),t),c,T.limewash)
        }
        n.quad(point(-.0845,false),point(.1565,false),point(.1565,true),point(-.0845,true),scale(c,.641),T.plaster)
      }
    }
  }
}

export function distantScreen(screen,top,origin,vertex,indices){
  const {q,steps,trim}=screen
  for(const [a,b,h] of steps){
    const point=(x,height)=>{
      const p=q(x,height?.19:.1565)
      return vertex(p[0]-origin[0],top+(height||screen.offset),p[1]-origin[1],trim,78)
    }
    const i=point(a,0),j=point(b,0),k=point(b,h),l=point(a,h)
    indices.push(i,j,k,k,l,i)
  }
}
