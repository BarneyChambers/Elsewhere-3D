import {parcelUV} from './parcel-print.js'
import {add,at,dir,random,scale} from './geo.js'
import {T} from './mesh.js'

const ivory=0xf1ddb1,iron=0x363b3c,steel=0x859291,gold=0xd19d4d,red=0xb13b24,soil=0x4e3a29

// x runs along a wall, z out into the lane. Draw the weight-bearing
// parts in the coarse pass too. The smaller items share their supports.
export function yardScene(tile,{p,u,out},kind,style,seed){
  const m=tile.base,n=tile.near,y=tile.h(p),r=random(seed)
  const ink=style.ink,wood=r.pick([0x90613c,0xaf7c49,0x885a42,0x744936])
  const dye=r.pick([0xcd4a2d,0xdc8a22,0x268586,0xdcb447,0xa84139])
  const q=(x,z)=>add(add(p,u,x),out,z)
  const point=(x,z,h)=>at(q(x,z),y+h)
  const block=mesh=>(x,z,h,w,height,d,c=wood,t=T.wood)=>mesh.box(q(x,z),y+h,w,height,d,c,t,u)
  const solid=(x,z,w,d,h)=>tile.obstacle(q(x,z),u,w,d,y-.055,h+.055)
  // Ground accents follow the actual grade, including on sloping plots.
  const patch=(x,z,w,d,c,t,angle=0,lift=.023)=>{
    const a=dir(Math.atan2(u[1],u[0])+angle)
    if(t===T.paper)n.drape(tile,q(x,z),a,lift,w,d,c,t,...parcelUV(tile))
    else n.drape(tile,q(x,z),a,lift,w,d,c,t)
  }
  tile.shadows.push([p,1.68,.85,Math.atan2(u[1],u[0])])
  scenes[kind]({m,n,u,y,q,point,box:block(m),detail:block(n),solid,patch,r,ink,wood,dye,tile,frozen:style.city?.frozen})
}

// Split logs left under a tied cover. Only the exposed ends need rounds.
function woodPile({m,n,y,q,point:a,box,detail,solid,patch,r,wood,dye}){
  const cloth=r.pick([0x456d65,0x38687a,0x99663a,dye])
  box(-.26,0,-.063,1.81,.17,.66,wood)
  box(-.26,0,.1,1.74,.457,.48,0x55392a,T.bark)
  for(const x of [-1.16,.64])box(x,0,-.05,.076,.704,.63,scale(wood,.75))
  solid(-.26,0,1.83,.65,.577)
  for(let row=0;row<3;row++)for(let j=0;j<8-row%2;j++){
    const x=-.995+row%2*.105+j*.21,h=.199+row*.161
    if(row&&x>-.31&&x<.383)continue
    const z=r(.277,.345),bark=r.pick([0x865e38,0x483422,0x714729])
    n.beam(a(x,.192,h),a(x,z,h),.111,bark,T.bark,6,.106,false)
    const cut=r.pick([0xb68651,0xca9d6c,0xe4b473,0xc28747])
    for(const d of [-1,1]){
      n.quad(a(x-.103,z,h),a(x-.052,z,h+d*.09),a(x+.052,z,h+d*.09),a(x+.103,z,h),cut,T.wood)
    }
  }
  // A tied cover hangs down in front of the uncut centre stack.
  box(.014,0,.524,.694,.158,.541,0x744627,T.bark)
  const folds=[[-.372,.301],[-.317,.702],[0,.776],[.356,.691],[.412,.19]]
  for(let j=1;j<folds.length;j++){
    const [z,h]=folds[j-1],[zz,hh]=folds[j]
    m.quad(a(-.347,z,h),a(.386,z,h),a(.386,zz,hh),a(-.347,zz,hh),cloth,T.cloth)
    for(const x of [-.255,.27])n.beam(a(x,z*1.013,h+.009),a(x,zz*1.013,hh+.009),.016,ivory,T.cloth,3)
  }
  for(const x of [-.348,.387]){
    m.quad(a(x,-.318,.702),a(x,.356,.691),a(x,.37,.477),a(x,-.336,.477),cloth,T.cloth)
    m.tri(a(x,-.318,.702),a(x,0,.776),a(x,.356,.691),cloth,T.cloth)
  }
  const block=q(1.02,.058)
  m.pole(block,y-.054,.474,.255,0x613923,T.bark,8,.22)
  n.pole(block,y+.418,.006,.184,0xd6a367,T.wood,8)
  detail(1.01,.087,.423,.339,.073,.12,0xc59863)
  solid(1.02,.058,.388,.394,.42)
  for(let j=0;j<12;j++)patch(r(.38,1.29),r(.392,1.01),r(.071,.175),r(.02,.061),j%3?wood:gold,T.wood,r(-2,2),.027)
}

