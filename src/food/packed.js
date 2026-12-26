import {T} from '../mesh.js'

const paper=0xfee9bd,white=0xfffaf0,steel=0xbdbeb4,blue=0x32698c,leaf=0x76a234,red=0xb32529
const cocoa=0x592e1e,biscuit=0xe2ae5d,amber=0xe9932b,plum=0x782c51
const glass={
  water:[0x6eb1c3,43,64,blue],dirty:[0x87805b,45,45,0x714628],
  juice:[0xdc7b26,46,49,leaf],lemonade:[0xedd264,39,64,blue],
  grapeJuice:[0x783454,52,38,leaf],guavaJuice:[0xf7836c,51,50,leaf]
}

// Label marks have shallow relief so their colours still read at arm's
// length. Pull tabs, fold lines and opened wrappers use the same mesh.
function bottle({box,disc,rod},id,open=false){
  const [drink,r,y,cap]=glass[id]
  const label=id==='water'?0xecffff:id==='dirty'?0xba8c56:paper
  disc(0,-112,0,r-9,11,drink,r)
  disc(0,-101,0,r,y+101,drink)
  disc(0,y,0,r,85-y,drink,25)
  disc(0,85,0,25,13,drink,17)
  disc(0,98,0,17,24,drink)
  if(open){
    disc(0,117,0,17,10,drink)
    disc(0,125,0,19,4,drink)
    disc(0,128,0,13,1.2,0x214051)
  }else disc(0,117,0,21,12,cap,21,12,T.metal)
  disc(0,-52,0,r+1,74,label)
  disc(0,-48,0,r+2,6,cap)
  const mark=(x,y,size,c,z=1)=>rod([x,y,r-7],[x,y,r+2+z],size,c,size,10)
  if(id==='water'){
    for(const side of [-1,1]){
      rod([0,4,r+2],[side*24,-22,r-2],4,blue)
      rod([side*21,-18,r-2],[side*30,-11,r-8],4,blue)
    }
    for(const h of [-92,-74,36,53])disc(0,h,0,r+2,5,0x9dd0dc)
  }else if(id==='dirty'){
    for(const s of [-1,1])rod([-17,-13+s*18,r],[17,-13-s*18,r],4,red)
    for(let i=0;i<5;i++)box(-24+i*10,-91+(i*7)%17,41,7,6,6,0x615534)
    rod([-32,27,26],[29,36,28],7,0x604236,5)
  }else if(id==='grapeJuice'){
    for(const [x,h] of [[-15,-6],[1,-6],[17,-6],[-7,-19],[9,-19],[1,-32]])mark(x,h,8,plum)
    rod([1,0,r+5],[15,11,r+2],5,leaf,2)
  }else if(id==='lemonade'){
    mark(0,-10,22,amber)
    mark(0,-10,20,white,2)
    for(let i=0;i<6;i++){
      const a=Math.PI*i/3
      mark(Math.cos(a)*12,Math.sin(a)*12-10,6,0xffdb35,3)
    }
  }else if(id==='guavaJuice'){
    mark(0,-12,22,leaf)
    mark(0,-12,17,0xfd8b83,2)
    for(const x of [-7,7])mark(x,-11,3,white,3)
  }else{
    for(const x of [-8,8])mark(x,-13,14,red)
    rod([0,-2,r+4],[17,12,r+1],6,leaf,1)
  }
}

function carton({box,rod,cut},milk){
  const b=milk?-100:-77,t=milk?86:66,c=milk?blue:0xce632c,d=milk?67:51
  box(0,b,0,78,t-b,d,milk?white:biscuit)
  box(0,b+3,0,79,milk?53:35,d+1,c)
  box(0,t-21,0,79,13,d+1,c)
  const roof=milk?white:biscuit
  cut([[-d/2,t],[d/2,t],[4,t+35],[-4,t+35]],-39,78,roof,roof,true)
  for(const x of [-1,1]){
    const z=d*.5*x
    if(milk){
      rod([0,4,z],[0,4,z+x*3],18,blue,18,12)
      rod([0,4,z+x*3],[0,33,z+x*3],14,blue,1)
    }else{
      box(0,-20,z,55,7,5,cocoa)
      for(let i=-2;i<=2;i++)rod([i*10,-12+i*i*2,z],[i*10,-12+i*i*2,z+x*4],5,cocoa,5,6)
    }
  }
  box(0,t+35,0,79,8,9,c)
}

