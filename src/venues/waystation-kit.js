import {T} from '../mesh.js'
import {TAU} from '../geo.js'

const blue=0x264e6c,green=0x296048,brass=0xcf9e52,red=0xcc4b29,white=0xece9d9,iron=0x27323a
const silver=0x858c85,glass=0x6b9a9e

// The desks reuse the ordinary drawers, chair, standing clearances and lamp.
export function waystationDesk({box,disc,pole,rod},id){
  if(id==='keeper'){
    // Harbour chart, compass rose and pivoting brass telescope.
    box(-.262,.002,.001,.517,.012,.417,0x96b3b5,T.solid)
    for(let i=0;i<6;i++){
      const x=-.476+i*.078
      box(x,-.083,.016,.068,.004,.131+Math.sin(i*.812)*.099,0xcacb95,T.solid)
    }
    disc(-.123,.097,.021,.066,blue)
    disc(-.123,.097,.024,.061,white)
    rod(-.173,.061,.025,-.074,.134,.025,.005,red)
    pole(.264,-.01,0,.043,.132,brass,T.brass)
    pole(.264,-.01,.041,.191,.032,iron,T.metal)
    pole(.264,-.01,.193,.066,.043,brass,T.brass)
    for(const [x,X,r,c] of [[.011,.157,.043,iron],[.146,.385,.068,brass],[.381,.503,.081,brass],[.494,.526,.095,iron],[.52,.531,.076,glass]])
      rod(x,.105-x*.451,.189+x*.316,X,.105-X*.451,.189+X*.316,r,c,T.brass,11,r,true)
  }else{
    // Transceiver with speaker fins, gain controls and a corded hand mic.
    box(-.243,-.066,.004,.524,.289,.273,green,T.enamel)
    box(-.243,.079,.019,.493,.251,.016,iron,T.metal)
    for(let i=0;i<7;i++)box(-.473+i*.027,.091,.065,.011,.137,.011,silver,T.metal)
    box(-.148,.092,.171,.198,.068,.019,0x8fc186,T.screen)
    for(let i=0;i<3;i++)rod(-.23+i*.08,.091,.084,-.23+i*.08,.145,.084,.028,white,T.metal,8,.03,true)
    pole(-.401,-.087,.293,.227,.009,iron,T.metal)
    box(.121,-.073,0,.101,.205,.091,iron,T.enamel)
    for(let i=0;i<4;i++)box(.121,-.024,.111+i*.021,.081,.011,.006,silver,T.metal)
    rod(.118,-.018,.022,.04,.191,.009,.011,iron)
    rod(.04,.191,.009,-.057,.104,.041,.011,iron)
    box(.359,-.061,.001,.301,.294,.251,red,T.enamel)
    box(.359,.071,.121,.169,.045,.012,white,T.mark)
    box(.359,.072,.058,.049,.171,.012,white,T.mark)
  }
}

export const waystationSizes={tickets:[1.761,.78,1.934],ferry:[2.318,1.039,2.016]}

export function stationEquipment({box,bar,post,m,pt},id){
  if(id==='tickets'){
    // A matched pair of ticket dispensers with a printer and a feed slot.
    for(const side of [-1,1]){
      const x=side*.432
      box(x,0,.011,.82,.736,.142,iron,T.metal)
      box(x,-.031,.144,.774,.658,1.717,green,T.enamel)
      box(x,.289,.764,.681,.077,.397,silver,T.metal)
      box(x,.331,.829,.512,.014,.119,iron,T.dark)
      box(x,.354,.859,.142,.062,.064,white,T.solid)
      box(x,.299,1.293,.589,.044,.363,0x9dc5ac,T.screen)
      box(x,0,1.827,.853,.714,.081,brass,T.metal)
      for(let j=0;j<5;j++)box(x-.186+j*.096,.336,1.037,.065,.014,.061,j===4?red:white,T.enamel)
      for(let j=0;j<3;j++)box(x,.331,1.338+j*.106,.341+j*.074,.014,.024,green,T.enamel)
      bar(x-.191,.341,.438,x+.191,.341,.438,.033,brass,T.brass)
    }
  }else{
    // A section model of a double-ended ferry on a chart table.
    box(0,0,.017,2.219,.963,.752,blue,T.siding)
    box(0,0,.754,2.304,1.026,.093,white,T.enamel)
    box(0,0,.844,2.152,.928,.061,glass,T.enamel)
    box(0,0,.903,1.471,.629,.272,red,T.enamel)
    for(const side of [-1,1]){
      const x=.764*side
      post(x,0,.903,.231,.286,red,T.enamel,.332,8)
      post(x,0,1.172,.339,.064,white,T.enamel,.338,8)
      box(side*.489,0,1.432,.209,.231,.294,blue,T.metal)
      box(side*.489,0,1.682,.226,.246,.062,red,T.enamel)
      for(let j=0;j<6;j++)box((j-2.5)*.207,.231*side,1.277,.152,.029,.089,blue,T.frosted)
      const ring=(i,r)=>pt(side*.746+Math.cos(i*TAU/16)*r,.499,.383+Math.sin(i*TAU/16)*r)
      for(let j=0;j<16;j++)m.beam(ring(j,.214),ring(j+1,.214),.057,j%4?red:white,T.enamel,6)
    }
    box(0,0,1.172,1.526,.682,.058,white,T.enamel)
    box(0,0,1.218,1.346,.443,.208,white,T.enamel)
    box(0,0,1.402,1.533,.528,.062,blue,T.enamel)
    box(0,0,1.462,.455,.421,.161,glass,T.frosted)
    box(0,0,1.618,.506,.483,.049,white,T.metal)
    post(0,0,1.657,.017,.332,iron)
    bar(-.174,0,1.902,.174,0,1.902,.017,iron)
  }
}
