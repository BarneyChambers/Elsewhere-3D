import {stockAt} from './underworld-train.js'
import {buildPlatform} from './underworld-platform.js'
import {buildAnnex} from './underworld-annex.js'
import {ticketHall} from './underworld-hall.js'
import {T,span} from './mesh.js'
import {add,at,basis,bounds,dist,hash,hits,lerp,middle,mix,normal,rect,sub,unit} from './geo.js'

// A municipal palette carries the founding line's identity through the hall.
// Later platforms have their own architecture and enamel band.
const finishes={
  brick:    [0xac6954,T.brick,      0x3c645b,0xe7cd96,T.paving],
  tile:     [0xe4ddc5,T.wallTile,   0x316c76,0x96b5a9,T.ceramic],
  deco:     [0xe2cba5,T.dressedStone,0x355b58,0xdbc387,T.terrazzo],
  palace:   [0xe3d3bc,T.ashlar,     0xb5894c,0xe9c88d,T.terrazzo],
  concrete: [0x939693,T.precast,    0xc17946,0xbdb8a9,T.slab],
  steel:    [0x839da6,T.metal,      0x3f5362,0xb1bec0,T.treadPlate],
  cavern:   [0x809093,T.concrete,   0x486467,0x717270,T.terrazzo],
  glass:    [0xc9dbd5,T.enamel,     0x3e7d92,0xc5d3d7,T.porcelain]
}
const navy=0x192932,white=0xfaf5d9,gold=0xffc245,black=0x13191c
const groundRise=.3,concourseRise=6.3
const cross=(q,x)=>[q(x,-2),q(x,2)]
function stationAxes(s){
  const u=unit(sub(s.centre,s.entry)),near=basis(s.entry,u),q=basis(s.centre,u)
  return {u,near,q,street:basis(near(3,1),u),hall:s.y+concourseRise}
}

// Use the same chain of flights for mesh, support planes and the developer
// walk-through. Paths always start in lane -1. The extra (odd) entrance
// flight leaves passengers facing the city centre at the foot of the stairs.
function stairPlan(s,visit){
  const {street,q,hall}=stationAxes(s)
  visit(street,s.ground,hall,Math.max(3,1+2*Math.floor((s.ground-hall)/6)),true)
  let top=hall
  for(const platform of s.platforms){
    const bottom=platform.y+groundRise
    visit(q,top,bottom,2*Math.max(1,Math.round((top-bottom)/6)),false)
    top=bottom
  }
}

export function stationPath(station){
  const route=[],{q,near,hall}=stationAxes(station)
  stairPlan(station,(f,top,bottom,count,street)=>{
    for(let i=0;i<count;i++){
      const sign=i%2?-1:1,y=mix(top,bottom,i/count),k=mix(top,bottom,(i+1)/count)
      route.push([f(-3*sign,-sign),y],[f(3*sign,-sign),k],[f(4*sign,-sign),k])
      if(i+1<count)route.push([f(4*sign,sign),k])
    }
    if(street)route.push([near(8,0),hall],[q(-7,0),hall],[q(-6,-1),hall])
    else route.push([q(-4,-1),bottom])
  })
  return route
}

// The clear annulus between the transfer shaft and the platform lip lets
// differently oriented decks share a stair without dropping into a track.
function toAisle(station,index,side){
  const level=station.platforms[index],y=level.y+groundRise
  const {q}=stationAxes(station),first=q(-4,-1),exit=sub(first,station.centre)
  const start=Math.atan2(exit[1],exit[0]),u=level.u
  const turn=Math.atan2(u[1]*side,u[0]*side)-start
  const delta=Math.atan2(Math.sin(turn),Math.cos(turn))
  const count=Math.max(1,Math.ceil(Math.abs(delta)/.22)),path=[[first,y]]
  for(let i=0;i<=count;i++){
    const a=start+delta*i/count
    path.push([add(station.centre,[Math.cos(a),Math.sin(a)],5.87),y])
  }
  return path
}

export function stationExitPath(station,index,side){
  const level=station.platforms[index]
  if(!level.open[side<0?0:1])return []
  return toAisle(station,index,side).concat([
    [add(station.centre,level.u,30*side),level.y+groundRise],
    [add(station.centre,level.u,32*side),level.y]
  ])
}

