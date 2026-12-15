import {add,at,basis,dir,dist,dot,lerp,normal,scale,sub,TAU} from './geo.js'
import {T} from './mesh.js'
import {tree} from './flora.js'
import {archProfile,blossoms,hangingLamp} from './medina.js'

const sandstone=0xd9b992,limestone=0xefd6b0,walnut=0x573326,brass=0xbb863e
const cloth=[0xe4b572,0xc78646,0xe9cba4,0xb95d37,0xce9366]
const indigo=[0x184d7b,0x136673,0x123e71,0x206073]
const dye=[0x85202c,0x5f1e34,0x154564,0x7e2f25]
export const merchants={
  grocery:'سوق البهارات',bakery:'خبز التنور',florist:'زهور الياسمين',books:'دار القمر',
  clothes:'دار النسيج',coffee:'قهوة السهر',hardware:'سوق النحاس',electronics:'راديو الأيام'
}

// A tiled spandrel has one continuous UV projection from the impost to
// the keystone. This keeps the glazed pattern aligned around the arch.
function spandrel(m,q,u,y,z,s,tone){
  const n=normal(u),axis=[n[0]*s,0,n[1]*s]
  const vertex=(x,h)=>m.vertex(at(q(x,z),y+h),axis,x*3,h*3,T.azulejo,tone)
  const corner=vertex(3.09,3.96)
  let prev=vertex(3.09,0)
  for(const [dx,h] of archProfile){
    const next=vertex(dx*2.835,h*3.345)
    m.indices.push(corner,prev,next)
    prev=next
  }
  m.indices.push(corner,prev,vertex(0,3.96))
}

function lookout(tile,p,u,y,paint){
  const m=tile.base,n=tile.near,stone=0xe5caa5
  m.pole(p,y,1.72,1.089,stone,T.plaster,8,1.089,false)
  m.pole(p,y+1.69,.16,1.237,limestone,T.ashlar,8,1.27,false)
  for(let i=0;i<8;i++){
    const out=dir(TAU*(i+.5)/8),pan=normal(out),a=add(p,out,1.019)
    m.panel(a,pan,y+.04,.659,1.129,0x553b2c,T.wood)
    m.panel(add(a,out,.021),pan,y+1.02,.798,.519,limestone,T.arch)
    n.panel(add(a,out,.038),pan,y+.027,.596,1.214,0x977455,T.screen,3,5)
  }
  const rings=[[1.84,1.171],[2.193,1.156],[2.586,1.011],[2.903,.772],[3.17,.416],[3.246,.062]]
  for(let i=1;i<rings.length;i++){
    const [a,b]=rings[i-1],[h,r]=rings[i]
    m.pole(p,y+a,h-a,b,paint,T.plaster,12,r,false)
  }
  m.pole(p,y+3.208,.731,.118,brass,T.brass,6,.024)
  n.pole(p,y+3.394,.143,.139,brass,T.brass,6,.159)
  m.box(p,y-.117,2.398,.157,2.398,sandstone,T.ashlar,u)
}

