import {Batch,T} from '../mesh.js'
import {doorHandle,doorHeight} from '../interaction.js'

const bronze=0xc5995f,steel=0xdfe5db

// School doors have inset perforated panels. The hospital leaf has two
// frosted vision panels and a metal kick plate below the push rail.
export function campusDoor(id,w){
  const medical=id==='ar-hospital'
  const u=[1,0],door={a:[0,0],u,out:[0,1],y:0,w},m=new Batch()
  const c=w/2,colour=medical?0x226272:0x584031,metal=medical?steel:bronze
  m.box([c,0],0,w,doorHeight,.081,colour,medical?T.enamel:T.woodwork,u,true)
  for(const s of [-1,1]){
    const panel=(x,y,b,h,z,col=metal,skin=T.brass)=>m.panel([x,s*z],u,y,b,h,col,skin)
    panel(c,.031,w-.081,medical?.294:.128,.047)
    panel(c,2.234,w-.061,.044,.048)
    for(const edge of [-1,1]){
      const x=c+edge*w*.215
      panel(c+edge*(c-.063),.036,.037,2.287,.053)
      panel(x,.416,w*.392,1.704,.046)
      panel(x,.453,w*.355,1.629,.051,medical?0x9dbdc0:0x265054,medical?T.frosted:T.wood)
      if(medical){
        panel(x,1.638,w*.316,.082,.062)
        panel(x,1.693,w*.316,.044,.065,0x327489,T.enamel)
      }else{
        m.panel([x,s*.059],u,.49,w*.331,1.563,bronze,T.screen,3,9)
      }
    }
    const {p:[x,z],y}=doorHandle(door,0,s)
    panel(c,y-.093,w-.083,.186,.067,colour,T.enamel)
    const end=medical?w*.19:x-.251
    for(const a of [x,end])m.beam([a,y,.066*s],[a,y,z],.048,metal,T.brass,6,.034,true)
    m.beam([end-.034,y,z],[x+.071,y,z],.023,metal,T.brass,8,.023,'both')
  }
  return m.bake()
}