export function stationTrainPath(station,index){
  const level=station.platforms[index],train=stockAt(station,level)
  if(!train)return []
  const q=basis(station.centre,level.u),{side,cars,y}=train
  const route=toAisle(station,index,-1)
  route.push([q(-9,0),y],[q(-9,3.49*side),y])
  if(cars.length>1)route.push([q(-12.66,3.49*side),y],[q(-12.66,side*7.7),y])
  // A derailed single car overhangs the boarding strip at its trailing end.
  else route.push([q(-7,4.31*side),y],[q(-4,5.26*side),y],[cars[0].q(-4,0),y])
  return route
}

function palette(style,line){
  const [wall,texture,trim,floor,paving]=finishes[style]??finishes.tile
  return {wall,texture,trim,floor,paving,colour:parseInt(line.colour.slice(1),16),
    modern:style==='glass'||style==='steel',tube:style==='brick'||style==='tile'}
}

export function stationKit(tile,s){
  const spots=[],owner=tile.owns(s.centre),m=tile.base,n=tile.near
  const style=palette(s.style,s.lines[0])
  const dark=s.history==='disused',seed=hash(s.id,tile.seed)
  let serial=0,fixture=0
  function surface(p,y,clearance=3.5,holes){
    const box=bounds(p),id=s.id+'/floor'+serial++
    if(!hits(tile.box,box))return
    tile.underground.push({id,kind:'metro',stacked:true,p,r:0,box,holes,
      structure:typeof y==='number'?{start:y}:y,clearance})
  }
  function barrier(a,b,y,h,c=style.wall,tex=style.texture,d=.16){
    m.box(middle(a,b),y,dist(a,b)+.02,h,d,c,tex,unit(sub(b,a)),true)
    tile.solid(a,b,y,h,null,d/2)
  }
  function sign(p,u,y,w,h,text,side,colour=navy,ink=white,glow=true){
    m.box(p,y-.05,w+.1,h+.1,.10,colour,T.enamel,u,true)
    tile.label(add(p,normal(u),side*.056),u,y,w,h,text,colour,side,{ink,glow})
  }
  function light(p,u,y,w=1.8,flicker=false){
    // A disused station retains alternate emergency fittings at the stairs.
    const live=!dark||fixture++%4===0
    const c=flicker?0xffb66e:style.tube?0xffdda2:style.modern?0xdceeff:0xd2fbec
    m.box(p,y,w,.1,.32,navy,T.metal,u,true)
    n.box(p,y-.05,w-.08,.06,.21,live?c:0x767c74,live?T.light:T.enamel,u,true)
    if(live)tile.lights.push({kind:'strip',metro:true,p,y:y-.1,ink:c,flicker:flicker||dark})
  }
  // White powder-coated trays over a dark service void. Leave a reveal
  // around the recessed slatted insert, which only draws at close range.
  function baffle(p,u,y,w,d){
    m.box(p,y,w,.093,d,0xe0e5e5,T.metal,u,true)
    n.quad(...rect(p,u,w-.154,d-.159).map(pt=>at(pt,y-.011)),0xa0aeb6,T.louver)
  }
  function spot(p,y,kind){spots.push({p,y,kind})}
  if(owner)tile.metroSites.push({station:s,spots})
  return {tile,m,n,s,owner,style,seed,barrier,surface,sign,light,spot,palette,baffle}
}

// The rubber belt follows the slope, then wraps around the stationary drums
// at the landings. Keep the skirt in the same strip as the old handrail.
function escalator(kit,a,b,start,end,u,dir){
  const {m,n}=kit,v=normal(u),aluminium=0xafb7b8
  for(const side of [-1,1]){
    const p=add(a,v,side*.847),r=add(b,v,side*.847)
    span(m,p,r,v,start+.87,end+.87,.188,1.04,aluminium)
    span(n,p,r,v,start+.17,end+.17,.21,.19,0x525964)
    m.beam(at(p,start+.91),at(r,end+.91),.063,black,T.metal,8)
    for(const [centre,y,sign] of [[p,start,-dir],[r,end,dir]]){
      m.box(centre,y,.21,.55,.185,aluminium,T.metal,u)
      let prev=at(centre,y+.91)
      for(let i=1;i<=6;i++){
        const t=i*Math.PI/6,base=add(centre,u,sign*.28*Math.sin(t))
        const next=at(base,y+.63+.28*Math.cos(t))
        n.beam(prev,next,.062,black,T.metal,5)
        n.tri(at(centre,y+.63),prev,next,aluminium,T.metal)
        prev=next
      }
      n.box(add(centre,u,sign*.112),y+.15,.032,.078,.13,0xc44224,T.signal,u)
    }
  }
}

