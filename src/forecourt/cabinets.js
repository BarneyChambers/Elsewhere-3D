import {at,basis,normal} from '../geo.js'
import {T} from '../mesh.js'
import {brands} from '../motor-sites.js'
import {confirmedStock} from './stock.js'

const steel=0xb6b9ae,brass=0xeeb262,cream=0xfff2ca,grip=0x242c2a
const dark=0x1e282b,amber=0xf78825,lens=0x61d7a2,red=0xbb3326

// No mesh work on a steady frame, including an occupied forecourt. The
// amber mark means there isn't enough left to take a portable can.
export function cabinetCode(g,pump){
  if(!confirmedStock(g,pump.station))return -1
  const stock=g.garages[pump.station]
  const fuel=stock?.fuel??pump.reserve,repairs=stock?.repairs??pump.limit
  const bars=fuel<.5?0:Math.min(10,Math.ceil(fuel*10/pump.reserve))
  return (repairs&3)|(bars<<2)|(fuel>=44?64:0)
}

function frame(m,pump){
  // The fixture marks the inward side of the pump. Width runs along
  // the island. Keep the entire cabinet over the original metal shell.
  const tangent=normal(pump.u)
  const axis=pump.id.endsWith('/1')?tangent:[-tangent[0],-tangent[1]]
  const q=basis(pump.p,axis),floor=pump.y-1.13
  const point=(x,y,z)=>at(q(x,z),floor+y)
  const box=(x,y,z,w,h,d,c,t=T.metal)=>m.box(q(x,z),floor+y,w,h,d,c,t,axis,true)
  const disc=(x,y,z,r,c,t=T.metal,n=10)=>m.beam(point(x,y,z-.012),point(x,y,z),r,c,t,n,r,true)
  const line=(x1,y1,x2,y2,z,r,c,t=T.metal)=>m.beam(point(x1,y1,z),point(x2,y2,z),r,c,t,4,r,true)
  const sunrise=(y,z,r,c,t=T.metal)=>{
    // The curved metal housing is open along the bottom of its arc,
    // flush with the lid. Leave the centre locker clear for the handle.
    const front=point(0,y,z),back=point(0,y,z-.012)
    let a=point(-r,y,z),b=point(-r,y,z-.012)
    for(let i=1;i<=8;i++){
      const angle=Math.PI*i/8,x=-r*Math.cos(angle),h=y+r*Math.sin(angle)
      const p=point(x,h,z),q=point(x,h,z-.012)
      m.tri(front,p,a,c,t)
      m.tri(back,b,q,c,t)
      m.quad(a,p,q,b,c,t)
      a=p;b=q
    }
  }
  return {box,disc,line,sunrise}
}

// Three pressed metal crowns. Their outline and their badge both read
// from the road, before the lettering or a service command comes into view.
function crown(f,brand,number,simple){
  const {box,disc,line,sunrise}=f,{color,trim,ink}=brand
  const b=2.593
  box(0,b,-.404,1.164,.047,.72,steel)
  box(0,b+.043,-.399,1.124,.052,.659,color,T.enamel)
  if(number===0){
    // Sunray. A half sun behind the radiator and five staggered rays.
    sunrise(b+.082,-.127,.198,ink)
    sunrise(b+.082,-.114,.173,trim,T.enamel)
    box(0,b+.066,-.068,.706,.035,.044,color,T.enamel)
    if(simple)return
    sunrise(b+.083,-.1,.091,cream,T.mark)
    for(let i=-2;i<=2;i++){
      const a=Math.sin(i*.528),c=Math.cos(i*.528)
      line(a*.093,b+.082+c*.093,a*.162,b+.082+c*.162,-.092,.012,color)
    }
    for(const k of [-1,1])for(let i=0;i<2;i++)
      box(k*.317,b+.095+i*.038,-.115,.272-i*.061,.029,.089,trim,T.enamel)
  }else if(number===1){
    // Petrel. Double wing, with a swept ivory leading edge.
    for(const k of [-1,1]){
      line(0,b+.088,k*.288,b+.189,-.192,.053,color)
      line(k*.279,b+.191,k*.486,b+.139,-.192,.043,color)
      if(!simple){
        line(0,b+.103,k*.285,b+.196,-.134,.015,cream,T.mark)
        line(k*.275,b+.196,k*.473,b+.15,-.141,.014,cream,T.mark)
        line(k*.072,b+.074,k*.296,b+.13,-.148,.021,trim)
      }
    }
    disc(0,b+.09,-.129,.061,ink)
    disc(0,b+.09,-.115,.037,cream,T.mark,7)
  }else{
    // Comet. The tail disappears into a copper ring.
    line(-.438,b+.076,.207,b+.194,-.196,.032,color)
    disc(.224,b+.155,-.173,.123,ink,T.enamel,12)
    disc(.224,b+.155,-.159,.101,trim,T.enamel,12)
    if(simple)return
    for(let i=0;i<3;i++)line(-.428+i*.102,b+.104-i*.013,.15,b+.218-i*.045,-.161,.012,trim)
    for(let i=0;i<3;i++){
      const a=Math.sin(i*Math.PI/3)*.079,d=Math.cos(i*Math.PI/3)*.079
      line(.224-a,b+.155-d,.224+a,b+.155+d,-.137,.011,cream,T.mark)
    }
    disc(.224,b+.155,-.113,.027,cream,T.light,8)
  }
}

