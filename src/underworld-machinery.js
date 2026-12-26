import {at,basis,hash,roll,TAU} from './geo.js'
import {T} from './mesh.js'
import {parcelUV} from './parcel-print.js'
import {ordnance,servers,watch} from './underworld-command.js'

const iron=0x303e46,black=0x172328,steel=0x819399,white=0xe5dfc9,brass=0xc89b5b
const amber=0xf6b23a,red=0xad3926,green=0x46776b,olive=0x596542,blue=0x315c78
const cold=0x8ee5ec,signal=0xff5331
const both=[-1,1]

// Local coordinates are [across, back, height]. Operators face the front
// plates from negative z. Keep the small fittings in the detail pass.
function workshop(tile,p,y,u,branch,zone,index,lang){
  const {base:m,near:n}=tile,q=basis(p,u),back=[-u[0],-u[1]]
  const seed=hash(branch.id+'/'+zone+index)
  const point=(x,z,h)=>at(q(x,z),y+h)
  const block=batch=>(x,z,h,w,d,t,c,tex=T.metal,under=h>0)=>
    batch.box(q(x,z),y+h,w,t,d,c,tex,u,under)
  const rod=batch=>(a,b,r,c,tex=T.metal,count=7,end=r,cap=true)=>
    batch.beam(point(...a),point(...b),r,c,tex,count,end,cap)
  const face=(x,z,h,w,t,c,tex=T.enamel)=>n.panel(q(x,z),back,y+h,w,t,c,tex)
  const slip=(x,z,h,w,t)=>n.panel(q(x,z),back,y+h,w,t,white,T.paper,...parcelUV(tile,lang))
  const box=block(m),part=block(n),pipe=rod(m),wire=rod(n)
  const worn=roll(seed,1)<.18+branch.depth*.005
  const turn=roll(seed,2)*TAU
  // A narrow warning band. Both the end margins and the slash stay
  // inside the supporting beam, including on the narrow switch cabinets.
  function warning(x,z,h,w){
    face(x,z,h,w,.14,black)
    const count=Math.floor(w/.24)
    for(let i=0;i<count;i++){
      const a=x-w/2+i*w/count+.018
      n.quad(point(a+.105,z-.005,h),point(a,z-.005,h),
        point(a+.093,z-.005,h+.14),point(a+.198,z-.005,h+.14),amber,T.enamel)
    }
  }
  function gauge(x,z,h,r){
    wire([x,z,h],[x,z-.049,h],r,black,T.metal,12)
    wire([x,z-.049,h],[x,z-.057,h],r*.83,white,T.enamel,12)
    const angle=turn*.35-.96
    wire([x,z-.066,h],[x+r*.7*Math.sin(angle),z-.066,h+r*.7*Math.cos(angle)],.009,red,T.enamel,4)
  }
  function wheel(x,z,h,r){
    pipe([x,z+.07,h],[x,z-.14,h],r*.26,brass,T.brass)
    const end=i=>[x+r*Math.cos(turn+i*TAU/10),z-.124,h+r*Math.sin(turn+i*TAU/10)]
    for(let i=0;i<10;i++){
      wire(end(i),end(i+1),.026,red,T.enamel,5,.026,false)
      if(i%2===0)wire([x,z-.124,h],end(i),.019,red,T.metal,4,.019,false)
    }
  }
  function lamps(x,z,h,count){
    face(x,z,h,.13*count+.05,.123,black)
    for(let i=0;i<count;i++){
      const on=worn?i===0:roll(seed,37+i)>.28
      face(x+.13*(i-(count-1)/2),z-.005,h+.031,.085,.059,on?worn?signal:cold:iron,on?T.light:T.enamel)
    }
  }
  return {m,n,q,u,y,point,box,part,pipe,wire,face,slip,warning,gauge,wheel,lamps,
    worn,turn,seed,index,odd:!!(index%2)}
}

