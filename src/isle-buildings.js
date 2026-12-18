import {add,at,dist,hash,lerp,normal,scale,sub,unit} from './geo.js'
import {T} from './mesh.js'
import {signboard,upright} from './isle-craft.js'

const finishes={
  alpine:[[0xb94932,0x99502f,0x9e764d,0xbca57c],T.wood,0x41555a],
  fisher:[[0xe6b24b,0xa33d2d,0x418386,0x48618b,0xe2d7aa],T.siding,0x434b4c],
  brick:[[0xb2694e,0x9d4939,0xbb7e57],T.brick,0x575455],
  vine:[[0xd49065,0xd9bb84,0xe2d6b9,0xa6b8a3],T.limewash,0xa24a32],
  glass:[[0xd4d4cf],T.metal,0x48636d],
  market:[[0xd8bd97,0xd5ab87],T.brick,0x8b4d38],
  farm:[[0x953d2b,0xb65036,0x8e7360],T.boards,0x464c4d],
  works:[[0x8e9796,0x95705d,0x557686],T.siding,0x3e484c],
  earth:[[0x9f9274],T.ashlar,0x637b44],
  care:[[0xe1e3de,0xc0d3d3],T.precast,0x547d80],
  minster:[[0xd6bd8d],T.ashlar,0x4e726e],
  adobe:[[0xc58952,0xd8a573,0xc77b49],T.clay,0xb1714d]
}
const xAxis=[1,0],zAxis=[0,1]

function windowBay(tile,p,u,out,base,h,w,style,tint,tex,seed){
  const m=tile.base,n=tile.near
  const curtain=style==='glass'||style==='care',minster=style==='minster',works=style==='works'
  const glass=w*(curtain?.928:minster?.44:works?.73:.52)
  const sill=works?h*.53:curtain?.34:.88
  const tall=h-sill-(minster?1.59:curtain?.36:.79)
  if(tall<.83||glass<.73){
    m.box(p,base,w,h,.33,tint,tex,u)
    return
  }
  const reveal=(w-glass)/2
  const surround=curtain||works?0x465968:style==='adobe'?0x86482b:0xe3d7b7
  m.box(p,base,w,sill,.37,tint,tex,u)
  m.box(p,base+sill+tall,w,h-sill-tall,.37,tint,tex,u,true)
  for(const s of [-1,1]){
    const side=add(p,u,s*(glass+reveal)*.5)
    m.box(side,base+sill,reveal,tall,.37,tint,tex,u)
    n.box(add(p,u,s*glass*.5),base+sill-.04,.093,tall+.1,.36,surround,T.metal,u)
    if(style==='vine'||style==='alpine'||style==='fisher'){
      const q=add(add(p,u,s*(glass*.5+reveal*.38)),out,.225)
      n.box(q,base+sill,.68*reveal,tall,.1,seed%2?0x245752:0x334f66,T.louver,u)
    }
  }
  m.box(p,base+sill,glass,tall,.055,curtain?0x427185:minster?0x674262:0x45606b,T.frosted,u)
  tile.glass.panel(add(p,out,.051),u,base+sill,glass,tall,0x91b1bd,T.glass)
  n.box(p,base+sill-.098,glass+.27,.143,.54,surround,T.slab,u)
  n.box(p,base+sill,minster?.15:.079,tall,.17,surround,T.metal,u)
  n.box(p,base+sill+tall*.61,glass,.087,.18,surround,T.metal,u)
  if(minster){
    for(const sign of [-1,1]){
      const q=add(add(p,out,.19),u,sign*glass*.51)
      n.beam(at(q,base+sill+tall),at(add(p,out,.19),base+h-.29),.145,surround,T.ashlar,7)
      n.box(add(add(p,out,.05),u,sign*glass*.28),base+sill,.21,tall, .11,sign>0?0xc18b45:0x437b8c,T.frosted,u)
    }
  }
}

