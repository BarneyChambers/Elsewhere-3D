import {add,at,basis,contains,dot,scale,sub,TAU} from './geo.js'
import {plantHull,plantFittings} from './russian-factory-plant.js'
import {plantStrip} from './aat-roofs.js'
import {T} from './surfaces.js'

const iron=0x37434a,red=0xa82c24,zinc=0xb2bdba,blue=0x365d82,cream=0xecd7b8

// The collision roof and the two draw distances use the surveyed bay.
// Keep clear of every glass return. Assembly-line units tend to have
// exhausts, while the distribution sheds have banks of ventilation fans.
export function extraction(f,a,plan){
  const {shell,ps,span,depth,u}=plan
  if(!shell||plan.parts||plan.main||ps.length!==4||span<10.2||depth<6.5)return
  const {seed,works}=a
  const workshop=f.tags.building==='industrial'
  if((seed>>>16)%5<(workshop?1:2))return
  // Only parallel, rectangular eaves support this straight roof curb.
  const ab=sub(ps[3],ps[0])
  if(Math.abs(dot(u,ab))>.02||Math.abs(dot(u,sub(ps[2],ps[1])))>.02||
    Math.hypot(...sub(sub(ps[2],ps[1]),ab))>.03)return
  const stack=works==='ru'&&workshop&&seed%4!==0
  const solar=works==='ar'&&seed%4!==1
  const duct=works==='zh'&&workshop&&(seed>>>7)%2
  const w=stack?2.57:solar?Math.min(span*.485,12.24):duct?5.14:Math.min(span*.41,7.8)
  const d=stack?2.22:solar?Math.min(2.56,depth*.178):1.69
  const station=plantStrip(plan,d)
  if(!station||station.high-station.low>1.21)return
  const x=stack?span*((seed&2)?.223:.777):span*.5
  const p=add(add(ps[0],u,x),ab,station.z)
  const q=basis(p,u)
  for(const s of [-1,1])for(const t of [-1,1])
    if(!contains(q(s*(w*.5+.31),t*(d*.5+.31)),ps))return
  const base=station.low-.046,deck=station.high+.267
  const height=stack?10.4+(seed>>>9)%10:solar?1.32:duct?4.74+(seed%4):1.46
  const paint=works==='zh'?blue:works==='ru'?0x52706a:0xdac097
  return {kind:stack?'stack':solar?'solar':duct?'duct':'vent',w,d,p,u,base,deck,height,paint,
    trim:works==='zh'?red:works==='ru'?cream:0x966341}
}

// Emit the same brick courses, collector planes and raised sheet-metal
// joints to the panorama. Weld the seams by reusing the same footprint.
function hull(t,y,draw){
  const {p,u,w,d,base,deck,height,paint,kind}=t
  const q=basis(p,u),level=y+deck,top=level+height
  const point=(x,z,h)=>at(q(x,z),h)
  function block(x,z,w,d,b,h,c,skin=T.seam){
    const a=x-w*.5,r=x+w*.5,s=z-d*.5,f=z+d*.5
    const v=[[a,s],[r,s],[r,f],[a,f]]
    const first=v.map(([x,z])=>point(x,z,b)),last=v.map(([x,z])=>point(x,z,h))
    for(let i=0;i<4;i++){
      const j=(i+1)%4
      draw(first[i],first[j],last[j],last[i],c,skin)
    }
    draw(last[0],last[1],last[2],last[3],scale(c,1.18),T.metal)
  }
  block(0,0,w,d,y+base,level,iron)
  if(t.foundry)return plantHull(t,level,point,draw,block)
  if(kind==='solar'){
    const panel=(x,z)=>point(x,z,level+.473+(z/d+.5)*(height-.473))
    const count=Math.ceil(w/2.11)
    for(let i=0;i<count;i++){
      const x=-w*.5+i*w/count+.021,r=x+w/count-.042
      const z=d*.5
      draw(panel(x,-z),panel(r,-z),panel(r,z),panel(x,z),0x284566,T.photovoltaic)
    }
  }else if(kind==='stack'){
    let last
    for(const [k,r,c] of [[0,1.053],[.125,.976,0x80352b],[.786,.681,0x904332],
      [.836,.659,cream],[.961,.626,0x863628],[1,.698,0x562e27]]){
      const ring=[]
      for(let i=0;i<8;i++){
        const a=TAU*(i+.5)/8
        ring.push(point(r*Math.cos(a),r*Math.sin(a),level+k*height))
      }
      if(last)for(let i=0;i<8;i++){
        const j=(i+1)%8
        draw(last[i],last[j],ring[j],ring[i],c,T.brick)
      }
      last=ring
    }
    for(let i=1;i<6;i+=2)draw(last[0],last[i],last[i+1],last[i+2],0x171413,T.dark)
  }else if(kind==='duct'){
    for(const s of [-1,1]){
      const x=s*w*.32
      block(x,0,.943,1.09,level,top-.56,zinc)
      block(x,0,1.215,1.33,top-.56,top-.136,red)
      block(x,0,.943,1.09,top-.136,top,iron)
    }
    block(0,0,w-.403,1.366,level+.96,level+1.878,paint)
  }else{
    block(0,0,w-.155,d-.125,level,top-.2,paint,T.louver)
    block(0,0,w,d,top-.2,top,paint)
  }
}

