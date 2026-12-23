import {at,dist,dot,hash,scale} from './geo.js'
import {cityAt} from './regions.js'
import {T} from './surfaces.js'
import {gardenStore} from './arabian-garden-sheds.js'

const iron=0x303636,sides=[-1,1]
const sands=[0xd4b186,0xc49268,0xdec09a,0xc69d75]
const plaster=[0xe9dec2,0xe5d6af,0xd8c2a6,0xe2cfaf]

// The seven-by-four stores have no district tag. Keep the same climate
// and finish at both render distances without another parcel query.
function finishes(city,seed,quarter){
  const coast=quarter?quarter==='coastal':city.port
  const hill=quarter==='hillside'||!coast&&(city.mountain||city.frozen)
  const wet=city.humid||city.frozen,earth=!coast&&!hill&&(city.arid||city.hot&&!wet)
  const villa=quarter==='villas',blue=coast||villa||wet&&!hill
  const wall=hill?seed&1?0xbca790:0xc9b89f:(earth?sands:plaster)[(seed>>>4)%4]
  const skin=hill?T.ashlar:earth?T.plaster:T.limewash
  const paint=coast?0x23605d:blue?0x295169:hill?0x70422a:0x884424
  const wood=hill?0x53372b:coast?0x573c2e:0x754223
  const trim=hill?0xe0caa5:earth?0xf0cd99:0xf0dfbc
  const cover=hill?0x686865:coast?0x628784:wet?0x835033:scale(wall,.924)
  const leaf=hill?'cedar/panel':coast?'teal/louver':blue?'indigo/louver':'date/grille'
  return {coast,hill,wet,villa,earth,wall,skin,paint,wood,trim,cover,leaf:'ar/'+leaf}
}

// The coping returns to the deck at its perimeter. The original flat
// surface, plant footprint and walking height remain in the roof plan.
function coping(k,t){
  const {pt,w,d,face}=k
  const edge=t.coast?.312:t.hill?.134:.199,high=t.coast?.031:t.hill?.117:.174
  const corners=(e,h)=>{
    const x=w*.5+e,z=d*.5+e
    return [pt(-x,-z,h),pt(x,-z,h),pt(x,z,h),pt(-x,z,h)]
  }
  const foot=corners(0,-.178),lo=corners(edge,-.178),hi=corners(edge,high),rim=corners(-.021,high+.027)
  for(let i=0;i<4;i++){
    const j=(i+1)%4
    face(lo[i],lo[j],hi[j],hi[i],t.coast?t.wood:t.trim,t.coast?T.woodwork:T.ashlar)
    face(hi[i],hi[j],rim[j],rim[i],t.wet||t.coast?t.cover:t.trim,t.wet||t.coast?T.seam:T.slab)
    if(k.m){
      face(foot[i],foot[j],lo[j],lo[i],t.wood,T.wood)
      face(rim[i],rim[j],foot[j],foot[i],t.wall,t.skin)
    }
  }
  if(!t.coast&&!t.wet)for(const x of sides)for(const z of sides){
    const height=t.hill?.117:.206
    k.tiers(x*(w*.5-.161),z*(d*.5+.041),[
      [high,.603,.189,t.wall,t.skin],[high+height,.603,.189,t.wall,t.skin]
    ])
  }
  if(k.m)plantGrilles(k,t)
}

// Clip the grilles to the existing unit and its lid. A shed without a
// plant roll has no equipment here. Other roof works keep their own model.
function plantGrilles({m,n,p,q,u,v,top,room},t){
  const unit=room?.roofObstacles?.find(([c,axis,x,z])=>x===1.175&&z===.85&&dist(c,p)<.001&&Math.abs(dot(axis,u))>.99999)
  if(!unit)return
  for(const s of sides){
    m.panel(q(0,s*.836),u,top+.024,2.201,.671,t.paint,T.enamel)
    m.panel(q(s*1.116,0),v,top+.024,1.648,.671,t.paint,T.enamel)
    for(const x of sides)n.panel(q(x*.522,s*.844),u,top+.135,.939,.463,iron,T.louver)
    n.panel(q(s*1.122,0),v,top+.116,1.423,.473,iron,T.louver)
  }
}

function opening(tile,w,t,o){
  const {q,u}=w,{x,base,h}=o,m=tile.base,n=tile.near
  const head=base+h,wide=o.w+.342,depth=t.coast?.443:.248
  m.box(q(x,.108),base-.143,wide,.139,.299,t.trim,T.ashlar,u,true)
  m.box(q(x,depth*.5),head+.025,wide+.127,.128,depth,t.wood,T.woodwork,u,true)
  for(const s of sides){
    const a=x+s*(o.w*.5+.099)
    m.panel(q(a,.127),u,base-.041,.168,h+.127,t.paint,T.woodwork)
    if(t.hill)for(let i=0;i<4;i++)
      n.panel(q(a,.14),u,base+.015+i*.23,.162,.192,i%2?t.trim:t.wall,T.ashlar)
    else{
      const b=x+s*(o.w*.5+.393)
      n.panel(q(b,.067),u,base,.368,h,t.paint,T.woodwork)
      n.panel(q(b,.079),u,base+.063,.264,h-.127,t.wood,T.louver)
    }
  }
  if(t.hill){
    for(const s of sides)n.panel(q(x+s*wide*.249,.111),u,head+.153,wide*.5,.567,t.trim,T.arch)
  }else{
    const l=q(x,.078)
    m.panel(l,u,head+.158,wide-.207,.445,t.wood,T.woodwork)
    n.panel(q(x,.087),u,head+.182,wide-.263,.392,t.trim,T.screen,11,2)
  }
}

