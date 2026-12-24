import {add,at,basis,dir,dist,hash,lerp,middle,mix,normal,random,scale,sub,TAU,unit} from './geo.js'
import {norm} from './mesh.js'
import {T} from './surfaces.js'

const stone=0xb3a588,cap=0xc0b393,oak=0x543925,iron=0x393834,signs=[-1,1]
const oldStone=[0x988f7b,0x988e78,0x847e70,0xb0a78f,0xaca698,0x746d60,0x918f7e]

// A square cross section follows the grade. The coping stones sit over the
// through course and get separate joints and weathering in the near view.
function boundary(tile,f){
  const [a,b]=f.p,span=dist(a,b),u=unit(sub(b,a)),v=normal(u)
  const m=tile.base,n=tile.near,h=+f.tags.height
  const hedge=f.tags.barrier==='hedge',radius=hedge?.314:.177
  const steps=Math.ceil(span/2.24),stride=span/steps
  const c=hedge?0x546637:0x94886f,t=hedge?T.fieldHedge:T.limestone
  for(let i=0;i<steps;i++){
    const start=lerp(a,b,i/steps),end=lerp(a,b,(i+1)/steps)
    if(!tile.owns(middle(start,end)))continue
    const y=tile.h(start),k=tile.h(end),foot=Math.min(y,k)-.18
    const r=random(hash(f.id+'/'+i,tile.seed))
    const pt=(x,z,dy)=>at(add(lerp(start,end,x),v,z),mix(y,k,x)+dy)
    tile.solid(start,end,foot,Math.max(y,k)+h-foot,null,radius)
    tile.solids.at(-1).fence=h
    const head=h-(hedge?.05:.105),tone=scale(c,r(.934,1.046))
    for(const side of signs){
      const z=side*radius
      m.quad(pt(0,z,-.18),pt(1,z,-.18),pt(1,z,head),pt(0,z,head),tone,t,stride,head+.18,null,i*stride,0)
    }
    m.quad(pt(0,radius,head),pt(1,radius,head),pt(1,-radius,head),pt(0,-radius,head),tone,t,stride,2*radius)
    if(i===0||i===steps-1)for(const edge of [0,1]){
      if(edge?i!==steps-1:i!==0)continue
      m.quad(pt(edge,-radius,-.18),pt(edge,radius,-.18),pt(edge,radius,head),pt(edge,-radius,head),
        tone,t,.354,head+.18)
    }
    if(hedge){
      for(let j=0;j<5;j++){
        const x=.1+.2*j,z=radius*(j%2?1:-1),w=.497/stride,hue=scale(c,r(1.05,1.42))
        const high=head+r(.098,.261)
        const light=norm([z*v[0],.352,z*v[1]])
        m.quad(pt(x-w,.43*z,head-.24),pt(x+w,.43*z,head-.24),
          pt(x+w*.93,z*1.54,high),pt(x-w*.82,z*1.41,high-.044),hue,T.leaf,1,1,light,8)
        n.quad(pt(x-w*.71,z*1.06,.26),pt(x+w*.71,z*1.06,.22),
          pt(x+w*.87,z*1.61,head-.073),pt(x-w*.61,z*1.31,head-.14),tone,T.leaf,1,1,light,8)
      }
      continue
    }
    const pieces=Math.ceil(stride/.49)
    for(let j=0;j<pieces;j++){
      const l=(j+.016)/pieces,e=(j+.984)/pieces
      const high=h+r(-.023,.021),z=radius+r(.012,.034)
      const col=scale(stone,r(.848,1.013))
      n.quad(pt(l,z,high),pt(e,z,high),pt(e,-z,high),pt(l,-z,high),col,T.slab)
      for(const d of [-z,z])n.quad(pt(l,d,head-.034),pt(e,d,head-.034),pt(e,d,high),pt(l,d,high),col,T.slab)
    }
  }
}

