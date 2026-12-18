import {add,at,normal,rect,scale} from './geo.js'
import {hasAnnex} from './underworld-annex.js'
import {T} from './mesh.js'
import {poster} from './frontage.js'

const slate=0x1c323b,ivory=0xeee7cf,ochre=0xf4ba4d,green=0x5c7358
export const roomNames={
  shelter:'NIGHT SHELTER',clinic:'FIRST AID',staff:'STAFF ONLY',checkpoint:'CONTROL',
  storage:'STORES',workshop:'ENGINEERING',retail:'PROVISIONS',cafe:'COFFEE',archive:'OLD BOOKING OFFICE'
}
const clinic=0x357366
export const storySigns={
  shelter:'SHELTER   →',evacuation:'LAST TRAIN CANCELLED',checkpoint:'IDENTIFICATION',
  clinic:'TRIAGE   →',overrun:'KEEP OUT',camp:'COTS   →',barricade:'TURN BACK',
  disused:'STATION CLOSED',fire:'SMOKE BELOW',flood:'RISING WATER',
  derailment:'TRACK OBSTRUCTED',horde:'QUIET'
}

// Public services flank the inbound gates. Storage and workshops are beyond
// the stair on the secure side. Larger transfer halls subdivide both wings.
function wings(s,seed){
  const outbreak={shelter:'shelter',camp:'shelter',checkpoint:'checkpoint',clinic:'clinic',
    overrun:'shelter',barricade:'checkpoint',fire:'workshop',disused:'archive'}
  const publicRooms=[outbreak[s.history]??'retail','cafe','retail','staff','clinic']
  const services=['storage',s.year<1940?'archive':'workshop','staff','workshop','checkpoint']
  const count=s.platforms.length>1?5:s.capacity>1600?4:2+seed%2
  return [services.slice(0,count).reverse(),publicRooms.slice(0,count)]
}

// Additional doors enter the same collision grid and network records as
// building doors, after surface parking and household placement are complete.
function bayDoor(kit,axis,kind,index,x,z){
  const {tile,m,s}=kit,{q,u,hall:y}=axis
  if(!['clinic','storage','staff','archive'].includes(kind))return
  const id=s.id+'/bay/'+(z<0?'S':'P')+index
  const p=q(x,z),w=1.42,out=normal(u).map(n=>-Math.sign(z)*n)
  const a=add(p,u,-w/2),b=add(p,u,w/2)
  const doors=tile.metroDoors??=[]
  doors.push({id,p,u,out,a,b,y,w,name:roomNames[kind],kind:'metro',store:false,metro:true})
  tile.solid(a,b,y,2.37,id)
  tile.solid(a,b,y+2.37,1.18)
  for(const side of [-1,1])kit.barrier(q(x+side*w/2,z),q(x+side*1.07,z),y,2.37,slate,T.metal)
  m.box(p,y+2.36,w,.09,.19,slate,T.metal,u,true)
}

