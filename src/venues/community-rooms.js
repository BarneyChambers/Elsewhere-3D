import {at,basis,TAU} from '../geo.js'
import {T} from '../mesh.js'
import {ring} from './pavilions.js'

export const civicSizes={
  archiveCart:[1.83,.723,1.256],cinemaScreen:[4.51,.748,2.546],judgesBench:[3.76,1.13,1.711],
  starProjector:[1.73,1.51,2.231],reefTank:[2.712,1.213,1.912],soundDesk:[2.613,1.21,1.452],
  printStand:[1.91,.542,2.184],pottersWheel:[1.373,1.151,1.32],plungeBath:[2.631,1.887,.914],
  proscenium:[4.44,1.871,2.597],theatreSeat:[2.327,.907,1.166]
}

const focus={
  reading:'archiveCart',cinema:'cinemaScreen',courthouse:'judgesBench',planetarium:'starProjector',
  aquarium:'reefTank',studio:'soundDesk','art-house':'printStand',pottery:'pottersWheel',bath:'plungeBath',theatre:'proscenium'
}

export function communityRoom(room,place,along,q,u,breadth,depth){
  const id=room.venue,signature=focus[id]
  if(!signature)return false
  const back=[-u[0],-u[1]],size=civicSizes[signature]
  const show=['cinema','theatre','courthouse','planetarium'].includes(id)
  const z=depth-size[1]*.5-.436
  for(const x of [0,2.79,-2.79,4.42,-4.42]){
    if(place(signature,q(x,z),back))break
  }
  if(!room.fittings.some(f=>f.type===signature))along(signature)
  if(show){
    if(id==='courthouse'){
      place('lectern',q(-2.336,depth-3.067),u)
      place('desk',q(2.496,depth-3.166),back)
    }
    const limit=Math.min(breadth-1.05,9.61)
    for(let a=2.337;a<limit;a+=3.24)for(const s of [-1,1]){
      for(let b=depth-(id==='courthouse'?5.1:3.694);b>2.174;b-=1.877){
        if(room.fittings.length>38)break
        const seat=place('theatreSeat',q(a*s,b),u)
        if(seat)seat.colour=id==='courthouse'?walnut:id==='planetarium'?blue:id==='theatre'?green:red
      }
    }
    if(id==='planetarium')along('noticeboard')
    along('counter',true)
    return true
  }
  let index=0
  const width=size[0]
  for(let x=width*.5+1.107;x<Math.min(11.06,breadth-.543);x+=width+1.71){
    for(const side of [-1,1]){
      const facing=side>0?u:back
      for(let h=2.944;h<depth-2.289;h+=size[1]+2.704){
        if(room.fittings.length>=24)break
        const type=id==='reading'&&index%3?'bookcase':id==='studio'&&index%2?'desk':signature
        const piece=place(type,q(side*x,h),facing)
        if(piece)piece.variant=++index
      }
    }
  }
  const walls=id==='reading'?['bookcase','table','armchair','bookcase','desk']:
    id==='studio'?['files','desk','armchair','cabinet']:
      id==='bath'?['bench','sinkUnit','cabinet','plant']:
        id==='pottery'?['shelf','table','sinkUnit','rack']:['counter','plant','armchair','desk']
  for(const item of walls)along(item)
  return true
}

const graphite=0x34404a,cream=0xebe2c5,walnut=0x744c33,red=0x903543,brass=0xce9b48
const iron=0x5a6569,coal=0x212327,blue=0x286481,water=0x398b97,green=0x397554
const palette=[red,brass,blue,green,cream,0xdf7749,0x705275]

export function fixtureFrame(m,f,y){
  const {p,u}=f,q=basis(p,u),pt=(x,z,h)=>at(q(x,z),y+h)
  const box=(x,z,h,w,d,H,c,t=T.wood)=>m.box(q(x,z),y+h,w,H,d,c,t,u,true)
  const post=(x,z,h,r,H,c,t=T.metal,r2=r,sides=9)=>m.pole(q(x,z),y+h,H,r,c,t,sides,r2)
  const bar=(x,z,h,X,Z,H,r,c,t=T.metal,sides=6)=>m.beam(pt(x,z,h),pt(X,Z,H),r,c,t,sides)
  const loop=(x,z,h,w,d,r,c,t=T.metal)=>ring(m,q,x,z,y+h,w,d,r,c,t)
  return {m,q,u,pt,box,post,bar,loop}
}