function tin({box,rod,disc},id){
  if(id==='fish'){
    for(const y of [-32,21])box(0,y,0,134,7,79,steel,0,T.metal)
    box(0,-25,0,130,46,75,0x3f7b85)
    box(0,-11,0,131,14,76,paper)
    box(0,28,0,121,2,69,0x547579)
    for(const z of [-14,14]){
      rod([-41,33,z],[7,33,z],10,0xc3ceaf,6)
      rod([7,33,z],[20,33,z],4,0xbec9c1,9)
      disc(-34,42,z,3,2,0x263640)
    }
    for(const x of [33,44])disc(x,30,0,11,4,steel)
    disc(43,34,0,6,1,0x485453)
    return
  }
  const soda=id==='soda',h=soda?65:54,r=soda?35:46,c=soda?0xe8741b:red
  disc(0,-h,0,r-4,10,c,r)
  disc(0,10-h,0,r,h*2-19,c)
  disc(0,h-9,0,r,9,c,r-4)
  for(const y of [-h,h])disc(0,y-2,0,r-(soda?2:0),6,steel,undefined,12,T.metal)
  disc(0,h+4,9,10,1,0x47483b)
  box(0,h+5,-6,12,2,23,steel)
  disc(0,h+7,-10,4,1,0x766957)
  disc(0,-30,0,r+1,64,paper)
  if(soda){
    rod([0,2,r],[0,2,r+3],24,amber,24,12)
    for(let i=0;i<4;i++){
      const a=i*Math.PI/4
      rod([-21*Math.sin(a),2-21*Math.cos(a),r+3],[21*Math.sin(a),2+21*Math.cos(a),r+3],1.7,white)
    }
  }else for(const [x,y] of [[-12,11],[9,-6]])rod([x-6,y-6,r],[x+6,y+6,r],9,0xa14727,11)
}

function preserves({box,disc,rod},id){
  const jam=id==='jam',orange=id==='marmalade',c=jam?plum:orange?amber:0x587036
  disc(0,-63,0,38,9,c,49)
  disc(0,-54,0,49,91,c)
  disc(0,-36,0,50,59,paper)
  disc(0,37,0,49,13,c,39)
  disc(0,50,0,43,15,jam?0x9c304e:orange?amber:0xb84d31)
  for(let i=0;i<14;i++){
    const a=Math.PI*i/7
    box(Math.sin(a)*43,53,Math.cos(a)*43,4,9,4,biscuit)
  }
  if(jam){
    for(const x of [-12,12])rod([x,-14,42],[x,-14,51],12,0xb32746,12,10)
    for(const x of [-12,12])rod([x,-3,51],[1,14,51],2,leaf)
  }else if(orange){
    rod([0,-8,47],[0,-8,53],21,amber,21,12)
    for(const s of [-1,1])rod([0,-26,54],[s*13,4,54],2,paper)
    rod([0,8,53],[19,17,51],5,leaf,1)
  }else for(const [x,y,t] of [[-13,-9,leaf],[0,6,red],[15,-13,amber]])box(x,y,49,13,14,6,t,.18)
}

