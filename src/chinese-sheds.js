import {at,hash,scale} from './geo.js'
import {T} from './surfaces.js'
import {sweptEave} from './chinese-roofs.js'
import {toolHouse} from './chinese-tool-houses.js'

const sides=[-1,1],iron=0x323638
const slate=[0x43484b,0x40403e,0x3c4040],brick=[0x984f3a,0x955944,0x726458]
const enamel=[0x23564f,0x405c66,0x684735]

function finish(district,seed){
  const water=district==='quay',estate=district==='gardens',work=estate||district==='workUnits'
  const pale=water?0xe7e0cf:estate?0xe7dcc6:0xd3c2a4
  const wall=water||estate?pale:brick[(seed>>>6)%brick.length]
  const skin=water?T.limewash:estate?T.wallTile:T.brick
  const roof=slate[(seed>>>4)%slate.length]
  const trim=work?enamel[(seed>>>2)%3]:water?0x563624:0x3c3130
  return {water,work,wall,skin,pale,trim,roof,stone:water?0x605d54:0x716856,seed}
}

// Dress only the perimeter of the existing flat deck. Its central
// ventilator, traversal plane and roof reservations stay where they were.
function parapet(k,t){
  const {w,d,pt,face}=k
  for(const end of sides){
    const x=end*(w*.5+.012)
    if(t.work){
      k.block(x,0,-.21,.258,d+.36,.226,t.pale,T.precast)
      k.block(x,0,.016,.27,d+.387,.053,t.trim,T.metal)
    }else{
      const lifts=t.water?[.121,.103,.082]:[.131,.106]
      let h=-.168
      for(let i=0;i<lifts.length;i++){
        const length=d+.452-i*1.46
        const depth=lifts[i]+(i?0:.168)
        k.block(x,0,h,.222,length,depth,t.wall,t.skin)
        k.block(x,0,h+depth,.278,length+.098,.069,t.roof,T.greyTile)
        h+=depth+.069
      }
    }
    // The front and rear drip edges return into the end piers. In
    // the river lanes the leading edge curves down in two pitches.
    const width=w*.5-.06,z=d*.5
    const profile=t.work?[[0,.061],[.294,.041],[.294,-.201],[0,-.201]]:
      [[0,.068],[.236,-.044],[.493,-.111],[.493,-.217],[.236,-.155],[0,-.067]]
    const rim=profile.map(([b,h])=>[pt(-width,(z+b)*end,h),pt(width,(z+b)*end,h)])
    const inner=rim[0],n=rim.length
    face(inner[1],inner[0],pt(-width,z*end,0),pt(width,z*end,0),t.roof,T.slab)
    for(let i=1;i<n;i++){
      const [a,b]=rim[i-1],[d,c]=rim[i],upper=i<n*.5
      const colour=t.work?upper?t.trim:t.pale:upper?t.roof:t.trim
      const skin=t.work?T.precast:upper?T.greyTile:T.wood
      face(a,b,c,d,colour,skin,w/2.7,.133)
    }
    for(let i=0;i<n*.5-1;i++)for(const j of [0,1])
      face(rim[i][j],rim[i+1][j],rim[n-2-i][j],rim[n-1-i][j],t.trim,T.woodwork)
  }
}

function windowFrame(tile,w,t,o){
  const {q,u}=w,m=tile.base,n=tile.near
  const {x,base,h,w:b}=o,head=base+h
  const edge=t.water?t.trim:t.pale
  for(const sign of sides){
    const px=x+sign*(b*.5+.081)
    m.panel(q(px,.128),u,base-.038,.119,h+.122,edge,T.woodwork)
    n.panel(q(px,.137),u,base+.087,.053,h-.126,t.trim,T.woodwork)
    n.wall(q(px-sign*.057,.042),q(px-sign*.057,.131),base,h,edge,T.wood)
  }
  m.box(q(x,.117),base-.124,b+.398,.108,.231,t.stone,T.dressedStone,u,true)
  m.box(q(x,.117),head+.017,b+.4,.147,.231,edge,t.water?T.wood:T.slab,u,true)
  if(t.work){
    n.panel(q(x,.117),u,head+.19,b,.242,t.trim,T.louver,b/.403,1)
    n.box(q(x,.143),head+.432,b+.349,.074,.282,t.pale,T.slab,u,true)
    return
  }
  const c=scale(t.trim,.64)
  n.panel(q(x,.043),u,head+.167,b,.306,c,T.wood)
  n.panel(q(x,.057),u,head+.172,b,.294,t.water?0xae7848:t.pale,t.water?T.screen:T.fret,7,1)
  for(const sign of sides)n.panel(q(x+sign*(b*.5+.054),.12),u,head+.137,.12,.367,t.trim,T.wood)
  m.box(q(x,.142),head+.478,b+.473,.087,.281,edge,T.woodwork,u,true)
}