function audience({m,box},colour=red){
  // Keep three separate backs and cushions, sharing a plinth at street distance.
  if(m.coarse)box(0,0,.082,1.912,.517,.334,graphite,T.metal)
  for(const x of [-.727,0,.727]){
    if(!m.coarse)box(x,0,.082,.458,.517,.334,graphite,T.metal)
    box(x,0,.382,.657,.726,.149,colour,T.cloth)
    box(x,-.311,.472,.666,.172,.644,colour,T.cloth)
    if(!m.coarse)for(const side of [-1,1])box(x+side*.328,.023,.504,.066,.613,.153,walnut)
  }
}

function stage({m,box,post,pt,bar},theatre){
  box(0,-.242,.088,4.361,.211,2.431,graphite,T.clothDark)
  if(theatre){
    box(0,0,0,4.41,1.828,.271,walnut,T.boards)
    for(const side of [-1,1])for(let j=0;j<6;j++){
      post(side*(2.089-j*.106),.612+Math.sin(j*2.1)*.094,.246,.114,2.311,j%2?red:0x732939,T.clothDark,.137,7)
    }
    box(0,.612,2.231,4.42,.419,.312,red,T.clothDark)
    for(let j=-3;j<=3;j++)post(j*.411,.641,2.166,.084,.088,cream,T.light)
    post(.393,.061,.252,.213,.036,iron)
    post(.393,.061,.276,.022,1.24,iron)
    bar(.394,.061,1.517,.271,.176,1.572,.047,graphite)
  }else{
    box(0,-.104,.586,3.485,.076,1.694,0x729daa,T.enamel)
    for(const sign of [-1,1]){
      box(sign*1.957,.057,.061,.349,.568,2.274,coal,T.clothDark)
      for(let j=0;j<3;j++)bar(sign*1.956,.341,.471+j*.637,sign*1.956,.356,.471+j*.637,.146,iron)
    }
    bar(.867,-.053,1.785,.867,-.041,1.785,.325,cream,T.enamel)
    for(const [x,w,h,c,z] of [[-.69,.989,1.829,blue,-.031],[.532,.941,1.357,green,-.018],[1.126,.495,1.092,green,-.006]]){
      m.tri(pt(x-w,z,.603),pt(x,z,h),pt(x+w,z,.603),c,T.enamel)
    }
    box(0,.005,.478,3.523,.086,.121,coal,T.metal)
  }
}

function courtroom({box,post,bar}){
  box(0,0,0,3.593,1.009,1.027,walnut,T.siding)
  box(0,0,.989,3.735,1.116,.127,0x503427)
  for(let j=-2;j<=2;j++){
    box(j*.682,.509,.143,.624,.079,.693,0x56311f)
    box(j*.682,.552,.179,.544,.036,.605,0x845939)
  }
  post(.077,.133,1.119,.176,.049,brass,T.brass)
  post(.077,.133,1.144,.021,.517,brass,T.brass)
  bar(-.322,.133,1.594,.479,.133,1.594,.023,brass,T.brass)
  for(const x of [-.29,.444]){
    for(const s of [-1,1])bar(x,.133,1.583,x+s*.136,.133,1.302,.009,brass,T.brass)
    post(x,.133,1.266,.047,.052,brass,T.brass,.154)
  }
  post(-1.06,.044,1.116,.158,.049,0x452d23,T.wood)
  bar(-1.067,.039,1.227,-.748,.284,1.227,.024,walnut,T.wood)
  bar(-1.132,.115,1.227,-1,-.057,1.227,.063,walnut,T.wood)
}

