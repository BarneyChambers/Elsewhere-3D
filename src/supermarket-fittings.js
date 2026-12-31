import {T} from './mesh.js'
import {hash,random,scale} from './geo.js'
import {lettering} from './interior-art.js'
import {black,ivory,steel} from './fitting-tools.js'

const forest=0x235148,sage=0x547b50,cerulean=0x31628b,ice=0x96ccdb
const tomato=0xc8462e,gold=0xf0ae3f,orange=0xe9762e,cedar=0xaf7546
const accents=[forest,cerulean,tomato,sage,orange]
const flavours=[
  [0xcd4932,0xe5992d,0xe6b343,0x91613e],
  [0x467795,0x2a575a,0x91a862,0x4e8789],
  [0xcaaa78,0xf1d082,0xd56838,0x993940],
  [0x674960,0xac5953,0x577e48,0x4d88a3],
  [0x436048,0x82a24b,0xe3aa42,0xd4672f]
]

// These shelves are stocked in groups. A facing has no unseen back or
// underside. Printed wraps and price tickets are part of the room batch.
function facing({face,flat},x,z,y,w,h,d,c,kind,left=true,right=true){
  face(x,z,y,w,h,c,T.enamel)
  flat(x,z-d/2,y+h,w,d,c,T.enamel)
  if(left)face(x-w/2,z-d/2,y,d,h,c,T.enamel,Math.PI/2)
  if(right)face(x+w/2,z-d/2,y,d,h,c,T.enamel,-Math.PI/2)
  const band=kind%2?ivory:scale(c,.54)
  face(x,z+.002,y+h*.31,w,h*.36,band)
  if(kind%3===1)face(x,z+.003,y+h*.74,w*.74,.024,ivory)
  if(w>.29)face(x,z+.004,y,.011,h,scale(c,.53))
}

function goods(g,w,z,y,seed,r,state){
  const n=Math.max(3,Math.min(7,Math.round(w/.34))),step=w/n
  const palette=flavours[seed%flavours.length]
  const heights=[]
  for(let i=0;i<n;i++){
    const kind=Math.floor(i/2)+seed
    heights.push(state===2||r()<(state?.5:.058)?0:.207+.037*(kind%3))
  }
  for(let i=0;i<n;i++){
    const x=step*(i+.5-n/2),kind=Math.floor(i/2)+seed
    if(i%2===0)g.face(x,z+.034,y-.042,.118,.033,kind%4?ivory:gold)
    const height=heights[i]
    if(!height)continue
    const color=palette[kind%palette.length]
    facing(g,x,z,y,step,height,.276,color,kind,
      height>(heights[i-1]||0),height>(heights[i+1]||0))
  }
}

function cans(g,y,seed,r,state){
  const hue=flavours[seed%flavours.length]
  for(let i=-2;i<=2;i++){
    if(state===2||r()<(state?.54:.072))continue
    const x=i*.19
    g.pole(x,.214,y,.215,.087,hue[i>0?1:0],T.enamel,6,.087,false)
    g.inset(x,.214,y+.215,.087,steel,T.metal,6)
    g.face(x,.301,y+.066,.093,.094,ivory)
  }
  g.face(0,.35,y-.042,.153,.034,gold)
}