// The landing extends a metre beyond the turning centreline at each end.
// Straight treads carry a sloping contact plane to avoid stepping the camera.
function flights(kit,f,u,top,bottom,count,draw,street){
  const {tile,m,n,surface,barrier,style,light}=kit
  for(let i=0;i<count;i++){
    const dir=i%2?-1:1,a=f(-3*dir,-dir),b=f(3*dir,-dir)
    const start=mix(top,bottom,i/count),end=mix(top,bottom,(i+1)/count)
    const lift=start-end,turn=f(4*dir,0),last=i===count-1
    surface(rect(middle(a,b),u,6.008,2),{a,b,start,end},Math.min(3.5,lift*2-.28))
    if(!last||street)surface(rect(turn,u,2.008,4),end,Math.min(3.5,lift*2-.28))
    if(!draw)continue
    const nSteps=Math.max(10,Math.round(lift/.17)),step=6/nSteps
    const belt=style.modern||style.tube&&!street
    const nosing=belt?0xb8b8a6:style.texture===T.brick?0xbda886:0x6e8281
    span(m,a,b,normal(u),start-.12,end-.12,2,.13,style.wall,T.concrete)
    for(let j=0;j<nSteps;j++){
      const centre=lerp(a,b,(j+.5)/nSteps),y=mix(start,end,(j+.5)/nSteps)
      m.box(centre,y-.24,step+.005,.24,1.99,belt?0x363c42:style.floor,T.treadPlate,u)
      if(belt){
        n.flat(centre,normal(u),y+.003,1.43,step-.02,0x51565a,T.seam,4,1)
        for(const edge of [-.71,.71])n.flat(add(centre,normal(u),edge),u,y+.005,step,.042,gold,T.mark)
      }
      n.flat(add(centre,u,(step*.5-.035)*dir),u,y+.006,.067,belt?1.43:1.96,
        j===0||j===nSteps-1?gold:nosing,T.mark)
    }
    if(belt)escalator(kit,a,b,start,end,u,dir)
    else for(const z of [-dir*.13,-dir*1.87])
      m.beam(at(f(-3*dir,z),start+.91),at(f(3*dir,z),end+.91),.042,style.trim,T.metal,6)
    if(!last||street){
      m.box(turn,end-.2,2,.2,4,style.floor,style.paving,u,true)
      if(belt)for(const side of [-1,1]){
        n.flat(f(3.32*dir,side),normal(u),end+.011,1.52,.63,0xb99552,T.seam,5,1)
        n.flat(f(3.78*dir,side),u,end+.011,.27,1.53,side===dir?gold:0xae3d25,T.mark)
      }
    }
    if(!last){
      const h=Math.min(lift*2-.26,3.7)
      if(street||dir<0){
        // Only non-stop landings have walls between a stair and its deck.
        barrier(f(5*dir,-2),f(5*dir,2),end,h)
        if(dir<0)for(const side of [-2,2])barrier(f(-5,side),f(-3,side),end,h)
      }
      light(turn,u,end+Math.min(h-.35,2.54),1.4,i%3===0)
    }
  }
  if(draw){
    const height=top-bottom
    barrier(f(-3,0),f(3,0),bottom,height+1.04,style.trim,T.enamel,.12)
    if(!street){
      for(const side of [-2,2])barrier(f(-3,side),f(5,side),bottom,height)
      barrier(...cross(f,5),bottom,height)
    }
  }
}