// Timber lychgate on two stone dwarf walls. The roof, braces, tie bars
// and ridge clear a standing player right across the mapped footway.
function gate(tile,f){
  const p=f.p[0],u=unit(sub(f.posts[1],f.posts[0])),q=basis(p,u)
  const {base:m,near:n}=tile,half=dist(...f.posts)*.5
  const levels=f.posts.map(a=>tile.h(a))
  for(const side of signs)for(const z of signs)levels.push(tile.h(q(side*half,z*.91)))
  const y=Math.max(tile.h(p),...levels),foot=Math.min(...levels)-.24
  const pt=(x,z,h)=>at(q(x,z),y+h)
  if(!f.parish.covered){
    for(const a of f.posts){
      m.box(a,foot,.581,y+1.51-foot,.581,stone,T.limestone,u)
      m.box(a,y+1.424,.659,.177,.659,cap,T.slab,u)
      m.pole(a,y+1.591,.265,.242,cap,T.dressedStone,7,.102)
      tile.solid(a,a,foot,y+1.85-foot,null,.295)
    }
    return
  }
  const reach=half+.457,d=1.269,rise=1.054
  for(const side of signs){
    const x=half*side
    m.box(q(x,0),foot,.408,y+.739-foot,1.813,stone,T.limestone,u)
    m.box(q(x,0),y+.713,.46,.116,1.883,cap,T.slab,u)
    tile.solid(q(x,-.721),q(x,.721),foot,y+2.53-foot,null,.23)
    m.box(q(x,0),y+2.427,.258,.214,2.389,oak,T.wood,u,true)
    for(const sign of signs){
      const z=.789*sign
      m.box(q(x,z),y+.82,.195,1.632,.199,oak,T.woodwork,u)
      n.box(q(x,z),y+.892,.213,.117,.217,iron,T.metal,u)
      m.beam(pt(x,z,1.955),pt(x-.571*side,z,2.458),.087,oak,T.wood,4)
      n.beam(pt(x,z,1.912),pt(x,.29*sign,2.431),.084,oak,T.wood,4)
    }
    // A projecting rafter foot casts a thin shadow beneath the slates.
    const e=side*reach
    const len=Math.hypot(reach,rise)
    m.quad(pt(e,-d,2.685),pt(e,d,2.685),pt(0,d,2.685+rise),pt(0,-d,2.685+rise),
      0x6a6150,T.stoneTile,d*2,len)
    m.quad(pt(e,-d,2.562),pt(e,d,2.562),pt(0,d,2.562+rise),pt(0,-d,2.562+rise),oak,T.boards)
    m.box(q(e,0),y+2.555,.118,.155,d*2+.059,scale(oak,.79),T.wood,u)
    m.box(q(0,side*.795),y+2.408,half*2+.472,.191,.231,oak,T.wood,u,true)
    m.box(q(0,side*.795),y+2.591,.152,.987,.167,oak,T.woodwork,u)
    for(const sign of signs){
      m.beam(pt(e,sign*d,2.565),pt(0,sign*d,2.565+rise),.107,oak,T.wood,4)
      n.beam(pt(x,sign*.795,2.559),pt(0,sign*.795,3.498),.089,oak,T.woodwork,4)
      n.beam(pt(x,sign*.889,2.524),pt(x,sign*.944,2.524),.044,iron,T.metal,6,.034,'both')
    }
    n.beam(pt(0,side*.795,2.974),pt(side*.503,side*.795,2.56),.061,oak,T.woodwork,4)
  }
  m.beam(pt(0,-d-.05,2.65+rise),pt(0,d+.05,2.65+rise),.126,0x8b7962,T.slab,8,.121,'both')
  m.box(q(0,-.938),y+3.772,.069,.527,.069,iron,T.metal,u)
  m.box(q(0,-.938),y+4.089,.321,.059,.069,iron,T.metal,u)
  for(const side of signs)
    tile.solid(q(-half,side*.795),q(half,side*.795),y+2.408,1.283,null,.115)
}

const profiles={
  shoulder:[[-1,.638],[-.766,.663],[-.676,.781],[-.511,.913],[0,1],[.511,.913],[.676,.781],[.766,.663],[1,.638]],
  round:[[-1,.756],[-.862,.879],[-.49,.966],[0,1],[.49,.966],[.862,.879],[1,.756]]
}

function daffodils(tile,q,offset,r){
  const p=q(r(-.23,.21),offset+.151),y=tile.h(p),n=tile.near
  for(let j=0;j<4;j++){
    const u=dir(r(0,TAU)),x=r(.067,.193),h=r(.24,.364),a=add(p,u,x)
    n.tri(at(add(p,u,-.061),y-.034),at(add(p,u,.064),y-.034),at(add(a,u,.138),y+h*.82),0x566d37)
    n.beam(at(p,y-.027),at(a,y+h),.008,0x697735,T.solid,3)
    n.beam(at(a,y+h),at(add(a,u,.04),y+h+.027),.053,j%2?0xffdc55:0xe8dfba,T.solid,6,.019,'both')
  }
}