// On broad approaches the arch meets stepped garden walls. A planter is
// fitted only when the same market plan kept a full recess free beside it.
function flank(tile,gate,side,y,city,theme){
  const {p,u,end}=gate,q=basis(p,u),m=tile.base,n=tile.near
  const x=side*5.686,a=q(x,0)
  if(Math.abs(tile.h(a)-y)>.53)return
  const garden=side===end
  const h=garden?.689:3.857
  m.box(a,y-.659,2.788,h+.66,1.898,sandstone,T.ashlar,u)
  m.box(a,y+h-.021,2.907,.133,2.096,limestone,T.ashlar,u,true)
  // Keep the buried part of the foundation out of the step height.
  // The garden's soil is just above the stone coping.
  if(garden)tile.obstacle(a,u,2.907,2.096,y+h+.129-1.25,1.25)
  else tile.obstacle(a,u,2.907,2.096,y-.659,h+.771)
  if(garden){
    m.box(a,y+h+.09,2.548,.039,1.699,0x513924,T.grass,u)
    if(!city.frozen)tree(tile,q(x+side*.398,0),gate.id+'/garden',9.6+theme*.69,'garden',true)
    for(const face of [-1,1]){
      m.panel(q(x,face*.962),u,y+.076,2.334,.454,indigo[theme],T.azulejo,5,1)
      n.panel(q(x,face*.673),u,y+.712,2.427,.674,0x57722e,T.leaf)
      if(!city.frozen)blossoms(n,q,u,x,face*1.054,y+1.179,2.125,.761)
    }
  }else{
    for(let i=0;i<3;i++){
      const width=2.049-.702*i
      m.box(q(side*(4.148+width*.5),0),y+h+.074+i*.51,width,.534,1.814,limestone,T.ashlar,u)
    }
    for(const face of [-1,1]){
      const s=face*1.034
      m.box(q(x,s),y+3.433,1.747,.082,.146,walnut,T.wood,u)
      m.panel(q(x,face*1.125),u,y+1.13,1.463,2.315,dye[(theme+1)%4],T.rug)
      m.box(q(x,s),y+.38,2.603,.14,.168,limestone,T.ashlar,u)
      if(!city.frozen)blossoms(n,q,u,x+side*.721,face*1.147,y+h+.149,1.052,1.841)
    }
  }
}

export function marketGate(tile,gate,theme,city){
  const {p,u,end}=gate,q=basis(p,u),m=tile.base,n=tile.near
  const y=tile.h(p),spring=y+3.103,top=spring+3.96
  const paint=indigo[theme],watch=end===1
  const tower=[4,-4,0][(theme+city.key)%3]
  // Span the real opening with a masonry barrel. Only the two abutments
  // touch the ground. The centre keeps nearly five metres of clear passage.
  for(const side of [-1,1]){
    const centre=q(side*3.41,0)
    if(Math.abs(tile.h(centre)-y)>.61)return
  }
  for(const side of [-1,1]){
    const centre=q(side*3.41,0)
    m.box(centre,y-.71,1.82,3.814,2.087,sandstone,T.ashlar,u)
    m.box(centre,y-.471,1.968,.896,2.234,limestone,T.ashlar,u)
    m.box(centre,spring-.317,1.938,.319,2.206,limestone,T.ashlar,u,true)
    m.box(q(side*3.705,0),spring,1.23,3.961,2.087,sandstone,T.ashlar,u)
    tile.obstacle(centre,u,1.968,2.234,y-.71,7.773)
    const point=(i,d,z)=>{
      const [dx,h]=archProfile[i]
      return at(q(dx*side*(2.504+d),z),spring+h*(3.014+d))
    }
    for(let k=0;k<archProfile.length-1;k++){
      m.quad(point(k,0,-1.216),point(k,0,1.216),point(k+1,0,1.216),point(k+1,0,-1.216),
        k%2?0xac8867:0xc6a684,T.ashlar,1.1,.32)
      for(const face of [-1,1]){
        const z=face*1.216
        m.quad(point(k,0,z),point(k,.331,z),point(k+1,.331,z),point(k+1,0,z),
          k%2?sandstone:limestone,T.plaster)
        m.quad(point(k,.331,z),point(k,.331,face*1.033),point(k+1,.331,face*1.033),point(k+1,.331,z),sandstone,T.ashlar)
      }
    }
    for(const face of [-1,1]){
      spandrel(m,(x,z)=>q(side*x,z),u,spring,face*1.048,-side,paint)
      m.panel(q(side*3.09,face*1.062),u,spring-.019,.117,3.992,limestone,T.ashlar)
      m.panel(q(side*3.714,face*1.057),u,y+.464,.912,2.228,paint,T.azulejo,3,7)
      const flag=side===face
      if(flag){
        m.box(q(side*3.7,face*1.184),spring+2.796,1.311,.069,.184,walnut,T.wood,u)
        m.panel(q(side*3.7,face*1.252),u,spring+.293,1.012,2.505,dye[(theme+2)%4],T.rug)
      }else if(!city.frozen)blossoms(n,q,u,side*3.676,face*1.31,spring+3.964,1.626,3.127)
      m.box(q(side*2.917,face*1.39),spring-.029,.07,.069,.67,walnut,T.wood,u,true)
      hangingLamp(tile,q(side*2.917,face*1.696),u,spring-.962,1.74)
    }
  }
  if(city.name){
    const name=city.name.startsWith('سوق ')?city.name:'سوق '+city.name
    const span=Math.min(5.04,1.041+name.length*.184)
    for(const face of [-1,1]){
      m.box(q(0,face*1.118),top-.568,span+.113,.486,.169,brass,T.brass,u,true)
      tile.label(q(0,face*1.218),u,top-.524,span,.392,name,0x17384b,face,{rtl:true,ink:0xffdfa9})
    }
  }
  m.box(p,top-.025,8.707,.426,2.184,sandstone,T.ashlar,u)
  m.box(p,top+.386,8.883,.134,2.271,limestone,T.ashlar,u,true)
  for(let i=-6;i<=6;i++){
    if(watch&&Math.abs(i-tower)<2)continue
    const a=q(i*.682,0)
    m.box(a,top+.491,.482,.35,2.118,sandstone,T.ashlar,u)
    n.box(a,top+.839,.361,.112,2.017,limestone,T.ashlar,u)
  }
  for(const side of gate.flanks)flank(tile,gate,side,y,city,theme)
  if(watch)lookout(tile,q(tower*.682,0),u,top+.49,city.port?0x387d72:0xcbac8b)
  tile.shadows.push([p,5.16,1.97,Math.atan2(u[1],u[0])])
}

