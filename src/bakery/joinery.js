import {scale} from '../geo.js'
import {T} from '../mesh.js'
import {breakfast} from './stock.js'

const styles={
  brick:[0x613327,0x254943,0xdea859,T.wood],
  stone:[0x887964,0x455d6d,0xddd5b4,T.limestone],
  court:[0x724028,0x19656a,0xe0b866,T.wood],
  panel:[0x334951,0x9d4336,0xe7d7b2,T.enamel],
  tile:[0x285280,0x367586,0xf5eed3,T.porcelain],
  timber:[0x7d4a28,0x91462f,0xeac985,T.boards],
  lantern:[0x442922,0x9f3721,0xe4b669,T.wood],
  gallery:[0x2c5453,0x547969,0xf4d596,T.wood],
  glass:[0x5a6265,0x284653,0xdedccc,T.metal],
  veranda:[0x335d66,0x4a757c,0xf7e3be,T.wood]
}

export function bakeryMaterials(room,power){
  const [timber,ink,edge,skin]=styles[room.architecture]||styles.brick
  return {timber,ink,edge,skin,kind:room.architecture,stock:room.workplace.bakehouse.stock,
    hot:!power?.outage,lights:!power?.dark&&!power?.outage,
    reduced:!!(power?.coarse||power?.bakery?.reduced),order:breakfast(room),...power?.bakery}
}

// Raised brass ear of wheat. The same stamp appears on the blue drawer,
// the peel rack and the opposite side facing the entrance.
export function sheaf({rod,disc},x,z,b,r,ink,edge,simple){
  disc(x,z,b,r,edge,T.brass,16)
  disc(x,z+.002,b,r*.91,ink,T.enamel,16)
  const stalk=(a,v,c,y,t)=>rod(x+a*r,z+.005,b+v*r,x+c*r,z+.005,b+y*r,r*t,edge,T.solid,5)
  stalk(0,-.76,0,.72,.039)
  for(const s of [-1,1]){
    for(let i=0;i<(simple?2:3);i++){
      const h=-.42+i*.29
      stalk(s*.045,h,s*(.419-.047*i),h+.32,.102)
    }
    if(!simple)stalk(s*.122,.38,s*.209,.682,.057)
  }
}

function apron(g,s){
  const {box,face,rod,disc}=g,{kind,timber,ink,edge,skin,reduced}=s
  const front=.36,shadow=scale(timber,.51),cream=0xefe0b9
  // A construction detail from the street, scaled to an interior cabinet.
  for(const hand of [-1,1]){
    const x=hand*.633
    face(x,front,.115,.54,.32,shadow)
    face(x,front+.003,.139,.49,.272,ink,skin)
    if(reduced)continue
    switch(kind){
    case 'tile':
      for(let i=-1;i<=1;i++)face(x+i*.149,front+.007,.201,.147,.147,0xf4f2db,T.azulejo)
      break
    case 'court':
      face(x,front+.009,.139,.472,.264,edge,T.screen)
      for(const k of [-1,1])rod(x+k*.202,front+.014,.218,x,front+.014,.406,.013,edge,T.brass)
      break
    case 'panel':
      for(let i=-3;i<=3;i++)box(x+i*.063,front+.007,.168,.021,.217,.017,timber,T.enamel)
      break
    case 'stone':
      face(x,front+.013,.158,.43,.23,edge,T.dressedStone)
      for(const k of [-1,1])box(x+k*.244,front-.005,.127,.037,.287,.045,timber,T.limestone)
      break
    case 'lantern':
      face(x,front+.009,.147,.449,.249,cream,T.solid)
      for(let i=-2;i<=2;i++)box(x+i*.087,front+.01,.139,.023,.272,.02,timber)
      box(x,front+.015,.264,.476,.019,.024,timber)
      break
    case 'gallery':
      for(const k of [-1,1]){
        box(x+k*.197,front+.011,.125,.035,.294,.041,edge)
        disc(x+k*.197,front+.034,.383,.031,edge,T.brass)
      }
      for(const h of [.191,.297])face(x,front+.009,h,.32,.066,timber,T.wood)
      break
    case 'glass':
      for(let i=0;i<3;i++)box(x,front+.009,.181+i*.079,.491,.032,.019,edge,T.metal)
      break
    case 'veranda':
      face(x,front+.01,.138,.479,.263,cream,T.lace)
      box(x,front+.017,.188,.495,.027,.03,edge)
      break
    case 'timber':
      for(const k of [-1,1]){
        rod(x-.194,front+.013,.27-k*.101,x+.194,front+.013,.27+k*.101,.021,timber,T.wood)
        disc(x+k*.209,front+.037,.166,.016,edge,T.brass,7)
      }
      break
    default:
      // Bent brass framing, with a turned button in the centre.
      for(const k of [-1,1])for(const j of [-1,1])
        rod(x+k*.194,front+.008,.27,x,front+.008,.27+j*.117,.008,edge,T.brass)
      disc(x,front+.014,.27,.056,edge,T.brass,12)
      disc(x,front+.018,.27,.033,timber,T.wood,10)
    }
  }
  sheaf(g,0,.364,.271,.184,ink,edge,reduced)
}