// Let the sky through the four openings of a wheel cross. Both faces
// are recessed into the arms and the rounded edge carries the weather.
function wheel(m,q,y,w,d,c){
  let last
  for(let i=0;i<=12;i++){
    const a=TAU*i/12
    const point=(z,r)=>at(q(r*w*Math.cos(a),z*d*.164),y+r*w*Math.sin(a))
    const ring=[point(1,.317),point(1,.222),point(-1,.222),point(-1,.317)]
    if(last){
      for(let j=0;j<4;j++){
        const k=(j+1)%4
        m.quad(last[j],ring[j],ring[k],last[k],j===1?scale(c,.788):c,T.dressedStone,.11,.122)
      }
    }
    last=ring
  }
}

function grave(tile,f,p){
  const {base:m,near:n}=tile,ps=f.p,{style}=f.parish
  const r=random(hash(f.id,tile.seed)),c=r.pick(oldStone),trim=scale(c,1.126)
  const u=unit(sub(ps[1],ps[0])),q=basis(p,u),w=dist(ps[0],ps[1]),d=dist(ps[0],ps[3])
  const levels=ps.map(a=>tile.h(a)),y=Math.max(tile.h(p),...levels),foot=Math.min(...levels)-.126
  const h=+f.tags.height
  const profile=profiles[style]
  m.box(p,foot,w,y+.134-foot,d,scale(c,.749),T.limestone,u)
  if(style==='chest'){
    m.box(p,y+.124,w-.132,h-.217,d-.137,c,T.dressedStone,u)
    m.box(p,y+h-.13,w,.13,d,trim,T.slab,u)
    for(const side of signs)for(const end of signs)
      n.box(q(side*(w/2-.105),end*(d/2-.095)),y+.126,.166,h-.213,.146,trim,T.slab,u)
    n.flat(p,u,y+h+.007,.077,1.314,scale(c,.68))
    n.flat(q(0,-.299),u,y+h+.008,.535,.076,scale(c,.68))
    tile.obstacle(p,u,w,d,foot,y+h-foot)
  }else{
    const b=w*.421,depth=d*.237,tilt=r(-.041,.063)
    const pt=(x,z,a)=>at(q(x*b,z*depth+tilt*a),y+a*h)
    if(profile){
      let left,right
      for(const [x,a] of profile){
        const l=pt(x,-1,a),z=pt(x,1,a)
        if(left){
          m.quad(left,right,z,l,trim,T.slab)
          m.tri(pt(0,-1,.282),left,l,c,T.dressedStone)
          m.tri(pt(0,1,.282),z,right,c,T.dressedStone)
        }
        left=l;right=z
      }
      const edge=profile[0][1]
      for(const sign of signs){
        m.quad(pt(-1,sign,.103),pt(1,sign,.103),pt(1,sign,.282),pt(-1,sign,.282),c,T.dressedStone)
        m.tri(pt(0,sign,.282),pt(-1,sign,.282),pt(-1,sign,edge),c,T.dressedStone)
        m.tri(pt(0,sign,.282),pt(1,sign,.282),pt(1,sign,edge),c,T.dressedStone)
        m.quad(pt(sign,-1,.103),pt(sign,1,.103),pt(sign,1,edge),pt(sign,-1,edge),c,T.slab)
      }
      const ink=scale(c,.536)
      const groove=(width,a,e)=>{
        const strip=(x,t)=>pt(x,1.062,t)
        n.quad(strip(-width,a),strip(width,a),strip(width,e),strip(-width,e),ink)
      }
      groove(.069,.647,.898)
      groove(.264,.781,.822)
      for(let j=0;j<4;j++)groove(r(.328,.731),.301+j*.077,.314+j*.077)
      if(r()<.64)n.quad(pt(-.951,1.027,.129),pt(.956,1.027,.129),
        pt(.956,1.027,.623),pt(-.951,1.027,.623),0x987d4f,T.grime)
    }else{
      m.box(p,y+.129,w*.731,h*.211,d*.748,c,T.dressedStone,u)
      m.box(p,y+h*.221,w*.221,h*.779,d*.499,c,T.dressedStone,u)
      m.box(p,y+h*.673,w*.861,h*.117,d*.517,trim,T.dressedStone,u)
      if(r()<.54)wheel(m,q,y+h*.731,w,d,c)
      n.box(q(0,depth),y+h*.371,w*.072,h*.594,.028,scale(c,.742),T.slab,u)
    }
    tile.solid(q(-w*.5+d*.5,0),q(w*.5-d*.5,0),foot,y+h-foot,null,d*.5)
  }
  if(r()<.168)daffodils(tile,q,d/2,r)
}