// Vents are blind recesses in the full-height masonry beside the door.
// Only the window cut on the other walls carries breakable glazing.
function vent(tile,w,t,x){
  const {q,u,y}=w,m=tile.base,n=tile.near
  if(t.work){
    m.box(q(x,.061),y+1.837,1.269,.602,.118,t.pale,T.precast,u)
    m.panel(q(x,.127),u,y+1.916,1.123,.448,iron,T.louver)
    for(let i=0;i<4;i++)n.panel(q(x,.138),u,y+1.975+i*.103,1.121,.024,t.trim,T.enamel)
    return
  }
  const h=y+1.812
  const octagon=(r,d)=>Array.from({length:8},(_,i)=>{
    const a=(i+.5)*Math.PI*.25
    return at(q(x+Math.cos(a)*r,d),h+Math.sin(a)*r)
  })
  const back=octagon(.527,.002),rim=octagon(.527,.097),inset=octagon(.431,.099),lip=octagon(.431,.038)
  for(let i=0;i<8;i++){
    const j=(i+1)%8
    m.quad(rim[i],rim[j],inset[j],inset[i],t.water?t.stone:t.pale,T.slab)
    n.quad(back[i],back[j],rim[j],rim[i],t.stone,T.slab)
    n.quad(inset[i],inset[j],lip[j],lip[i],t.trim,T.wood)
    if(i>1)m.tri(lip[0],lip[i-1],lip[i],0x272626,T.wood)
  }
  const r=.396
  for(let i=-2;i<=2;i++){
    const a=i*.144,b=Math.min(r,.56-Math.abs(a))
    n.panel(q(x+a,.052),u,h-b,.036,2*b,t.water?0xad7650:t.pale,T.wood)
    n.panel(q(x,.056),u,h+a-.017,2*b,.034,t.water?0xad7650:t.pale,T.wood)
  }
}

function portal(tile,w,t,door){
  const {u,q,y,mid,dw}=w,m=tile.base,n=tile.near
  const wood=t.water||t.work?t.trim:t.pale
  for(const sign of sides){
    const x=mid+sign*(dw*.5+.121)
    m.box(q(x,.141),y+.02,.213,2.444,.227,wood,t.water?T.woodwork:T.dressedStone,u)
    n.panel(q(x,.264),u,y+.298,.123,1.966,t.water?0x77442a:t.stone,T.woodwork)
    n.box(q(x,.149),y+.018,.235,.296,.254,t.stone,T.ashlar,u)
    vent(tile,w,t,mid+sign*2.162)
  }
  m.panel(q(mid,.266),u,y+2.375,dw+.463,.131,wood,T.woodwork)
  // Wrap the existing little sheet hood and shelter its wall fixings.
  if(t.work){
    m.box(q(mid,.413),y+2.49,2.416,.195,.817,t.pale,T.precast,u,true)
    n.panel(q(mid,.829),u,y+2.521,2.366,.067,t.trim,T.enamel)
    const x=mid+1.399
    n.box(q(x,.105),y+1.142,.412,.485,.184,t.trim,T.metal,u,true)
    n.panel(q(x,.2),u,y+1.265,.337,.289,iron,T.metal)
    n.panel(q(x,.204),u,y+1.337,.268,.152,t.pale,T.frosted)
    n.pole(q(x,.079),y+1.591,1.643,.029,iron,T.metal,4)
  }else{
    sweptEave(tile,{q,u,cover:T.greyTile,flare:0},mid,2.526,y+2.948,.953,t.water?.146:.072,t.roof,t.trim)
    m.box(q(mid,.401),y+2.484,2.283,.18,.789,t.trim,T.wood,u,true)
    n.panel(q(mid,.804),u,y+2.519,2.214,.081,t.pale,T.fret,14,1)
  }
  for(const sign of sides){
    const x=mid+sign*.949
    n.beam(at(q(x,.12),y+2.161),at(q(x,.672),y+2.525),.063,t.trim,t.work?T.metal:T.wood,4)
  }
  if(door)door.shedLeaf=t.water?'chestnut':t.work&&t.seed%3===1?'lacquer':'ebony'
}

