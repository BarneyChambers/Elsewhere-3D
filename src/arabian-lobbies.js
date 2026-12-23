import {Batch,T} from './mesh.js'
import {doorHandle,doorHeight} from './interaction.js'

// A single wide hinged leaf. The etched glass, brass inlay and both
// pulls travel with it, including in a doorway wound in reverse.
export function boulevardDoor(key){
  const w=1.83,u=[1,0],mid=w/2,sides=[-1,1]
  const m=new Batch(),f={a:[0,0],out:[0,1],u,y:0,w}
  const glass=key.endsWith('tower')?0x365866:0x3d675e
  const brass=0xd9a460,bronze=0x775031,dark=0x1e302e
  m.box([mid,0],0,w,doorHeight,.052,glass,T.frosted,u,true)
  for(const s of sides){
    m.box([mid+s*(mid-.054),0],0,.108,doorHeight,.096,bronze,T.brass,u,true)
    m.box([mid+s*.587,0],0,.047,doorHeight,.083,brass,T.brass,u,true)
  }
  for(const [b,h] of [[0,.213],[doorHeight-.131,.131]]){
    m.box([mid,0],b,w-.216,h,.091,dark,T.metal,u,true)
  }
  for(const s of sides){
    const panel=(x,y,width,h,z,c,t)=>m.panel([x,z*s],u,y,width,h,c,t)
    for(const y of [.176,.973,1.004,2.235])panel(mid,y,w-.23,.021,.054,brass,T.brass)
    for(const a of sides)m.panel([mid+a*.694,.034*s],u,.216,.158,2.014,brass,T.screen,1,10)
    const point=(i,r)=>[mid+r*Math.sin(i*Math.PI/8),1.531+r*Math.cos(i*Math.PI/8),s*.038]
    for(let i=0;i<16;i++){
      const r=i%2?.199:.338,t=i%2?.338:.199
      m.quad(point(i,r),point(i+1,t),point(i+1,t-.041),point(i,r-.041),brass,T.brass)
      if(i%2===0)m.tri(point(i,.151),point(i+1,.05),point(i-1,.05),bronze,T.brass)
    }
    const {p:[x,z],y}=doorHandle(f,0,s)
    for(const dy of [-.393,.393]){
      m.beam([x,y+dy,s*.028],[x,y+dy,z],.038,bronze,T.brass,6)
    }
    m.beam([x,y-.46,z],[x,y+.46,z],.024,brass,T.brass,8,.024,'both')
  }
  return m.bake()
}