function threshold(tile,f,a,u,out,y,w,h,side,ink,tex){
  const k=f.isle,m=tile.base,n=tile.near,q=add(a,u,w*.5)
  const span=k.style==='works'||k.style==='glass'||k.style==='minster'?4.45:k.style==='care'?3.8:2.46
  const tall=Math.min(k.style==='works'?4.98:k.style==='minster'?5.2:2.84,h-.33)
  const frame=k.style==='adobe'?0x32696c:k.style==='works'?0xe7ac38:0xefe1c5
  if(!tile.owns(q))return span
  const gap=k.mezzanine&&side===0?k.mezzanine:0
  const top=(a,b)=>{
    if(b<=a)return
    m.box(q,y+a,span,b-a,.39,ink,tex,u,true)
    tile.solid(add(q,u,-span/2),add(q,u,span/2),y+a,b-a,null,.19)
  }
  if(gap){top(tall,gap);top(gap+tall,h)}
  else top(tall,h)
  for(const level of gap?[0,gap]:[0]){
    for(const sign of [-1,1]){
      const edge=add(q,u,sign*(span/2+.064))
      n.box(edge,y+level,.186,tall+.26,.6,frame,T.metal,u)
    }
    const market=k.style==='market'||k.style==='care'
    n.box(q,y+level+tall,span+.55,.195,market?1.98:.61,frame,market?T.cloth:T.slab,u,true)
    const tag=f.tags['addr:housenumber']||f.tags.name
    const colour=k.style==='care'?0x187177:k.style==='works'?0x414a50:0x583925
    if(!level&&tag&&h-tall>.94)
      signboard(tile,add(q,out,.32),u,y+tall+.23,tag,colour,Math.min(5.3,Math.max(1.2,.34*tag.length+.5)))
    if(f.tags.shop){
      const accent=[0xb63b28,0x197169,0x96344f,0xc1801b][hash(f.id,tile.seed)%4]
      canopy(tile,add(q,out,.25),u,out,y+2.8,12.8,accent)
      stall(tile,q,u,out,y,accent,f.tags.shop)
    }
    const lamp=add(add(q,u,span/2+.39),out,.36)
    n.box(lamp,y+level+2,.165,.43,.153,0xffe6aa,T.light,u,true)
    tile.lights.push({p:add(q,out,-1.46),y:y+level+2.51,kind:'room'})
  }
  return span
}
// Glazed office floors share four wall strips, with a separate accessible
// lobby. The garden, hospital and terminal upper doors use full-height bays.
function offices(tile,f,edge,a,b,u,y,h,ink,tex){
  const m=tile.base,length=dist(a,b),p=lerp(a,b,.5),faces=f.isle.doors.includes(edge)
  const out=normal(u).map(v=>-v)
  const base=3.8,top=y+h,levels=Number(f.tags['building:levels'])
  const opening=faces?threshold(tile,f,a,u,out,y,length,base,edge,ink,tex):0
  if(!tile.owns(p))return
  const glass=[0x375966,0x3c6473,0x426975,0x4d636a,0x456166][hash(f.id,tile.seed)%5]
  m.wall(a,b,y+base,h-base,glass,T.curtain,length/1.82,levels-1)
  for(const sign of [-1,1]){
    const start=add(p,u,sign*opening*.5),end=sign>0?b:a
    tile.solid(start,end,y-.1,h+.1,null,.186)
    const q=lerp(start,end,.5),w=dist(start,end)
    m.box(q,y,w,.43,.33,ink,tex,u)
    m.wall(start,end,y+.43,base-.51,0x35616a,T.curtain,w/1.52,1)
    for(const t of [.37,.68,1])m.box(lerp(start,end,t),y,.33,base,.52,ink,T.precast,u)
  }
  if(faces){
    const q=add(p,out,1.52)
    m.box(q,y+3.26,8.68,.23,3.67,0x496577,T.metal,u,true)
    tile.near.box(q,y+3.15,5.34,.12,.68,0xeaf7ff,T.light,u,true)
  }
  for(const t of [0,.5,1])m.box(lerp(a,b,t),y+base,.37,h-base+.18,.49,ink,tex,u)
  for(let i=1;i<=levels;i++){
    const ledge=i===1||i===levels
    m.box(p,y+i*base-.175,length+.03,ledge?.47:.17,ledge?.73:.36,ledge?ink:0x334857,T.metal,u,true)
  }
  const corner=add(a,u,2.5)
  m.box(corner,top,3.4,1.03,.55,0x6e736e,T.louver,u)
  m.box(corner,top+1.03,3.74,.21,.73,0x46585f,T.slab,u)
}

