import {add,at,basis,normal,random,hash,scale,TAU} from './geo.js'
import {displayFor} from './stock/displays.js'
import {kneadingBench} from './bakery/bench.js'
import {items} from './items.js'
import {drawDisplay,hasDisplayModel} from './display-models.js'
import {counterModel,putOnCounter} from './item-models/counter.js'
import {householdFinds,household} from './households.js'
import {T} from './mesh.js'
import {interiorNotice} from './interior-notices.js'
import {surfaces} from './furnishings.js'
import {chairFrame,diningDepth,diningOffset} from './fitted-seats.js'

const paper=0xe2d2ac,cream=0xd7c9ab,brass=0xb59054,dark=0x28302e,steel=0x787e77,red=0xa33623
// Thin glaze, dials and curved lids only need a front face. Share the
// perimeter vertices and use a flat normal, including on metallic rims.
function disc(m,center,r,c,t,n,u,v,normal){
  const start=m.n
  for(let i=0;i<n;i++){
    const a=Math.cos(TAU*i/n),b=Math.sin(TAU*i/n)
    m.vertex([center[0]+r*(a*u[0]+b*v[0]),center[1]+r*(a*u[1]+b*v[1]),center[2]+r*(a*u[2]+b*v[2])],normal,.5+a*.5,.5+b*.5,t,c)
    if(i>=2)m.indices.push(start,start+i-1,start+i)
  }
}
const north=[0,0,-1],west=[-1,0,0],up=[0,1,0]
// The small props share the same local coordinates as their supporting
// surface, including its rotation. Use the same frame for pickup tests.
function surface(m,f,y,r){
  let {u,p:origin}=f
  if(r){
    const a=r(-.077,.077)
    origin=basis(origin,u)(r(-.091,.091),r(-.023,.023))
    u=add([u[0]*Math.cos(a),u[1]*Math.cos(a)],normal(u),Math.sin(a))
  }
  const p=basis(origin,u),v=normal(u)
  const axis=a=>a?add([u[0]*Math.cos(a),u[1]*Math.cos(a)],v,Math.sin(a)):u
  return {
    point:p,
    goods:(id,x,z,compact)=>putOnCounter(m,p(x,z),u,y,id,compact),
    raised:h=>surface(m,{p:origin,u},y+h),
    triangle:(x,z,b,w,h,c)=>m.tri(at(p(x-w/2,z),y+b),at(p(x+w/2,z),y+b),at(p(x,z),y+b+h),c),
    box:(x,z,b,w,h,d,c,t,a)=>m.box(p(x,z),y+b,w,h,d,c,t,axis(a)),
    flat:(x,z,b,w,d,c,t,a)=>m.flat(p(x,z),axis(a),y+b,w,d,c,t),
    face:(x,z,b,w,h,c,t)=>m.panel(p(x,z),u,y+b,w,h,c,t),
    notice:(x,z,b,w,h,c)=>interiorNotice(m,p(x,z),u,y+b,w,h,c),
    pole(x,z,b,h,r,c,t=T.solid,n=8,end=r){
      const q=p(x,z)
      if(h>.014)m.pole(q,y+b,h,r,c,t,n,end,false)
      disc(m,at(q,y+b+h),end,c,t,n,north,west,up)
    },
    badge:(x,z,b,r,c,t=T.solid,n=10)=>disc(m,at(p(x,z),y+b),r,c,t,n,at(u,0),up,at(v,0)),
    rod:(x,z,b,X,Z,B,r,c,t=T.metal,n=5,cap=false,end=r)=>m.beam(at(p(x,z),y+b),at(p(X,Z),y+B),r,c,t,n,end,cap),
    leaf:(x,z,b,X,Z,B,dx,dz,c)=>m.tri(at(p(x,z),y+b),at(p(X,Z),y+B),at(p(x+dx,z+dz),y+b+.08),c,T.cloth)
  }
}

export function floorDisplay(m,id){
  drawDisplay(surface(m,{p:[0,0],u:[1,0]},0),id,0,0)
}