function projector({box,post,m,pt}){
  box(0,0,.017,1.472,1.268,.331,graphite,T.enamel)
  post(0,0,.341,.478,.663,iron,T.metal,.306)
  post(0,0,.944,.357,.469,graphite,T.metal,.68,14)
  post(0,0,1.398,.68,.456,graphite,T.metal,.453,14)
  post(0,0,1.849,.454,.191,iron,T.metal,.126,12)
  for(let i=0;i<14;i++){
    const a=TAU*i/14
    const p=(d,h)=>pt(d*Math.sin(a),d*Math.cos(a),h)
    m.beam(p(.519,1.527),p(.719,1.604),.096,brass,T.brass,7,.101,true)
    m.beam(p(.717,1.604),p(.739,1.613),.069,0x75b2c9,T.light,7,.069,true)
  }
}

function tank({box,bar,pt,m}){
  box(0,0,0,2.697,1.196,.714,graphite,T.siding)
  box(0,-.476,.647,2.561,.159,1.182,0x246777,T.wallTile)
  box(0,.022,.688,2.551,1.061,.124,0xb0a580,T.gravel)
  for(const s of [-1,1])box(s*1.287,0,.673,.12,1.188,1.139,graphite,T.metal)
  box(0,0,1.768,2.697,1.19,.144,graphite,T.enamel)
  box(0,.229,1.734,2.237,.163,.036,0x84d5dc,T.light)
  for(let j=-5;j<=5;j++){
    const x=j*.207
    bar(x,-.236,.763,x+.127,-.241,1.113+.283*Math.sin(4.1*j),.048,green,T.leaf)
  }
  for(const [x,z,h,c,sign] of [[-.873,.219,1.307,brass,1],[.664,.006,1.461,0xec7b44,-1],[.159,.256,1.094,cream,1]]){
    m.beam(pt(x-.174*sign,z,h),pt(x+.071*sign,z,h),.018,c,T.enamel,7,.109,true)
    m.beam(pt(x+.067*sign,z,h),pt(x+.192*sign,z,h),.109,c,T.enamel,7,.034,true)
    m.tri(pt(x-.163*sign,z,h),pt(x-.292*sign,z,h+.12),pt(x-.292*sign,z,h-.097),c,T.enamel)
    bar(x+.111*sign,z+.093,h+.025,x+.111*sign,z+.112,h+.025,.016,coal)
  }
}

function mixer({m,box,post,bar}){
  for(const s of [-1,1]){
    box(s*1.059,0,0,.263,1.074,.716,iron,T.metal)
    box(s*.901,-.441,.858,.522,.216,.519,coal,T.clothDark)
    bar(s*.901,-.342,1.119,s*.901,-.311,1.119,.167,iron)
  }
  box(0,0,.674,2.604,1.159,.191,graphite,T.enamel)
  for(let j=-6;j<=6;j++){
    const x=.153*j
    if(!m.coarse)box(x,.192,.866,.044,.419,.02,coal,T.metal)
    box(x,.127+.139*Math.sin(j*8),m.coarse?.865:.886,.082,.094,.036,j%3?cream:red,T.enamel)
    if(!m.coarse)post(x,-.198,.865,.042,.073,brass,T.brass)
  }
  box(0,-.437,.876,1.163,.117,.357,coal,T.metal)
  for(let i=-5;i<=5;i++)box(i*.097,-.374,.893,.053,.031,.169+.098*Math.cos(i),green,T.light)
  bar(-1.184,.372,.812,-1.184,.373,1.309,.024,iron)
  bar(-1.184,.373,1.309,-.773,.471,1.349,.027,iron)
  bar(-.822,.468,1.342,-.679,.494,1.299,.058,coal)
}