function canopy(tile,q,u,out,y,span,ink){
  const n=tile.near,l=1.69,w=span/11
  for(let i=-5;i<=5;i++){
    const p=add(q,u,i*w),a=add(p,u,-.5*w),b=add(p,u,.5*w)
    const colour=i%2?0xf4e7cc:ink
    const r=add(a,out,l),s=add(b,out,l)
    n.quad(at(a,y+.57),at(b,y+.57),at(s,y),at(r,y),colour,T.cloth)
    n.quad(at(r,y),at(s,y),at(s,y-.24),at(r,y-.24),colour,T.cloth)
    n.tri(at(r,y-.24),at(s,y-.24),at(add(p,out,l),y-.36),colour,T.cloth)
  }
  for(const sign of [-1,1]){
    const a=add(q,u,sign*(.5*span-.09))
    n.beam(at(a,y-.47),at(add(a,out,l),y),.042,0x383737,T.metal,5)
    n.beam(at(a,y+.59),at(add(a,out,l),y),.032,0x3e4144,T.metal,5)
  }
}

// Working pilings have diagonal bracing, a hanging net and floats. Keep
// these details on the sides, outside the doorway and passage between piers.
function fishingHouse(tile,f,p,w,d,y){
  const m=tile.base,n=tile.near,k=f.isle
  const r=hash(f.id,tile.seed),h=y+k.height
  if(k.gable&&tile.owns(p)){
    const q=add(p,xAxis,(r%2?1:-1)*w*.23)
    m.pole(q,h+.47,d*.235+1.51,.22,0x414345,T.metal)
    m.pole(q,h+d*.235+1.81,.25,.36,0xab4e36,T.metal)
    for(const side of [-1,1]){
      const a=add(p,xAxis,side*(w/2+.06))
      m.box(a,h+.39,1.6,1,.19,0xe4daba,T.wood,zAxis)
      m.box(add(a,xAxis,.11*side),h+.51,1.36,.75,.17,0x353e46,T.louver,zAxis)
    }
  }
  if(!k.posts)return
  for(const side of [-1,1]){
    const q=add(p,xAxis,side*w*.42)
    if(!tile.owns(q))continue
    for(const sign of [-1,1]){
      const a=add(q,zAxis,sign*d*.42)
      m.beam(at(q,y-3.74),at(a,y-.42),.122,0x744a32,T.wood)
      n.pole(a,.08,.69,.293,0x443a32,T.metal,7)
      n.pole(a,2,.15,.277,0xd7ad65,T.metal,7)
    }
    const anchor=add(q,xAxis,side*(w*.08+.16))
    const line=t=>at(add(anchor,zAxis,(t-.5)*d*.78),y-.27-1.11*Math.sin(Math.PI*t))
    for(let j=0;j<12;j++){
      const a=line(j/12),b=line((j+1)/12)
      m.beam(a,b,.044,0xe6ce91,T.wood,5)
      const end=t=>{const [x,h,z]=line(t);return [x+.11*side,h-1.42,z+.21]}
      if(r%3===1&&side<0)continue
      n.beam(a,end((j+1)/12),.021,0x415254,T.cloth,4)
      n.beam(b,end(j/12),.021,0x415254,T.cloth,4)
      n.beam(end(j/12),end((j+1)/12),.033,0x8e7256,T.wood,4)
      m.pole([a[0],a[2]],a[1]-.13,.28,.134,j%2?0xfcf2d7:0xd45322,T.enamel,6)
    }
  }
}