export function cabinet(g,main){
  const {box,face,subframe,m}=g,s=m.bakehouse
  const {timber,ink,edge,skin,reduced,lights}=s
  const shade=scale(timber,.54)
  box(0,0,.01,1.808,.124,.691,shade,skin)
  box(0,0,.072,1.886,.452,.709,timber,skin)
  box(0,0,.071,1.902,.029,.737,edge,T.brass)
  box(0,0,.437,1.919,.098,.775,ink,T.enamel)
  box(0,-.344,.501,1.849,.719,.049,shade,skin)
  for(const k of [-1,1]){
    box(k*.907,0,.507,.08,.739,.726,timber,skin)
    box(k*.906,.366,.507,.034,.739,.036,edge,T.brass)
  }
  if(main){
    // A recessed service opening. After reaching forward the player's
    // eye is above the box, so keep the three dishes visible from there.
    box(-.456,0,1.193,.986,.077,.738,timber,skin)
    box(-.46,0,1.251,1,.038,.79,edge,T.porcelain)
    box(.493,-.298,1.22,.907,.067,.171,edge,T.porcelain)
    box(.915,0,1.219,.087,.069,.786,edge,T.porcelain)
    box(.454,-.21,1.264,.834,.023,.017,ink,T.enamel)
    for(const x of [.044,.87])box(x,.084,1.264,.019,.023,.583,ink,T.enamel)
    apron(g,s)
    // The plain back faces the queue in some of the counter plans.
    const back=subframe(0,0,0,Math.PI)
    back.face(0,.374,.575,1.631,.58,ink,T.enamel)
    for(const k of [-1,1]){
      back.face(0,.376,.861+k*.24,1.566,.022,edge,T.brass)
      back.face(k*.759,.376,.633,.022,.47,edge,T.brass)
    }
    sheaf(back,0,.377,.861,.213,ink,edge,reduced)
  }else{
    box(0,0,1.193,1.898,.077,.738,timber,skin)
    box(0,0,1.251,1.92,.038,.79,edge,T.porcelain)
    for(let i=-1;i<=1;i++){
      const x=i*.586
      face(x,.356,.127,.545,.296,shade)
      face(x,.359,.144,.512,.259,ink,T.enamel)
      box(x,.364,.315,.153,.022,.038,edge,T.brass)
    }
  }
  for(const b of [.601,.926]){
    box(0,0,b-.062,1.865,.054,.758,timber,skin)
    box(0,0,b-.011,1.826,.011,.704,0xe3cca0,T.porcelain)
    face(0,.38,b-.041,1.84,.017,edge,T.brass)
    if(!reduced){
      const half=main&&b>.9
      box(half?-.429:0,.252,b+.245,half?.831:1.689,.011,.044,lights?0xffc57b:0x786b56,lights?T.light:T.metal)
      for(const side of [-1,1]){
        if(main&&side>0)continue
        const x=side*.438
        face(x,.383,b-.061,.159,.058,0xf4e5c9)
        face(x-.019,.385,b-.04,.089,.008,ink)
        face(x-.031,.385,b-.025,.062,.006,ink)
        face(x+.045,.385,b-.043,.026,.021,scale(ink,.67))
      }
    }
  }
}
