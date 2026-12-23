import {at,clamp,scale} from './geo.js'
import {T} from './mesh.js'
import {lantern} from './chinese-streets.js'
import {sweptEave} from './chinese-roofs.js'
import {civicPorch,porchColumn} from './landmarks.js'

const brass=0xe3b759,stone=0xb6aa92
const finishes={
  avenue:[0xb63721,0xe6bc67,0x17665e,0x993120,0x512f26,.84,3.87],
  lane:[0xe9dec0,0x414852,0x336668,0x92261a,0x49291f,.69,2.68],
  wharf:[0xe6dece,0x23524c,0x2b5766,0x6c271c,0x38231e,1.23,2.49]
}
export function templeFinish(setting,seed){
  const [wall,tile,jade,red,wood,lift,pitch]=finishes[setting]
  const roof=scale(tile,.95+.046*(seed%4))
  const finish={c:wall,trim:wood,tex:setting==='avenue'?T.siding:T.limewash,roof}
  return {finish,jade,red,wood,lift,pitch,side:seed%2?-1:1,skin:setting==='avenue'?T.clay:T.greyTile}
}

function gate(tile,hall,wall,name){
  const {q,u,mid,dw,len,flip,y}=wall,{wood,red,jade,finish:{roof},skin}=hall
  const m=tile.base,n=tile.near
  const width=Math.min(2*Math.min(mid,len-mid)-.51,clamp((name?.length||4)*.568+.93,3.53,7.14))
  if(width<2.35)return
  if(hall.porch){
    const {posts,h,depth,r}=civicPorch({...wall,church:true})
    for(const x of posts){
      porchColumn(tile,q(x,depth),u,y,h,r,red)
      m.box(q(x,depth),y+h,.498,.794,.467,red,T.wood,u)
    }
    if(posts.length)m.box(q(mid,depth),y+h,width,.234,.531,jade,T.wood,u,true)
  }
  const deep=hall.porch?1.927:1.716
  sweptEave(tile,{...wall,front:false,cover:skin,flare:.91},mid,width+1.52,y+3.959,deep,.397,roof,wood)
  m.box(q(mid,deep*.46),y+3.274,width+.572,.211,deep*.932,red,T.wood,u,true)
  m.box(q(mid,deep-.26),y+2.625,width,.871,.218,brass,T.brass,u,true)
  m.box(q(mid,deep-.116),y+2.675,width-.102,.777,.096,jade,T.enamel,u,true)
  if(name)tile.label(q(mid,deep-.061),u,y+2.721,width-.279,.669,name,jade,flip,{ink:0xffde82})
  for(const sign of [-1,1]){
    const x=mid+sign*(dw*.5+.109)
    m.box(q(x,.137),y,.192,2.756,.302,red,T.wood,u)
    n.box(q(x,.143),y,.211,.264,.336,stone,T.ashlar,u)
    n.box(q(x,.231),y+2.402,.315,.142,.531,brass,T.brass,u)
    n.beam(at(q(x,.24),y+2.553),at(q(x,deep-.162),y+3.321),.093,wood,T.wood,5)
    const dx=mid+sign*(width*.5+.346)
    n.beam(at(q(dx,.099),y+3.426),at(q(dx,deep-.337),y+3.426),.093,red,T.wood,5)
    lantern(tile,wall,dx,deep-.397,y+2.879,.209,0xce3319)
  }
}