// Old yews form a dense, uneven crown round several upright leaders.
// A dark, softly lobed inner mass keeps the canopy intact in the distance.
// Small sprays break up the silhouette without sweeping over the walk.
function yew(tile,f,p){
  const m=tile.base,n=tile.near,h=+f.tags.height,y=tile.h(p),r=random(hash(f.id,tile.seed))
  const bark=r.pick([0x504138,0x665044,0x624633])
  const green=r.pick([0x426039,0x41532f,0x38533b,0x324831])
  const trunk=h*.054
  m.pole(p,y-.21,2.14,trunk*1.24,bark,T.bark,9,trunk*.774)
  tile.solid(p,p,y-.133,h*.65,null,trunk)
  tile.shadows.push([p,h*.329,h*.293,0])
  const turn=r(0,TAU)
  for(let i=0;i<8;i++){
    const u=dir(turn+i*TAU/8),toe=add(p,u,trunk*r(1.72,2.61))
    n.beam(at(add(p,u,trunk*.65),y+1.05),at(toe,tile.h(toe)-.041),trunk*.416,
      scale(bark,r(.81,1.18)),T.bark,5,.093)
  }

  let last
  for(const [level,radius] of [[.271,.041],[.356,.191],[.5,.243],[.64,.219],[.79,.164],[.894,.084],[.918,.013]]){
    const ring=[]
    for(let i=0;i<11;i++){
      const angle=turn+i*TAU/11+level*.363
      const spread=radius*h*(.957+.083*Math.cos(angle*4)+r(-.033,.061))
      ring.push(at(add(p,dir(angle),spread),y+h*(level+r(-.023,.022))))
    }
    if(last)for(let i=0;i<ring.length;i++){
      const j=(i+1)%ring.length,u=dir(turn+(i+.5)*TAU/11+level*.363)
      m.quad(last[i],last[j],ring[j],ring[i],scale(green,.608+level*.431),
        T.fieldHedge,1,1,norm([u[0],level*1.16-.381,u[1]]))
    }
    last=ring
  }
  for(let i=0;i<21;i++){
    const a=i/20,u=dir(turn+2.399*i),v=normal(u),lift=h*(.363+.548*a)
    const spread=h*(.224+.031*Math.sin(4.71*a)-.128*a*a)
    const d=h*r(.097,.117)*(1-.317*a*a)
    const centre=add(p,u,spread)
    const tip=(x,z,dy)=>at(add(add(centre,u,x*d),v,z*d),y+lift+d*dy)
    const joint=at(add(p,u,spread*.47),y+lift-h*.102)
    if(i<8)m.beam(at(p,y+1.335),joint,trunk*(i<3?.61:.33),bark,T.bark,6,.166)
    n.beam(joint,tip(.019,0,-.087),.139,bark,T.bark,5,.048)
    for(const k of [-1,1]){
      const z=k*.501,light=norm([u[0]+v[0]*z,.28+a,u[1]+v[1]*z])
      const c=scale(green,r(.904,1.183)*(.811+.481*a))
      const spray=(mesh,A,B,C,D,tint)=>mesh.quad(A,B,C,D,scale(c,tint),T.leaf,1,1,light,8)
      spray(m,tip(-.78,z-.579,-.19),tip(-.81,z+.566,-.14),tip(.29,z+.449,.836),tip(.333,z-.562,.728),1.162)
      spray(m,tip(.222,z-.591,.721),tip(.248,z+.581,.687),tip(.74,z+.536,-.297),tip(.811,z-.49,-.398),.976)
      spray(m,tip(.371,z-.592,-.717),tip(.528,z+.586,-.634),tip(.478,z+.55,.418),tip(.475,z-.482,.437),.921)
      spray(n,tip(.693,z-.288,.187),tip(.692,z+.411,.283),tip(.837,z+.218,-.367),tip(.783,z-.171,-.384),1.124)
    }
  }
}

export function parishGround(tile,f){
  const {kind}=f.parish
  if(kind==='wall')return boundary(tile,f)
  const p=kind==='grave'?middle(f.p[0],f.p[2]):f.p[0]
  if(!tile.owns(p))return
  if(kind==='gate')gate(tile,f)
  else if(kind==='grave')grave(tile,f,p)
  else if(kind==='yew')yew(tile,f,p)
}