function mug(s,x,z,c){
  s.pole(x,z,0,.109,.044,c,T.slab,9,.055)
  s.pole(x,z,.106,.009,.056,cream,T.metal,9)
  s.pole(x,z,.115,.002,.048,0x492b1d,T.solid,9)
  for(const b of [.024,.084])s.box(x+.066,z,b,.049,.013,.015,c)
  s.box(x+.086,z,.031,.014,.061,.015,c)
}
function placeSetting(s,x,z,c){
  s.flat(x,z,.003,.417,.319,c,T.knit)
  s.pole(x-.035,z,.004,.021,.112,cream,T.slab,12,.143)
  s.pole(x-.035,z,.025,.005,.121,c,T.solid,12)
  s.pole(x-.035,z,.03,.003,.113,paper,T.solid,12)
  s.rod(x+.139,z+.096,.008,x+.158,z-.057,.008,.008,steel)
  s.pole(x+.161,z-.077,.004,.012,.022,steel,T.metal)
}
function hardbacks(s,x,z,c,r){
  for(let i=0;i<3;i++){
    const b=i*.053,a=r(-.165,.165),cover=i===1?c:i===2?0x73523a:dark
    s.box(x,z,b,.247,.052,.321,cover,T.cloth,a)
    s.box(x,z,b+.006,.25,.037,.324,cream,T.cloth,a)
    if(i===2)s.flat(x,z,.16,.152,.089,brass,T.solid,a)
  }
}
function correspondence(s,x,z,c){
  s.flat(x,z,.003,.447,.279,c,T.cloth)
  for(const side of [-1,1]){
    const cx=x+side*.105
    s.box(cx,z,.004,.205,.018,.259,paper,T.cloth)
    for(let i=0;i<6;i++)s.flat(cx-.011,z-.088+i*.027,.024,.153-(i%3)*.023,.004,0x6c6452)
  }
  s.flat(x+.142,z+.111,.025,.019,.113,red)
  s.rod(x-.114,z+.067,.031,x+.025,z-.113,.031,.007,brass)
}
function travel(s,x,z,c,empty){
  // A folded road map and a leather-bodied camera.
  s.flat(x,z,.003,.586,.379,0xd7c29b,T.cloth)
  for(let i=-1;i<=1;i++)s.flat(x+i*.143,z,.005,.005,.379,0x937256)
  for(let i=0;i<5;i++)s.flat(x-.216+i*.104,z-.093+i%2*.129,.006,.077,.118,i%2?0x92a279:0xa2ae83)
  s.flat(x,z,.007,.548,.014,0x57807f,T.solid,.26)
  const stops=[[-.271,.128],[-.128,.09],[-.06,-.049],[.041,-.082],[.17,.032],[.236,-.131]]
  for(let i=1;i<stops.length;i++){
    const [a,b]=stops[i-1],[d,e]=stops[i]
    s.flat(x+(a+d)/2,z+(b+e)/2,.009,Math.hypot(d-a,e-b),.01,red,T.solid,Math.atan2(e-b,d-a))
    s.pole(x+d,z+e,.009,.004,.014,red,T.solid,6)
  }
  if(empty)return
  const cx=x+.362,cz=z-.079
  s.box(cx,cz,0,.224,.118,.11,dark,T.cloth)
  s.box(cx,cz,.104,.228,.026,.113,steel,T.metal)
  s.box(cx,cz,.127,.066,.023,.069,dark)
  s.pole(cx-.078,cz,.128,.016,.019,brass,T.metal)
  s.rod(cx,cz+.05,.065,cx,cz+.122,.065,.058,dark,T.metal,10)
  s.rod(cx,cz+.119,.065,cx,cz+.138,.065,.059,brass,T.metal,10)
  s.badge(cx,cz+.138,.065,.059,brass,T.metal)
  s.badge(cx,cz+.14,.065,.048,dark,T.glass)
  s.badge(cx-.014,cz+.142,.078,.017,c,T.glass)
}
function radio(s,x,z,c){
  s.box(x,z,0,.37,.213,.136,0x503423,T.wood)
  s.face(x,z+.07,.017,.337,.179,c,T.cloth)
  for(let i=0;i<8;i++)s.face(x-.071,z+.073,.044+i*.016,.151,.008,dark)
  s.face(x+.091,z+.073,.109,.124,.048,paper)
  s.face(x+.116,z+.076,.11,.007,.044,red)
  for(const side of [-1,1]){
    s.rod(x+.091+side*.038,z+.067,.058,x+.091+side*.038,z+.092,.058,.024,brass,T.metal,8)
    s.badge(x+.091+side*.038,z+.092,.058,.024,brass,T.metal,8)
    s.box(x+side*.097,z,.211,.014,.049,.021,dark)
  }
  s.box(x,z,.253,.206,.014,.021,dark)
  s.rod(x-.137,z-.041,.21,x-.235,z-.039,.406,.006,steel)
}
function flowers(s,x,z,c,r){
  s.pole(x,z,0,.182,.081,0x975339,T.slab,9,.127)
  s.pole(x,z,.156,.037,.139,0xb3714e,T.slab,9)
  s.pole(x,z,.191,.006,.117,0x36291c,T.solid,9)
  for(let i=0;i<9;i++){
    const a=i*TAU/9,X=x+Math.cos(a)*.153,Z=z+Math.sin(a)*.135
    s.leaf(x,z,.18,X,Z,r(.29,.442),.073*Math.sin(a),-.073*Math.cos(a),r.pick([0x495935,0x718452,0x344e37]))
    if(i%3===0){
      const h=r(.416,.531)
      s.rod(x,z,.18,X,Z,h,.006,0x58693d,T.solid)
      s.pole(X,Z,h-.03,.073,.014,c,T.cloth,7,.043)
      s.pole(X,Z,h+.036,.013,.025,brass,T.solid,6)
    }
  }
}

