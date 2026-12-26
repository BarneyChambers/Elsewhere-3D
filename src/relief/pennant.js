import {dist2} from '../geo.js'
import {T} from '../surfaces.js'
import {stages} from './dispatches.js'

// Use the ordinary placed-object cache. Only closing a card, moving the
// pennant or taking a fresh dispatch can invalidate a visible mesh.
export function postObjects(g,out){
  const b=g.postRun
  if(!b)return
  for(const s of b.posts){
    if(dist2(g.p,s.p)>112**2||!g.space.get(s.p))continue
    const home=s===b.posts[0],sent=s.no===b.letter?.from,bars=Math.min(3,Math.floor(b.count/stages))
    out.push({id:'relief/'+s.no+'/'+bars+(sent?'/out':''),type:'reliefPost',p:s.p,y:s.y,u:s.u,home,sent,bars})
  }
}

const iron=0x293a3c,leather=0x854c32,cream=0xfff0ca,brass=0xe7ae57
const teal=0x09657c,shadow=0x113a47,orange=0xe26329

function flag(m,colour){
  // The trailing edge splits into two points. Reverse winding on the back
  // keeps the cloth visible when the player comes from the other street.
  const top=[],bottom=[]
  for(let j=0;j<=5;j++){
    const z=-.052+.042*Math.sin(j*1.65),y=1.454-.012*j+.015*Math.sin(j)
    top.push([-.253+j*.099,y,z])
    bottom.push([-.253+j*.099,y-.264+j*.013,z])
  }
  for(let i=0;i<5;i++){
    const a=bottom[i],b=bottom[i+1],c=top[i+1],d=top[i],t=i===1?cream:colour
    m.quad(a,b,c,d,t,T.cloth)
    m.quad(d,c,b,a,t,T.cloth)
  }
  const mid=[top[5][0],(bottom[5][1]+top[5][1])/2,top[5][2]]
  for(const [a,b] of [[bottom[5],[.425,1.176,-.099]],[top[5],[.445,1.39,-.099]]]){
    m.tri(a,b,mid,colour,T.cloth)
    m.tri(a,mid,b,colour,T.cloth)
  }
}

export function drawPost(m,{home,sent,bars}){
  const base=[-.28,-.05],ink=home?teal:orange
  m.pole(base,-.23,1.71,.035,0xbd834c,T.wood,7,.026)
  for(const y of [.04,.71,1.16,1.455])m.pole(base,y,.046,.04,iron,T.metal,8)
  m.pole(base,1.5,.039,.033,brass,T.metal,8,.012)
  m.box([-.02,-.049],.797,.68,.046,.046,leather,T.wood)
  m.beam([-.28,.44,-.034],[.096,.8,-.046],.022,leather,T.wood,5)
  for(const x of [-.169,.162]){
    m.box([x,-.039],.55,.044,.295,.037,leather,T.cloth)
    m.box([x,-.009],.713,.053,.028,.013,brass,T.metal)
  }
  // Oilskin pouch with a buckled strap and a letter folded into the flap.
  m.box([0,.018],.361,.49,.399,.18,shadow,T.cloth,[1,0],true)
  m.box([0,.114],.388,.461,.314,.031,ink,T.cloth)
  m.box([0,.063],.627,.5,.15,.17,ink,T.cloth)
  m.tri([-.251,.63,.15],[0,.48,.158],[.251,.63,.15],ink,T.cloth)
  m.box([0,.072],.393,.039,.225,.208,leather,T.cloth)
  m.box([0,.176],.47,.063,.061,.013,brass,T.metal)
  m.box([0,.186],.481,.037,.039,.009,iron,T.metal)
  m.panel([0,.151],[1,0],.638,.197,.104,cream)
  for(const x of [-.097,.097])m.beam([x,.74,.154],[0,.678,.154],.006,shadow,T.solid,4)
  m.beam([0,.675,.154],[0,.675,.165],.016,sent?brass:0xb73825,T.solid,7,.017,true)
  for(let i=0;i<bars;i++)m.box([.178-i*.028,.156],.658,.016,.061,.012,brass,T.metal)
  // Keep the parcel strapped to the stake on a short bracket, clear
  // of the irregular ground under a roadside post.
  m.box([-.097,.018],.205,.414,.03,.226,leather,T.wood)
  m.beam([-.28,.074,-.041],[.047,.218,-.041],.021,iron,T.metal,5)
  m.box([-.088,.024],.235,.356,.108,.282,0xad8b5c,T.paper)
  m.box([-.088,.024],.229,.025,.119,.287,cream,T.cloth)
  m.box([-.088,.024],.231,.363,.116,.027,cream,T.cloth)
  flag(m,sent?0xf9b527:ink)
}
