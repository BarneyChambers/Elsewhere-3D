import {Batch,T} from '../mesh.js'
import {dist2} from '../geo.js'
import {rackLeft} from './rack-time.js'

const red=new Set(['sunPlums','figCoins','berryRibbon','currantDrops','tomatoPetals','chilliFlakes'])

// One small optional mesh in the existing hearth footprint. Refresh it
// on a change of load or heat stage, never on an animation tick.
export function rackMark(g,s){
  const r=s.rack
  if(!r||dist2(g.p,s.p)>36**2)return
  const kind=r.id==='driedfish'?1:r.id==='leafCrisps'?2:red.has(r.id)?3:r.id==='pumpkinChips'?4:r.id==='appleLoops'?6:5
  return kind+(r.n===2?8:0)+(rackLeft(g,s)>0?0:16)
}

const iron=0x343539,rim=0x8f7761,brass=0xe5ba73
const fresh=[0,0xdf9676,0x7fac55,0xcb5644,0xf7b043,0xfce0a5,0xf8dea1]
const crisp=[0,0xb46539,0x626e2e,0x94342c,0xbc672b,0xcc8845,0xe8a552]

// Thin folds on both sides of the midrib. A dry edge turns further
// up, so even at night the finished trays have a different silhouette.
function curledLeaf(m,[x,z],i,w,c,dry){
  const turn=i%2?.26:-.26
  const at=(t,b=0,h=0)=>[x+w*(t-turn*b),.382+h,z+w*(b+t*turn)]
  const rib=dry?0xc19643:0xc2da74
  m.beam(at(-1.61,0,-.006),at(1.28,0,.004),.0045,rib,T.cloth,4,.0013)
  const edge=[.046,.44,.68,.8,.67,.52,.025]
  for(const side of [-1,1]){
    const tint=side===1?c:dry?0x8b8435:0x8cbc51
    let a,b
    for(let j=0;j<edge.length;j++){
      const t=-1.21+j*.432
      const u=at(t,0,t*.003)
      const v=at(t,side*edge[j],(j%2?.008:-.006)+(dry?.022:.01)+.005*Math.sin(i+j*side))
      if(j){
        m.quad(a,b,v,u,tint,T.cloth)
        m.quad(u,v,b,a,tint,T.cloth)
        if(j===2||j===4){
          const end=at(t,side*edge[j]*.76,(v[1]-.382)*.76+.001)
          m.tri(a,at(t-.29,0,.002),end,rib)
          m.tri(a,end,at(t-.29,0,.002),rib)
        }
      }
      a=u;b=v
    }
  }
}

function appleRing(m,[x,z],i,w,c,dry){
  const peel=dry?0x8d4223:0xc85a37
  const point=(j,r,h)=>{
    const t=j*Math.PI/5+i
    return [x+r*Math.cos(t),.37+h+.002*Math.sin(t*3),z+r*Math.sin(t)]
  }
  let a,b,d,e
  for(let j=0;j<=10;j++){
    const h=dry?.013:.022,r=w*(j%2?.94:1)
    const u=point(j,r,h),v=point(j,w*.36,h),l=point(j,r,0),k=point(j,w*.36,0)
    if(j){
      m.quad(a,b,v,u,c,T.wood)
      m.quad(a,u,l,d,peel,T.wood)
      m.quad(v,b,e,k,0xc17d36,T.wood)
      m.quad(d,l,k,e,c,T.wood)
    }
    a=u;b=v;d=l;e=k
  }
}

export function rackBatch(mark){
  const m=new Batch()
  const dry=mark>=16,kind=mark&7,c=(dry?crisp:fresh)[kind]
  for(const sign of [-1,1]){
    const x=sign*.365
    for(const z of [-1,1]){
      m.beam([x*1.16,.018,z*.39],[x,.371,z*.282],.019,iron,T.metal,6,.015,'both')
      m.box([x,z*.282],.352,.036,.043,.05,brass,T.metal)
    }
    m.box([x,0],.357,.03,.02,.623,iron,T.metal)
  }
  // The side rails sit on either side of the plume. Pale end hoops
  // stay readable when the food is dark or the fire has gone cold.
  for(const sign of [-1,1]){
    const x=sign*.257
    m.box([sign*.142,0],.357,.016,.023,.621,rim,T.metal)
    for(const z of [-.299,.299])m.box([x,z],.357,.247,.023,.015,iron,T.metal)
    for(let i=-6;i<=6;i++)m.box([x,i*.044],.363,.215,.01,.009,rim,T.metal)
    for(const p of [-1,1])m.beam([x+.073*p,.372,.299],[x+.054*p,.392,.436],.011,rim,T.metal,6)
    m.beam([x-.067,.392,.436],[x+.067,.392,.436],.022,0xb57845,T.wood,7,.022,'both')
    if(sign>0&&!(mark&8))continue
    if(kind===1){
      for(const side of [-1,1]){
        const a=x+side*.046
        m.beam([a,.392,-.23],[a,.392,.13],.023,c,T.cloth,6,.035,'both')
        m.beam([a,.392,.13],[a,.392,.214],.035,c,T.cloth,6,.012,'both')
        m.beam([a,.39,-.207],[a,.39,-.268],.01,0x917767,T.metal,6,.022,'both')
        for(let i=0;i<4;i++){
          const z=.104-i*.074,h=.392+.866*(.023+(z+.23)/.36*.012)
          m.box([a,z],h-.002,.031,.004,.009,0x6a3626,T.wood,[.84,.54])
        }
      }
    }else for(let i=-2;i<=2;i++){
      const p=[x+.018*Math.sin(i*2),i*.107],w=dry?.044:.051
      if(kind===2)curledLeaf(m,p,i,w,c,dry)
      else if(kind===6)appleRing(m,p,i,w,c,dry)
      else{
        m.pole(p,.37,.027,w,c,T.wood,9,w*.88,'both')
        m.pole(p,.397,.002,w*.4,dry?0x6b3924:0xeabb65,T.wood,7,undefined,'both')
      }
    }
  }
  return m.bake()
}
