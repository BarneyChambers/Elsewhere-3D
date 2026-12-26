import {counterModel,putOnCounter} from '../item-models/counter.js'
import {T} from '../mesh.js'
import {cabinet,sheaf} from './joinery.js'
import {counterGoods,covered,extra,stale} from './stock.js'

const bun=0xc88338,crust=0x8d4a27,cream=0xf2e2bc,flour=0xffedc4,iron=0x393331,brass=0xe0b560

// The roll-top tins keep their contents under cover before the first
// search. A stamped loaf on the lid is the handle, never a loose pickup.
function tin(g,x,b,i){
  const {box,rod,face}=g,{reduced,edge,ink}=g.m.bakehouse
  if(i%4===1){
    // A deep handled cake dome, alone on its turned wooden board.
    const {pole}=g
    pole(x,.074,b,.025,.181,crust,T.wood,12,.207)
    pole(x,.074,b+.025,.096,.182,cream,T.enamel,12,.16)
    pole(x,.074,b+.121,.037,.16,cream,T.enamel,12,.086)
    pole(x,.074,b+.158,.032,.029,brass,T.brass,8,.043)
    if(!reduced)pole(x,.074,b+.051,.017,.18,ink,T.enamel,12,.179)
    return
  }
  if(i%4===2){
    // Two delivery cartons with paper bands and folded side flaps.
    for(const s of [-1,1]){
      const a=x+s*.169,z=.062+s*.053,t=s<0?.104:.146
      box(a,z,b,.286,t,.248,0xd4b47e,T.cloth)
      box(a,z,b+t-.034,.301,.037,.258,cream,T.cloth)
      box(a,z,b,.041,t+.005,.261,s<0?ink:0x9e442d,T.enamel)
      if(!reduced)face(a,z+.132,b+t*.47,.083,.046,0xf3d7a1)
    }
    return
  }
  if(i%4===3){
    // A banneton with its cloth tied around the rim.
    const {pole}=g
    for(const sign of [-1,1]){
      const a=x+sign*.171
      pole(a,.053,b,.074,.114,0xb37839,T.wood,10,.15)
      pole(a,.053,b+.074,.035,.154,cream,T.plaid,10,.15)
      pole(a,.053,b+.109,.044,.15,cream,T.cloth,10,.072)
      if(!reduced)for(let j=1;j<=3;j++)
        pole(a,.053,b+.017*j,.008,.119+j*.008,0x805531,T.wood,10,.125+j*.008)
    }
    return
  }
  const shell=i%3===1?ink:i%3===2?0xb45a35:cream
  box(x,.017,b,.635,.102,.336,shell,T.enamel)
  box(x,-.01,b+.095,.635,.071,.278,shell,T.enamel)
  face(x,.186,b+.018,.586,.013,edge)
  if(reduced)return
  rod(x-.318,.125,b+.099,x+.318,.125,b+.099,.066,shell,T.enamel,9,.066,true)
  rod(x-.117,.195,b+.071,x+.117,.195,b+.071,.044,brass,T.brass,9,.044,true)
  for(let j=-1;j<=1;j++){
    const X=x+j*.064
    rod(X-.014,.232,b+.048,X+.014,.232,b+.093,.007,crust,T.wood)
  }
  for(const sign of [-1,1])face(x+sign*.237,.187,b+.068,.072,.024,edge)
}

function parcel(g,x,b,bad){
  const {box,face,flat}=g
  const tone=bad?0x717553:0xd6bb89,band=bad?0x933e26:g.m.bakehouse.ink
  box(x,.063,b,.366,.127,.244,tone,T.cloth)
  box(x,.063,b+.126,.323,.027,.218,tone,T.cloth)
  flat(x,.063,b+.155,.032,.222,band,T.cloth)
  face(x,.187,b+.006,.032,.121,band,T.cloth)
  face(x,.189,b+.038,.102,.052,cream)
  if(bad)for(const side of [-1,1])g.rod(x-.032,.197,b+.064-side*.019,x+.032,.197,b+.064+side*.019,.006,band)
}

function goods(g,x,z,b,id){
  if(id==='packet'||id==='spoiled'||!counterModel(id,true))parcel(g,x,b,id==='spoiled')
  else putOnCounter(g.m,g.q(x,z),g.u,g.y+b,id,true)
}