function headhouse(kit,near,u){
  const {tile,m,n,s,style,sign}=kit,{ground:y}=s,v=normal(u)
  const colour=style.colour
  const hole={p:near(4,1),u,w:8,d:4}
  if(hits(tile.box,bounds(rect(hole.p,u,hole.w,hole.d))))tile.cutouts.push(hole)
  if(!tile.owns(s.entry))return
  for(const z of [-1,3]){
    for(const x of [0,4,8])m.box(near(x,z),y-.36,.16,3.38,.16,style.trim,T.metal,u)
    for(let x=0;x<=8;x++)n.box(near(x,z),y,.05,1,.06,navy,T.metal,u)
    m.box(near(4,z),y+.91,8.1,.09,.09,style.trim,T.metal,u)
    m.box(near(4,z),y+2.78,8.44,.29,.19,colour,T.enamel,u,true)
    tile.solid(near(0,z),near(8,z),y-.22,1.36,null,.12)
  }
  for(const [x,z,w] of [[8,1,4],[0,2,2]]){
    m.box(near(x,z),y-.18,w,1.24,.2,style.trim,T.enamel,v)
    tile.solid(near(x,z-w/2),near(x,z+w/2),y-.22,1.36,null,.12)
  }
  if(s.year<1950){
    // Shallow pitched iron roofs, fanlights and finials identify older lines.
    const crown=x=>at(near(x,1),y+4.01)
    for(const dir of [-1,1]){
      const eave=x=>at(near(x,1+dir*2.23),y+3.06)
      m.quad(eave(-.35),eave(8.34),crown(8.34),crown(-.35),style.trim,T.seam,6,2)
      for(const x of [-.29,4,8.28])m.beam(eave(x),crown(x),.071,navy,T.metal)
    }
    for(const x of [-.29,8.28]){
      m.tri(at(near(x,-1.22),y+3.05),at(near(x,3.22),y+3.05),crown(x),style.wall,T.frosted)
      for(let i=-3;i<=3;i++)n.beam(at(near(x,1+i*.56),y+3.04),crown(x),.028,navy,T.metal)
      n.pole(near(x,1),y+3.98,.35,.067,gold,T.brass,6,.01)
    }
  }else{
    m.box(near(4,1),y+2.98,8.65,.16,4.49,style.wall,T.seam,u,true)
    for(const z of [-1.19,3.19])m.box(near(4,z),y+3.01,8.6,.16,.12,colour,T.enamel,u)
    if(s.style==='concrete')for(const x of [0,4,8])for(const z of [-1,3])
      m.box(near(x,z),y-.32,.38,3.61,.34,style.wall,T.precast,u)
  }
  for(const side of [-1,1]){
    const z=1+side*2.16
    sign(near(4,z),u,y+2.28,4.1,.49,s.name,side,navy)
    sign(near(1.13,z),u,y+2.27,1.22,.53,s.lines[0].ref,side,colour)
  }
  sign(near(-.12,1),v,y+2.29,4.27,.65,s.lines.map(l=>l.ref).join(' · ')+'   '+s.name,1,navy,gold)
  sign(near(-.02,2),v,y+1.26,1.51,.67,'METRO  ↓',1,colour)
  m.box(near(0,1),y,.19,2.98,.17,style.trim,T.metal,u)
  kit.light(near(.95,0),u,y+2.72)
  kit.light(near(5.73,1),u,y+2.72,1.31,true)
}

function passage(kit,axis,start,end){
  const {m,n,style,baffle}=kit,{near,u,hall:y}=axis
  const len=end-start
  if(style.modern&&len>.5){
    const count=Math.ceil(len/2.4),step=len/count
    for(let i=0;i<count;i++)for(const side of [-1,1])
      baffle(near(start+(i+.5)*step,1+side*.99),u,y+3.083,step-.086,1.76)
    for(const z of [-.093,.093])n.flat(near(start+len*.5,z),u,y+.016,len,.024,black,T.mark)
  }
  if(!style.tube)return
  const arch=(x,i)=>at(near(x,1+1.923*Math.cos(i*Math.PI/10)),y+1.96+1.204*Math.sin(i*Math.PI/10))
  for(let i=1;i<=10;i++){
    m.quad(arch(start,i),arch(end,i),arch(end,i-1),arch(start,i-1),style.wall,T.wallTile,len,.51)
    for(let x=start;x<end-.12;x+=4)n.beam(arch(x,i),arch(x,i-1),.074,style.trim,T.metal)
  }
  for(const z of [-.888,2.888]){
    m.box(near(start+len*.5,z),y+.068,len,.42,.071,style.trim,T.wallTile,u)
    for(let x=start;x<end-.12;x+=4)m.box(near(x,z),y,.147,2,.12,style.trim,T.metal,u)
    for(let x=start+1.47;x<end;x+=3.65)
      n.panel(near(x,z<0?-.841:2.841),u,y+.137,1.71,1.79,navy,T.grime)
  }
}

