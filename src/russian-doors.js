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

const oils={spruce:0x375b49,river:0x31596d,umber:0x7b5030}
export const cottageLeaves=Object.keys(oils)

// The outdoor leaf is made up of two fields of diagonal boards, held by
// a mortised frame and long strap hinges. Use the same latch on each side.
export function cottageDoor(kind){
  const m=new Batch(),u=[1,0],w=1.42,c=w*.5
  const door={a:[0,0],out:[0,1],u,y:0,w}
  const wood=oils[kind],dark=scale(wood,.522),trim=scale(wood,1.411)
  m.box([c,0],0,w,doorHeight,.077,wood,T.woodwork,u,true)
  for(const side of [-1,1]){
    const rect=(x,y,b,h,z,col,t=T.woodwork)=>m.panel([x,side*z],u,y,b,h,col,t,b,h)
    for(const low of [.153,1.246]){
      rect(c,low,1.193,.961,.042,dark)
      for(const s of [-1,1]){
        for(let j=0;j<5;j++){
          const y=low+.045+j*.145
          const point=(x,h)=>[c+s*x,y+h,side*.048]
          m.quad(point(.012,.151),point(.531,0),point(.531,.138),point(.012,.289),
            scale(wood,j%2?1.025:1.141),T.wood,.342,.098)
        }
        rect(c+s*.556,low+.033,.039,.89,.052,trim)
      }
      rect(c,low+.026,.056,.896,.056,trim)
      rect(c,low+.896,1.122,.039,.056,trim)
    }
    for(const h of [.348,1.838]){
      rect(.242,h,.467,.073,.066,steel,T.metal)
      for(const x of [.051,.392])rect(x,h+.019,.031,.034,.072,0xb39a67,T.brass)
    }
    const {p:[x,z],y}=doorHandle(door,0,side)
    rect(x,y-.213,.123,.361,.059,steel,T.metal)
    rect(x,y-.149,.054,.091,.066,0x987750,T.brass)
    for(const h of [-.111,.111])
      m.beam([x,y+h,.062*side],[x,y+h,z],.021,steel,T.metal,6)
    m.beam([x,y-.121,z],[x,y+.121,z],.023,0xb59a61,T.brass,7,.023,true)
  }
  return m.bake()
}

const halls={bottle:0x273f34,mahogany:0x622e22,walnut:0x553422}
export const hallLeaves=Object.keys(halls)

// A panelled hall door with a pair of reeded lights, brass kick plate
// and diamond grilles. Both faces follow the existing single hinge.
export function hallDoor(kind){
  const m=new Batch(),u=[1,0],w=1.42,c=w*.5
  const door={a:[0,0],out:[0,1],u,y:0,w}
  const wood=halls[kind],light=scale(wood,1.512),dark=scale(wood,.617)
  const brass=0xa7824c
  m.box([c,0],0,w,doorHeight,.082,wood,T.woodwork,u,true)
  for(const s of [-1,1]){
    const rect=(x,y,b,h,d,col,t=T.woodwork)=>m.panel([x,d*s],u,y,b,h,col,t,b,h)
    rect(c,.035,w-.079,.114,.047,brass,T.brass)
    for(const side of [-1,1]){
      const mid=c+side*.307
      rect(mid,.216,.557,.774,.044,dark)
      rect(mid,.251,.491,.704,.047,light)
      rect(mid,.277,.439,.656,.051,wood)
      rect(mid,1.264,.551,.971,.044,dark)
      rect(mid,1.305,.474,.882,.047,light)
      rect(mid,1.336,.416,.827,.051,0x658282,T.frosted)
      const p=(x,h,l)=>[mid+x,h+l,s*.058]
      for(const dir of [-1,1])for(const b of [1.358,2.136]){
        const x=.192*dir
        m.quad(p(0,b,-.016),p(x,1.75,-.016),p(x,1.75,.016),p(0,b,.016),brass,T.brass)
      }
      rect(mid,1.336,.022,.827,.064,dark,T.metal)
    }
    const {p:[x,z],y}=doorHandle(door,0,s)
    rect(x,y-.118,.132,.221,.05,brass,T.brass)
    m.beam([x+.044,y,.051*s],[x+.044,y,z],.026,brass,T.brass,7)
    m.beam([x+.069,y,z],[x-.133,y,z],.025,0xbf985f,T.brass,8,.019,true)
    rect(x,y-.073,.026,.044,.061,steel,T.metal)
  }
  return m.bake()
}