// A folding airer with a woven basket, a towel slipping off the second
// rail and pegs placed on the actual folded edges.
function washing({m,n,q,point:a,y,box,detail,solid,patch,r,ink,wood,dye}){
  for(const s of [-1,1]){
    const x=s*.392
    for(const z of [-1,1])m.beam(a(x,z*.348,-.05),a(x,-z*.221,1.31),.035,wood,T.wood,4)
    n.beam(a(x-.044,0,.78),a(x+.044,0,.78),.046,steel,T.metal,6,.046,true)
    box(0,s*.207,1.231,.843,.057,.064,wood)
  }
  solid(0,0,.799,.563,1.17)
  for(const [x,w,tall,c,z] of [[0,.706,.676,ink,-.209],[-.168,.334,.897,dye,.209],[.177,.296,.583,ivory,.209]]){
    const left=x-w/2,right=x+w/2,h=1.301-tall,k=h+r(-.047,.046)
    const hem=(dh,offset)=>[a(left,z+.139+offset,dh+h),a(right,z+.092+offset,dh+k)]
    const [l,b]=hem(0,0),l1=a(left,z+.041,1.31),b1=a(right,z+.041,1.31)
    m.quad(l,b,b1,l1,c,T.cloth)
    m.quad(l1,b1,a(right,z-.055,1.31),a(left,z-.055,1.31),c,T.cloth)
    m.wall(q(left,z-.055),q(right,z-.055),1.31+y-tall*.48,tall*.48,scale(c,.78),T.cloth)
    for(const d of [.061,.118]){
      const [s,t]=hem(d,-.003),[v,w]=hem(d+.031,-.004)
      n.quad(s,t,w,v,c===ivory?dye:ivory,T.cloth)
    }
    for(const side of [-1,1])detail(x+side*w*.358,z+.02,1.264,.033,.101,.09,gold)
  }
  const basket=q(.905,.016)
  m.pole(basket,y-.058,.421,.238,0xad7440,T.wood,9,.31)
  for(const h of [.134,.336])n.pole(basket,y+h,.041,.26+h*.187,0x895632,T.wood,9,.273+h*.165,false)
  detail(.867,.024,.359,.381,.103,.322,ivory,T.plaid)
  detail(.911,.011,.46,.342,.088,.264,dye,T.cloth)
  n.quad(a(.778,.141,.556),a(1.061,.141,.556),a(1.042,.309,.313),a(.754,.308,.307),dye,T.plaid)
  n.quad(a(.754,.308,.307),a(1.042,.309,.313),a(1.067,.355,.147),a(.796,.331,.105),dye,T.plaid)
  solid(.905,.016,.509,.512,.436)
  patch(-.61,.358,.627,.81,iron,T.grime,.23)
  patch(-.824,.314,.56,.33,ivory,T.plaid,-.46)
  for(let j=0;j<4;j++)patch(r(-.707,-.394),r(.493,.741),.099,.031,gold,T.wood,r(-1,1),.038)
}