function frontage(tile,f,i,colour,tex){
  const k=f.isle,m=tile.base
  const a=f.p[i],b=f.p[(i+1)%4],u=unit(sub(b,a)),out=normal(u).map(v=>-v)
  const y=f.structure.start,h=k.height,w=dist(a,b)
  if(k.style==='glass'&&f.tags['building:levels'])return offices(tile,f,i,a,b,u,y,h,colour,tex)
  if(k.open){
    const count=Math.ceil(w/5)
    for(let j=0;j<count;j++){
      if(k.doors.includes(i)&&Math.abs(j/count-.5)*w<2.25)continue
      const p=lerp(a,b,j/count)
      if(tile.owns(p))upright(tile,p,y,y+h,.167,0x724830,T.wood)
    }
    return
  }
  const gate=k.doors.includes(i)?threshold(tile,f,a,u,out,y,w,h,i,colour,tex):0
  const long=k.style==='works',sacred=k.style==='minster'
  const bays=gate?[[0,(w-gate)*.5],[(w+gate)*.5,w]]:[[0,w]]
  for(const [l,r] of bays){
    const n=Math.max(1,Math.round((r-l)/(long?10:sacred?7:4.94))),width=(r-l)/n
    for(let j=0;j<n;j++){
      const start=add(a,u,l+j*width),end=add(a,u,l+(j+1)*width),p=lerp(start,end,.5)
      if(!tile.owns(p))continue
      tile.solid(start,end,y-.061,h+.061,null,.175)
      const count=long?Math.ceil(h/11):sacred?Math.ceil(h/17):Math.max(1,Math.floor(h/3.5))
      for(let level=0;level<count;level++){
        const base=y+h*level/count
        if(k.style==='earth'&&i!==2||long&&f.id.includes('/hall/')||!k.doors.length)
          m.box(p,base,width,h/count,.37,colour,tex,u)
        else windowBay(tile,p,u,out,base,h/count,width,k.style,colour,tex,i+j)
        m.box(p,base,width,.21,.46,scale(colour,.75),T.slab,u)
        if(k.style==='care'&&level===1)m.box(p,base+.2,width,.38,.47,0x247074,T.enamel,u)
      }
      if(sacred||long||k.style==='glass'){
        m.box(add(start,out,.19),y,sacred?.85:.29,h,sacred?1.68:.55,
          sacred?0xbd9e76:0x475058,sacred?T.ashlar:T.metal,u)
      }
      if(f.isle.style==='adobe')m.box(add(p,out,.17),y+h-.11,.24,.21,1.27,0x6d5538,T.wood,u)
      m.box(p,y+h-.18,width,.16,.59,scale(colour,.81),T.wood,u,true)
    }
  }
}
function roof(tile,f,p,w,d,colour,mat,room){
  const m=tile.base,k=f.isle,y=f.structure.start+k.height
  // Keep the ridge along the nave and the gable above its entrance.
  const north=k.style==='minster'&&d>w
  const axis=north?zAxis:xAxis,cross=normal(axis)
  if(north)[w,d]=[d,w]
  const pitch=k.style==='minster'?.35:k.style==='works'?.095:.235
  const rise=d*pitch
  if(room&&k.gable)room.roof={shape:'island',cross,rise,half:d*.5+.52}
  const n=Math.ceil(w/20),length=w/n
  for(let i=0;i<n;i++){
    const mid=add(p,axis,-w*.5+(i+.5)*length)
    const chimney=k.style==='alpine'||k.style==='vine'&&i%3===0
    if(room&&chimney)(room.roofObstacles??=[]).push([add(mid,axis,length*.23),xAxis,.505,.455])
    if(!tile.owns(mid))continue
    if(k.gable){
      const left=add(mid,axis,-length*.5),right=add(mid,axis,length*.5)
      for(const sign of [-1,1]){
        const a=add(left,cross,sign*(d*.5+.52)),b=add(right,cross,sign*(d*.5+.52))
        const pts=[at(left,y+rise),at(right,y+rise),at(b,y-.075),at(a,y-.075)]
        if(sign>0)pts.reverse()
        m.quad(...pts,colour,mat,length/3,d/6)
        m.beam(at(a,y-.09),at(b,y-.09),.154,0x413831,T.wood,5)
      }
      if(i===0||i===n-1){
        for(const end of [left,right]){
          if(dist(end,p)<w*.49)continue
          m.tri(at(add(end,cross,-d*.5),y),at(add(end,cross,d*.5),y),at(end,y+rise),north?0xcba578:scale(colour,1.17),north?T.ashlar:T.boards,d/3,rise/3)
        }
      }
      m.beam(at(left,y+rise),at(right,y+rise),.16,scale(colour,.78),T.tiles,6)
    }
    m.box(mid,y-.095,length,.095,d,colour,mat,axis,true)
    if(k.style==='adobe')for(const sign of [-1,1]){
      m.box(add(mid,cross,sign*(d*.5-.15)),y,length,.64,.3,0xc2895c,T.clay)
      if(i===0||i===n-1)m.box(add(p,axis,sign*(w*.5-.15)),y,.3,.64,d,0xc2895c,T.clay)
    }
    if(chimney){
      const q=add(mid,axis,length*.23)
      m.box(q,y-.16,.87,rise+1.6,.76,0xaa7054,T.brick)
      m.box(q,y+rise+1.34,1.01,.25,.91,0x454342,T.slab)
    }
    if(k.style==='care'){
      const q=add(mid,cross,d*.5+.28)
      for(const sign of [-1,1])m.box(q,y-(sign>0?2.1:3.2),sign>0?3.25:1.18,sign>0?1.18:3.38,.17,0xdd4232,T.enamel)
    }
  }
}