function kitchen(s,style,r,home){
  const {ink,spot}=style
  // Recessed hob on the left leaves the working tap and basin free.
  s.box(-.828,0,.982,.783,.022,.518,dark,T.metal)
  for(const x of [-1.004,-.651])for(const z of [-.121,.121]){
    s.pole(x,z,1.004,.01,.102,steel,T.metal,10)
    s.pole(x,z,1.014,.007,.083,dark,T.solid,10)
  }
  s.box(-1.004,.355,.254,.612,.376,.035,dark,T.metal)
  s.face(-1.004,.375,.279,.538,.271,0x283733,T.glass)
  s.box(-1.004,.396,.596,.441,.027,.055,steel,T.metal)
  if(!style.sparse&&(!home||r()>.23)){
    const panX=home?r.pick([-1.004,-.651]):-.651
    s.pole(panX,.121,1.021,.132,.127,ink,T.metal,10)
    s.pole(panX,.121,1.153,.033,.141,cream,T.metal,10,.084)
    s.pole(panX,.121,1.186,.037,.029,dark,T.metal)
    for(const i of [-1,1])s.box(panX+i*.152,.121,1.112,.079,.026,.059,dark)
  }
  // The towel folds over the worktop just above the last handle.
  s.flat(1.095,.201,.985,.282,.354,spot,T.plaid)
  s.face(1.095,.378,.81,.282,.176,spot,T.plaid)
  s.face(1.095,.381,.842,.282,.019,cream)
  s.pole(1.089,-.151,.983,.154,.073,ink,T.slab,8,.083)
  for(let i=0;i<5;i++)s.rod(1.089,-.151,1.069,1.089+r(-.104,.111),-.15+r(-.074,.087),r(1.236,1.35),.009,i%2?brass:steel)
}
function magnets(s,style,r){
  const color=style.ink
  s.face(.074,.409,1.443,.222,.323,paper,T.cloth)
  s.face(.074,.411,1.696,.219,.068,color)
  for(let i=0;i<4;i++)for(let j=0;j<5;j++)
    s.face(.002+.036*j,.412,1.48+i*.054,.022,.029,r()<.15?red:0xb5aa8c)
  s.face(-.076,.415,1.046,.207,.224,cream)
  s.face(-.076,.417,1.093,.181,.164,0x569294)
  s.face(-.076,.419,1.093,.181,.06,scale(color,.66))
  s.face(-.056,.421,1.122,.065,.058,0xe2b460)
  s.face(-.056,.423,1.181,.081,.023,red)
  if(style.scene==='radio')s.notice(.202,.411,.711,.246,.354,paper)
  for(const [x,b] of [[.084,1.759],[-.111,1.261]]){
    s.rod(x,.407,b,x,.438,b,.024,style.spot)
    s.badge(x,.438,b,.024,style.spot)
  }
}
// The freezer and lower door open separately. Pin each item to one
// panel and leave the handle strip free even on the narrowest appliance.
function homeMagnets(s,f,style,r){
  const layout=r()
  if(layout<.14)return
  const z=f.d/2+.029,split=f.h*.695
  const pin=(x,y,c)=>{
    s.rod(x,z-.004,y,x,z+.021,y,.018,c)
    s.badge(x,z+.021,y,.018,c)
  }
  if(layout<.32||layout>.83){
    const x=r(-.03,.132),top=f.h-.071,marked=Math.floor(r()*28)
    s.face(x,z,top-.246,.24,.246,paper,T.cloth)
    s.face(x,z+.002,top-.055,.24,.055,style.ink)
    for(let i=0;i<28;i++)
      s.face(x+.031*(i%7-3),z+.003,top-.102-.041*Math.floor(i/7),.019,.024,i===marked?red:0xb5aa8c)
    pin(x,top-.009,style.spot)
    if(layout<.32)return
  }
  const x=r(-.044,.102),top=split-r(.085,.162)
  if(layout<.5){
    // Ruled shopping pad, with a few completed errands struck off.
    const rows=4+Math.floor(r()*4),height=.073+.027*rows
    s.face(x,z,top-height,.163,height,0xeee3bd,T.cloth)
    s.face(x-.049,z+.002,top-height,.002,height,0xc67866)
    for(let i=0;i<rows;i++){
      const y=top-.068-i*.027,w=r(.041,.1)
      s.face(x,z+.002,y,.161,.002,0x809fa0)
      s.face(x-.04+w/2,z+.004,y+.007,w,.008,dark)
      if(r()<.36)s.face(x-.04+w/2,z+.006,y+.01,w+.019,.004,red)
    }
    pin(x-.012,top-.014,style.ink)
  }else if(layout<.71){
    // A child's house drawing.
    s.face(x,z,top-.232,.287,.232,cream,T.cloth)
    s.face(x,z+.002,top-.2,.25,.037,0x849443)
    s.face(x+.021,z+.004,top-.171,.113,.078,0xe2ad52)
    s.triangle(x+.021,z+.006,top-.093,.15,.065,red)
    s.face(x+.039,z+.007,top-.171,.028,.05,style.ink)
    s.face(x-.008,z+.007,top-.142,.029,.027,0x538b9d)
    s.badge(x-.089,z+.006,top-.057,.024,0xecab2f)
    s.face(x-.091,z+.004,top-.18,.012,.052,0x754227)
    s.badge(x-.091,z+.006,top-.126,.031,0x467348)
    pin(x+.096,top-.013,style.spot)
  }else{
    // A print from the coast. Two headlands frame a little white sail.
    const sunset=r()<.5
    s.face(x,z,top-.185,.254,.185,cream)
    s.face(x,z+.002,top-.151,.23,.136,sunset?0xd68c61:0x679ba6)
    s.badge(x-.028,z+.004,top-.048,.021,0xffd478)
    for(const side of [-1,1])s.triangle(x+side*.062,z+.006,top-.113,.106,r(.05,.089),scale(style.ink,.65))
    s.face(x,z+.008,top-.151,.23,.053,0x386572)
    s.triangle(x+.011,z+.01,top-.116,.044,.067,0xf2e5bf)
    s.face(x+.011,z+.012,top-.129,.068,.011,red)
    pin(x-.014,top-.008,style.spot)
  }
}
function workbench(s,scene,c,r){
  if(scene==='auto'){
    s.pole(.386,.012,0,.169,.271,dark,T.slab,14)
    s.pole(.386,.012,.17,.003,.186,steel,T.metal,14)
    s.pole(.386,.012,.173,.003,.112,dark,T.metal,10)
    for(let j=0;j<6;j++)s.pole(.386+Math.cos(j*TAU/6)*.145,.012+Math.sin(j*TAU/6)*.145,.173,.003,.026,dark)
  }else{
    s.box(.453,-.018,0,.581,.206,.328,c,T.metal)
    s.box(.453,-.018,.171,.589,.042,.336,dark,T.metal)
    s.box(.453,-.018,.211,.558,.036,.317,c,T.metal)
    for(const d of [-1,1]){
      s.box(.453+d*.086,-.018,.239,.026,.066,.027,dark)
      s.face(.453+d*.167,.154,.135,.049,.094,brass,T.metal)
    }
    s.box(.453,-.018,.291,.195,.026,.031,dark)
  }
  for(const x of [-.454,-.101]){
    const z=r(-.14,.114)
    s.pole(x,z,0,.201,.116,steel,T.metal,9)
    s.pole(x,z,.036,.117,.117,x<-.25?red:paper,T.slab,9)
    s.pole(x,z,.201,.012,.121,dark,T.metal,9)
  }
}
function linens(s,x,z,c){
  for(let j=0;j<3;j++)s.box(x+.017*j,z,j*.077,.431,.075,.312,j===1?paper:c,j===1?T.knit:T.plaid,.045*j)
}
function dispensary(s,x,z,c){
  s.box(x,z,0,.492,.036,.287,steel,T.metal)
  for(const side of [-1,1]){
    s.pole(x+side*.086,z,.036,.125,.061,0x72462c,T.glass)
    s.pole(x+side*.086,z,.162,.037,.047,paper,T.slab)
    s.face(x+side*.086,z+.063,.064,.091,.073,paper)
    s.face(x+side*.086,z+.065,.089,.041,.016,c)
    s.face(x+side*.086,z+.067,.076,.016,.042,c)
  }
}
function breakfast(s,x,z,ink){
  placeSetting(s,x,z,ink)
  mug(s,x+.292,z-.077,cream)
}