function front(tile,f,hall,w,name,door){
  const t=hall.materials,{front,windows,q,u,y,len,top,dw,mid}=w,m=tile.base,n=tile.near
  const base=(a,b)=>{
    const bottom=Math.min(y-.187,tile.h(q(a)),tile.h(q(b)))-.084
    m.wall(q(a,.043),q(b,.043),bottom,y+.362-bottom,t.stone,T.ashlar,(b-a)/2.41,.265)
    n.wall(q(a,.051),q(b,.051),y+.352,.061,t.trim,T.slab)
  }
  if(front){base(0,mid-dw*.5);base(mid+dw*.5,len)}
  else base(0,len)
  for(const x of [.172,len-.172]){
    m.panel(q(x,.064),u,y+.378,.277,top-y-.547,t.work?t.trim:t.water?t.stone:t.pale,t.work?T.wallTile:T.slab,.135,1.127)
    if(!t.work&&!t.water)for(let i=0;i<6;i++)
      n.panel(q(x,.073),u,y+.5+i*.45,.332,.184,t.wall,T.brick,.133,.074)
  }
  m.panel(q(len*.5,.071),u,top-.41,len,.19,t.work||t.water?t.trim:t.pale,t.work?T.enamel:T.woodwork)
  for(const o of windows)windowFrame(tile,w,t,o)
  if(front)portal(tile,w,t,door)
}

// Use the original evacuation sheet's roll, mounting position and
// area. The torn lower edge curls away from the lime-stained wall.
function notice(tile,q,u,flip,x,y){
  const n=tile.near,cream=0xdfd1ac,red=0x8a281c,ink=0x535044
  const pt=(r,h,z=.093)=>at(q(x+r*flip,z),y+h)
  n.panel(q(x,.093),u,y+.048,.395,.502,cream,T.limewash)
  n.quad(pt(-.1975,.048),pt(.151,.048),pt(.129,.006,.106),pt(-.1975,0,.099),cream,T.limewash)
  n.tri(pt(.151,.048),pt(.1975,.048),pt(.186,.027,.105),cream,T.limewash)
  tile.label(q(x,.099),u,y+.429,.354,.093,'疏散通知',red,flip,{ink:cream})
  tile.label(q(x,.099),u,y+.349,.337,.067,'按信号撤离',cream,flip,{ink})
  for(let i=0;i<6;i++){
    const w=i===5?.17:i===2?.245:.321
    n.panel(q(x+(w-.321)*.5*flip,.099),u,y+.302-i*.033,w,.009,ink,T.slab)
  }
  n.panel(q(x+.118*flip,.099),u,y+.064,.052,.055,red,T.screen,1,1)
}

function block(world,f,plan,frame,city){
  const seed=hash(f.id+'/yard',world.s)
  const district=city.chinese==='wharf'?'quay':city.chinese==='lane'?'lilong':seed%3?'workUnits':'gardens'
  const t=finish(district,seed)
  plan.finish={colour:scale(t.roof,1.43),skin:T.concrete}
  return {...frame,rise:0,materials:t,finish:{c:t.wall,tex:t.skin,trim:t.trim},front,notice,model:{draw:k=>parapet(k,t)}}
}

function garden(tile,g,p,u,y,quarter){
  toolHouse(tile,p,u,y,finish(quarter.district,hash(g.id+'/tools',tile.seed)))
}

export const chineseSheds={block,garden}