function boardGame({n,u,q,y,box,detail,solid,patch,r,ink,wood,dye,tile,frozen}){
  // Probe the outer board edges as well as the centre. A wall may be
  // level enough for seating but the last plank can still meet a bank.
  let rise=0,low=0
  if(frozen)for(const x of [-1.282,0,1.282])for(const z of [-.525,.186,.897]){
    const dy=tile.h(q(x,z))-y
    rise=Math.max(rise,dy)
    low=Math.min(low,dy)
  }
  const deck=frozen&&rise-low<.077
  if(deck){
    // Outdoor seats stand on old planks with a tread worn in front.
    box(0,.186,low-.033,2.486,rise-low+.046,1.427,0x423735,T.wood)
    for(let i=0;i<8;i++){
      const z=i*.178-.437
      n.flat(q(r(-.027,.027),z),u,y+rise+.017,2.51,.168,scale(wood,r(.65,1.13)),T.boards)
      for(const end of [-1,1])n.flat(q(end*1.17,z),u,y+rise+.019,.018,.02,iron)
    }
    n.flat(q(.145,.72),u,y+rise+.021,1.55,.314,0x715541,T.grime)
  }else patch(0,.204,2.48,1.48,ink,T.rug,r(-.055,.055))
  for(const s of [-1,1]){
    const x=s*.838
    box(x,0,-.051,.458,.357,.486,wood,T.boards)
    box(x,0,.304,.494,.108,.524,s===1?ink:dye,T.plaid)
    for(const z of [-.117,.122])n.flat(q(x,z),u,y+.413,.027,.027,ivory,T.cloth)
    n.panel(q(x,.247),u,y+.077,.381,.035,scale(wood,.56))
    solid(x,0,.47,.49,.404)
  }
  for(const x of [-.294,.294])box(x,0,-.054,.091,.547,.533,ink,T.wood)
  box(0,0,.478,.795,.08,.709,wood)
  solid(0,0,.769,.684,.558)
  detail(0,0,.558,.522,.027,.522,ivory)
  const cell=(x,z)=>q(.061*(x-3.5),.061*(z-3.5))
  for(let i=0;i<8;i++)for(let j=i%2;j<8;j+=2)n.flat(cell(i,j),u,y+.586,.061,.061,0x402c25)
  // Two players face each other across the short side. A few games
  // are almost over. Every piece is on a dark square.
  const late=r()<.41
  const light=late?[11,29,34]:[0,18,27,34,43]
  const dark=late?[22,38,50,59]:[6,15,20,38,45]
  for(const side of [light,dark])for(const square of side){
    n.pole(cell(square%8,square>>3),y+.587,.023,.027,side===dark?red:ivory,T.ceramic,5)
  }
  // A vacuum flask and a cup with the handle facing its player.
  const flask=q(.319,-.173)
  n.pole(flask,y+.557,.271,.067,dye,T.metal,7,.067,false)
  n.pole(flask,y+.828,.041,.067,steel,T.metal,7,.042,false)
  n.pole(flask,y+.869,.065,.053,ivory,T.ceramic,7)
  const p=q(-.316,.159)
  n.pole(p,y+.558,.117,.045,ivory,T.ceramic,7,.058,false)
  n.pole(p,y+.672,.003,.053,0x43241c,T.solid,6)
  detail(-.383,.159,.583,.037,.069,.019,ivory,T.ceramic)
  if(deck)n.flat(q(.438,.694),dir(Math.atan2(u[1],u[0])-.392),y+rise+.025,.225,.331,0xd8bc90,T.paper,...parcelUV(tile))
  else patch(.444,.691,.225,.331,0xd8bc90,T.paper,-.392,.036)
}