function fitBay(kit,axis,kind,x,side,width){
  const {m,n,style,tile,light,sign,spot}=kit
  const {q,u,hall:y}=axis,v=normal(u),medical=kind==='clinic'
  const tint=medical?clinic:kind==='shelter'?0x944d39:kind==='checkpoint'?green:style.trim
  const p=(a,b)=>q(x+a,(7.1+b)*side)
  const offset=width/2-.83
  const block=(a,b,w,h,d,c,tex=T.metal)=>{
    const loc=p(a,b)
    m.box(loc,y,w,h,d,c,tex,u)
    tile.obstacle(loc,u,w,d,y,h)
  }
  m.flat(p(0,2.4),u,y+.013,width-.2,4.68,
    medical?0xc1d8c9:scale(style.floor,.78),medical?T.ceramic:T.paving,2.2,2)
  sign(p(0,-.117),u,y+2.38,Math.min(width-1,3.95),.53,roomNames[kind],-side,tint)
  light(p(0,2.15),u,y+3.03,1.23,kind==='workshop')
  spot(p(0,2.32),y,kind==='cafe'?'retail':kind==='archive'?'staff':kind)
  if(medical||kind==='shelter'){
    // Beds frame a central clear aisle, with folded blankets and pillows.
    for(const a of [-offset,offset]){
      block(a,2.6,.92,.32,2.1,slate)
      m.box(p(a,2.6),y+.32,.89,.14,2.08,medical?ivory:green,T.cloth,u)
      n.box(p(a,3.34),y+.47,.69,.14,.35,ivory,T.cloth,u)
      n.box(p(a,2.07),y+.45,.92,.09,.96,medical?0x629186:0x916048,T.plaid,u)
      if(medical){
        n.pole(p(a+.46,3.47),y,1.93,.029,slate,T.metal)
        n.box(p(a+.36,3.47),y+1.52,.18,.27,.09,0xb9d1c6,T.frosted,u)
      }
    }
    if(medical)for(const [w,h] of [[1.27,.42],[.42,1.27]])
      n.box(p(0,4.77),y+1.86-h/2,w,h,.049,0xb0342e,T.enamel,u)
    else{
      // A steep canvas ridge and rope over a cot leave the adjacent aisle open.
      const a=p(-offset,1.22),b=p(-offset,3.95)
      for(const side of [-1,1]){
        const c=add(a,u,side*.64),d=add(b,u,side*.64)
        m.quad(at(c,y+.28),at(d,y+.28),at(b,y+2),at(a,y+2),green,T.cloth,2,1.4)
      }
    }
    return
  }
  if(kind==='storage'||kind==='retail'||kind==='workshop'){
    for(const a of [-offset,offset]){
      block(a,2.69,.63,1.89,2.89,0x464e4e,T.metal)
      const front=a-Math.sign(a)*.34
      for(let j=0;j<4;j++){
        n.box(p(front,2.69),y+.32+j*.42,.23,.06,2.89,tint,T.metal,u)
        for(let i=0;i<5;i++){
          if((i+j+kit.seed)%4===2)continue
          const c=kind==='workshop'?0xa38560:[green,0xc18055,0xcac09d][(i+j)%3]
          n.box(p(front,1.56+i*.54),y+.38+j*.42,.17,.29,.38,c,T.paper,u)
        }
      }
    }
    if(kind==='workshop'){
      block(0,4.27,2.74,.92,.74,0x6e5243,T.wood)
      for(let i=-3;i<=3;i++)n.box(p(i*.28,4.7),y+1.31,.048,.51,.09,slate,T.metal,u)
    }
    return
  }
  if(kind==='cafe'){
    block(0,4.23,width-.75,.97,.93,0x744539,T.woodwork)
    n.box(p(.67,4.15),y+.97,.7,.46,.41,slate,T.enamel,u)
    for(let i=-3;i<2;i++)n.pole(p(.27*i,3.99),y+.97,.16,.067,ivory,T.porcelain)
    for(const a of [-offset,offset]){
      block(a,1.95,.72,.69,.72,0x925f49,T.wood)
      n.pole(p(a,1.95),y+.69,.08,.51,ivory,T.porcelain,8)
    }
    return
  }
  const old=kind==='archive'
  block(0,4.02,width-.85,.94,.84,old?0x795039:tint,old?T.wood:T.enamel)
  n.box(p(.38,4),y+.94,1.05,.58,.32,slate,old?T.louver:T.screen,u)
  for(let j=0;j<4;j++)n.box(p(-.9,3.98),y+.94+.041*j,.54,.037,.32,ivory,T.paper,u)
  block(-offset,1.6,.77,2.18,.82,old?0x5a3b28:slate,old?T.wood:T.louver)
  if(kind==='checkpoint'){
    block(offset,1.6,.81,1.06,1.27,green,T.clothDark)
    for(let j=0;j<5;j++)n.box(p(offset,1.6),y+j*.21,.86,.145,1.31,green,T.cloth,u)
  }
}