function portico(tile,w,t){
  const m=tile.base,n=tile.near,{q,mid,y,dw,u,flip}=w
  const half=dw*.5+.412,shade=t.coast?.989:t.hill?.824:.903
  const pt=(x,z,h)=>at(q(mid+x,z),y+h)
  // Wrap the existing concrete lintel and rain hood. Brackets flank the
  // real opening, including the approach from either end of the yard.
  const rise=t.wet||t.hill?.237:.071
  m.quad(pt(-half,0,2.69+rise),pt(half,0,2.69+rise),pt(half,shade,2.69),pt(-half,shade,2.69),t.cover,T.seam)
  m.box(q(mid,shade*.5),y+2.493,half*2,.061,shade,t.wood,T.boards,u,true)
  m.box(q(mid,shade),y+2.478,half*2+.059,.218,.067,t.paint,T.woodwork,u,true)
  n.panel(q(mid,shade+.044),u,y+2.501,half*2,.164,t.trim,t.hill?T.azulejo:T.fret,14,1)
  for(const s of sides){
    const x=s*half,a=mid+s*(dw*.5+.113)
    m.quad(pt(x,0,2.512),pt(x,shade,2.512),pt(x,shade,2.69),pt(x,0,2.69+rise),t.wood,T.boards)
    m.panel(q(a,.214),u,y+.049,.196,2.456,t.hill?t.trim:t.wood,t.hill?T.ashlar:T.woodwork)
    n.panel(q(a,.221),u,y+.145,.089,2.239,t.hill?t.paint:t.trim,T.azulejo,1,17)
    n.beam(pt(s*.971,.076,2.073),pt(s*.971,shade-.081,2.513),.052,t.wood,T.wood,4)
    const vent=mid+s*2.168
    m.box(q(vent,.073),y+1.944,1.392,.554,.148,t.trim,T.ashlar,u,true)
    m.panel(q(vent,.158),u,y+2.001,1.26,.423,iron,T.louver)
    n.panel(q(vent,.169),u,y+2.013,1.237,.396,t.paint,t.coast?T.screen:T.fret,7,t.coast?2:1)
  }
  const x=mid-dw*.5-.907
  m.box(q(x,.127),y+.833,1.248,.584,.119,t.paint,T.enamel,u,true)
  tile.label(q(x,.197),u,y+.986,1.203,.33,'مخزن الأدوات',t.paint,flip,{ink:t.trim,rtl:true})
}

function front(tile,f,hall,w,name,door){
  const {q,u,len,y,top,front,mid,dw}=w,t=hall.store
  const m=tile.base,n=tile.near
  const runs=front?[[0,mid-dw*.5-.064],[mid+dw*.5+.064,len]]:[[0,len]]
  for(const [a,b] of runs){
    const foot=Math.min(y-.19,tile.h(q(a,0)),tile.h(q(b,0)))-.045
    m.wall(q(a,.077),q(b,.077),foot,y+.398-foot,scale(t.wall,.739),T.ashlar)
    n.wall(q(a,.086),q(b,.086),y+.366,.099,t.paint,T.enamel)
  }
  for(const x of [.147,len-.147]){
    m.panel(q(x,.114),u,y+.413,.238,top-y-.567,t.trim,T.ashlar)
    if(t.hill)for(let i=0;i<7;i++)n.panel(q(x,.127),u,y+.469+i*.397,.249,.207,t.wall,T.ashlar)
  }
  m.panel(q(len*.5,.102),u,top-.412,len,.224,t.coast?t.paint:t.trim,t.coast?T.woodwork:T.azulejo,Math.round(len*5),1)
  if(t.coast||t.earth){
    const count=Math.floor(len/.65)
    for(let i=0;i<count;i++)n.box(q(len*(i+.5)/count,.123),top-.295,.122,.127,.34,t.wood,T.wood,u)
  }
  for(const o of w.windows)opening(tile,w,t,o)
  if(front){
    portico(tile,w,t)
    if(door)door.shedLeaf=t.leaf
  }
}

function block(world,f,plan,frame,city){
  const store=finishes(city,hash(f.id+'/store',world.s))
  const finish={c:store.wall,tex:store.skin,trim:store.trim}
  plan.finish={colour:store.cover,skin:store.wet||store.coast?T.seam:T.concrete}
  return {...frame,rise:0,finish,front,store,model:{draw:k=>coping(k,store)}}
}

function garden(tile,g,p,u,y,quarter){
  const city=cityAt(tile.world,g.id,p)||tile.district||{}
  const t=finishes(city,hash(g.id+'/store',tile.seed),quarter.district)
  gardenStore(tile,p,u,y,t)
}

export const arabianSheds={block,garden}
