import {masonryDetails} from '../Elsewhere/src/masonry.js'
import {at,hash,roll,scale} from './geo.js'
import {T} from './mesh.js'

// Colour, nominal course height and nominal stretcher length in metres.
// The stock size includes the joint. Two headers fit one stretcher.
const stock={
  red:[0xac6049,.075,.225],buff:[0xd3aa68,.074,.218],white:[0xe0daca,.078,.23],clinker:[0x793f37,.081,.228],
  limestone:[0xd8c8a4,.246,.493],sandstone:[0xca976b,.222,.478],granite:[0x97938e,.312,.562],
  basalt:[0x555453,.216,.424],laterite:[0xb35e40,.198,.397],travertine:[0xe3ceb0,.292,.624],
  brownstone:[0x955941,.267,.541],fieldstone:[0x988971,.192,.354]
}

export function masonryFinish(d,style){
  const a=masonryDetails(d)
  if(a)style.c=scale(stock[a.material][0],1.021-d.wear*.153)
}

// Anchor the bond to the building, not to the left edge of each pier.
// All other courses resume in phase on the far side of a window or door.
function units(a,row,seed,start,end,emit){
  const full=stock[a.material][2],odd=row%2
  const headers=a.bond==='english'&&odd||a.bond==='common'&&row%6===5
  const alternating=a.bond==='flemish'
  let x=headers?-full*.25:alternating?-odd*full*.75:a.bond==='stack'?0:-odd*full*.5
  let j=0
  while(x<end){
    const header=headers||alternating&&j%2
    const noise=roll(seed,31*row+j)
    const span=a.rubble?full*(.55+noise*.91):header?full*.5:full
    if(x+span>start)emit(Math.max(start,x),Math.min(end,x+span),noise,header)
    x+=span
    j++
  }
}

function pier(n,w,a,l,r,bottom,stop,seed,c){
  const {q,u,y}=w,h=stock[a.material][1]
  const clinker=a.material==='clinker'
  const joint=a.rusticated?.031:a.rubble?.017:a.bond?.01:.009
  const dark=scale(c,a.rusticated?.4:a.bond?1.39:.61)
  n.wall(q(l,.14),q(r,.14),y+bottom,stop-bottom,dark,T.slab)
  let b=bottom
  for(let i=0;b<stop-joint-.016;i++){
    const dy=Math.min(stop-b,h*(a.rubble?.68+.516*roll(seed,i):1))
    const base=y+b+joint*.5,top=y+b+dy-joint*.5
    units(a,i,seed,l,r,(left,right,noise,header)=>{
      if(right-left<joint+.014)return
      const x=left+joint*.5,end=right-joint*.5
      const tint=scale(c,(header?.886:.949)+(.5-noise)*(clinker?.47:a.rubble?.34:.131))
      const z=a.rusticated?.224:clinker||a.rubble?.149+.029*noise:.159
      const skew=clinker?.009*noise:a.rubble?(end-x)*.133*noise:0
      const p=(x,y,d=z)=>at(q(x,d),y)
      n.quad(p(x+skew,base),p(end,base),p(end-skew,top),p(x,top),tint,T.slab,end-x,dy)
      if(a.rusticated||clinker||a.rubble){
        n.quad(p(x,base,.14),p(end,base,.14),p(end,base),p(x+skew,base),scale(tint,.67),T.slab)
        n.quad(p(x,base,.14),p(x+skew,base),p(x,top),p(x,top,.14),tint,T.slab)
      }
      if(a.material==='travertine')n.panel(q((x+end)/2,z+.003),u,base+.42*(top-base),end-x,.013,scale(tint,.82),T.limewash)
    })
    b+=dy
  }
}

export function masonryCourses(tile,f,d,style,w,holes){
  if(!w.front||w.dock)return
  const a=masonryDetails(d)
  if(!a)return
  const {q,u,len,y,dy}=w,n=tile.near,seed=hash(f.id+'/bonds',tile.seed),c=style.c
  const cuts=holes.map(h=>{
    const half=h.w*.5+(h.door?.235:.104)
    return [h.x-half,h.x+half]
  }).sort((a,b)=>a[0]-b[0])
  const bottom=d.foundation==='bank'?.592:d.foundation==='raft'?.161:.341
  // Bound the cost on commercial or apartment frontages. Select facing
  // strips at both returns and enough full courses to show the bond.
  let start=.004,budget=3.62
  const available=[]
  for(const [left,right] of [...cuts,[len-.004,len]]){
    if(left-start>.125)available.push([start,left])
    start=Math.max(start,right)
  }
  if(available.length>2)available.splice(1,0,available.pop())
  for(const [start,left] of available){
    const width=left-start
    if(width>.125&&budget>.12){
      const corner=start<.02||left>len-.02
      const span=Math.min(width,budget,a.bond?.77:1.141)
      const l=start<.02?start:left>len-.02?left-span:start+(width-span)/2
      const top=Math.min(dy-.403,bottom+(a.bond?8:5)*stock[a.material][1])
      if(top>bottom+.08)pier(n,w,a,l,l+span,bottom,top,seed,c)
      if(corner&&!a.bond){
        const h=stock[a.material][1]
        const side=start<.02?1:-1,origin=side>0?start:left
        for(let j=0;j<12&&bottom+(j+1)*h<dy-.23;j++){
          const width=Math.min(span*.56,(j%2?.67:1)*h*1.97)
          const depth=a.rusticated?.274:.199
          n.box(q(origin+side*width*.5,depth*.5),y+bottom+j*h,width,h-.015,depth,
            scale(c,1.096+.076*roll(seed,j)),T.slab,u,true)
        }
      }
      budget-=span
    }
  }
}