function ticketBank(kit,axis){
  const {m,n,style,tile,sign}=kit,{q,u,hall:y}=axis,v=normal(u)
  for(const z of [-1,1,3]){
    m.box(q(-9.45,z),y,1.49,1.02,.36,slate,T.enamel,u)
    m.box(q(-9.45,z),y+.88,1.55,.19,.41,style.colour,T.metal,u)
    n.box(q(-9.94,z),y+1.071,.38,.035,.23,0xc2dca8,T.screen,u)
    tile.obstacle(q(-9.45,z),u,1.49,.36,y,1.07)
  }
  for(const z of [-2.4,-3.69]){
    m.box(q(-11.48,z),y,.73,2.11,1.02,style.trim,T.enamel,u)
    m.box(q(-11.08,z),y+1.18,.11,.6,.83,slate,T.screen,u)
    n.box(q(-11.02,z),y+.87,.26,.12,.64,slate,T.metal,u)
    n.box(q(-11.01,z),y+.38,.16,.23,.76,0x64777b,T.louver,u)
    tile.obstacle(q(-11.48,z),u,.83,1.06,y,2.11)
  }
  sign(q(-11,-3.04),v,y+2.21,2.64,.51,'TICKETS',-1,style.trim)
  if(!kit.s.entry)sign(q(-9.59,1),v,y+2.4,4.54,.5,'NO STREET ACCESS',-1,0xffce25,0x12181d,false)
  else if(style.modern)sign(q(-9.59,1),v,y+2.4,4.54,.5,'↑   EXIT   /   STREET',-1,0xffce25,0x12181d,false)
  else sign(q(-9.59,1),v,y+2.4,4.54,.5,'↑   STREET   /   EXIT',-1,slate,ochre)
  sign(q(-9.74,1),v,y+2.4,4.54,.5,kit.s.name,1)
  sign(q(-3.29,.02),v,y+2.36,3.9,.53,kit.s.lines.map(l=>l.ref).join('  ·  ')+'   ↓',1,style.colour)
  for(const [x,z] of [[-9.67,1],[-3.29,0]])for(const k of [-1,1])
    n.box(q(x,z+k*1.47),y+2.9,.041,.62,.057,slate,T.metal,u)
  m.flat(q(-9.62,0),u,y+.015,4.72,.27,ochre,T.mark)
  m.flat(q(-5.18,-1),u,y+.015,4.12,.27,ochre,T.mark)
  m.flat(q(-7.14,-.51),u,y+.014,.27,1.23,ochre,T.mark)
  for(const z of [-4,4]){
    const at=q(-.1,z)
    n.box(at,y+3.38,15.4,.1,.073,slate,T.metal,u)
    n.box(q(-.1,z+.11),y+3.37,15.4,.11,.079,style.trim,T.metal,u)
  }
}

// Each row is a real line at this stop, with a terminus bar for a closed
// end. Direction signs on the platforms use the same neighbour names.
function routeBoard(kit,axis){
  const {s,m,n,tile}=kit,{q,u,hall:y}=axis,v=normal(u)
  const rows=s.platforms.length
  const gap=Math.min(.63,1.99/rows)
  m.box(q(11.76,0),y+.26,.24,2.94,8.3,slate,T.enamel,u)
  tile.label(q(11.633,0),v,y+2.58,7.95,.42,s.name+'  /  '+s.year,slate,1,{ink:ivory,glow:true})
  for(const [i,{line,next}] of s.platforms.entries()){
    const colour=parseInt(line.colour.slice(1),16),h=y+2.34-i*gap
    m.box(q(11.6,0),h,.07,.067,7.76,colour,T.enamel,u)
    for(const k of [-1,0,1]){
      const name=k===0?line.ref+'  '+line.name:next[k<0?0:1]
      n.box(q(11.54,k*2.67),h-.07,.042,.21,name ? .21 : .08,ivory,T.enamel,u)
      tile.label(q(11.598,k*2.67),v,h-gap+.09,2.47,gap-.18,name||'■',slate,1,{ink:ivory,glow:true})
    }
  }
}

function traces(kit,axis){
  const {s,m,n,style,sign,tile,seed}=kit,{q,u,hall:y}=axis,v=normal(u)
  const history=s.history
  const damaged=['fire','overrun','disused','horde'].includes(history)
  const armed=['checkpoint','barricade','horde'].includes(history)
  sign(q(8.86,-2.37),v,y+1.49,3.17,.54,storySigns[history]||'NO SERVICE',1,0x79352d)
  for(const z of [-3.96,-.79]){
    m.box(q(8.91,z),y,.09,2.2,.1,slate,T.rust,u)
    tile.solid(q(8.91,z-.06),q(8.91,z+.06),y,2.2)
  }
  if(armed){
    for(let i=0;i<6;i++)for(let j=0;j<3;j++)
      m.box(q(8.88,-3.41+j*1.03+.13*(i%2)),y+i*.19,.68,.18,1,green,T.clothDark,u)
    tile.obstacle(q(8.88,-2.31),u,.68,3.19,y,1.17)
  }else{
    const luggage=history==='evacuation'?10:5
    for(let i=0;i<luggage;i++){
      const p=q(8.52+(i%3)*.68,-3.90+Math.floor(i/3)*.79)
      const colour=damaged?0x493933:[0x704633,0xb18962,0x466274][(i+seed)%3]
      m.box(p,y,.47,.43,.63,colour,T.clothDark,u)
      n.box(p,y+.43,.09,.086,.24,slate,T.metal,u)
    }
    tile.obstacle(q(9.2,luggage>5?-2.73:-3.51),u,1.85,luggage>5?2.93:1.41,y,.48)
  }
  for(let i=0;i<17;i++){
    const p=q(6.5+Math.sin(i*73+seed)*3.5,4.11+Math.cos(i*28+seed)*1.63)
    n.flat(p,[Math.sin(i),Math.cos(i)],y+.02+i*.0003,.24,.46,
      damaged?0x5f4039:i%3?ivory:0xc29e64,damaged?T.grime:T.paper)
  }
}