function access(kit,axis){
  const {tile,s,m,style,barrier,light,surface}=kit,{near,u,hall}=axis
  headhouse(kit,near,u)
  const length=dist(s.centre,s.entry)-12
  const start=8
  if(tile.owns(s.entry)){
    for(const z of [-1,3])barrier(near(0,z),near(8,z),hall-.1,s.ground-hall+.14)
    barrier(near(6,1),near(6,3),hall,2.72)
    m.box(near(0,1),s.ground-1.72,.13,1.58,4,style.wall,style.texture,u,true)
    barrier(near(8,-1),near(8,3),hall+3.2,s.ground-hall-3.2)
  }
  // Segment the enclosed approach even for a distant street entrance. The
  // midpoint owns the mesh while both sides of a sector edge retain support.
  for(let x=start;x<length;x+=12){
    const end=Math.min(length,x+12),p=near((x+end)/2,1)
    surface(rect(p,u,end-x+.02,4),hall,3.2)
    if(!tile.owns(p))continue
    m.box(p,hall-.17,end-x,.17,4,style.floor,style.paving,u,true)
    m.box(p,hall+3.2,end-x,.18,4,style.wall,T.ceiling,u,true)
    for(const z of [-1,3]){
      barrier(near(x,z),near(end,z),hall,3.22)
      m.box(near((x+end)/2,z===-1?-.905:2.905),hall+1.04,end-x,.22,.035,style.colour,T.enamel,u)
    }
    m.flat(near((x+end)/2,0),u,hall+.012,end-x,.27,gold,T.mark)
    passage(kit,axis,x,end)
    light(p,u,hall+2.97)
  }
}

function transferSigns(kit,q,u){
  const {s,m,n,sign}=kit,v=normal(u)
  for(const [i,level] of s.platforms.entries()){
    const {line,y}=level,below=s.platforms[i+1]
    const colour=parseInt(line.colour.slice(1),16)
    const upper=i?s.platforms[i-1].line.ref+'  /  EXIT':'STREET'
    const lower=below?'↓  '+below.line.ref+'     ':''
    sign(q(-3.15,0),v,y+2.76,3.91,.57,lower+upper+'  ↑',1,navy,gold)
    n.box(q(-3.15,0),y+3.29,.07,2,.08,navy,T.metal,u)
    for(const side of [-1,1]){
      const z=side*2.105
      m.box(q(1,z),y+1.3,7.98,.31,.04,colour,T.enamel,u)
      sign(q(1,z+side*.076),u,y+1.77,5.24,.73,line.ref+'   '+s.name,side)
      m.box(q(1,z),y+.34,7.98,.17,.05,navy,T.metal,u)
      n.box(q(1,z),y+3.46,7.98,.03,.07,kit.style.trim,T.metal,u)
    }
    sign(q(5.12,0),v,y+1.77,3.51,.75,'←   EXIT   →',-1,navy,gold)
    // A plaque below each line band retains the date of that extension.
    sign(q(5.12,0),v,y+1.12,1.87,.37,line.ref+'   '+line.year,-1,colour)
  }
}

export function buildStation(tile,s){
  const kit=stationKit(tile,s),axis=stationAxes(s)
  const {q,u,hall}=axis
  access(kit,axis)
  stairPlan(s,(f,top,bottom,count,street)=>{
    flights(kit,f,u,top,bottom,count,street?tile.owns(s.entry):kit.owner,street)
  })
  const hole=rect(q(1,0),u,8,4)
  const bottom=s.platforms.at(-1).y+groundRise
  if(kit.owner){
    transferSigns(kit,q,u)
    kit.barrier(q(-3,-2),q(-3,0),bottom,2.55)
    kit.barrier(q(-3,0),q(-3,2),hall,1.18,kit.style.trim,T.enamel)
    kit.sign(q(-3.11,1),normal(u),hall+.38,1.59,.46,'↓   TRAINS',1,navy,gold)
    for(const side of [-2,2])kit.barrier(q(-3,side),q(5,side),hall,1.18,kit.style.trim,T.enamel)
    kit.barrier(...cross(q,5),hall,1.18,kit.style.trim,T.enamel)
  }
  ticketHall(kit,axis,hole)
  s.platforms.forEach((level,i)=>buildPlatform(kit,level,hole,i))
  buildAnnex(kit,q,u,hall)
}