// Herbs trained up a cane frame, low terracotta pots and a spilled
// potting mix. The tallest shoot stays in the pier between two windows.
function herbs({m,n,q,y,point:a,solid,patch,r,ink,dye}){
  for(const [x,h,c,z] of [[0,.45,ink,-.019],[-.774,.324,0xc3653b,.074],[.754,.287,0xb5592f,-.039]]){
    const p=q(x,z),radius=h*.74
    m.pole(p,y-.054,h+.05,radius*.671,c,T.ceramic,8,radius)
    n.pole(p,y+h-.114,.027,radius*.943,ivory,T.ceramic,8,radius*.977,false)
    n.pole(p,y+h-.062,.074,radius*1.07,scale(c,1.16),T.ceramic,8,radius*1.08,false)
    n.pole(p,y+h+.012,.003,radius*.898,soil,T.gravel,8)
    solid(x,z,radius*1.63,radius*1.63,h)
    for(let i=0;i<9;i++){
      const angle=i*2.4,dx=.317*Math.cos(angle),dz=.317*Math.sin(angle)
      const v=r(.153,.277)
      n.quad(a(x,z,h),a(x+dx*.57-dz*.24,z+dz*.57+dx*.24,h+v),
        a(x+dx,z+dz,h+v*.79),a(x+dx*.54+dz*.21,z+dz*.54-dx*.21,h+v*.91),
        r.pick([0x779c37,0x517436,0x9eae45]),T.cloth)
    }
  }
  for(const x of [-.21,.21]){
    m.beam(a(x,-.1,.424),a(-x*.24,.021,1.637),.024,gold,T.wood,4)
    for(let i=0;i<5;i++){
      const h=.584+.203*i+r(.01,.086),dx=x*(1.395-.801*h),z=r(.088,.208)
      const b=a(dx,-.095,h),leaf=a(dx+1.27*x,z*.516,h+.115)
      n.quad(b,a(dx+x*.45,.028,h-.057),leaf,a(dx+x*.38,.04,h+.112),r.pick([0x6d9236,0x496422,0x69852e]),T.cloth)
      n.quad(b,a(dx-x*.61,.095,h+.021),a(dx-x*.96,.118,h+.116),a(dx-x*.26,.036,h+.116),0x60802a,T.cloth)
      if(i%2)continue
      n.beam(b,a(dx,z,h+.012),.014,0x4e672b,T.solid,3)
      n.pole(q(dx,z),y+h-.119,.136,.013,r.pick([red,dye]),T.ceramic,5,.059)
    }
  }
  n.pole(q(0,0),y+1.383,.059,.047,ink,T.cloth,6)
  patch(.698,.438,.944,.657,soil,T.grime,.68)
  for(let i=0;i<6;i++)patch(r(.624,1.23),r(.367,.744),r(.044,.142),.038,0xb86742,T.clay,r(-1.45,1.45),.029)
}

// A half-painted pair of boards across two trestles, with a brush
// balanced on a tin and an old sheet protecting the paving.
function painting({m,n,u,y,q,point:a,box,detail,solid,patch,r,wood,ink,dye}){
  patch(0,.15,2.455,1.287,0xafa489,T.cloth,r(-.117,.117))
  for(const x of [-.697,.697]){
    for(const s of [-1,1])m.beam(a(x,s*.326,-.065),a(x,-s*.081,.546),.079,wood,T.wood,4)
    box(x,0,.459,.146,.083,.638,wood)
    detail(x,0,.136,.067,.061,.473,wood)
  }
  solid(0,0,1.878,.556,.6)
  for(const z of [-.163,.159]){
    box(0,z,.54,1.96,.058,.295,z>0?ink:wood)
    if(z>0)continue
    const end=r(.261,.674)
    for(let i=0;i<5;i++){
      const w=1+end+r(-.073,.092)
      n.flat(q(w*.5-.98,z-.119+i*.059),u,y+.6,w,.059,ink,T.wood)
    }
  }
  const p=q(-.123,-.015)
  m.pole(p,y+.598,.298,.148,steel,T.metal,8)
  n.pole(p,y+.629,.235,.151,ivory,T.cloth,9,.151,false)
  n.pole(p,y+.669,.159,.154,ink,T.cloth,9,.154,false)
  n.pole(p,y+.896,.003,.139,ink,T.solid,7)
  n.beam(a(.061,.046,1.095),a(.111,.046,1.146),.023,dye,T.metal,5,.023,true)
  n.beam(a(-.209,0,.823),a(.071,.046,1.103),.022,gold,T.wood,5,.017,true)
  detail(.319,.061,.599,.143,.036,.077,dye)
  detail(.171,.061,.598,.158,.038,.087,ivory,T.cloth)
  for(let j=0;j<5;j++){
    const x=r(-.754,.538)
    n.panel(q(x,.31),u,y+.552,.027,.042,scale(ink,1.274))
    patch(x,r(.358,.635),r(.055,.131),.036,ink,T.solid,r(-2,2),.037)
  }
  patch(-.817,.583,.301,.218,ivory,T.paper,.381,.041)
}

