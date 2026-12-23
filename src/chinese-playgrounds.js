import {at,basis,hash,normal} from './geo.js'
import {cityAt} from './regions.js'
import {bentArm} from './chinese-lantern-posts.js'
import {T} from './surfaces.js'

const sides=[-1,1],iron=0x303c43,brass=0xf0b638,cream=0xffedc5
const red=0xbf3324,jade=0x227863,blue=0x2075a0,ink=0x19394a

// A swallow kite, folded either side of a dark spine. The diagonal
// spars join the forked tail to two collars on the cross tube.
function swallow({m,n,point}){
  const neck=point(0,.717,0),foot=point(0,.322,0)
  for(const s of sides){
    m.beam(point(.468*s,.07,0),neck,.025,ink,T.metal,5)
    for(const z of sides){
      const p=(x,h,d)=>point(s*x,h,d*z)
      const a=p(.051,.697,.099),b=p(.524,.893,.036),c=p(1.144,.734,.017)
      const d=p(.694,.466,.062),e=p(.082,.413,.137)
      m.tri(a,b,d,red,T.enamel)
      const edge=t=>b.map((v,i)=>v+(d[i]-v)*t)
      const f=edge(.277),g=edge(.524)
      m.tri(b,c,f,ink,T.enamel)
      m.tri(f,c,g,cream,T.enamel)
      m.tri(g,c,d,ink,T.enamel)
      m.tri(a,d,e,cream,T.enamel)
      m.tri(e,p(.362,.366,.056),p(.663,.113,.018),ink,T.enamel)
      n.beam(p(.05,.694,.106),p(.076,.426,.143),.013,brass,T.brass,5)
    }
  }
  m.beam(foot,neck,.083,ink,T.enamel,8,.127,true)
  m.beam(point(0,.744,-.108),point(0,.744,.108),.143,ink,T.enamel,10,.143,true)
  for(const z of sides){
    n.beam(point(0,.77,.112*z),point(0,.77,.129*z),.041,cream,T.enamel,8,.041,true)
    m.beam(point(0,.692,.089*z),point(0,.686,.241*z),.064,brass,T.enamel,5,.007,true)
  }
}

// The two pressed fish face a gilded bead. The broad fins meet their
// bearings behind the belly, leaving daylight around the raised tails.
function carp({m,n,point}){
  const rim=[[.234,.459],[.354,.604],[.622,.662],[.975,.586],[1.258,.372],
    [1.344,.293],[1.148,.241],[.759,.19],[.44,.254]]
  for(const s of sides){
    const p=(x,h,z=0)=>point(x*s,h,z)
    m.beam(p(.628,.04),p(.628,.379),.046,jade,T.enamel,6)
    m.beam(p(1.26,.04),p(1.26,.328),.035,jade,T.enamel,6)
    m.tri(p(.46,.532),p(.896,.796),p(1.184,.412),brass,T.enamel)
    m.tri(p(1.123,.337),p(1.721,.633),p(1.569,.331),red,T.enamel)
    m.tri(p(1.123,.337),p(1.569,.331),p(1.674,.097),brass,T.enamel)
    for(const z of sides){
      const body=p(.743,.408,.131*z)
      for(let i=0;i<rim.length;i++)m.tri(body,p(...rim[i]),p(...rim.at(i-1)),i>=6?0xe6692b:red,T.enamel)
      n.beam(p(.486,.464,.056*z),p(.486,.464,.119*z),.08,cream,T.enamel,9,.08,true)
      n.beam(p(.461,.469,.118*z),p(.461,.469,.131*z),.042,iron,T.enamel,7,.042,true)
      n.tri(body,p(.969,.362,.069*z),p(.855,.138,.173*z),brass,T.enamel)
    }
  }
  m.beam(point(0,.04,0),point(0,.414,0),.032,jade,T.enamel,6)
  m.beam(point(0,.456,-.074),point(0,.456,.074),.154,brass,T.brass,10,.154,true)
}

function clouds(g){
  const {m,point}=g
  for(const s of sides){
    const a=[[.22,.079],[.394,.304],[.487,.526],[.647,.639],[.833,.573],[.868,.425],[.767,.354]]
    const b=[[.472,.377],[1.208,.377],[1.451,.604],[1.609,.592],[1.691,.457],[1.599,.334],[1.483,.359]]
    for(const row of [a,b])bentArm(m,g,row.map(([x,h])=>[x*s,h]),.037,jade)
    m.beam(point(s*1.183,.084,0),point(s*1.183,.379,0),.034,jade,T.enamel,6)
  }
  bentArm(m,g,[[-.441,.431],[-.31,.436],[-.229,.703],[0,.801],[.229,.703],[.31,.436],[.441,.431]],.046,brass)
}