// Only dress seats that survived the final aisle and reach checks. The
// same frame turns the cutlery and the searchable toast towards the diner.
function mealFrames(f){
  const frames=[],q=basis(f.p,f.u)
  for(let i=0;i<(f.chairSlots||f.chairs);i++){
    if(f.chairSlots&&!(f.chairMask&(1<<i)))continue
    const {x,hand}=chairFrame(f,i)
    frames.push({p:q(x,diningOffset(f)+hand*(diningDepth(f)/2-.204)),
      u:hand>0?f.u:[-f.u[0],-f.u[1]],x,hand})
  }
  frames.sort((a,b)=>Math.abs(a.x)-Math.abs(b.x)||b.hand-a.hand)
  if(!frames.length)frames.push({p:q(-.218,0),u:f.u,prep:true})
  return frames
}

function homeMeal(m,f,y,style,empty){
  const [first,second]=mealFrames(f),s=surface(m,first,y)
  if(first.prep){
    s.box(0,0,0,.47,.032,.313,0xa4794e,T.wood,-.045)
    for(let i=0;i<4;i++)s.box(.115,.093-i*.041,.032,.022,.004,.012,cream,T.slab,i)
  }else placeSetting(s,0,0,style.ink)
  mug(s,first.prep?.323:.267,-.085,cream)
  if(f.ledge&&!first.prep&&!style.sparse){
    // Turn the printed notice on the spare half towards the reader.
    s.box(.598,-.116,0,.312,.014,.414,paper,T.cloth,.061)
    s.flat(.603,-.118,.015,.296,.402,cream,T.paper,Math.PI+.061)
  }
  if(!empty){
    s.box(-.035,0,.033,.155,.026,.15,0xbb773b,T.slab,-.13)
    s.box(-.035,0,.059,.142,.012,.143,0xf7b539,T.slab,-.21)
  }
  if(second&&!style.sparse)placeSetting(surface(m,second,y),0,0,style.spot)
}
function market(s,scene,c,r,empty){
  // Old enamel weighing scales with a brass bezel and shallow steel pan.
  s.box(.317,.021,0,.348,.049,.249,dark,T.metal)
  s.box(.317,.021,.049,.279,.24,.167,c,T.metal)
  s.badge(.317,.109,.172,.119,brass,T.metal,14)
  s.badge(.317,.112,.172,.105,paper,T.solid,14)
  for(let i=-3;i<=3;i++)s.badge(.317+Math.sin(i*.62)*.084,.115,.172+Math.cos(i*.62)*.084,.008,dark,T.solid,5)
  s.rod(.317,.116,.172,.262,.116,.218,.006,red,T.solid)
  s.pole(.317,.021,.289,.053,.129,steel,T.metal,12,.189)
  s.pole(.317,.021,.341,.003,.174,0x626f6c,T.metal,12)
  if(scene==='butcher'){
    if(empty)return
    for(let i=0;i<2;i++){
      const x=-.345+i*.072
      s.box(x,0,.113*i,.318,.113,.21,paper,T.cloth)
      s.box(x,0,.113*i,.016,.116,.215,0x945535)
      s.box(x,0,.114*i+.116,.317,.003,.012,0x945535)
    }
    return
  }
  if(scene==='bakery'){
    s.box(-.322,.009,0,.553,.022,.369,steel,T.metal)
    if(empty)return
    for(let j=0;j<3;j++){
      const z=(j-1)*.112
      s.rod(-.544,z,.076,-.09,z,.076,.054,0xb87535,T.slab,8,true)
      for(let i=0;i<5;i++)s.flat(-.492+i*.087,z,.132,.017,.042,0xe0b872,T.cloth,.295)
    }
    return
  }
  // A partly sold tray of windfalls, with a handwritten price card.
  s.box(-.309,0,0,.529,.038,.339,0x75533b,T.wood)
  for(let i=0;i<2;i++)for(const sign of [-1,1]){
    s.box(-.309,sign*.157,.031+i*.067,.526,.057,.021,0xa68558,T.wood)
    s.box(-.309+sign*.25,0,.031+i*.067,.021,.057,.304,0x997543,T.wood)
  }
  for(let j=0;j<2;j++)for(let i=0;i<4;i++)if(!empty&&(r()<.78||j===1&&i===2)){
    const x=-.483+i*.117,z=-.063+j*.121,tint=r.pick([0xa53d2b,0xbb752d,0x82914a])
    s.pole(x,z,.037,.073,.041,tint,T.slab,7,.058)
    s.pole(x,z,.11,.054,.058,tint,T.slab,7,.03)
  }
  s.face(-.216,.171,.064,.129,.085,paper,T.cloth)
  s.face(-.216,.175,.11,.079,.011,c)
}
function lastOrders(s,c,r,empty){
  for(let i=0;i<2;i++){
    const x=i?.317:-.277,z=r(-.094,.089)
    s.flat(x,z,.002,.162,.162,c,T.cloth,r(-.22,.22))
    s.pole(x,z,.003,.161,.046,0x754019,T.glass,9,.063)
    s.pole(x,z,.164,.023,.063,i?0x574536:cream,T.slab,9)
    s.pole(x,z,.187,.003,.056,i?dark:paper,T.solid,9)
  }
  if(empty)return
  s.pole(.044,-.116,0,.196,.054,0x38432d,T.glass)
  s.pole(.044,-.116,.196,.052,.054,0x38432d,T.glass,8,.023)
  s.pole(.044,-.116,.248,.087,.023,0x38432d,T.glass)
  s.face(.044,-.06,.046,.078,.094,paper,T.cloth)
  s.face(.044,-.058,.062,.042,.052,c)
}
function firstTable(s,style,r,empty){
  if(household(s,style,r,empty))return
  const {scene,ink,spot}=style
  if(scene==='grocery'||scene==='bakery'||scene==='butcher')market(s,scene,ink,r,empty)
  else if(scene==='pub')lastOrders(s,ink,r,empty)
  else if(scene==='traveller'||scene==='transit'){
    travel(s,-.075,.027,ink,empty)
    hardbacks(s,-.588,-.051,ink,r)
  }else if(scene==='radio'||scene==='electronics'){
    if(!empty)radio(s,.277,-.084,ink)
    s.flat(-.152,.07,.003,.273,.369,paper,T.paper,-.133)
    mug(s,-.408,-.015,spot)
  }else if(scene==='letters'||scene==='books'||scene==='school'||scene==='laboratory'){
    hardbacks(s,-.469,-.016,ink,r)
    if(!empty)correspondence(s,.059,.094,ink)
    mug(s,.344,-.109,spot)
  }else if(['garden','florist','farm'].includes(scene)){
    flowers(s,-.061,-.09,ink,r)
    if(!empty)flowers(s,.28,.02,spot,r)
    for(let i=0;i<3;i++)s.flat(-.499+i*.105,.108,.004+i*.003,.159,.205,i%2?ink:spot,T.cloth,-.27+i*.16)
  }else if(scene==='medical'){
    if(!empty)dispensary(s,-.293,0,ink)
    correspondence(s,.305,.091,ink)
  }else if(['salon','clothes','hotel','pavilion'].includes(scene)){
    if(!empty)linens(s,-.284,0,ink)
    if(scene==='salon'){
      s.pole(.29,0,0,.02,.136,steel,T.metal)
      s.pole(.29,-.042,.021,.269,.019,steel,T.metal)
      s.rod(.29,-.031,.329,.29,.013,.329,.187,brass,T.metal,15)
      s.badge(.29,.013,.329,.187,brass,T.metal,15)
      s.badge(.29,-.031,.329,.187,brass,T.metal,15)
      s.badge(.29,.016,.329,.169,0x91a39f,T.glass,15)
    }else linens(s,.262,.023,spot)
  }else if(['hardware','auto'].includes(scene)){
    workbench(s,scene,ink,r)
    if(!empty){
      s.box(-.31,.26,.003,.306,.023,.038,steel,T.metal)
      s.box(-.31,.26,.025,.139,.004,.021,dark,T.metal)
      for(const x of [-.454,-.166]){
        s.pole(x,.26,.002,.027,.051,steel,T.metal,8)
        s.pole(x,.26,.029,.004,.032,0x332921,T.solid,6)
      }
    }
  }
  else if(['office','bank','civic'].includes(scene)){
    hardbacks(s,.368,-.048,ink,r)
    if(!empty)correspondence(s,-.169,.069,ink)
  }else if(scene==='gift'){
    for(const x of [-.251,.192]){
      if(empty&&x<0)continue
      s.box(x,0,0,.316,.218,.296,x>0?ink:spot,T.cloth)
      s.box(x,0,0,.047,.221,.3,brass,T.cloth)
      s.box(x,0,.22,.315,.004,.044,brass,T.cloth)
    }
  }else{
    placeSetting(s,-.273,.088,ink)
    if(!empty||scene!=='coffee')mug(s,.019,.011,scene==='coffee'?red:cream)
    if(!empty&&(scene==='restaurant'||scene==='meal')){
      s.box(-.308,.088,.033,.155,.026,.15,0xbb773b,T.slab,-.13)
      s.box(-.308,.088,.059,.142,.012,.143,0xf7b539,T.slab,-.21)
      if(scene==='restaurant'){
        s.box(-.308,.088,.071,.156,.015,.145,0x65804a,T.slab,.09)
        s.box(-.308,.088,.086,.146,.016,.131,red,T.slab,-.13)
        s.box(-.308,.088,.102,.155,.026,.15,0xcf944b,T.slab,-.13)
      }
    }
    if(!style.sparse)placeSetting(s,.376,-.143,spot)
  }
}