function carton({tile,n,q,u,y,box,detail,ink},x,z,h,w,height,d,c){
  box(x,z,h,w,height,d,c,T.wood)
  detail(x,z,h+.059,w+.008,.063,d+.009,ink,T.cloth)
  n.flat(q(x,z),u,y+h+height+.002,.063,d,ivory,T.cloth)
  n.panel(q(x,z+d/2+.005),u,y+h+height-.128,.063,.128,ivory,T.cloth)
  n.panel(q(x+w*.252,z+d/2+.007),u,y+h+height-.14,.168,.114,0xe7d9b0,T.paper,...parcelUV(tile))
}

// Sack truck parked on its toe, one wheel partly hidden by torn cartons.
function delivery(scene){
  const {m,n,point:a,box,solid,patch,r,dye}=scene
  const colour=r.pick([dye,red,0x225d77])
  box(0,.031,.016,.651,.067,.628,colour,T.metal)
  for(const s of [-1,1]){
    const x=s*.229
    m.beam(a(x,-.191,.056),a(x,-.309,1.269),.039,colour,T.metal,6)
    n.beam(a(x,-.308,1.247),a(x,-.149,1.247),.047,iron,T.metal,6,.047,true)
    m.beam(a(s*.226,-.203,.141),a(s*.352,-.203,.141),.157,iron,T.solid,9,.157,true)
    n.beam(a(s*.351,-.203,.141),a(s*.367,-.203,.141),.094,steel,T.metal,8,.094,true)
  }
  for(const h of [.43,.873,1.134])box(0,-.183-h*.101,h,.46,.097,.051,colour,T.metal)
  solid(0,0,.63,.638,.908)
  solid(0,-.237,.514,.185,1.29)
  carton(scene,0,.073,.083,.628,.432,.459,0xca995d)
  carton(scene,.058,.05,.515,.528,.393,.437,0xad7844)
  carton(scene,.777,-.028,-.056,.661,.503,.581,0xb5864a)
  solid(.777,-.028,.651,.568,.445)
  // Flaps, a bent waybill and its crease catch the light at ankle level.
  const x=-.819,z=r(.036,.127)
  patch(x,z,.653,.566,0xac7b46,T.wood)
  for(const s of [-1,1]){
    const l=x+s*.32
    n.quad(a(l,z-.28,.031),a(l+s*.129,z-.28,.205),a(l+s*.141,z+.279,.158),a(l,z+.279,.032),0xc59461,T.wood)
  }
  patch(x-.088,z,.19,.268,ivory,T.paper,.452,.04)
  patch(-.37,.539,.196,.281,0xe9d4aa,T.paper,-.65,.029)
  patch(-.048,.749,.176,.129,0xc6af8a,T.paper,-.48,.031)
}

function returns({m,n,u,y,q,box,detail,solid,patch,r,ink,dye}){
  const glass=r.pick([0x265341,0x70401f,0x34625c])
  const keg=q(-.848,.026)
  m.pole(keg,y-.055,.672,.262,steel,T.metal,10)
  for(const h of [.061,.424,.577])n.pole(keg,y+h,.041,.283,0xb4b4a5,T.metal,10,.283,false)
  n.pole(keg,y+.615,.031,.082,iron,T.metal,8)
  solid(-.848,.026,.461,.461,.615)
  for(const [x,z,h,c] of [[0,0,-.057,ink],[0,0,.337,dye],[.799,.046,-.055,dye]]){
    box(x,z,h,.648,.394,.566,c,T.metal)
    detail(x,z,h+.323,.682,.057,.59,scale(c,1.21),T.metal)
    n.panel(q(x,z+.286),u,y+h+.221,.243,.073,iron)
    n.panel(q(x,z+.286),u,y+h+.101,.394,.028,ivory)
    for(const dx of [-.263,-.209,.209,.263])n.panel(q(x+dx,z+.287),u,y+h+.041,.027,.265,scale(c,.65))
    n.flat(q(x,z),u,y+h+.396,.604,.51,0x292825)
    if(h<0)continue
    for(let i=0;i<4;i++)for(let j=0;j<2;j++){
      if(r()<.17)continue
      const p=q((i-1.5)*.146,j*.196-.122)
      n.pole(p,y+.729,.142,.059,glass,T.metal,5,.039,false)
      n.pole(p,y+.871,.119,.027,glass,T.metal,5,.031,false)
      if(j)n.panel(q((i-1.5)*.146,.124),u,y+.746,.073,.072,ivory,T.cloth)
    }
  }
  solid(0,0,.647,.557,.732)
  solid(.799,.046,.648,.563,.34)
  patch(.426,.416,1.439,.834,iron,T.grime,-.29)
  for(let j=0;j<3;j++){
    const p=q(.68+j*.16,.521+r(-.092,.176))
    n.pole(p,y+.013,.025,.039,j===2?red:gold,T.metal,5)
  }
}