// Aisle numbers face both the entrance and the store. The adjoining
// pictograms stay readable in markets using different writing systems.
function numberBoard(g,n,accent){
  g.box(0,0,1.99,.982,.429,.072,forest,T.enamel,0,true)
  for(const sign of [-1,1]){
    g.box(sign*.327,0,1.68,.031,.311,.031,steel,T.metal)
    const a=g.subframe(0,0,0,sign>0?0:Math.PI)
    a.face(0,.038,1.99,.982,.034,gold)
    a.face(.255,.038,2.024,.468,.395,accent)
    lettering(a.m,a.q(-.227,.041),a.u,a.y+2.087,.453,.314,String(n).padStart(2,'0'))
    if(n%3===0){
      a.face(.255,.041,2.115,.198,.176,ivory)
      a.face(.255,.043,2.146,.198,.061,tomato)
      a.face(.255,.042,2.307,.223,.025,ivory)
    }else if(n%3===1){
      for(const x of [.194,.328]){
        a.face(x,.041,2.102,.098,.182,ivory)
        a.face(x,.041,2.284,.054,.058,ivory)
        a.face(x,.043,2.154,.098,.057,accent)
      }
    }else{
      a.disc(.255,.041,2.196,.107,ivory)
      a.disc(.319,.041,2.326,.037,gold,7)
    }
  }
}

function aisle(g,f,r,state){
  const {w,d,flavour}=f,h=1.69
  const accent=accents[(f.aisle-1)%accents.length],span=w-.36
  const rack=g.subframe(.18,0)
  const cap=g.subframe(-w/2+.351,0,0,Math.PI/2)
  g.box(0,0,.016,w-.056,.188,d-.082,black,T.metal)
  rack.box(0,0,.2,span,h-.28,.08,forest,T.enamel)
  rack.box(0,0,h-.095,span,.095,.224,accent,T.enamel)
  for(const x of [-span/2+.026,span/2-.026])rack.box(x,0,.196,.053,h-.2,.192,steel,T.metal)
  cap.box(0,0,.197,d-.04,h-.19,.048,forest,T.enamel)
  const sides=[rack,rack.subframe(0,0,0,Math.PI)]
  for(let i=0;i<4;i++){
    const y=.239+i*.354,z=d/2-.022*i
    rack.box(0,0,y-.049,span,.049,2*z,ivory,T.enamel)
    for(const a of sides){
      a.face(0,z+.002,y-.049,span,.049,accent)
      goods(a,span-.071,z-.03,y,flavour+i,r,state)
    }
    cap.box(0,.174,y-.049,d-.035,.049,.348,accent,T.enamel)
    if(i===2)cans(cap,y,flavour,r,state)
    else goods(cap,d-.11,.316,y,flavour+(i<2?1:2),r,state)
  }
  cap.box(0,.03,h-.122,d-.024,.122,.109,accent,T.enamel)
  cap.face(0,.086,h-.097,d-.134,.055,gold)
  if(f.sign)numberBoard(cap,f.aisle,accent)
}

function produce(g,f,r,state){
  const {w,d}=f
  g.box(0,0,.032,w-.21,.131,d-.21,black,T.metal)
  g.box(0,0,.155,w-.087,.621,d-.139,cedar,T.boards)
  g.box(0,0,.702,w,.122,d,forest,T.enamel)
  g.box(0,0,.814,w-.046,.207,.066,cedar,T.wood)
  for(const a of [g,g.subframe(0,0,0,Math.PI)]){
    for(const y of [.23,.63])a.face(0,d/2-.068,y,w-.11,.044,forest)
    a.box(0,.626,.815,w,.132,.067,cedar,T.wood)
    const colors=[tomato,0x8daf41,gold,0xad3b44,orange,0x548345]
    for(let i=0;i<4;i++){
      const x=(i-1.5)*.61
      a.box(x-.3,.326,.822,.044,.172,.572,cedar,T.wood)
      a.face(x,.661,.809,.25,.115,black)
      a.face(x,.663,.846,.166,.034,ivory)
      const color=colors[(f.flavour+i)%colors.length]
      for(let j=0;j<6;j++){
        if(state===2||r()<(state?.59:.053))continue
        const X=x+(j%3-1)*.175,Z=j<3?.184:.421
        const height=.948+(j<3?.053:0)
        a.rod(X,Z,height,X,Z,.821,.093,color,T.solid,5,.076)
        a.rod(X,Z,height+.064,X,Z,height,.046,color,T.solid,5,.093,'base')
      }
    }
    a.box(1.226,.326,.822,.044,.172,.572,cedar,T.wood)
  }
}