// School exercise yards use a powder-coated steel frame, with a paper
// aeroplane folded over a low pair of hoops above the suspension points.
function school(g){
  const {m,point}=g
  for(const s of sides){
    const hoop={...g,point:(x,h,z)=>point(x,h,z+.054*s)}
    bentArm(m,hoop,[[-1.657,.049],[-1.569,.279],[-1.378,.357],[1.378,.357],[1.569,.279],[1.657,.049]],.046,brass)
    const tip=point(.894,.737,0),side=point(-.833,.463,.357*s)
    const fold=point(-.578,.18,.039*s),tail=point(-.451,.464,.093*s)
    m.tri(tip,side,tail,cream,T.enamel)
    m.tri(tip,tail,fold,s<0?blue:0x39998c,T.enamel)
    m.tri(side,tail,fold,red,T.enamel)
  }
}

const styles=[
  {crest:swallow,paint:red,accent:brass},
  {crest:carp,paint:jade,accent:brass},
  {crest:clouds,paint:0x9a4528,accent:jade},
  {crest:school,paint:blue,accent:brass}
]

function support(g,s){
  const {tile,m,n,q,point,head,paint,accent}=g
  const x=s*2.5,top=point(x,0,0)
  const brace=[]
  for(const z of sides){
    const low=tile.h(q(x,z))-.092-head
    const leg=t=>point(x,low*(1-t),z*(1-t))
    m.beam(leg(0),top,.077,paint,T.enamel,8,.077,true)
    n.beam(leg(.004),leg(.087),.094,iron,T.metal,7,.094,true)
    n.beam(leg(.087),leg(.205),.087,accent,T.enamel,7)
    n.beam(leg(.219),leg(.241),.082,cream,T.enamel,7)
    brace.push(leg(1+.746/low))
  }
  m.beam(...brace,.045,accent,T.enamel,6)
  m.beam(point(x,-.746,0),point(x-.494*s,-.024,0),.049,paint,T.metal,6)
  m.beam(point(x-.086*s,0,0),point(x+.11*s,0,0),.116,accent,T.enamel,8,.116,true)
}

function seat(g,x){
  const {tile,m,n,q,point,u,head,paint,accent,crest}=g
  const y=tile.h(q(x,0))+.54,low=y-head
  m.box(q(x,0),y,.719,.061,.374,iron,T.metal,u,true)
  const rubber=crest===school
  for(let i=-1;i<=1;i++)n.box(q(x,i*.126),y+.057,.707,.031,.119,rubber?accent:0xa36236,rubber?T.enamel:T.wood,u)
  for(const sign of sides){
    const a=x+.3*sign
    m.beam(point(a-.061,0,0),point(a+.061,0,0),.111,accent,T.enamel,8,.111,true)
    m.beam(point(a,-.061,0),point(a,low+.594,0),.018,iron,T.metal,5)
    n.beam(point(a,low+.612,0),point(a,low+.941,0),.027,paint,T.enamel,6,.027,true)
    m.box(q(a,0),y+.052,.359,.08,.051,accent,T.metal,normal(u))
    for(const z of sides)m.beam(point(a,low+.606,0),point(a,low+.104,.155*z),.016,iron,T.metal,5)
  }
}

export function chineseSwings(tile,f,p,u){
  const yard=f.id.endsWith('/yard')
  if(!yard&&!f.id.endsWith('/play'))return
  const lot=tile.ids?.get(f.id.slice(0,-5)+'/use')
  if(yard?lot?.tags.amenity!=='school':lot?.tags.leisure!=='park')return
  if((cityAt(tile.world,lot.id,p)??tile.district)?.lang!=='zh')return
  // Both sectors see the sand outline. Only the sector owning the
  // original centre draws the two seats and their four ground anchors.
  ;(tile.playAreas??=[]).push(f)
  if(!tile.owns(p))return true
  const q=basis(p,u),m=tile.base
  let head=tile.h(p)+3
  for(const x of sides)for(const z of sides)head=Math.max(head,tile.h(q(x*2.5,z))+2.949)
  const point=(x,h,z)=>at(q(x,z),head+h)
  const style=styles[yard?3:hash(f.id,tile.seed)%3]
  const g={tile,m,n:tile.near,q,point,u,head,...style}
  m.beam(point(-2.5,0,0),point(2.5,0,0),.092,style.paint,T.enamel,8)
  for(const s of sides){
    support(g,s)
    seat(g,s)
  }
  style.crest(g)
  return true
}