function pouch({rod,box,disc},id){
  const c={vaultRation:0xcb4930,orchard:0xb78436,coffee:0x77432b,rice:0x507186}[id]
  const wide=id==='coffee'||id==='orchard'
  box(0,-65,0,wide?94:76,127,43,c,0,T.cloth)
  for(const y of [-68,59])box(0,y,0,wide?99:83,11,18,paper,0,T.cloth)
  box(0,-29,0,wide?95:77,66,45,id==='vaultRation'?0xa33223:paper,0,T.cloth)
  if(id==='vaultRation'){
    for(const x of [-20,0,20]){
      rod([x,0,24],[x+6,11,24],2,white)
      rod([x+6,11,24],[x,24,24],2,white)
    }
    box(0,-12,24,44,7,4,cocoa)
    box(0,-18,24,29,6,4,cocoa)
  }else if(id==='coffee'){
    for(const x of [-19,17]){
      rod([x-2,1,22],[x+3,13,22],14,cocoa)
      rod([x-5,-6,34],[x+7,19,35],2,biscuit)
    }
  }else if(id==='rice'){
    for(let i=-2;i<=2;i++)disc(i*8,4,24,5,14-Math.abs(i)*4,white)
    box(0,-2,24,55,9,6,blue)
    box(0,-12,24,35,11,5,blue)
    box(0,-16,24,19,5,5,cocoa)
  }else{
    for(const x of [-15,15]){
      rod([x,6,22],[x,6,27],21,0xb97729,21,10)
      rod([x,6,27],[x,6,29],18,biscuit,18,10)
      rod([x,6,29],[x,6,30],7,white)
    }
    box(0,-9,31,72,6,3,leaf)
  }
}

export function packed(k,id,open=false){
  const {disc,box,rod}=k
  if(Object.hasOwn(glass,id))bottle(k,id,open)
  else if(id==='waterjar'){
    disc(0,-108,0,43,34,0xba744b,65)
    disc(0,-74,0,65,110,0x518882,59)
    disc(0,36,0,59,48,0xba744b,30)
    disc(0,84,0,30,42,paper)
    disc(0,120,0,35,9,0x518882)
    disc(0,129,0,26,1,0x428fa8)
    for(const y of [-59,9])disc(0,y,0,y<0?65:62,9,paper)
    rod([31,86,0],[75,54,0],7,0xba744b)
    rod([75,54,0],[61,-2,0],7,0xba744b)
  }else if(id==='milk'||id==='cereal')carton(k,id==='milk')
  else if(['beans','soda','fish'].includes(id))tin(k,id)
  else if(['jam','marmalade','relish'].includes(id))preserves(k,id)
  else if(['rice','orchard','vaultRation','coffee'].includes(id))pouch(k,id)
  else if(id==='sugar'||id==='flour'){
    const sugar=id==='sugar',c=sugar?blue:0x403e39
    disc(0,-64,0,44,27,paper,55,9,T.cloth)
    disc(0,-37,0,55,76,paper,38,9,T.cloth)
    disc(0,39,0,38,12,paper,25,9)
    disc(0,51,0,25,18,paper,40,8)
    disc(0,45,0,35,7,c,34,9)
    box(0,-31,46,66,55,9,c)
    if(sugar){
      for(const [x,y] of [[-12,-25],[12,-25],[0,-3]])box(x,y,52,18,18,4,white,.08)
    }else{
      for(let i=0;i<3;i++)for(const s of [-1,1])rod([0,-19+i*10,53],[s*14,-10+i*10,53],3,biscuit)
      rod([0,-27,53],[0,17,53],2,biscuit)
    }
  }else if(id==='chocolate'){
    box(0,-71,0,74,104,21,0x7d2039)
    box(0,24,0,78,11,23,steel,0,T.metal)
    box(0,35,0,68,59,12,cocoa)
    for(const x of [-22,0,22])for(const y of [35,58]){
      box(x,y,0,20,21,18,0x854931)
      box(x-2,y+14,9,12,2,1,0xbd7751)
    }
    rod([0,-20,10],[0,-20,13],25,biscuit,25,4)
    rod([0,-20,13],[0,-20,15],15,red,15,4)
  }else if(id==='crackers'||id==='trailcakes'){
    const oat=id==='trailcakes'
    for(let i=0;i<3;i++){
      const h=i*24-39
      disc(0,h,0,49,21,oat?0xa15c36:biscuit,50)
      disc(0,h+21,0,50,3,oat?biscuit:paper,45)
    }
    for(let i=0;i<9;i++)disc(Math.sin(i*2.4)*Math.sqrt(i)*13,33,Math.cos(i*2.4)*Math.sqrt(i)*13,
      oat?4:2,2,oat?plum:cocoa,undefined,6)
    if(oat){
      for(const z of [-50,50])box(0,-40,z,26,75,4,paper)
      for(const h of [-42,35])box(0,h,0,26,4,103,paper)
    }else disc(0,-42,0,53,45,0xc95b31)
  }else return false
  return true
}
