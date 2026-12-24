import {add,at,dist,hash,scale} from './geo.js'
import {T} from './surfaces.js'
import {rectangle} from './venues/structure.js'
import {pointedHead,roseWindow,stoneWindow} from './shire-church-stonework.js'
import {drawTower,parishTower} from './shire-church-tower.js'
import {parishBays,parishOpenings} from './shire-church-bays.js'

export {parishGround} from './shire-church-yard.js'

const lead=0x424b4a,bronze=0x987035,slab=0x90846d
const panes=[[0x495777,0xa67249,0x6e3438,0x3e615f],[0x6e875d,0x415d72,0x673b37,0xd0a852],
  [0x733c3e,0x36596e,0xb07a42,0x508282]]
const stone=[0xbaab8d,0xb9ad97,0xaa9e82,0xc3b79e]
const stoneRoofs=[0x716957,0x615e53,0x706957,0x5e5f56]

function colour(tag,choices,seed){
  return /^#[\da-f]{6}$/i.test(tag)?Number.parseInt(tag.slice(1),16):choices[seed%choices.length]
}

// This moulding follows the sloped edge of the actual supporting panels.
// At the ridge, keep each half-round stone joint transverse to the nave.
function ridge(tile,plan,part,y){
  const {left,right,ps,u,rise}=part,m=tile.base,n=tile.near
  const c=plan.finish.gable,a=at(left,y+rise),b=at(right,y+rise)
  m.beam(a,b,.168,scale(c,.926),T.slab,8,.168,'both')
  const span=dist(left,right),cuts=Math.ceil(span/1.06)
  for(let i=1;i<cuts;i++){
    const d=span*i/cuts
    const p=t=>at(add(left,u,t),y+rise)
    n.beam(p(d-.013),p(d+.013),.176,scale(c,.72),T.slab,8)
  }
  for(const [point,end] of [[ps[0],a],[ps[3],a],[ps[1],b],[ps[2],b]])
    m.beam(at(point,y),end,.177,c,T.dressedStone,5)
}

// Keep all the stone on the solid piers between actual door and glass
// cuts. The lower section has a broad foot and two weathered set-offs.
function buttress(tile,wall,x,b,depth,trim,c){
  const {q,u,y,top}=wall,{base:m,near:n}=tile
  const foot=Math.min(y-.19,tile.h(q(x,depth))-.21)
  const stages=[[foot,1,1],[y+2.152,.872,.79],[y+4.263,.769,.562],[top-.317,.598,.272]]
  const point=(i,sign,h)=>at(q(x+sign*b*stages[i][1]/2,depth*stages[i][2]),h)
  m.box(q(x,depth*.507),foot,b+.131,y+.67-foot,depth+.105,scale(c,.836),T.limestone,u)
  m.box(q(x,depth*.514),y+.586,b+.152,.127,depth+.124,trim,T.slab,u)
  for(let i=0;i<stages.length-1;i++){
    const [lo,w,d]=stages[i],end=stages[i+1][0],hi=end-.337
    if(hi<=lo)continue
    const heel=i?lo:y+.684
    m.box(q(x,d*depth*.5),heel,b*w,hi-heel,d*depth,scale(c,1.036),T.limestone,u)
    const lip=d*depth+.049
    m.wall(q(x-b*w*.5,lip),q(x+b*w*.5,lip),hi-.194,.075,scale(c,.582),T.slab)
    n.box(q(x,d*depth*.523),hi-.124,b*w+.084,.115,d*depth+.095,trim,T.dressedStone,u)
    m.quad(point(i,-1,hi),point(i,1,hi),point(i+1,1,end),point(i+1,-1,end),trim,T.slab)
    for(const sign of [-1,1]){
      const back=h=>at(q(x+sign*b*w*.5,.004),h)
      n.quad(back(hi),point(i,sign,hi),point(i+1,sign,end),back(end),trim,T.slab)
    }
  }
  m.box(q(x,.176*depth),top-.323,b*.647,.207,depth*.376,trim,T.dressedStone,u)
  tile.solid(q(x,.06),q(x,depth-b*.5+.052),foot,top-foot-.29,null,b*.5+.056)
}