// Shelter ventilation. The blades are pitched paddles inside a recessed
// shroud. A failed cartridge is shuttered and marked for replacement.
function scrubbers(k){
  const {m,point,box,pipe,part,face,odd,worn,warning,lamps}=k
  box(0,.54,.16,4.26,1.53,3.37,green,T.seam)
  box(0,.54,3.53,4.36,1.61,.18,iron)
  for(const side of both){
    const x=side*1.04,z=-.83,h=2.24
    box(x,.54,3.71,1.42,1.21,.84,steel,T.seam)
    box(x,.54,4.55,1.55,1.35,.12,iron)
    box(x,-.56,.21,1.97,.7,1.04,iron,T.louver)
    lamps(x,-.919,.98,5)
    pipe([x,0,h],[x,z,h],.964,iron,T.metal,18)
    pipe([x,z,h],[x,z-.05,h],.875,steel,T.enamel,18)
    pipe([x,z-.05,h],[x,z-.08,h],.823,black,T.dark,18)
    if(worn&&side===1){
      face(x,z-.09,h-.59,1.15,1.18,0x876b50,T.louver)
      warning(x,z-.1,h-.1,1.16)
      continue
    }
    const blade=(a,r,d)=>point(x+Math.cos(a)*r,z-d,h+Math.sin(a)*r)
    for(let i=0;i<8;i++){
      const a=i*TAU/8+(odd?.36:0)
      m.quad(blade(a,.12,.13),blade(a+.58,.12,.11),blade(a+.78,.78,.12),blade(a+.31,.77,.24),
        side<0?0x80969a:0x617f79,T.metal)
    }
    pipe([x,z-.09,h],[x,z-.31,h],.217,brass,T.metal,10,.155)
    for(let i=-3;i<=3;i++){
      const a=i*.2,half=Math.sqrt(.815**2-a*a)
      part(x+a,z-.335,h-half,.022,.023,half*2,steel)
    }
  }
}

// A skid-mounted standby generator with a cast alternator housing,
// exhaust silencers, inspection covers and a row of insulated leads.
function generator(k){
  const {box,pipe,wire,face,part,gauge,lamps,warning,odd,worn}=k
  const paint=worn?0xaf5d28:odd?0x4d8167:0xd89b32
  box(0,0,.16,4.51,2.48,.36,iron,T.treadPlate)
  box(-.48,.12,.52,2.43,1.58,1.5,paint,T.enamel)
  box(-1.92,.12,.52,.65,2.01,2.18,iron)
  face(-1.92,-.894,.73,.51,1.73,steel,T.louver)
  pipe([.51,.16,1.28],[2.13,.16,1.28],.77,blue,T.metal,12)
  for(let i=0;i<8;i++){
    const x=.83+i*.156
    wire([x,.16,1.28],[x+.046,.16,1.28],.814,iron,T.metal,12,.814,false)
  }
  for(const x of [-1.25,-.76,-.27,.22]){
    box(x,.1,2.02,.44,1.37,.22,steel)
    part(x,-.72,1.21,.402,.17,.53,iron,T.hatch)
    wire([x,-.41,2.21],[x,-.86,1.69],.064,black,T.rust)
    wire([x,-.86,1.69],[x,-.86,1.25],.067,brass,T.brass)
  }
  for(const x of [-1.04,.08]){
    pipe([x,.57,2.12],[x,.57,3.74],.153,iron,T.rust)
    pipe([x,.57,2.63],[x,.57,3.42],.275,steel,T.metal,10)
    pipe([x,.57,3.66],[x,1.31,4.15],.154,iron,T.rust)
    pipe([x,1.31,4.14],[x,1.31,4.49],.167,black)
  }
  box(1.46,-.83,.52,1.21,.56,1.52,paint)
  gauge(1.24,-1.113,1.65,.158);gauge(1.69,-1.113,1.65,.158)
  lamps(1.46,-1.115,1.13,6);warning(0,-1.246,.26,4.35)
}

// Stasis cabinets. A recessed strip of glazing, clamps and a suspended
// service manifold give the three columns a common outline. One can be dark.
function chambers(k){
  const {box,part,pipe,wire,face,lamps,odd,worn,seed}=k
  const vacant=Math.floor(roll(seed,9)*3)-1
  for(let i=-1;i<=1;i++){
    const x=i*1.52,c=worn&&i===vacant?0x824438:odd?0x318987:0x376986
    const light=worn&&i===vacant?iron:odd?0x67ebc4:0x87ccff
    pipe([x,.14,.16],[x,.14,.73],.741,iron,T.seam,12,.648)
    pipe([x,.14,.73],[x,.14,3.48],.656,c,T.frosted,12)
    pipe([x,.14,3.46],[x,.14,3.94],.735,white,T.enamel,12,.55)
    pipe([x,.14,3.9],[x,.14,4.47],.136,steel)
    for(const h of [.72,3.33]){
      pipe([x,.14,h],[x,.14,h+.13],.7,steel,T.metal,12)
      wire([x,.14,h+.045],[x,.14,h+.081],.711,light,T.light,12,.711,false)
    }
    for(const side of both){
      box(x+.487*side,-.32,.83,.112,.157,2.53,white,T.enamel)
      part(x+.487*side,-.41,1.11,.041,.027,1.98,light,T.light)
    }
    box(x,-.51,.21,.86,.43,.36,black)
    lamps(x,-.735,.33,4)
    const dx=x+.31
    for(let j=0;j<10;j++)face(dx,-.498,1.13+j*.19,j%3?.059:.114,.022,white)
    if(worn&&i===vacant){
      for(const w of [.12,-.12])wire([x+w,-.566,1.7],[x-w,-.566,2.16],.042,amber,T.enamel,4)
    }
  }
  box(0,.16,4.32,4.32,.67,.32,steel,T.seam)
}