function repair({m,n,y,q,point:a,box,detail,solid,patch,r,ink,dye}){
  patch(.229,.186,2.153,1.54,0x46443d,T.grime)
  // Stagger the tread and show the feathered sidewall around the top rim.
  for(let i=0;i<3;i++){
    const p=q(r(-.046,.046),r(-.048,.048)),h=y+i*.261
    m.pole(p,h-.042,.204,.348,0x29292b,T.clothDark,10,.348,false)
    m.pole(p,h+.162,.058,.348,0x3c3c3e,T.solid,10,.303,i===2)
    if(i<2){
      n.pole(p,h+.218,.029,.304,0x212123,T.solid,10,.341,false)
      continue
    }
    n.pole(p,h+.223,.012,.202,steel,T.metal,9)
    n.pole(p,h+.235,.006,.166,iron,T.solid,8)
    n.pole(p,h+.242,.038,.054,steel,T.metal,6)
    for(let j=0;j<5;j++)n.flat(p,dir(j*Math.PI/5),h+.249,.351,.041,steel,T.metal)
  }
  solid(0,0,.603,.611,.753)
  box(-.813,.038,-.058,.651,.418,.41,ink,T.metal)
  box(-.813,.038,.355,.674,.091,.431,dye,T.metal)
  detail(-.813,.038,.446,.237,.062,.056,iron,T.metal)
  for(const x of [-.994,-.63])detail(x,.253,.306,.057,.085,.021,steel,T.metal)
  solid(-.813,.038,.646,.407,.441)
  const p=q(.783,.028)
  m.pole(p,y-.053,.546,.211,dye,T.metal,8,.211,false)
  n.pole(p,y+.109,.071,.216,ink,T.metal,8,.216,false)
  n.pole(p,y+.491,.054,.211,steel,T.metal,8,.126)
  n.pole(p,y+.542,.051,.077,iron,T.metal,6)
  solid(.783,.028,.363,.371,.489)
  const knots=[[.826,.211,.362],[1.122,.331,.235],[1.202,.519,.032],[1.052,.753,.038],[.61,.849,.036],[.398,.638,.034],[.521,.519,.038],[.882,.674,.043]]
  for(let i=1;i<knots.length;i++)n.beam(a(...knots[i-1]),a(...knots[i]),.029,iron,T.solid,5)
  n.beam(a(.881,.676,.043),a(.993,.73,.048),.039,gold,T.metal,5,.036,true)
  patch(-.518,.499,.283,.222,0x985039,T.plaid,.534,.037)
}

// Cardboard collected at closing time. A raised lid rests on one
// flattened box, with more sheets cinched on the ground beside it.
function recycling({tile,m,n,u,y,q,point:a,box,detail,solid,patch,r,ink,dye}){
  for(const s of [-1,1]){
    const x=.296*s
    m.beam(a(x,-.17,.111),a(x-.086*s,-.17,.111),.13,iron,T.solid,7,.13,true)
  }
  box(0,.02,.032,.607,.884,.529,ink,T.metal)
  box(0,.049,-.041,.529,.082,.41,iron,T.metal)
  box(0,.02,.878,.667,.081,.583,scale(ink,1.33),T.metal)
  detail(0,.287,.327,.298,.255,.018,ivory,T.metal)
  n.panel(q(0,.3),u,y+.381,.152,.117,dye,T.paper,...parcelUV(tile))
  for(const s of [-1,1])n.beam(a(s*.262,-.259,.873),a(s*.262,-.271,1.008),.047,iron,T.metal,5,.047,true)
  for(const x of [-.211,.211])detail(x,.291,.178,.049,.683,.047,scale(ink,1.23),T.metal)
  n.flat(q(0,.02),u,y+.962,.536,.458,iron)
  m.quad(a(-.333,-.269,.963),a(.333,-.269,.963),a(.333,-.143,1.549),a(-.333,-.143,1.549),ink,T.metal)
  box(0,-.147,1.529,.685,.052,.081,scale(ink,1.31),T.metal)
  for(let i=0;i<4;i++){
    const z=i*.09-.104
    detail(r(-.049,.049),z,.951,r(.359,.503),r(.171,.427),.069,i%2?0xb88954:0xc09865)
  }
  solid(0,.02,.627,.55,.953)
  solid(0,-.204,.657,.174,1.58)
  box(.854,0,-.06,.716,.32,.521,0xb5834b)
  for(let i=0;i<5;i++)detail(.833,.005,.261+i*.026,r(.671,.788),.025,r(.519,.61),i%2?0x997040:0xcda876)
  for(const x of [.611,1.062])detail(x,0,-.045,.022,.442,.621,ivory,T.cloth)
  solid(.854,0,.724,.543,.389)
  patch(-.747,.198,.662,.42,0xb18a5b,T.wood,.284)
  patch(-.77,.17,.213,.292,ivory,T.paper,-.11,.037)
}