// At the west wall the tower piers do not always fall exactly above
// a pier of the nave. Spring from that pier and spread to the true
// bearing of each corner above the window heads.
function corbel(m,wall,tower,x,trim){
  const {q,u,len,top}=wall,{s,width}=tower
  const a=len/2+Math.sign(x-len/2)*(width*.5-.158*s)
  const sole=(i,z)=>at(q(x+i*.218,z),top-.31)
  const crown=(i,z)=>at(q(a+i*.596*s,z),top-.085*s)
  const lip=.585*s
  m.quad(sole(-1,.379),sole(1,.379),crown(1,lip),crown(-1,lip),trim,T.slab)
  for(const i of [-1,1])
    m.quad(sole(i,.023),sole(i,.379),crown(i,lip),crown(i,.023),trim,T.slab)
  m.box(q(a,.27*s),top-.112*s,1.228*s,.146*s,.673*s,trim,T.dressedStone,u)
}

function portal(tile,wall,hall,name){
  const {q,u,y,mid,dw,flip,dy}=wall,{base:m,near:n}=tile
  const {trim}=hall.finish,oak=0x522f1c,ink=0x19363c
  const column=dw*.5+.149
  for(const sign of [-1,1]){
    const x=mid+column*sign
    m.box(q(x,.174),y-.09,.158,2.666,.326,trim,T.dressedStone,u)
    n.box(q(x,.186),y+2.32,.171,.209,.371,scale(trim,.85),T.slab,u)
    n.box(q(x,.33),y+.057,.071,2.348,.078,slab,T.slab,u)
    n.beam(at(q(x,.3),y+2.384),at(q(x,.592),y+2.384),.028,lead,T.metal,5)
    n.box(q(x,.534),y+2.078,.126,.252,.126,0xf1c889,T.light,u)
    for(const z of [2.031,2.329])n.box(q(x,.534),y+z,.169,.048,.172,lead,T.metal,u,true)
    for(const offset of [-.062,.062])
      n.box(q(x+offset,.601),y+2.078,.019,.256,.022,lead,T.metal,u)
  }
  const h=Math.min(1.324,dy-.982)
  pointedHead(m,n,q,mid,y+2.556,dw+.185,h,trim,oak,.139,.38)
  const span=dw+.064
  m.box(q(mid,.223),y+2.544,span+.087,.268,.106,bronze,T.brass,u,true)
  m.panel(q(mid,.289),u,y+2.562,span,.226,ink,T.enamel)
  if(name)tile.label(q(mid,.294),u,y+2.566,span-.03,.214,name,ink,flip,{ink:0xf3d995})
  const p=q(mid,.187)
  n.box(p,y+2.589+h*.32,.064,.487*h,.093,bronze,T.brass,u)
  n.box(p,y+2.589+h*.615,.321,.052,.108,bronze,T.brass,u)

  // Stone shoulders carry a gabled slate canopy over the porch. The
  // timber lining stays above a fully open leaf and its visitor.
  const half=Math.min(1.437,mid-.038,wall.len-mid-.038)
  const eave=y+3.14,apex=y+4.568
  const pt=(x,z,h)=>at(q(mid+x,z),h)
  for(const i of [-1,1]){
    const dx=half*i
    const slope=(a,b,h)=>m.quad(pt(dx,a,eave+h),pt(dx,b,eave+h),pt(0,b,apex+h),pt(0,a,apex+h),
      h===0?scale(hall.finish.roof,.712):oak,h===0?T.stoneTile:T.boards,1.134,2.007)
    slope(.014,1.137,0)
    slope(.014,1.137,-.136)
    m.beam(pt(dx,1.148,eave-.037),pt(0,1.148,apex-.037),.112,trim,T.dressedStone,5)
    m.box(q(mid+dx,.579),eave-.153,.168,.17,1.176,scale(trim,.886),T.dressedStone,u,true)
    const a=(dw*.5+.288)*i
    m.beam(pt(a,.094,y+2.461),pt(a,.917,eave-.206),.106,oak,T.wood,4)
    m.beam(pt(a,.927,eave-.216),pt(0,.927,apex-.14),.109,oak,T.wood,4)
  }
  m.beam(pt(0,.055,apex),pt(0,1.245,apex),.12,trim,T.slab,7,.133,'both')
  n.box(q(mid,1.158),apex+.052,.074,.594,.092,bronze,T.brass,u)
  n.box(q(mid,1.158),apex+.404,.357,.069,.085,bronze,T.brass,u)
}