function display({m,box,pt},index){
  for(const side of [-1,1]){
    box(side*.683,0,.021,.096,.512,.059,iron,T.metal)
    box(side*.683,0,.043,.062,.067,.621,iron,T.metal)
  }
  box(0,0,.513,1.87,.137,1.639,walnut)
  // A blank mount around a shallow print. The paper material carries
  // the evacuation poster, so keep the artwork on unprinted surfaces.
  box(0,.078,.611,1.683,.041,1.448,cream,T.solid)
  const disc=(x,h,r,c)=>m.beam(pt(x,.139,h),pt(x,.158,h),r,c,T.solid,20,r,true)
  const colour=i=>palette[(i+index)%palette.length]
  if(index%2){
    box(-.296,.108,1.047,.792,.031,.945,colour(1),T.solid)
    box(.319,.129,.728,.734,.021,.643,colour(3),T.solid)
    disc(.329,1.662,.293,colour(6))
    return
  }
  // A sun setting behind two headlands, reflected in the bay.
  box(0,.111,.702,1.49,.022,1.27,0xeb9a6d,T.solid)
  disc(.277,1.587,.248,0xffdb79)
  box(0,.169,.702,1.49,.014,.434,0x356676,T.solid)
  const hill=(z,l,r,x,h,c)=>m.tri(pt(l,z,1.137),pt(r,z,1.137),pt(x,z,h),c,T.solid)
  hill(.165,-.41,.745,.67,1.588,0x845165)
  hill(.172,-.745,.42,-.431,1.724,0x64405e)
  hill(.178,-.745,.08,-.745,1.476,0x282942)
  hill(.184,.06,.745,.745,1.337,0x282942)
  for(let j=0;j<5;j++)
    box(.276+.056*Math.sin(j*8),.182,1.067-j*.072,.313-j*.044,.012,.027,0xfaca7d,T.solid)
}

function crafts({post,box}){
  box(0,0,.057,1.28,1.068,.469,walnut,T.boards)
  post(0,0,.52,.341,.108,iron)
  post(0,0,.619,.456,.076,cream,T.porcelain)
  post(0,0,.692,.148,.239,0xbf7751,T.clay,.316,14)
  post(0,0,.923,.316,.262,0xc67e5b,T.clay,.123,14)
  post(0,0,1.18,.123,.077,0xab6947,T.clay,.159,14)
  post(0,0,1.254,.148,.006,walnut,T.dark)
}

function plunge({box,bar}){
  box(0,0,0,2.591,1.835,.466,water,T.azulejo)
  box(0,0,.465,2.484,1.694,.021,0x4b9caa,T.pool)
  for(const side of [-1,1]){
    box(0,side*.862,.398,2.601,.134,.182,cream,T.porcelain)
    box(side*1.224,0,.399,.146,1.754,.184,cream,T.porcelain)
  }
  for(const x of [-.314,.314]){
    bar(x,-.843,.573,x,-.843,.841,.037,brass,T.brass)
    bar(x,-.843,.834,x,-.491,.834,.037,brass,T.brass)
  }
}

function bookCart({box,bar}){
  for(const s of [-1,1]){
    box(s*.823,0,.089,.079,.656,1.133,walnut)
    for(const a of [-1,1])bar(s*.758,a*.216,.12,s*.758,a*.303,.12,.116,iron)
  }
  for(let j=0;j<3;j++){
    const h=.229+j*.336
    box(0,0,h,1.649,.677,.067,walnut)
    for(let i=-7;i<=7;i++)box(i*.098,0,h+.066,.082,.575,.188+.063*Math.sin(i*3.78),palette[(i+j+7)%7],T.cloth)
  }
}

export function civicPiece(m,f,y){
  const frame=fixtureFrame(m,f,y)
  switch(f.type){
  case 'cinemaScreen':return stage(frame,false)
  case 'proscenium':return stage(frame,true)
  case 'theatreSeat':return audience(frame,f.colour)
  case 'judgesBench':return courtroom(frame)
  case 'starProjector':return projector(frame)
  case 'reefTank':return tank(frame)
  case 'soundDesk':return mixer(frame)
  case 'printStand':return display(frame,f.variant??0)
  case 'pottersWheel':return crafts(frame)
  case 'plungeBath':return plunge(frame)
  case 'archiveCart':return bookCart(frame)
  }
}
