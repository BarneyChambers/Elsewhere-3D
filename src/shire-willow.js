import {add,at,clamp,dir,dot,mix,normal,scale,TAU} from './geo.js'
import {norm,plus,T} from './mesh.js'

// A pollard has one old, stocky trunk below a repeatedly cut head.
// Shoots grow from the rim, leaving a hollow at the centre of the crown.
export const pollardHead=h=>clamp(.303*h,1.976,2.583)
const bark=0x615645,heartwood=0xa58b64
const flutes=11
const profile=[[-.049,1.653,-.43],[.154,1.138,.133],[.513,.918,.024],
  [.732,1.047,-.078],[.893,1.356,-.359],[1,.953,.522]]

function bole(tile,trunk,h,rad,r,offset){
  const {base:m,near:n}=tile
  const head=pollardHead(h),root=trunk(0),split=trunk(head/h)
  const bottom=m.vertex(plus(root,[0,-.115,0]),[0,-1,0],.5,0,T.bark,scale(bark,.62))
  const cut=m.vertex(plus(split,[0,-rad*.32,0]),[0,1,0],.5,1,T.bark,scale(bark,.47))
  // The same vertical ridges widen into the roots below, then twist
  // and swell again just below the old pollarding cuts.
  for(let i=0;i<=flutes;i++){
    const a=offset+TAU*(i%flutes)/flutes
    const ridge=.12*Math.sin(5*a+.39)+.08*Math.cos(3*a)
    const tone=scale(bark,.943+ridge)
    for(let j=0;j<profile.length;j++){
      const [f,size,slope]=profile[j]
      const u=dir(a+.242*f),radius=rad*size*(1+ridge+.048*Math.sin(a*2-5*f))
      const knot=f>.71?.073*rad*Math.cos(a*3):0
      const p=plus(trunk(f*head/h),[u[0]*radius,knot,u[1]*radius])
      if(j===0)p[1]=Math.min(p[1],tile.h([p[0],p[2]])-.047)
      const b=m.vertex(p,norm([u[0],slope,u[1]]),i/flutes,f*head*.578,
        T.bark,j===0?scale(tone,.734):tone)
      if(i===0)continue
      const a0=b-profile.length
      if(j)m.indices.push(a0-1,a0,b,a0-1,b,b-1)
      else m.indices.push(bottom,a0,b)
      if(j===profile.length-1)m.indices.push(cut,b,a0)
    }
  }
  for(let i=0;i<5;i++){
    const a=offset+TAU*i/5,u=dir(a+.26),p=add([root[0],root[2]],u,rad*r(1.882,2.266))
    const toe=at(p,tile.h(p)-.043)
    n.beam(toe,trunk(r(.158,.316)*head/h),rad*.176,bark,T.bark,4,rad*.478)
    // Broken-off shoots leave dark projecting collars and a smaller,
    // silvered cut surface. They share the falling trunk's vertex range.
    const side=dir(a-.167)
    const shoulder=plus(split,[side[0]*rad*.734,-rad*r(.754,1.229),side[1]*rad*.734])
    const out=norm([side[0],r(.23,1.287),side[1]])
    const end=plus(shoulder,out,rad*r(.826,1.243))
    n.beam(shoulder,end,rad*.456,toneBark(i),T.bark,5,rad*.283,'both')
    n.beam(end,plus(end,out,.009),rad*.207,heartwood,T.wood,5,rad*.207,'both')
  }
  return split
}

const toneBark=i=>scale(bark,i%2?.909:1.087)

// A shoot sweeps almost horizontally from the crown, then bends under
// its own weight. Share the two vertices at each station. Texture V
// runs along the branch so the wind moves the tips, leaving the base set.
const stations=[0,.267,.582,1]
function trailer(m,pt,u,v,x,z,y,reach,drift,drop,width,roll,c){
  for(const t of stations){
    const start=m.n,bend=1-(1-t)**3
    const a=x+reach*(bend-.076*t*t)
    const b=z+drift*(.24*t+.76*bend)
    const k=y+reach*.665*t*(1-t)-drop*t*t
    const w=width*(.798+.265*Math.sin(t*Math.PI)-.219*t*t)
    const twist=roll+.196*t
    for(const s of [-1,1]){
      const f=twist+s*.276
      const light=norm([u[0]+v[0]*f,.948-.638*t,u[1]+v[1]*f])
      const p=pt(a+w*twist*s,b+w*s,k+w*s*(.217-t*.369))
      m.vertex(p,light,(s+1)*.5,t,T.leaf,scale(c,1.063-.117*t+s*.042))
    }
    if(t)m.indices.push(start-2,start-1,start+1,start-2,start+1,start)
  }
}

