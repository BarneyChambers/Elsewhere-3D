import {at,hash,normal,rect,roll} from './geo.js'
import {T} from './mesh.js'

export function hasAnnex(s){
  return !!s.id&&(['disused','checkpoint','horde'].includes(s.history)||roll(hash(s.id+'/refuge'))<.18)
}

const rust=0x953827,stone=0x868173,cream=0xc7c2ad,iron=0x383a38,glow=0xff531a
// Behind the civilian ticket hall, a dog-leg keeps the lamps of the dormitory
// out of sight. All three volumes sit inside the original 40 m reservation.
export function buildAnnex(kit,q,u,y){
  const {s,m,n,tile,barrier,sign,spot}=kit
  if(!hasAnnex(s))return
  const id=s.id+'/refuge',first=tile.solids.length
  const v=normal(u),ceil=3.08,section=(x,z,w,d)=>{
    const count=tile.underground.length
    kit.surface(rect(q(x,z),u,w+.014,d+.014),y,ceil)
    if(tile.underground.length>count)tile.underground.at(-1).refuge=id
    if(!kit.owner)return
    m.box(q(x,z),y-.14,w,.14,d,0x74685d,T.slab,u,true)
    m.box(q(x,z),y+ceil,w,.15,d,stone,T.concrete,u,true)
  }
  section(15.65,5.66,7.3,2.1)
  section(18.25,.805,2.1,7.61)
  section(24.5,-6.3,17,6.6)
  if(!kit.owner)return
  const wall=(x,z,a,b)=>barrier(q(x,z),q(a,b),y,ceil+.03,stone,T.precast)
  wall(12,6.71,19.3,6.71);wall(12,4.61,17.2,4.61)
  wall(19.3,6.71,19.3,-3);wall(17.2,4.61,17.2,-3)
  wall(16,-3,17.2,-3);wall(19.3,-3,33,-3)
  wall(16,-3,16,-9.6);wall(33,-3,33,-9.6);wall(16,-9.6,33,-9.6)
  // A shared maintenance door. Walk through the partly raised roller shutter
  // to reach it. The red pipe continues around both corners as a clue.
  const p=q(13.5,5.66),a=q(13.5,4.96),b=q(13.5,6.36)
  const code=String(1+hash(s.id)%94).padStart(2,'0')
  const doors=tile.metroDoors??=[]
  doors.push({id,p,u:v,out:[-u[0],-u[1]],a,b,y,w:1.4,name:'D-'+code+'   RESTRICTED',kind:'metro',store:false,metro:true})
  tile.solid(a,b,y,2.37,id)
  barrier(a,q(13.5,4.61),y,2.37,iron,T.metal)
  barrier(b,q(13.5,6.71),y,2.37,iron,T.metal)
  barrier(q(13.5,4.61),q(13.5,6.71),y+2.37,.73,iron,T.louver)
  m.box(q(12,5.66),y+2.22,2.1,1.31,.12,iron,T.louver,v,true)
  sign(q(11.88,5.66),v,y+2.36,1.92,.46,kit.guide.noEntry+'   D-'+code,1,rust)
  for(let i=0;i<12;i++)
    n.box(q(11.89,4.72+i*.17),y+2.2,.17,.1,.09,i%2?iron:0xeaba51,T.enamel,v)
  for(const h of [1.1,2.57]){
    const beam=(a,b)=>n.beam(at(a,y+h),at(b,y+h),.046,h>2?rust:iron,T.rust,6)
    beam(q(13.54,6.51),q(19.1,6.51));beam(q(19.1,6.51),q(19.1,h>2?-3.16:-2.81))
    if(h>2)beam(q(19.1,-3.16),q(32.85,-3.16))
    else beam(q(19.1,-2.81),q(19.31,-2.81))
    for(const z of [-2.46,.4,3.26,6.12])beam(q(19.1,z),q(19.26,z))
  }
  const red=(x,z,axis)=>{
    m.box(q(x,z),y+2.59,.43,.18,.16,glow,T.light,axis,true)
    tile.lights.push({kind:'strip',metro:true,signal:true,p:q(x,z),y:y+2.55,ink:0xff3721,flicker:true})
  }
  red(18.24,5.56,u);red(31.25,-5.48,v)
  kit.light(q(18.25,-2.2),v,y+2.77,.83,true)
  sign(q(18.25,-9.4),u,y+1.63,3.6,.52,kit.guide.refuge+'   /   '+code+'   →',1,iron)
  // Spring every rib off a pair of wall plates. The second rib lands on
  // the lintel over the escape route, never on a post in the doorway.
  for(const x of [17.09,19.41]){
    m.box(q(x,-3.11),y,.17,2.44,.14,iron,T.metal,u)
    n.box(q(x,-3.11),y+.04,.21,.2,.19,rust,T.metal,u)
  }
  m.box(q(18.25,-3.11),y+2.31,2.52,.16,.14,iron,T.metal,u,true)
  sign(q(18.25,-3.24),u,y+2.25,1.41,.25,'↑   '+kit.guide.exit,-1,0x185442)
  for(const z of [-3.105,-9.495])m.box(q(24.5,z),y+2.36,16.86,.11,.15,rust,T.metal,u,true)
  for(let i=0;i<=8;i++){
    const x=16.24+i*2.05
    const arch=j=>at(q(x,-6.3+3.19*Math.cos(j*Math.PI/8)),y+2.42+.59*Math.sin(j*Math.PI/8))
    for(let k=0;k<8;k++){
      n.beam(arch(k),arch(k+1),.07,iron,T.metal,5)
    }
    m.box(q(x,-9.49),y,.11,2.42,.11,rust,T.metal,u)
    if(i!==1)n.box(q(x,-3.11),y+2.04,.12,.34,.14,iron,T.metal,u)
  }
  for(let i=0;i<5;i++){
    const x=20.67+2.13*i
    for(const end of [-.99,.99])for(const z of [-9.14,-8.23])
      m.pole(q(x+end,z),y,2.13,.04,rust,T.rust,5)
    tile.obstacle(q(x,-8.68),u,2.04,1.03,y,2.12)
    for(const h of [.31,1.19]){
      m.box(q(x,-8.68),y+h,2,.078,1,iron,T.metal,u)
      if(roll(kit.seed,i+Math.round(h*10))<.16)continue
      m.box(q(x,-8.68),y+h+.079,1.94,.13,.91,cream,T.cloth,u)
      n.box(q(x-.69,-8.68),y+h+.209,.42,.14,.6,0xb8b19e,T.cloth,u)
      n.box(q(x+.4,-8.68),y+h+.208,.9,.05,.92,i%2?0x74694e:0x46544a,T.plaid,u)
    }
    n.box(q(x,-8.21),y+1.19,.32,.11,.05,cream,T.enamel,u)
  }
  for(const x of [20.7,25.3,29.9]){
    kit.light(q(x,-6.4),u,y+2.79,1.14,x!==25.3)
    m.box(q(x,-3.55),y,1.69,1.78,.81,0x46554b,T.louver,u)
    tile.obstacle(q(x,-3.55),u,1.69,.81,y,1.78)
    for(const t of [-.51,0,.51])n.box(q(x+t,-3.97),y+.75,.05,.36,.06,cream,T.metal,u)
  }
  for(const [x,z] of [[15.8,5.66],[18.24,1.2],[18.24,-4.86],[20.6,-6.81],
    [22.34,-5.17],[24.8,-6.86],[26,-4.87],[27.7,-6.54],[29.67,-5.57]])spot(q(x,z),y,'guard')
  for(const z of [-4.5,-6.6]){
    m.flat(q(31.5,z),u,y+.012,1.13,.77,0xcfac4e,T.mark)
    m.flat(q(31.5,z),u,y+.013,.99,.63,iron,T.mark)
    spot(q(31.5,z),y,'vault')
  }
  for(let i=first;i<tile.solids.length;i++)tile.solids[i].refuge=id
  sign(q(32.86,-5.55),v,y+1.54,3.39,.65,kit.guide.defence+'   /   '+code,1,0x405542)
}
