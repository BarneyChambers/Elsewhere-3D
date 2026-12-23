import {Batch,T} from '../mesh.js'
import {doorHandle,doorHeight} from '../interaction.js'

const gold=0xe7bb6e,bronze=0xa87334,ebony=0x352319
const sides=[-1,1],u=[1,0]

// Eight radiating lozenges with contrasting wood inlay. This geometry
// sits on the leaf, so it remains visible from inside as the door opens.
function inlay(m,x,y,r,s,wood,colour){
  const point=(i,d,z)=>[x+r*d*Math.cos(i*Math.PI/8),y+r*d*Math.sin(i*Math.PI/8),z*s]
  for(let i=0;i<16;i+=2){
    m.quad(point(i,.962,.066),point(i+1,.513,.066),point(i,.237,.066),point(i-1,.513,.066),gold,T.brass)
    m.quad(point(i,.819,.068),point(i+1,.456,.068),point(i,.332,.068),point(i-1,.456,.068),i%4?colour:wood,T.enamel)
    m.tri(point(i,.246,.067),point(i+2,.246,.067),point(i,0,.067),bronze,T.brass)
  }
}

export function prayerDoor(id,w){
  const square=id==='square-minaret'
  const wood=square?0x8a4823:0x5a3423,colour=square?0x27655c:0x1a5463
  const door={a:[0,0],u,out:[0,1],w,y:0}
  const m=new Batch(),c=w/2
  m.box([c,0],0,w,doorHeight,.083,ebony,T.woodwork,u,true)
  for(const s of sides){
    const panel=(x,b,width,h,z,col,t=T.woodwork)=>m.panel([x,z*s],u,b,width,h,col,t)
    for(const b of [.027,1.036,2.199]){
      panel(c,b,w-.043,.137,.054,wood)
      m.panel([c,.058*s],u,b+.019,w-.109,.096,bronze,T.fret,9,1)
    }
    for(const sign of sides){
      const x=c+sign*c*.433,stile=c+sign*(c-.089)
      panel(stile,.009,.116,doorHeight-.018,.056,wood)
      panel(stile,.065,.032,doorHeight-.13,.062,gold,T.brass)
      for(const [b,h] of [[.184,.837],[1.191,.992]]){
        panel(x,b,c*.814,h,.048,bronze,T.brass)
        panel(x,b+.029,c*.726,h-.058,.053,wood)
        panel(x,b+.079,c*.616,h-.158,.057,ebony)
        inlay(m,x,b+h*.5,c*.31,s,wood,colour)
      }
    }
    panel(c,.092,.051,doorHeight-.17,.062,bronze,T.brass)
    const {p:[x,z],y}=doorHandle(door,0,s)
    m.beam([x,y,s*.054],[x,y,s*.086],.076,bronze,T.brass,8,.066,true)
    m.beam([x,y,s*.086],[x,y,z],.029,gold,T.brass,6)
    m.beam([x+.072,y,z],[x-.102,y,z],.022,gold,T.brass,6,.017,'both')
  }
  return m.bake()
}