export function plantSkyline(t,base,origin,vertex,indices){
  if(!t)return
  // Reuse each corner until a material changes. This matters across a
  // whole district, especially on the tall octagonal chimneys.
  const seen=new Map()
  let colour,kind
  const v=p=>{
    let i=seen.get(p)
    if(i===undefined){
      i=vertex(p[0]-origin[0],p[1],p[2]-origin[1],colour,kind)
      seen.set(p,i)
    }
    return i
  }
  hull(t,base,(a,b,c,d,paint,skin)=>{
    const id=skin===T.tube||skin===T.red?79:78
    if(paint!==colour||kind!==id){seen.clear();colour=paint;kind=id}
    const i=v(a),j=v(b),k=v(c),l=v(d)
    indices.push(i,j,k,k,l,i)
  })
}

export function plantRoom(tile,t,y,reserve){
  if(!t)return
  const {p,u,w,d,deck,height,trim,kind}=t,m=tile.base,n=tile.near
  const q=basis(p,u),base=y+deck,top=base+height
  reserve(p,u,w,d)
  hull(t,y,(a,b,c,d,colour,skin)=>{
    const len=(p,q)=>Math.hypot(q[0]-p[0],q[2]-p[2])
    const uv=skin===T.photovoltaic
    m.quad(a,b,c,d,colour,skin,uv?1:len(a,b)/2.34,uv?1:Math.max(.314,Math.abs(c[1]-b[1])*.39))
  })
  if(t.foundry)return plantFittings(tile,t,base,q)
  if(kind==='stack'){
    for(const k of [.126,.356,.59,.949])
      n.pole(p,base+k*height,.081,1.109-k*.45,iron,T.metal,8)
    n.pole(q(.497,0),top-.03,.134,.089,red,T.red,6)
  }else if(kind==='solar'){
    const count=Math.ceil(w/2.11)
    for(let i=0;i<=count;i++){
      const x=w*(i/count-.5)
      const a=at(q(x,-d*.5),base+.475),b=at(q(x,d*.5),top)
      m.beam(a,b,.062,zinc,T.metal,4)
      for(const s of [-1,1])m.beam(at(q(x,s*d*.432),base-.091),s<0?a:b,.059,iron,T.metal,4)
    }
  }else if(kind==='duct'){
    for(const z of [-.614,.614]){
      n.beam(at(q(-w*.33,z),base+1.864),at(q(w*.33,z),top-1),.043,iron,T.metal,4)
      n.beam(at(q(w*.33,z),base+1.864),at(q(-w*.33,z),top-1),.043,iron,T.metal,4)
    }
    for(const s of [-1,1])for(const k of [2.146,height-1])
      n.box(q(s*w*.32,0),base+k,1.044,.103,1.211,iron,T.metal,u)
  }else{
    const count=Math.ceil(w/1.91)
    for(const s of [-1,1])for(let i=0;i<=count;i++)
      n.box(q((w-.16)*(i/count-.5),s*(d*.5-.04)),base,.079,height-.134,.056,trim,T.metal,u)
  }
}