function furnish(tile,f,p,w,d,h){
  const m=tile.base,n=tile.near,k=f.isle
  const market=k.style==='market',works=k.style==='works'
  if(k.style==='minster'){
    for(const side of [-1,1])for(let i=-4;i<=4;i++){
      const q=add(add(p,xAxis,side*w*.25),zAxis,i*5.2+2.6)
      if(!tile.owns(q)||d<60)continue
      upright(tile,q,h,h+k.height,.5,0xcabb99,T.ashlar,10)
      m.beam(at(q,h+11),at(add(q,xAxis,-side*w*.25),h+16.7),.32,0xd6bf9a,T.ashlar,8)
      const bench=add(q,xAxis,-side*4.9)
      n.box(bench,h,6.4,.52,.78,0x784531,T.wood,xAxis)
      tile.obstacle(bench,xAxis,6.4,.78,h,.52)
    }
    return
  }
  if(k.open||!k.doors.length)return
  const axis=k.doors.length===1&&k.doors[0]%2===1?zAxis:xAxis
  const s=normal(axis),span=axis[0]?w:d,depth=axis[0]?d:w
  const q=add(add(p,axis,-span*.31),s,depth*.31)
  if(!tile.owns(q))return
  const kind=works||k.style==='farm'?'tools':market?'crate':k.style==='care'?'bag':'crate'
  const len=Math.min(market?5.2:3.1,span*.28)
  n.box(q,h,len,.86,1.19,0x87583a,T.wood,axis)
  n.box(q,h+.86,len+.09,.088,1.25,0xdab389,T.wood,axis)
  n.box(q,h+.96,.77,.42,.68,0x5a6758,T.metal,axis)
  tile.obstacle(q,axis,len,1.19,h,1.05)
  tile.loot(f.id+'/chest',q,h+1.33,kind,f.tags.name+' · Supplies',f.id)
  if(market||works){
    for(let i=0;i<4;i++)for(let j=0;j<3;j++){
      const r=add(add(p,axis,span*.39),s,depth*(i-1.5)*.14)
      n.box(r,h+.2+j*.65,.95,.55,1.21,0xa88566,T.boards,axis)
      if(!j)tile.obstacle(r,axis,.96,1.22,h,2.1)
    }
  }
  if(f.tags.building==='hut'||k.style==='alpine'){
    const bed=add(add(p,xAxis,w*.33),zAxis,-d*.31)
    n.box(bed,h,1.46,.45,2.43,0x845538,T.wood)
    n.box(bed,h+.45,1.36,.21,2.33,0x405e56,T.plaid)
    n.box(add(bed,zAxis,-.74),h+.66,1.03,.17,.55,0xe3d7bd,T.cloth)
    tile.obstacle(bed,xAxis,1.46,2.43,h,.65)
    tile.fixtures.push({id:f.id+'/bed',p:bed,y:h+.78,room:f.id,type:'bed',name:'Rest at '+f.tags.name})
  }
}
export function islandHouse(tile,f){
  const k=f.isle,y=f.structure.start,p=lerp(f.p[0],f.p[2],.5),w=dist(f.p[0],f.p[1]),d=dist(f.p[0],f.p[3])
  const seed=hash(f.id,tile.seed)
  const [colours,tex,cover]=finishes[k.style]||finishes.brick
  const colour=colours[seed%colours.length],m=tile.base
  let room
  if(k.doors.length&&tile.owns(p)){
    const edge=k.doors[0],door=lerp(f.p[edge],f.p[(edge+1)%4],.5)
    room={id:f.id,p:f.p,box:f.box,y,top:y+k.height,island:true,door,center:p,u:xAxis,
      type:'island',name:f.tags.name,business:f.tags.shop||f.tags.building}
    if(k.style==='minster'&&f.tags.building==='tower')room.roofObstacles=[[p,xAxis,w/2+.79,w/2+.79]]
    tile.rooms.push(room)
  }
  for(let edge=0;edge<4;edge++)frontage(tile,f,edge,colour,tex)
  roof(tile,f,p,w,d,cover,k.gable?T.tiles:T.tarRoof,room)
  if(k.style==='minster'&&f.tags.building==='tower'&&tile.owns(p))belfry(tile,p,y+k.height,w,cover)
  if(k.style==='fisher')fishingHouse(tile,f,p,w,d,y)
  const nx=Math.ceil(w/22),nz=Math.ceil(d/22)
  for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){
    const q=add(add(p,xAxis,w*((i+.5)/nx-.5)),zAxis,d*((j+.5)/nz-.5))
    if(!tile.owns(q))continue
    const thick=k.posts?.45:.23
    m.box(q,y-thick,w/nx,thick+.034,d/nz,k.style==='care'?0xdadfd5:0xa49580,
      k.style==='fisher'||k.style==='vine'?T.boards:T.slab,xAxis,true)
    if(k.doors.length){
      tile.near.box(q,y+Math.min(k.height-.37,5.33),1.88,.17,.46,0xffebaf,T.light,xAxis,true)
      tile.lights.push({p:q,y:y+Math.min(k.height-.62,4.28),kind:'room'})
    }
  }
  if(k.posts){
    for(const x of [-.42,.42])for(const z of [-.42,0,.42]){
      const q=add(add(p,xAxis,x*w),zAxis,z*d)
      if(!tile.owns(q))continue
      upright(tile,q,-1.7,y-.31,.257,0x705039,T.wood)
      m.beam(at(q,y-2.5),at(add(q,xAxis,-Math.sign(x)*2),y-.31),.113,0x6d4c37,T.wood)
    }
  }
  furnish(tile,f,p,w,d,y)
}