export function shireWillow(tile,r,trunk,gap,h,rad,tint,water){
  const {base:m,near:n}=tile
  const foot=trunk(0),bank=Math.atan2(water[1],water[0])
  const offset=bank+r(-.246,.246),split=bole(tile,trunk,h,rad,r,offset)
  const spread=Math.min(h*.407,gap*.669),limit=Math.min(h*.497,gap*.954)
  const gold=r.pick([0xa7af52,0x9faa5a,0xb1b862]),silver=r.pick([0x879d6a,0x90a966,0x819966])
  for(let i=0;i<10;i++){
    const phase=(i+.5)*.1,u=dir(offset+2.399*i+r(-.154,.154)),v=normal(u)
    const wet=clamp((dot(water,u)-.18)/.779)
    const level=.577+phase*.329+r(-.026,.021)
    const arm=spread*(.801-.516*phase*phase)*r(.869,1.039)
    const mount=trunk(level)
    const point=(x,z,dy)=>plus(mount,[u[0]*x+v[0]*z,dy,u[1]*x+v[1]*z])
    const tip=point(arm,0,0)
    const from=plus(split,[u[0]*rad*.787,-rad*.384,u[1]*rad*.787])
    const elbow=point(arm*.387,r(-.136,.149)*spread,(from[1]-tip[1])*.512)
    m.beam(from,elbow,rad*(.447-.119*phase),bark,T.bark,4,rad*.243)
    m.beam(elbow,tip,rad*.249,toneBark(i),T.bark,4,rad*.073)
    n.beam(elbow,point(arm*.922,spread*.179,-h*.011),rad*.143,bark,T.bark,3,.013)

    // The long, low sprays face the stream. Lift the opposite side over
    // the path and fit the whole crown inside the surveyed building gap.
    const floor=foot[1]+mix(2.156,.637,wet)
    const pt=(x,z,y)=>{
      const p=point(x,z,y),dx=p[0]-foot[0],dz=p[2]-foot[2]
      if(dx*dx+dz*dz>limit*limit){
        const k=limit/Math.hypot(dx,dz)
        p[0]=foot[0]+k*dx
        p[2]=foot[2]+k*dz
      }
      const toward=(p[0]-foot[0])*water[0]+(p[2]-foot[2])*water[1]
      const passage=foot[1]+mix(2.156,.637,clamp(toward/Math.max(.1,spread*.537)))
      p[1]=clamp(p[1],Math.max(floor,passage),foot[1]+1.039*h)
      return p
    }
    const colour=scale(tint,r(.891,1.071)+phase*.083)
    const light=norm([u[0],.667+phase*.584,u[1]])
    // Broad, broken shoulders meet above the knuckle of the trunk.
    for(const j of [-1,0,1]){
      const a=arm*.162,b=arm+spread*r(.098,.286)
      const d=spread*j*.206,w=spread*r(.267,.416)
      const lift=h*(j?r(.051,.134):r(.132,.197))
      m.quad(pt(a,d*.35-w,-h*.091),pt(a,d*.35+w,-h*.062),
        pt(b,d+w,lift),pt(b-w*.24,d-w,lift*.84),scale(colour,j?.961:1.117),T.leaf,1,1,light)
    }
    const length=tip[1]-floor
    for(let j=-3;j<=3;j++){
      const fine=j%2===0
      const roll=r(-.489,.527),width=spread*(fine?r(.049,.087):r(.128,.221))
      const reach=spread*(r(.247,.411)+wet*.056+(fine?.059:0))
      const depth=length*r(fine?.553:.404,.991)
      const side=j*spread*.123
      const c=fine?scale((j+i)%3?silver:gold,r(.878,1.096)):scale(colour,r(.93,1.176))
      trailer(fine?n:m,pt,u,v,arm*.81,side*.276,r(-.011,.054)*h,reach,
        side*.862+spread*r(-.054,.054),depth,width,roll,c)
    }
  }
}