// Dress the same posts, counters and loot containers as the other markets.
export function souqStall(tile,node,y,index){
  const {p,u,seller}=node,q=basis(p,u),m=tile.base,n=tile.near
  const canvas=cloth[index%cloth.length],rug=dye[(index+1)%4]
  const parcel=seller==='books'||seller==='clothes'||seller==='hardware'
  for(const s of [-1,1]){
    const x=s*2.033
    m.box(q(x,0),y+2.716,.113,.118,3.872,walnut,T.wood,u,true)
    m.box(q(x,0),y+2.81,.111,.787,.124,walnut,T.wood,u,true)
    m.box(q(0,s*1.84),y+2.71,4.741,.102,.086,walnut,T.wood,u,true)
    const point=(x,t)=>at(q(x,s*t*1.979),y+3.52-.694*t-.246*4*t*(1-t)-.065*(1-x*x/5.76))
    for(let i=-2;i<2;i++){
      const l=i*1.2,r=l+1.2
      for(let j=0;j<4;j++){
        const a=j*.25,b=a+.25
        m.quad(point(l,a),point(r,a),point(r,b),point(l,b),scale(canvas,i%2?.966:1),T.cloth,1,.5)
      }
      for(let j=0;j<2;j++){
        const a=l+j*.6
        const edge=t=>at(q(a+.3*t,s*1.98),y+(t===1?2.331:2.482))
        for(let t=0;t<2;t++){
          const x=a+.3*t
          n.quad(edge(t),edge(t+1),point(x+.3,1),point(x,1),canvas,T.cloth)
        }
      }
    }
    if(parcel&&s===(index%2?1:-1)){
      const r=q(x,0)
      m.panel(r,normal(u),y+.362,1.217,2.373,dye[(index+3)%4],T.rug)
    }
    m.box(q(s*1.917,-1.736),y+2.667,.067,.075,.821,walnut,T.wood,u)
    hangingLamp(tile,q(s*1.917,-2.097),u,y+1.997,1.28)
  }
  m.box(p,y+3.432,4.908,.116,.127,walnut,T.wood,u)
  m.panel(q(0,-1.405),u,y+.034,3.713,.96,rug,T.rug)
  for(let j=0;j<3;j++){
    const x=(j-1)*1.05
    m.panel(q(x,-1.419),u,y+.117,.903,.863,dye[(index+j)%4],T.rug)
  }
  if(parcel){
    m.box(q(0,1.179),y+2.589,4.176,.096,.088,walnut,T.wood,u)
    for(let j=0;j<4;j++){
      const x=(j-1.5)*.831
      m.panel(q(x,1.122),u,y+.697,.807,1.937,dye[(index+j)%4],T.rug)
    }
  }
}