function caseBox({box,line,disc},x,tone,simple){
  box(x,2.191,-.308,.291,.231,.341,tone,T.enamel)
  box(x,2.403,-.307,.307,.059,.362,cream,T.enamel)
  box(x,2.391,-.124,.298,.018,.023,grip)
  box(x,2.462,-.247,.129,.023,.045,grip)
  if(simple){
    box(x,2.234,-.127,.134,.116,.029,steel)
    return
  }
  for(const s of [-1,1]){
    const a=x+s*.109
    box(a,2.195,-.127,.023,.253,.033,grip)
    box(a,2.363,-.103,.035,.044,.018,brass)
    box(a,2.454,-.307,.023,.014,.329,grip)
    box(x+s*.059,2.457,-.247,.018,.04,.031,steel)
  }
  // A stamped open-ended wrench, fastened to the case itself.
  disc(x,2.298,-.122,.079,grip)
  line(x-.042,2.256,x+.025,2.323,-.105,.012,cream,T.mark)
  disc(x-.037,2.262,-.092,.019,cream,T.mark,7)
  disc(x-.037,2.262,-.085,.008,grip,T.dark,7)
  line(x+.016,2.314,x+.017,2.35,-.105,.011,cream,T.mark)
  line(x+.016,2.314,x+.052,2.316,-.105,.011,cream,T.mark)
}

function gauge({box,line},state,simple){
  const n=(state>>2)&15,can=state&64
  const mark=can?lens:n?amber:red
  box(0,2.071,-.073,1.075,.091,.061,dark,T.dark)
  for(let i=0;i<10;i++){
    const lit=i<n||!n&&!i
    box(-.392+i*.097,2.087,-.039,.079,.056,.021,lit?mark:0x514c42,lit?T.light:T.enamel)
  }
  if(simple)return
  // An old square fuel pump with its glass dial and black hose.
  box(-.494,2.086,-.031,.044,.062,.014,cream,T.mark)
  box(-.494,2.117,-.022,.03,.02,.009,grip,T.dark)
  box(-.494,2.081,-.031,.058,.009,.014,cream,T.mark)
  line(-.467,2.099,-.458,2.099,-.031,.006,cream,T.mark)
  line(-.458,2.099,-.458,2.123,-.031,.006,cream,T.mark)
  line(-.458,2.123,-.468,2.137,-.031,.006,cream,T.mark)
  if(!n)line(-.522,2.084,-.458,2.145,-.013,.009,red,T.light)
}

export function buildCabinet(m,pump,code,simple){
  const f=frame(m,pump),{box,line}=f,brand=brands[pump.brand]
  const {color,ink,trim}=brand
  box(0,2.031,-.407,1.149,.134,.696,color,T.enamel)
  box(0,2.157,-.407,1.15,.041,.698,steel)
  box(0,2.189,-.709,1.139,.406,.093,ink,T.enamel)
  for(const i of [-1.5,-.5,.5,1.5])box(i*.371,2.182,-.405,.032,.421,.691,steel)
  const available=code&3
  for(let i=0;i<3;i++){
    const x=(i-1)*.371
    if(code<0){
      box(x,2.196,-.102,.338,.39,.057,ink,T.louver)
      continue
    }
    if(i<available)caseBox(f,x,pump.brand===0?red:color,simple)
    else{
      box(x,2.197,-.43,.322,.383,.085,dark,T.treadPlate)
      for(const s of [-1,1])line(x-.101,2.381+s*.092,x+.101,2.381-s*.092,-.378,.014,amber,T.mark)
      if(!simple)box(x,2.542,-.34,.089,.016,.096,steel)
    }
    // A reverse-facing telltale, rather than another row of cases.
    box(x,2.264,-.761,.196,.211,.021,i<available?trim:grip,T.enamel)
    if(i<available&&!simple)box(x,2.29,-.777,.042,.158,.017,ink)
  }
  if(code>=0)gauge(f,code,simple)
  crown(f,brand,pump.brand,simple)
}
