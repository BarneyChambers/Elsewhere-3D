import {Batch,T} from './mesh.js'
import {scale} from './geo.js'
import {doorHandle,doorHeight} from './interaction.js'

const enamel={pine:0x305652,baltic:0x3c596d,oxide:0x733f35}
const steel=0x32393c
export const estateLeaves=Object.keys(enamel)

// Pressed steel, welded grille, lock cover and pull all rotate about the
// same hinge. A parcel may reverse winding, so detail both sides.
export function estateDoor(kind){
  const m=new Batch(),w=1.42,c=.71,u=[1,0],colour=enamel[kind]
  const door={a:[0,0],out:[0,1],u,y:0,w}
  const dark=scale(colour,.546),edge=scale(colour,1.34)
  const panel=(x,y,b,h,z,tone,t=T.metal)=>m.panel([x,z],u,y,b,h,tone,t,b,h)
  m.box([c,0],0,w,doorHeight,.082,colour,T.metal,u,true)
  for(const s of [-1,1]){
    for(const y of [.092,1.724])panel(c,y,w-.16,.548,.044*s,dark)
    for(const y of [.118,1.751])panel(c,y,w-.21,.497,.048*s,edge)
    panel(c,.044,w-.044,.176,.057*s,0x717574)
    panel(c,1.816,.859,.341,.053*s,steel)
    panel(c,1.849,.801,.272,.057*s,0x8d9fa2,T.frosted)
    for(let i=-3;i<=3;i++)panel(c+i*.102,1.829,.021,.317,.063*s,steel)
    for(const y of [.252,1.036,1.974]){
      m.pole([.024,s*.047],y,.191,.022,steel,T.metal,6)
      panel(.092,y+.031,.109,.124,s*.051,dark)
    }
    const {p:[x,z],y}=doorHandle(door,0,s)
    panel(x,y-.286,.181,.531,.047*s,steel)
    panel(x,y-.259,.139,.477,.049*s,0x908e84)
    for(const h of [y-.147,y+.144]){
      m.beam([x,h,.042*s],[x,h,z],.023,steel,T.metal,6)
    }
    m.beam([x,y-.162,z],[x,y+.159,z],.022,0xb6b4a4,T.metal,8,.022,true)
    m.beam([x,y-.213,.051*s],[x,y-.213,.071*s],.032,dark,T.metal,7,.026,true)
    panel(x,y-.231,.013,.029,.073*s,0x171f21)
  }
  return m.bake()
}