function pediment(tile,hall,wall){
  const {q,u,len,top}=wall,{rise,wood,red,jade}=hall,m=tile.base,n=tile.near
  const x=len*.5
  const point=(a,h,z)=>at(q(x+a*x,z),top+h*rise)
  for(const side of [-1,1]){
    m.beam(point(side*.931,.012,.126),point(0,.942,.126),.122,red,T.wood,5)
    for(let i=1;i<=3;i++){
      const v=i*.193
      m.box(q(x+side*v*x,.099),top+.244,.173,(.924-v)*rise-.264,.238,wood,T.wood,u)
    }
  }
  for(let i=0;i<3;i++){
    const z=top+rise*(.087+i*.245)
    m.box(q(x,.184),z,len*(.889-.236*i),.196,.194,red,T.wood,u)
    n.box(q(x,.227),z+.187,len*(.829-.236*i),.069,.116,brass,T.brass,u)
  }
  const r=rise*.161,p=z=>at(q(x,z),top+rise*.407)
  m.beam(p(.156),p(.34),r,brass,T.brass,16,r,true)
  n.beam(p(.339),p(.363),r*.902,jade,T.enamel,16,r*.902,true)
  const notch=i=>at(q(x+Math.sin(i*Math.PI*.25)*r*.819,.386),top+rise*.407+Math.cos(i*Math.PI*.25)*r*.819)
  for(let i=0;i<8;i++)n.beam(p(.388),notch(i),.036,brass,T.brass,4)
  n.beam(p(.377),p(.425),.142,brass,T.brass,8,.111,true)
}

export function templeFront(tile,hall,wall,name){
  const {q,u,len,y,top,cols,dy,front,mid,dw,windows}=wall
  const {wood,jade,red,skin,finish:{roof}}=hall,m=tile.base,n=tile.near
  const step=len/cols
  // The exposed frame follows the bays of the real breakable panes.
  // The brackets spread above the light, clear of both sash and sill.
  for(const {x,w,h,base,level} of windows){
    const end=base+h
    n.box(q(x,.126),base-.132,w+.306,.119,.231,wood,T.wood,u,true)
    n.box(q(x,.124),end+.029,w+.284,.112,.223,wood,T.wood,u,true)
    for(const sign of [-1,1])n.box(q(x+sign*(w*.5+.064),.093),base-.034,.107,h+.098,.167,red,T.wood,u,true)
    n.panel(q(x,.115),u,base-.453,w+.09,.251,jade,T.screen,Math.ceil(w/.33),1)
    if(level||!front||Math.abs(mid-x)>3.31)n.panel(q(x,.126),u,end+.149,w,.217,wood,T.fret,Math.ceil(w/.29),1)
  }
  for(let i=0;i<cols;i++){
    const x=i*step
    if(front&&Math.abs(mid-x)<dw*.5+.36)continue
    m.pole(q(x,.066),y-.058,top-y-.241,.179,red,T.wood,8,.159)
    n.pole(q(x,.066),y,.361,.248,stone,T.ashlar,8,.208)
    for(const high of [y+dy,top]){
      n.box(q(x,.202),high-.566,.312,.157,.562,wood,T.wood,u)
      n.box(q(x,.282),high-.429,.765,.149,.377,jade,T.enamel,u)
      n.box(q(x,.31),high-.283,.481,.189,.917,red,T.wood,u)
      n.box(q(x,.776),high-.263,.291,.135,.084,brass,T.brass,u)
    }
  }
  m.box(q(len*.5,.112),top-.491,len+.2,.374,.435,jade,T.wood,u,true)
  m.box(q(len*.5,.112),y+dy-.485,len+.2,.333,.396,red,T.wood,u,true)
  n.box(q(len*.5,.302),y+dy-.338,len+.146,.084,.091,brass,T.brass,u,true)
  const depth=hall.setting==='lane'?.957:hall.setting==='wharf'?1.262:1.483
  if(hall.setting==='avenue'){
    m.box(q(len*.5,.423),top-.466,len+.379,.231,.586,wood,T.wood,u,true)
    n.panel(q(len*.5,.731),u,top-.428,len,.168,brass,T.fret,cols*7,1)
    n.box(q(len*.5,.326),y+dy-.488,len+.206,.073,.157,brass,T.brass,u)
  }
  sweptEave(tile,{...wall,cover:skin,front:false},len*.5,len,y+dy+.283,depth,.466,roof,wood,[1,1])
  if(len<hall.w-.01)pediment(tile,hall,wall)
  if(front)gate(tile,hall,wall,name)
}