// The public side of a period bay retains the original dado, copper
// ticket-window mouldings and the paper pasted over the glazed tile.
function oldFront(kit,axis,side,x,width,index){
  const {m,n,style}=kit,{u,q,hall:y}=axis,z=side*6.994
  const w=width*.5-1.07,a=x-w*.5-1.07
  for(const k of [-1,1]){
    for(const [h,d] of [[.04,.286],[.4,.054],[2.304,.088]])
      m.box(q(x+k*(1.07+w*.5),z),y+h,w,d,.037,style.trim,T.wallTile,u)
    m.box(q(x+1.144*k,z),y,.094,2.416,.063,0x97754f,T.brass,u)
    n.panel(q(x+k*(1.07+w*.5),side*6.96),u,y+.03,w,1.21,slate,T.grime)
  }
  m.box(q(a,side*6.956),y+.79,.96,1.36,.046,0x906340,T.woodwork,u)
  poster(n,q(a,side*6.923),u,y+.854,.816,index%4,-side,0xbdb4a0)
}

function hallCeiling(kit,axis){
  const {q,u,hall:y}=axis,{s,style,m,baffle}=kit
  m.box(s.centre,y+3.52,24,.21,24,style.modern?slate:style.wall,T.ceiling,u,true)
  if(style.modern){
    for(const z of [-5.98,-2.86,0,2.86,5.98]){
      for(let i=0;i<10;i++)baffle(q(-10.8+2.4*i,z),u,y+3.26,2.31,z===0?2.78:2.31)
    }
  }else if(style.tube){
    for(const x of [-10.7,-7,-3.3,.4,4.1,7.8,11.5]){
      m.box(q(x,0),y+3.31,.169,.22,14.13,style.trim,T.metal,u,true)
      for(const side of [-1,1]){
        const a=at(q(x,side*5.69),y+3.36),b=at(q(x,side*6.96),y+2.64)
        m.beam(a,b,.067,0x4d5444,T.rust)
      }
    }
  }
}

export function ticketHall(kit,axis,hole){
  const {s,style,seed,m,barrier,light,spot,surface}=kit,{q,u,hall:y}=axis
  const footprint=rect(s.centre,u,24,24)
  surface(footprint,y,3.4,[hole])
  if(!kit.owner)return
  m.poly(footprint,y,style.floor,style.paving,[hole])
  hallCeiling(kit,axis)
  barrier(q(-12,-12),q(-12,-1),y,3.55)
  if(!s.entry)barrier(q(-12,-1),q(-12,3),y,3.55)
  barrier(q(-12,3),q(-12,12),y,3.55)
  if(hasAnnex(s)){
    barrier(q(12,-12),q(12,4.61),y,3.55)
    barrier(q(12,6.71),q(12,12),y,3.55)
  }else barrier(q(12,-12),q(12,12),y,3.55)
  const rooms=wings(s,seed)
  for(const side of [-1,1]){
    barrier(q(-12,12*side),q(12,12*side),y,3.55)
    const slots=rooms[side<0?0:1],width=24/slots.length
    for(const [i,kind] of slots.entries()){
      const x=-12+(i+.5)*width,z=7.1*side
      if(i)barrier(q(x-width/2,z),q(x-width/2,12*side),y,3.55)
      barrier(q(x-width/2,z),q(x-1.07,z),y,3.55)
      barrier(q(x+1.07,z),q(x+width/2,z),y,3.55)
      m.box(q(x,z),y+2.37,2.2,1.18,.17,style.trim,T.enamel,u,true)
      if(style.tube)oldFront(kit,axis,side,x,width,i)
      bayDoor(kit,axis,kind,i,x,z)
      fitBay(kit,axis,kind,x,side,width)
    }
    for(const x of [-8,-4,0,4,7]){
      light(q(x,side*4.3),u,y+3.25,2.4,x===0||x===7)
      spot(q(x,side*4.91),y,'hall')
    }
    m.flat(q(0,side*5.73),u,y+.015,22,.14,style.colour,T.mark)
    m.box(q(0,side*6.94),y+3.09,24,.29,.22,style.colour,T.enamel,u,true)
  }
  ticketBank(kit,axis)
  routeBoard(kit,axis)
  traces(kit,axis)
}