// Overhead lifting frame above a wheelset on slings. Different trolley
// positions and sling lengths show which axle had been taken out of service.
function hoist(k){
  const {box,pipe,wire,part,warning,odd,worn}=k
  const h=worn?.86:odd?1.54:1.17
  for(const side of both){
    const x=2*side
    box(x,0,.16,.53,2.6,.2,iron)
    for(const z of [-.87,.87]){
      box(x,z,.36,.32,.32,3.93,0xb87031)
      pipe([x,z,3.14],[x*.53,z,4.07],.091,iron,T.metal,5)
    }
    box(0,.87*side,4,4.59,.37,.39,amber)
    box(0,.87*side,4.39,4.69,.47,.094,iron)
    const a=side*1.16
    pipe([a-.092,0,h],[a+.092,0,h],.61,iron,T.metal,16)
    pipe([a-.121,0,h],[a+.121,0,h],.422,steel,T.rust,14)
    pipe([a-.143,0,h],[a+.143,0,h],.19,iron,T.metal,10)
    for(const z of [-.1,.1]){
      wire([0,z,3.34],[a*.72,z,h-.063],.032,brass,T.metal,6)
      part(a*.72,z,h-.12,.132,.067,.31,amber)
    }
  }
  pipe([-1.55,0,h],[1.55,0,h],.131,steel,T.metal,10)
  box(0,0,3.72,1.19,2.31,.46,iron)
  box(0,0,3.22,.51,.47,.56,red)
  warning(0,-1.163,3.89,1.12)
  warning(0,-1.061,4.11,4.34)
}

// Flood control. Each pump rises into a flanged return header, with
// a handwheel within reach at the front of the casting.
function pumps(k){
  const {box,pipe,wire,wheel,gauge,odd,worn}=k
  const paint=odd?green:blue
  for(const side of both){
    const x=side*1.08,coat=worn&&side<0?T.rust:T.metal
    box(x,.05,.16,1.64,2.6,.29,iron,T.rust)
    pipe([x,.76,1.11],[x,-.73,1.11],.643,paint,coat,14)
    pipe([x,-.72,1.11],[x,-1.08,1.11],.489,steel,T.metal,12,.343)
    pipe([x,.52,1.12],[x,.52,3.93],.39,paint,coat,12)
    for(const h of [1.79,1.91,3.32]){
      pipe([x,.52,h],[x,.52,h+.095],.51,iron,T.rust,12)
    }
    pipe([x,.52,2.54],[x,-.15,2.54],.113,brass)
    gauge(x,-.16,2.54,.257)
    wheel(x,-1.115,1.11,.377)
    for(let i=0;i<8;i++){
      const a=i*TAU/8,r=x+.549*Math.sin(a),y=1.11+.549*Math.cos(a)
      wire([r,-.69,y],[r,-.79,y],.054,brass,T.rust,6)
    }
  }
  pipe([-2.28,.52,3.97],[2.28,.52,3.97],.482,paint,T.metal,12)
  for(const x of [-2.16,2.16])pipe([x-.07,.52,3.97],[x+.07,.52,3.97],.555,iron,T.rust,12)
}

// Emergency communications relay on a stationary pedestal. Two concentric
// rings make the concave reflector, aimed above the field radio beneath.
function antenna(k){
  const {m,point,box,pipe,wire,face,lamps,odd,worn}=k
  const lean=odd?.42:.18
  const rim=(i,r,d)=>{
    const a=i*TAU/16,h=r*Math.sin(a),x=r*Math.cos(a)
    return point(x,.23+h*Math.sin(lean)-d*Math.cos(lean),3+h*Math.cos(lean)+d*Math.sin(lean))
  }
  box(0,.34,.16,3.68,2.12,.79,olive,T.seam)
  pipe([0,.49,.95],[0,.49,2.9],.378,iron,T.metal,10,.234)
  for(let i=0;i<16;i++){
    const tone=worn&&i===5?steel:i%2?0xb2b3a1:0x9da997
    const a=rim(i,.79,.114),b=rim(i+1,.79,.114),p=rim(i,1.48,.45),q=rim(i+1,1.48,.45)
    m.tri(rim(i,0,0),b,a,tone,T.enamel)
    m.quad(a,b,q,p,tone,T.enamel)
    m.beam(p,q,.038,iron,T.metal,5,.038,false)
    if(i%4===0)m.beam(p,rim(i,0,1.21),.027,steel,T.metal,5,.027,false)
  }
  m.beam(rim(0,0,.99),rim(0,0,1.38),.214,olive,T.enamel,9,.128,true)
  for(const side of both){
    const x=side*1.29
    box(x,-.83,.16,1.02,.91,1.15,olive)
    face(x,-1.294,.41,.84,.74,iron,T.louver)
    lamps(x,-1.308,.86,5)
    wire([x,.96,.95],[x,.96,2.69],.042,steel,T.metal,6,.018)
  }
}