// One main scene per room. Keep secondary surfaces quieter, including at
// supermarket scale, where dozens of identical setups quickly give it away.
const tops={cabinet:surfaces.cabinet,dining:surfaces.dining,files:surfaces.files,till:surfaces.till,
  counter:surfaces.counter,kitchen:0,bed:0,fridge:0,bench:.805,table:.805,desk:.805}
// Index the same object we draw. Offsets are in the table's local frame.
// Books, papers, mugs and scales around it stay after the player takes it.
const finds={
  ...householdFinds,
  laboratory:['diary','Research notes',.059,.094],pavilion:['cloth','Folded towel',-.28,0],
  grocery:['apple','Orchard apples',-.31,0],bakery:['bread','Fresh bread',-.32,0],butcher:['steak','Wrapped steak',-.35,0],
  pub:['juice','Fruit juice',.044,-.116],traveller:['camera','Rangefinder camera',.287,-.052],
  transit:['camera','Rangefinder camera',.287,-.052],radio:['radio','Radio',.277,-.084],electronics:['radio','Radio',.277,-.084],
  letters:['letter','Sealed letter',.059,.094],books:['diary','Pocket diary',.059,.094],school:['postcard','Picture postcard',.059,.094],
  garden:['bouquet','Cornflowers',.28,.02],florist:['bouquet','Cornflowers',.28,.02],farm:['bouquet','Cornflowers',.28,.02],
  medical:['firstbox','Clinic tin',-.293,0],salon:['cloth','Folded cloth',-.28,0],clothes:['scarf','Wool scarf',-.28,0],
  hotel:['cloth','Folded cloth',-.28,0],hardware:['wrench','Workshop wrench',-.31,.26],auto:['wrench','Workshop wrench',-.31,.26],
  office:['letter','Sealed letter',-.169,.069],bank:['diary','Pocket diary',-.169,.069],civic:['ticket','Old railway tickets',-.169,.069],
  gift:['perfume','Wrapped perfume',-.251,0],meal:['toast','Cheese on toast',-.308,.088],coffee:['latte','Milky coffee',.019,.011],
  restaurant:['sandwich','Garden sandwich',-.308,.088]
}
function focusTable(room){
  // Machines reserve table-shaped collision hulls but their tops are
  // gears, meters or open shelves. Use a real table for displayed finds.
  const eligible=room.fittings.filter(f=>!f.machine&&(f.type==='table'||f.type==='bench'||f.type==='dining'))
  if(room.workplace)return eligible.find(f=>f.collection)||eligible.find(f=>f.type==='bench')||eligible[0]
  // The first home worktop is the one laid out with the resident's chair,
  // luggage or tools. Draw the pickup on that same surface after reload.
  if(room.type==='home'&&!room.store&&!room.hall)return eligible[0]
  if(room.layout==='workshop'||room.layout==='bakery'){
    const worktop=eligible.find(f=>f.type==='bench')
    if(worktop)return worktop
  }
  return random(hash('worktop',room.salt)).pick(eligible)
}
export function placeFind(tile,room,place){
  room.display=null
  const f=focusTable(room)
  if(!f)return
  const stand=displayFor(room,place)
  const pos=activityPoint(stand?.line)
  const pick=stand?[stand.item,items[stand.item].name,...pos]:finds[place]
  if(!pick)return
  const [item,name,x,z]=pick,id=room.id+'/display'
  const r=random(hash('details/'+room.fittings.indexOf(f),room.salt))
  const {point}=surface(null,f,0,r)
  const p=!stand&&place==='meal'&&homeKitchen(room)?surface(null,mealFrames(f)[0],0).point(-.035,0):point(x,z)
  tile.loot(id,p,room.y+(room.workplace?f.h:tops[f.type])+.066,'display',name,room.id,{place,fitting:f.type,pickup:item,...stand&&{displayLine:stand.line}})
  room.display={id,item,...stand&&{line:stand.line}}
}
// A flat above a shop has its own home layout. Staff kitchens and
// cold storage keep their existing workplace fixtures.
export function homeKitchen(room){
  return room.type==='home'&&!room.store&&!room.hall&&!room.workplace&&!room.office
}
const offset=[-.207,.042]
// Reuse the native item position in each existing scene, including
// the inside of the pie dish. Clearing the cache leaves the dish and
// baking tools. The same anchors are used to place the grab target.
const lift={bottling:.005,clocks:.005,cards:.004,medic:.004,pieDay:.055,painter:.002}
const activity=line=>line==='haberdashery'?'sewingRoom':line
function activityPoint(line){
  const key=activity(line)
  const find=Object.hasOwn(householdFinds,key)&&householdFinds[key]
  return find?[find[2],find[3]]:offset
}