function stall(tile,p,u,out,y,accent,shop){
  const m=tile.base,n=tile.near
  // The arcade is ten metres wide. Shop displays occupy only the first
  // two metres of either wall and flank the entrance on both sides.
  for(const side of [-1,1]){
    const q=add(add(p,u,side*4.31),out,1.18)
    m.box(q,y,3.57,.82,1.2,0x805234,T.boards,u)
    m.box(q,y+.81,3.72,.13,1.34,0xc09860,T.wood,u)
    n.box(add(q,out,.61),y+.21,3.44,.49,.04,accent,T.cloth,u)
    tile.obstacle(q,u,3.7,1.32,y,1.29)
    for(let i=-3;i<=3;i++){
      const a=add(q,u,.47*i)
      const col=[0xb03f27,0x2c7769,0x37658c,0xe2a133,0xc27c42][(i+side+4)%5]
      if(shop==='florist'||shop==='coffee'){
        n.pole(a,y+.92,.47,.16,0x965136,T.clay,7,.217)
        if(shop==='florist'){
          n.pole(a,y+1.35,.34,.13,0x3d622e,T.leaf,6,.25)
          n.pole(a,y+1.6,.17,.21,col,T.leaf,6,.16)
        }else n.pole(a,y+1.38,.067,.21,0xe1d1ab,T.ceramic,6,.12)
      }else if(shop==='bakery'){
        for(let j=-1;j<=1;j++){
          const loaf=add(a,out,j*.34)
          n.beam(at(add(loaf,u,-.175),y+1.09),at(add(loaf,u,.18),y+1.09),.15,0xd48e3e,T.clay,7,.138,true)
        }
      }else if(shop==='books'){
        for(let j=0;j<3;j++)n.box(add(a,u,(j-1)*.144),y+.93,.125,.55-.043*(j+i%2),.61,
          j===1?0x673929:col,T.cloth,u)
      }else{
        n.box(a,y+.93,.42,.22,.85,col,T.cloth,u)
        n.box(a,y+1.15,.42,.135,.78,0xe5ccb2,T.cloth,u)
      }
    }
    const tip=add(q,out,.94)
    n.pole(tip,y,2.82,.052,0x453931,T.metal,5)
    n.pole(tip,y+1.98,.36,.175,0xffd180,T.light,7)
  }
}
function belfry(tile,p,h,w,cover){
  const m=tile.base,trim=0xcfae76
  m.box(p,h-.29,w+1.58,.96,w+1.58,trim,T.ashlar,xAxis,true)
  for(const side of [-1,1])for(const axis of [xAxis,zAxis]){
    const q=add(p,axis,side*w*.4)
    for(let i=-2;i<=2;i++){
      const leg=add(q,normal(axis),i*w*.2)
      if(side===1&&i===2||side===-1&&i===-2)continue
      m.pole(leg,h,6.94,.77,trim,T.ashlar,8)
      m.pole(leg,h+6,.67,1.18,0x996343,T.ashlar,8)
    }
  }
  m.box(p,h+6.55,w,.85,w,trim,T.ashlar,xAxis,true)
  m.pole(p,h+7.38,7.4,w*.69,cover,T.tiles,8,w*.25)
  m.pole(p,h+14.77,.67,w*.259,0xa8753a,T.brass,8)
  m.pole(p,h+15.42,8.14,w*.251,cover,T.tiles,8,.51)
  m.pole(p,h+23.55,1.3,.64,0xcf8e33,T.brass,8,.11)
}