function churchWall(tile,f,hall,wall,name){
  const {q,u,top,y,len,front,mid,dw,windows}=wall
  const {width}=hall.tower,{trim,c}=hall.finish
  const {end,west,piers,bays}=parishBays(hall,wall)
  const m=tile.base,n=tile.near
  if(west){
    const {x,s,bed}=hall.tower
    tile.obstacle(add(hall.p,hall.u,x),hall.u,width,width,top,bed+1.78*s)
  }
  const runs=front?[[0,mid-dw/2-.145],[mid+dw/2+.145,len]]:[[0,len]]
  for(const [a,b] of runs){
    if(b-a<.1)continue
    const centre=(a+b)/2
    m.box(q(centre,.053),y-.185,b-a,.691,.176,scale(c,.762),T.limestone,u)
    n.box(q(centre,.098),y+.499,b-a,.077,.199,trim,T.slab,u)
  }
  m.box(q(len*.5,.054),top-.168,len+.192,.185,.196,trim,T.dressedStone,u)
  if(!end){
    m.box(q(len*.5,.181),top-.116,len+.271,.098,.139,lead,T.metal,u,true)
    n.box(q(len*.5,.227),top-.075,len+.265,.02,.083,scale(lead,1.36),T.metal,u)
  }
  for(const {x,b,corner,tower} of piers){
    buttress(tile,wall,x,b,corner?.787:tower?1.265:1.077,trim,c)
    if(tower)corbel(m,wall,hall.tower,x,trim)
  }
  for(const bay of bays)
    stoneWindow(tile,wall,bay,windows.filter(a=>a.k===bay.k),trim)
  if(end&&!west)roseWindow(tile,q,len*.5,top+hall.rise*.369,hall.rise*.231,trim,hall.panes)
  if(front)portal(tile,wall,hall,name)
}

// Use the existing hall hook so elevations, the nave and the player's
// hinged door all come from the same building as the other public halls.
export function parishChurch(world,f,plan){
  const t=f.tags
  if(t['elsewhere:village']!=='english'||t.building!=='church'||t.religion!=='christian'||
    t.amenity!=='place_of_worship'||t.denomination&&t.denomination!=='anglican'||
    t['building:material']&&t['building:material']!=='stone'||t['roof:material']&&t['roof:material']!=='stone'||
    f.ghost||f.abbey||f.isle||f.campus||f.port||f.hydro||f.polder||f.airportId||f.split||f.wing||
    f.propertyId||t.historic||t['elsewhere:fabric']||
    !plan.rise||plan.inset||plan.shell||plan.parts)return
  const frame=rectangle(f)
  if(!frame||frame.w<frame.d*1.4||frame.d<3.2)return
  const seed=hash(f.id+'/parish',world.s)
  const c=colour(t['building:colour'],stone,seed),roof=colour(t['roof:colour'],stoneRoofs,seed>>>5)
  const trim=scale(c,1.104)
  const tower=parishTower(frame,seed,plan.rise)
  const hall={...frame,id:'shireChurch',rise:plan.rise,tower,front:churchWall,openings:parishOpenings,
    panes:panes[(seed>>>8)%panes.length],finish:{c,tex:T.limestone,roof,trim},
    // The name goes on the tympanum above the entrance.
    notice(){}}
  plan.main=plan.accent=plan.utility=undefined
  plan.colour=roof
  plan.finish={colour:roof,skin:T.stoneTile,gable:c,ridge}
  hall.model={draw(k){
    drawTower(k,hall)
    const x=-tower.sign*(k.w*.5-.164)
    k.block(x,0,k.rise,.152,.146,1.013,trim,T.dressedStone)
    k.block(x,0,k.rise+.578,.195,.663,.14,trim,T.dressedStone)
  }}
  return hall
}