function placeGoods(s,shown,at,compact=false){
  if(hasDisplayModel(shown))drawDisplay(s,shown,...at)
  else s.goods(shown,...at,compact)
}

function workplaceDisplay(s,style,r,empty,shown,line){
  const key=activity(line)
  if(Object.hasOwn(householdFinds,key)){
    const original=shown===householdFinds[key][0]
    household(s,{...style,scene:key},r,empty||!original)
    if(!empty&&!original)placeGoods(lift[key]?s.raised(lift[key]):s,shown,activityPoint(line),true)
    return
  }
  // Leave props to the right in place when the object on the left goes.
  const {scene,ink,spot}=style
  if(['bakehouse','butcher','pantry','produce','seafood','deli'].includes(line))market(s,'butcher',ink,r,true)
  else if(['diner','breakfast','bar','takeaway','gelato'].includes(line))placeSetting(s,.323,.016,ink)
  else if(['terminal','marine','alpine','roadside','radar','travel'].includes(line))travel(s,.376,-.018,ink,true)
  else if(line==='growers')flowers(s,.31,-.02,spot,r)
  else if(line==='letterDesk')correspondence(s,.326,.019,ink)
  else if(line==='musicDesk'){
    s.flat(.315,.019,.003,.396,.321,paper,T.paper,-.048)
    for(let i=0;i<4;i++)s.flat(.262,-.084+i*.039,.005,.21-i*.025,.007,dark)
    mug(s,.497,.097,spot)
  }
  else if(['pool','sports','dance','boxing'].includes(line))linens(s,.326,-.045,spot)
  else if(line==='billiards'){
    for(const sign of [-1,1]){
      s.box(.336,.045*sign,0,.57,.022,.021,0x9e6c3e,T.cloth,sign*.072)
      s.box(.059,.025*sign,0,.034,.023,.022,cream,T.cloth,sign*.072)
    }
    s.box(.38,.139,0,.052,.051,.052,0x498592,T.slab)
    s.pole(.38,.139,.051,.002,.014,dark,T.slab)
  }
  else if(scene==='salon')firstTable(s,style,r,true)
  else if(scene==='medical'||scene==='office')correspondence(s,.362,.026,ink)
  else if(['civic','books','school','laboratory'].includes(scene))hardbacks(s,.402,-.053,ink,r)
  else if(['auto','hardware','electronics','farm'].includes(scene)){
    s.flat(.382,.012,.003,.389,.289,paper,T.paper,-.082)
    s.flat(.391,.092,.005,.324,.012,spot,T.cloth,-.082)
    s.box(.404,-.023,.006,.16,.014,.014,ink,T.slab,.24)
  }else if(['clothes','hotel','pavilion'].includes(scene))linens(s,.348,-.039,ink)
  else mug(s,.425,-.029,spot)
  if(!empty)placeGoods(s,shown,offset)
}