function bunks(k){
  const {box,part,pipe,wire,face,worn,odd}=k
  for(const x of [-1.46,.68])for(const z of [-.56,.53])
    pipe([x,z,0],[x,z,2.04],.039,iron,T.metal,6)
  for(const h of [.31,1.27]){
    box(-.39,0,h,2.19,1.16,.087,iron)
    if(worn&&h>1){
      for(let i=0;i<7;i++)part(-1.28+i*.295,0,h+.088,.16,1.03,.021,0x937252,T.wood)
      continue
    }
    box(-.39,0,h+.087,2.08,1.07,.143,0xc4be94,T.cloth)
    part(-1.13,0,h+.23,.443,.774,.109,white,T.cloth)
    box(.114,0,h+.23,1.06,1.1,.065,odd?blue:olive,T.plaid)
    part(.114,-.564,h-.083,1.06,.058,.374,odd?blue:olive,T.plaid)
  }
  for(const x of [-1.42,-.98])wire([x,-.624,.02],[x,-.624,1.79],.033,steel)
  for(let h=.21;h<1.72;h+=.31)wire([-1.41,-.624,h],[-.98,-.624,h],.029,steel)
  box(1.2,.11,0,.79,.98,1.94,green,T.enamel)
  face(1.2,-.388,1.44,.55,.31,iron,T.louver)
  k.slip(1.2,-.389,1.25,.214,.1)
  part(1.43,-.413,.75,.058,.109,.24,iron)
}

function breakers(k){
  const {box,part,face,wire,worn,odd,lamps,gauge,warning}=k
  for(let i=-1;i<=1;i++){
    const x=i*1.04
    box(x,.11,0,1.015,1.16,2.08,odd?green:steel,T.enamel)
    face(x,-.478,.16,.84,.38,iron,T.louver)
    face(x,-.478,.67,.55,.481,black)
    gauge(x,-.481,1.73,.158)
    lamps(x,-.486,1.29,4)
    const h=worn&&i===0?.691:1.064
    part(x,-.538,h,.334,.173,.098,red)
    for(const a of [-.217,.217]){
      wire([x+a,.162,2.08],[x+a,.162,2.63],.071,brass)
      for(let j=0;j<3;j++)wire([x+a,.162,2.12+.121*j],[x+a,.162,2.189+.121*j],.131,white,T.porcelain,7,.082,false)
    }
  }
  box(0,.162,2.594,3.07,.096,.088,brass,T.brass)
  warning(0,-.486,1.91,.823)
}

function instruments(k){
  const {box,part,pipe,wire,face,odd,worn,lamps}=k
  const rim=odd?green:blue
  box(0,.13,0,2.96,1.08,.92,white,T.enamel)
  box(0,.09,.92,3.2,1.34,.078,iron,T.slab)
  for(let i=-1;i<=1;i++){
    face(i*.959,-.416,.1,.917,.718,0x91b2af)
    part(i*.959,-.457,.689,.338,.09,.043,steel)
  }
  // A specimen scope, a lit inspection hood and a tray left on the edge.
  box(-.96,-.13,.998,.59,.647,.082,rim)
  pipe([-.96,.067,1.06],[-.96,.067,1.65],.057,steel)
  pipe([-.96,.067,1.61],[-.96,-.135,1.61],.075,iron)
  pipe([-.96,-.142,1.29],[-.96,-.142,1.72],.104,white,T.enamel,9)
  pipe([-.96,-.142,1.7],[-.96,-.29,1.906],.061,black)
  part(-.96,-.11,1.207,.337,.402,.043,iron)
  box(.556,.553,.998,1.65,.265,1.181,rim)
  for(const x of [-.245,1.355])box(x,.12,.998,.086,.804,1.186,steel)
  box(.553,.117,2.157,1.73,.887,.253,white)
  part(.553,.026,2.13,1.4,.199,.037,worn?iron:cold,worn?T.metal:T.light)
  lamps(.54,-.339,2.228,5)
  part(.5,-.351,1,1.19,.374,.058,steel)
  for(let i=0;i<(worn?3:6);i++){
    const x=.03+i*.188
    wire([x,-.359,1.058],[x,-.359,1.289],.07,i%2?brass:green,T.frosted)
    wire([x,-.359,1.29],[x,-.359,1.352],.049,i%2?red:white,T.enamel)
  }
}