function chilled(g,f,r,state){
  const {box,face}=g,{w,d,h}=f,z=d/2
  const bays=Math.max(2,Math.round(w/.98)),pitch=(w-.1)/bays
  box(0,0,.019,w,.282,d,cerulean,T.enamel)
  box(0,-z+.081,.285,w,1.726,.16,0x264753,T.metal)
  box(0,0,1.922,w,h-1.922,d,cerulean,T.enamel,0,true)
  face(0,z+.002,.069,w-.117,.141,black,T.louver)
  face(0,z+.002,1.922,w-.073,.041,0xd8f3ff,T.light)
  face(0,z+.002,2.155,w,.041,ice)
  for(const hand of [-1,1])box(hand*(w/2-.028),0,.269,.056,1.675,d-.101,steel,T.metal)
  for(let i=0;i<4;i++){
    const y=.33+i*.391
    box(0,-.054,y-.051,w-.08,.05,d-.162,ice,T.enamel)
    for(let j=0;j<bays;j++){
      const mid=(j+.5-bays/2)*pitch
      face(mid,z-.122,y-.041,.126,.031,ivory)
      for(const k of [-1,0,1]){
        if(state===2||r()<(state?.49:.076))continue
        const x=mid+k*(pitch-.106)/3,kind=i+f.flavour+j
        const c=[ivory,ice,0xc9ded8,0xe5b55a][kind%4]
        const height=.201+.038*(kind%3)
        facing(g,x,z-.186,y,(pitch-.131)/3,height,.42,c,kind*2)
        if(i===2)box(x,z-.308,y+height,.087,.04,.068,cerulean,T.enamel)
      }
    }
  }
  for(let i=0;i<=bays;i++){
    const x=(i-bays*.5)*pitch
    box(x,z-.078,.278,.051,1.664,.072,steel,T.metal)
    if(i===bays)continue
    box(x+.036,z-.038,.868,.032,.539,.072,black,T.metal)
    const mid=x+pitch*.5
    for(let i=0;i<3;i++){
      const a=i*Math.PI/3,c=Math.cos(a),s=Math.sin(a)
      const p=(u,v)=>g.pt(mid+u*c-v*s,z+.003+i*.001,2.065+u*s+v*c)
      g.m.quad(p(-.014,-.087),p(.014,-.087),p(.014,.087),p(-.014,.087),ivory)
    }
  }
}

function baskets({box,face}){
  box(0,0,.033,.646,.106,.495,black,T.metal)
  box(0,0,.139,.577,.498,.422,forest,T.enamel)
  for(let i=0;i<8;i++)box(0,0,.171+i*.066,.609,.032,.47,tomato,T.enamel)
  for(const a of [-1,1]){
    box(a*.286,0,.638,.033,.203,.442,tomato,T.enamel)
    box(0,a*.218,.637,.605,.204,.036,tomato,T.enamel)
    box(0,a*.166,.828,.521,.029,.03,black,T.metal)
    for(let i=-4;i<=4;i++)face(i*.061,a*.238,.676,.029,.115,black,T.solid,a>0?0:Math.PI)
  }
}

const draws={aisle,chilled,produce,baskets}
export function supermarketFitting(g,f,seed,state){
  if(g.m.coarse){
    const {w,d}=f,h=f.sign?1.69:f.h
    const cold=f.market==='chilled',fruit=f.market==='produce'
    g.box(0,0,.015,w,h-.167,d,cold?0x426076:fruit?cedar:forest,T.enamel)
    g.box(0,0,h-.152,w,.152,d,cold?ice:fruit?orange:ivory,T.enamel)
    if(f.sign)g.box(-w/2+.352,0,h,.071,.691,d-.14,forest,T.enamel)
    return
  }
  draws[f.market](g,f,random(hash('groceries/'+f.stock,seed)),state)
}