// Three indicators turn independently as each real portion arrives.
// A second packet below them represents other stores in the same box.
function breadBox(g,state){
  const {box,face,rod,pole,disc,m}=g,{reduced,order,edge,ink}=m.bakehouse
  const full=(state&7)===7
  for(const side of [-1,1]){
    box(.445+side*.429,.37,.52,.031,.694,.034,brass,T.brass)
    box(.445,.371,.553+side*.021,.85,.022,.026,brass,T.brass)
  }
  if(state&covered){
    box(.445,.334,.56,.813,.608,.027,ink,T.enamel)
    box(.456,.07,1.231,.837,.029,.566,ink,T.enamel)
    sheaf(g,.445,.353,.861,.19,ink,brass,reduced)
    return
  }
  // Raised rail with a three-place brass setting, facing the player.
  box(.45,.048,.927,.794,.17,.471,ink,T.enamel)
  box(.45,.047,1.089,.797,.018,.473,full?brass:cream,T.enamel)
  box(.45,.047,1.107,.771,.008,.426,0xebdcb4,T.plaid)
  for(let i=0;i<3;i++){
    const x=.19+i*.254,on=!!(state&1<<i)
    pole(x,.113,1.116,.008,.104,ink,T.enamel,reduced?7:12)
    pole(x,.113,1.124,.006,.097,cream,T.porcelain,reduced?7:12)
    if(on)goods(g,x,.113,1.131,order[i])
    disc(x,.287,1.012,.056,iron,T.enamel,12)
    disc(x,.291,1.012,.044,on?brass:0x6c6050,T.brass,12)
    if(on&&!reduced){
      rod(x-.026,.296,1.009,x-.007,.296,.993,.006,iron)
      rod(x-.007,.296,.993,x+.023,.296,1.033,.006,iron)
    }
  }
  if(state&extra)parcel(g,state&stale?.248:.441,.62,false)
  if(state&stale)parcel(g,state&extra?.639:.441,.62,true)
  if(!(state&(extra|stale))){
    box(.441,.052,.612,.642,.077,.313,ink,T.enamel)
    face(.441,.21,.626,.594,.046,edge)
    if(!reduced)for(let i=-3;i<=3;i++)face(.441+i*.073,.212,.637,.025,.022,ink)
  }
  // Three slashes in a cast brass loaf identify personal storage even
  // with the lamps off. A filled order flips a striped collection flag.
  box(.442,.362,.247,.524,.134,.022,ink,T.enamel)
  rod(.274,.365,.313,.606,.365,.313,.028,brass,T.brass,10,.028,true)
  if(!reduced)for(let i=-1;i<=1;i++){
    rod(.425+i*.087,.388,.294,.455+i*.087,.388,.332,.006,crust,T.wood)
  }
  if(full){
    face(.73,.381,.159,.138,.244,0x992f25,T.cloth)
    sheaf(g,.73,.382,.3,.067,0x8e261d,flour,reduced)
  }
}

// From the street, keep the glazed levels and brass door in silhouette.
// Flat silhouettes replace the full serving meshes. Never show portions
// behind an unopened lid or light a case during a power cut.
function shopWindow({box,face,m},main,packed){
  const {ink,timber,edge,tray=0,lights}=m.bakehouse
  box(0,0,.02,1.89,.531,.716,ink,T.enamel)
  box(0,-.331,.543,1.812,.672,.058,timber,T.wood)
  for(const x of [-.898,.898])box(x,0,.54,.086,.691,.711,timber,T.wood)
  for(const b of [.55,.88,1.204]){
    box(0,0,b,1.92,.073,.79,edge)
    if(lights)face(0,.396,b+.021,1.793,.023,0xfdda98,T.light)
  }
  for(let i=0;i<(main?2:4);i++){
    const x=i<2?-.437:.437,b=i%2?.624:.954
    if(packed<0)box(x,.03,b,.643,.148,.34,i%2?cream:ink,T.enamel)
    else if((packed>>i*6)&63)box(x,.062,b,.245,.104,.216,0xc5a379,T.cloth)
  }
  if(main){
    box(0,.366,.561,.041,.664,.036,brass,T.brass)
    box(.43,.362,.434,.416,.083,.043,brass,T.brass)
    for(let i=0;i<3;i++)if(tray&1<<i)box(.19+i*.254,.08,.954,.159,i===2?.147:.086,.146,cream,T.enamel)
    if(tray&(extra|stale))box(.438,.048,.624,.394,.115,.206,tray&stale?iron:0xb69368,T.cloth)
    if((tray&7)===7)face(.44,.374,.15,.194,.28,0x973222,T.cloth)
  }
}

export function pastryCase(g,f,visited){
  const s=g.m.bakehouse,main=f.stock===s.stock
  const packed=s.cases?.[f.stock]??(visited===2?0:-1)
  if(g.m.coarse)return shopWindow(g,main,packed)
  cabinet(g,main)
  const n=main?2:4
  for(let i=0;i<n;i++){
    const x=i<2?-.439:.439,b=i%2?.601:.926
    const code=packed<0?-1:(packed>>i*6)&63
    g.box(x,.021,b,.784,.019,.472,s.edge,T.metal)
    if(!s.reduced)g.flat(x,.019,b+.021,.747,.439,0xe4cfab,T.cloth)
    if(code<0)tin(g,x,b+.022,i+f.stock)
    else if(code){
      const id=counterGoods[code]
      if(code>2&&!s.reduced)g.pole(x,.073,b+.022,.019,.173,bun,T.wood,10,.186)
      goods(g,x,.073,b+(code>2&&!s.reduced?.041:.022),id)
    }
  }
  if(main)breadBox(g,s.tray||0)
}