const scenes={wood:woodPile,wash:washing,game:boardGame,pots:herbs,paint:painting,dispatch:delivery,bottles:returns,repair,cartons:recycling}

// A slab crosses different triangles of the ground mesh on a bank.
// Check both diagonals so the paving stays flush with the surface.
export function levelPaving(tile,{p,u,out}){
  const h=(x,z)=>tile.h(add(add(p,u,x),out,z))
  for(let i=-3;i<=3;i++)for(const row of [-1,1]){
    const x=i*.746,z=row*.353+.067
    const a=h(x-.373,z-.353),b=h(x+.373,z-.353)
    const c=h(x+.373,z+.353),d=h(x-.373,z+.353),y=h(x,z)
    if(Math.max(a,b,c,d)-Math.min(a,b,c,d)>.084||
       Math.abs((a+c)*.5-y)>.012||Math.abs((b+d)*.5-y)>.012)return false
  }
  return true
}

export function serviceApron(tile,{p,u,out},chalk,seed){
  const n=tile.near,r=random(seed),q=(x,z)=>add(add(p,u,x),out,z)
  const colour=r.pick([0x8a8476,0x86786a,0x6a6763,0x82735a])
  const left=chalk?0:r.int(0,2),right=chalk?6:r.int(4,6)
  // The paving is just a finish. Keep every joint on the local surface.
  for(let i=0;i<7;i++){
    const x=(i-3)*.746
    for(const row of [-1,1]){
      if(row===1&&(i<left||i>right))continue
      const a=q(x,row*.353+.067)
      const c=scale(colour,r(.884,1.14))
      n.drape(tile,a,u,.019,.742,.702,0x393636,T.concrete)
      n.drape(tile,a,u,.025,.718,.676,c,T.slab,.35,.33)
    }
  }
  if(chalk){
    // Single and double steps. Break the lines at rubbed-away corners.
    for(let i=0;i<7;i++){
      const x=(i-3)*.554,c=i%2?0xe8c381:0xadc9bd
      const side=(i===1||i===4||i===6) ? .536 : .267
      for(const s of [-1,1]){
        n.drape(tile,q(x,.049+s*side),u,.037,r(.396,.53),.031,c,T.cloth)
        n.drape(tile,q(x+.261*s,.049),u,.037,.027,side*1.827,c,T.cloth)
      }
      if(side>.5)n.drape(tile,q(x,.049),u,.037,.487,.033,c,T.cloth)
    }
    n.drape(tile,q(.675,-.244),u,.046,.129,.106,0xcb5537,T.concrete)
  }else{
    const x=.746*r.int(-2,2)
    n.drape(tile,q(x,-.278),u,.036,.611,.542,0x504d48,r()<.68?T.drain:T.hatch)
    for(let j=0;j<2;j++)n.drape(tile,q(x+r(-.33,.31),r(-.193,.422)),u,.041,.481,.316,0x937042,T.litter)
    n.drape(tile,q(r(-1.336,1.336),-.104),u,.043,1.17,.822,soil,T.grime)
  }
}