function brassware(n,p,y,girth,c){
  const rings=[[0,.74],[.169,.542],[.36,1.29],[1.416,1.009],[1.723,.496],[2.047,.423],[2.17,.734]]
  for(let i=1;i<rings.length;i++){
    const [h,a]=rings[i-1],[top,b]=rings[i]
    n.pole(p,y+h*girth,(top-h)*girth,a*girth,i===3?c:brass,T.brass,7,b*girth,false)
  }
}

export function merchantGoods(tile,node,h){
  const {p,u,seller}=node,q=basis(p,u),n=tile.near
  if(seller==='grocery'){
    const tones=[0xb66825,0xc63918,0xe6ab1e,0x8b5122,0x687731]
    for(let j=0;j<5;j++){
      const a=q((j-2)*.696,-.936)
      n.pole(a,h,.183,.173,0x9d6131,T.wood,8,.313,false)
      n.pole(a,h+.176,.045,.317,brass,T.brass,8,.314,false)
      n.pole(a,h+.217,.222+.027*(j%3),.298,tones[j],T.plaster,9,.044)
    }
  }else if(seller==='hardware'){
    for(let j=0;j<6;j++){
      const a=q((j-2.5)*.558,j%2?-.844:-1.078)
      brassware(n,a,h,.143+.037*(j%3),j%2?0xb98541:0x71462f)
    }
  }else if(seller==='clothes'){
    for(let i=0;i<5;i++){
      const x=(i-2)*.703
      for(let j=0;j<2+(i%3);j++){
        const z=-1.053+j%2*.136
        n.box(q(x,z),h+.122*j,.623,.131,.582,dye[(i+j)%4],T.cloth,u)
        n.panel(q(x,z-.301),u,h+.122*j,.594,.127,dye[(j+i+1)%4],T.rug)
      }
    }
  }else return false
  return true
}

// A cloth crossing is tied to two *existing* facing stalls. Keep the clock,
// gates, festoons and clear passage beneath it unobstructed.
export function sailAcross(tile,plan,node,gates,theme){
  if(node.row!==1||node.group!==-1)return
  const {u,p}=node
  const other=plan.nodes.find(n=>n.type==='stall'&&n.row===-1&&Math.abs(dot(u,sub(n.p,p)))<.2)
  if(!other||dist(p,other.p)>25)return
  if(gates.some(g=>Math.abs(dot(u,sub(g.p,p)))<4.11))return
  const x=Math.abs(dot(u,sub(plan.p,p)))
  if(x>10.6||x<(plan.kind==='clock'?8.76:5.63))return
  const m=tile.base
  const corners=[]
  for(const base of [p,other.p]){
    const y=tile.h(base)
    for(const sign of [-1,1]){
      const a=add(base,u,sign*2.032)
      const h=y+4.873+(sign===node.group?.56:0)
      m.pole(a,y+3.462,h-y-3.319,.051,walnut,T.wood,5)
      corners.push({a,h})
    }
  }
  const sheet=(side,t)=>{
    const a=corners[side],b=corners[side+2]
    return at(lerp(a.a,b.a,t),a.h+(b.h-a.h)*t-4*t*(1-t)*(side===0?1.294:.993))
  }
  const c=cloth[theme%3]
  for(let j=0;j<10;j++){
    const a=j/10,b=a+.1
    m.quad(sheet(0,a),sheet(1,a),sheet(1,b),sheet(0,b),c,T.cloth,2,.83)
  }
}