function stores(k){
  const {box,part,pipe,odd,worn}=k
  for(const x of [-1.53,1.53])for(const z of [-.63,.63])
    box(x,z,0,.105,.101,2.55,blue)
  for(const h of [.13,1.21,2.38])box(0,0,h,3.17,1.4,.106,amber)
  for(let i=0;i<3;i++){
    const x=i-1,h=.236
    if(worn&&i===1)continue
    box(x,0,h,.884,1.14,.74,odd?0x85644b:0xab8554,T.boards)
    for(const off of [-.292,.292])part(x+off,0,h,.049,1.152,.757,iron)
    k.slip(x,-.582,.554,.312,.229)
  }
  for(const x of [-.74,.74]){
    pipe([x,.36,1.812],[x,-.38,1.812],.36,0x984f38,T.rust,12)
    for(const z of [-.397,.397])pipe([x,z+.049,1.812],[x,z-.049,1.812],.49,0xbc925e,T.wood,12)
    pipe([x,-.41,1.812],[x,-.489,1.812],.129,iron)
  }
}

function valves(k){
  const {box,pipe,wire,worn,wheel,odd,gauge,face}=k
  box(0,.536,0,3.193,.306,2.366,iron,T.rust)
  pipe([-1.55,.114,.44],[1.55,.114,.44],.176,steel,T.rust,9)
  pipe([-1.55,.114,2.038],[1.55,.114,2.038],.176,steel,T.rust,9)
  for(const x of [-.88,0,.88]){
    pipe([x,.114,.51],[x,.114,2],.119,odd?blue:green)
    pipe([x,.114,1.03],[x,-.233,1.03],.139,brass)
    wheel(x,-.282,1.03,.259)
    wire([x,.114,1.621],[x,-.161,1.621],.063,steel)
    gauge(x,-.163,1.621,.151)
  }
  face(1.37,.36,.708,.128,1.106,white)
  for(let i=0;i<11;i++)face(1.39,.349,.75+i*.098,i%5?.052:.087,.03,red)
  if(worn)face(-1.34,.364,.751,.19,.91,0x996043,T.rust)
}

function radios(k){
  const {box,part,wire,lamps,face,odd,worn,seed}=k
  for(const x of [-1.047,1.047]){
    box(x,.112,0,.952,1.14,2.26,olive,T.metal)
    for(let j=0;j<5;j++){
      const y=.182+j*.391
      face(x,-.467,y,.847,.346,black)
      if(j===1||worn&&j===3)face(x,-.475,y+.039,.693,.242,steel,T.louver)
      else{
        lamps(x+.132,-.479,y+.116,3)
        wire([x-.231,-.465,y+.175],[x-.231,-.543,y+.175],.083,steel,T.enamel)
      }
    }
  }
  box(0,0,0,1,.927,.922,iron)
  box(0,-.162,.921,1.138,1.39,.083,olive)
  box(0,.113,1.01,.94,.688,.819,olive)
  const tint=worn?iron:odd?0x529c66:0x358578
  face(0,-.239,1.092,.795,.593,tint,T.screen)
  if(!worn)for(let j=0;j<5;j++){
    const x=(roll(seed,j+52)-.5)*.6
    face(x,-.247,1.145+j*.104,.035,.028,0xc4ffbb,T.light)
  }
  part(0,-.56,1.005,.69,.282,.051,black,T.treadPlate)
  for(let i=0;i<3;i++)part(0,-.64+i*.077,1.059,.617,.048,.018,steel,T.louver)
}

const command={bunk:bunks,ordnance,servers,watch}
const plant={bunker:scrubbers,power:generator,lab:chambers,depot:hoist,drain:pumps,military:antenna}
const bays={bunker:bunks,power:breakers,lab:instruments,depot:stores,drain:valves,military:radios}

export function installMachine(tile,branch,p,y,u,zone,index,lang){
  const k=workshop(tile,p,y,u,branch,zone,index,lang)
  if(zone==='plant'){
    k.box(0,0,0,4.76,3.18,.16,0x696860,T.concrete)
    plant[branch.type](k)
  }else if(zone==='bay')bays[branch.type](k)
  else command[zone](k)
}