export function dressFurniture(m,room,style,empty=false,shown=room.display?.item){
  const {scene,ink,spot}=style
  const focus=focusTable(room)
  let others=0
  for(const [i,f] of room.fittings.entries()){
    if(f.machine)continue
    if(room.zones&&['bed','kitchen','desk','wardrobe','counter','files','till'].includes(f.type))continue
    // A trolley or telescope uses its full height for collision. That
    // height is not a worktop for a stack of books or medicine bottles.
    if((f.station||f.practical||f.careCart)&&f!==focus)continue
    const {type}=f,base=type==='wardrobe'&&!f.model?f.h:tops[type]
    if(base===undefined)continue
    if(m.bakehouse&&type==='bench'){
      const occupied=f===focus&&!!room.display
      kneadingBench(m,f,room.y,occupied)
      if(!occupied)continue
    }
    const height=room.workplace&&type!=='fridge'?f.h:base
    const r=random(hash('details/'+i,room.salt)),s=surface(m,f,room.y+height,f===focus?r:null)
    if(type==='kitchen')kitchen(s,style,r,homeKitchen(room))
    else if(type==='fridge'){
      if(homeKitchen(room))homeMagnets(s,f,style,r)
      else magnets(s,style,r)
    }
    else if(type==='wardrobe'){
      linens(s,-.352,.033,ink)
      if(!style.sparse)hardbacks(s,.417,.047,spot,r)
    }else if(type==='bed'){
      s.box(.659,0,.489,.435,.057,1.233,ink,T.plaid)
      for(const x of [.51,.797]){
        s.flat(x,0,.547,.016,1.231,cream)
        s.flat(x+.028,0,.547,.009,1.231,cream)
      }
    }else if(type==='cabinet'){
      if(scene==='medical'||scene==='medic')dispensary(s,-.027,0,ink)
      else if(['hotel','salon','clothes','sewingRoom','departure'].includes(scene))linens(s,-.058,0,ink)
      else if(['radio','electronics','lateShow'].includes(scene))radio(s,-.207,0,ink)
      else if(['civic','office','bank','letters','traveller'].includes(scene))correspondence(s,0,0,ink)
      else if(scene==='meal'||scene==='pieDay')mug(s,-.131,-.029,ink)
      else if(scene==='coffee'||scene==='restaurant')breakfast(s,-.131,-.029,ink)
      else if(['garden','florist','seedlings'].includes(scene)||r()<.24)flowers(s,.217,-.019,spot,r)
      else hardbacks(s,.133,-.021,ink,r)
    }else if(type==='counter'){
      s.box(-.463,.047,0,.362,.034,.28,ink,T.cloth,-.048)
      s.flat(-.463,.047,.036,.313,.261,paper,T.cloth,-.048)
      mug(s,.623,-.086,spot)
    }else if(type==='till'){
      for(let j=0;j<3;j++)s.flat(-.52+j*.114,.071+r(-.111,.122),.003+j*.002,.081,.192,paper,T.cloth,r(-.35,.35))
    }else if(type==='files'&&!style.sparse&&r()<.42){
      hardbacks(s,.052,.012,ink,r)
    }else if(type==='desk'){
      if(r()<.5)correspondence(s,-.504,.08,ink)
      else hardbacks(s,-.57,-.067,ink,r)
      if(r()<.65)mug(s,.674,.093,spot)
    }else if(type==='bench'||type==='table'||type==='dining'){
      if(f===focus&&room.display?.line&&(empty||hasDisplayModel(shown)||counterModel(shown)))workplaceDisplay(s,style,r,empty,shown,room.display.line)
      else if(f===focus&&scene==='meal'&&homeKitchen(room))homeMeal(m,f,room.y+height,style,empty)
      else if(f===focus)firstTable(s,style,r,empty)
      else if(others++<6&&r()>(style.sparse?.65:.29)){
        if(scene==='hardware'||scene==='auto')workbench(s,scene,spot,r)
        else if(scene==='medical')dispensary(s,-.18,0,ink)
        else if(['books','school','civic','office','bank'].includes(scene))hardbacks(s,.216,-.058,ink,r)
        else if(scene==='meal')mug(s,r(-.41,.16),r(-.208,.24),spot)
        else if(scene==='coffee'||scene==='restaurant')breakfast(s,r(-.41,.16),r(-.208,.24),spot)
        else if(scene==='pub')lastOrders(s,spot,r)
        else if(r()<.58)mug(s,r(-.421,.231),r(-.218,.213),ink)
        else correspondence(s,r(-.393,.348),0,ink)
      }
    }
  }
}
