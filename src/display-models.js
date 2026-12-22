import {T} from './mesh.js'

// The table frame supplies rotation, surface height and placement. All
// lengths are in metres. Let the actual silhouette and the same label
// colours as the pack carry these at arm's length.
const ink=0x23292c,paper=0xeee3c5,blue=0x387fa6,sky=0x8fc6d4,sea=0x317f7e,navy=0x304d68
const red=0xb43f32,pink=0xd6826b,gold=0xda9837,lemon=0xf2cb53,orange=0xd86a24,pine=0x467043
const steel=0x8a9799,brass=0xbd813c,cream=0xf6dbae,wood=0x945b33,brown=0x623d29
const {cloth,metal,glass,slab}=T
const models={}
function aid(s,x,z,h,c){
  s.flat(x,z,h,.068,.022,c)
  s.flat(x,z,h+.0004,.022,.068,c)
}
function cover(s,x,z,h,c){
  s.flat(x,z,h,.109,.079,cream)
  for(let i=0;i<3;i++)s.flat(x-.008,z-.02+i*.02,h+.001,.068-i*.01,.004,c)
}
function scene(s,x,z,h){
  s.flat(x,z,h,.14,.092,sky)
  s.flat(x,z+.022,h+.001,.14,.048,pine)
  s.flat(x-.03,z+.016,h+.002,.061,.052,navy,slab,.62)
  s.pole(x+.033,z-.019,h+.002,.003,.016,lemon,slab,8)
}

for(const [id,c] of Object.entries({book:pine,diary:brown,roadbook:gold})){
  models[id]=(s,x,z)=>{
    const h=id==='diary'?.048:.037
    s.box(x,z,0,.192,.006,.236,c,cloth)
    s.box(x,z,.006,.178,h-.012,.22,paper,T.paper)
    s.box(x-.089,z,.003,.016,h,.236,c,cloth)
    s.box(x,z,h-.006,.192,.006,.236,c,cloth)
    s.flat(x-.069,z,h+.001,.005,.226,brass)
    if(id==='roadbook')scene(s,x+.007,z-.019,h+.001)
    else cover(s,x+.01,z-.027,h+.001,brown)
    s.flat(x+.041,z+.113,h*.5,.022,.061,red,cloth,-.08)
  }
}
models.letter=(s,x,z)=>{
  s.box(x,z,0,.23,.009,.14,paper,T.paper)
  for(const i of [-1,1])s.rod(x,z+.018,.012,x+i*.112,z-.067,.012,.003,wood,slab,4)
  s.pole(x,z+.014,.011,.005,.022,red,slab)
  s.flat(x,z+.014,.017,.012,.012,0x7c2922,slab,.78)
}
models.postcard=(s,x,z)=>{
  s.box(x,z,0,.18,.009,.125,paper,T.paper)
  scene(s,x,z,.01)
}
models.slides=(s,x,z)=>{
  for(const sign of [-1,1]){
    const h=sign<0?0:.009
    s.box(x+sign*.03,z,h,.092,.009,.101,sign<0?cream:ink,slab)
    s.flat(x+sign*.03,z-.009,h+.01,.065,.053,sign<0?sky:orange)
    s.flat(x+sign*.03,z+.004,h+.011,.065,.027,navy)
    s.flat(x+sign*.03,z+.034,h+.01,.049,.005,red)
  }
}
models.ticket=(s,x,z)=>{
  for(let i=0;i<3;i++){
    const a=x+i*.009,b=z-i*.012,h=i*.004
    s.box(a,b,h,.168,.004,.079,cream,T.paper)
    s.flat(a-.024,b,h+.005,.086,.043,i%2?blue:red)
    s.flat(a+.043,b,h+.005,.006,.075,ink)
  }
}
models.parcel=(s,x,z)=>{
  s.box(x,z,0,.289,.14,.192,0xaf7948,cloth)
  s.box(x,z,0,.018,.142,.195,cream,cloth)
  s.box(x,z,0,.292,.143,.015,cream,cloth)
  s.flat(x+.07,z-.043,.144,.098,.058,paper,T.paper,-.05)
  s.pole(x,z,.144,.008,.025,red,slab,8)
}

const wires={thread:[cream,brown],line:[blue,gold],wire:[brass,ink],tape:[steel,ink],fingerTape:[gold,pink],gauze:[paper,steel]}
for(const [id,[c,end]] of Object.entries(wires)){
  models[id]=(s,x,z)=>{
    const thread=id==='thread',h=thread?.104:id==='gauze'?.092:.054,r=thread?.043:.067
    s.pole(x,z,0,h,r,c,cloth,12)
    s.pole(x,z,h,.001,r*.52,end,cloth,12)
    s.pole(x,z,h+.001,.001,r*.37,ink,slab,10)
    if(id==='gauze'||id==='tape'||id==='fingerTape'){
      s.box(x+r*.96,z+.039,0,.066,h,.005,id==='fingerTape'?pink:c,cloth,.49)
      if(id==='gauze')for(const t of [-1,0,1])
        s.rod(x+t*.021,z+.054,.001,x+t*.021,z+.064,h,.002,cream,cloth,4)
    }else{
      for(let i=0;i<3;i++)s.pole(x,z,h*(.22+i*.25),.002,r+.001,end,slab,12)
      s.rod(x,z+r,.004,x+.122,z+.052,.004,.003,c,metal,4)
    }
  }
}
models.braid=(s,x,z)=>{
  for(let i=0;i<7;i++)s.rod(x-.114+i*.031,z-(i%2?.022:0),.026,x-.082+i*.031,z+(i%2?0:.024),.026,.026,i%2?brass:cream,cloth,7,true)
  for(const sign of [-1,1])s.box(x+sign*.067,z,0,.014,.054,.067,brown,cloth)
}

const tins={beans:[red,brown],sweetcorn:[pine,lemon],tuna:[blue,sky],soda:[orange,lemon]}
for(const [id,[wrap,c]] of Object.entries(tins)){
  models[id]=(s,x,z)=>{
    const h=id==='tuna'?.079:id==='soda'?.158:.136,r=id==='soda'?.045:.062
    s.pole(x,z,0,h,r,steel,metal,12)
    s.pole(x,z,.009,h-.018,r+.002,wrap,cloth,12)
    s.pole(x,z,h,.002,r-.008,ink,metal,12)
    s.pole(x,z,h+.002,.002,r-.012,steel,metal,12)
    s.box(x,z-.008,h+.004,.018,.006,.038,ink,metal)
    s.badge(x,z+r+.003,h/2,r*.63,cream,slab,10)
    s.badge(x,z+r+.004,h/2,r*.45,c,slab,9)
    if(id==='tuna')s.triangle(x-.028,z+r+.005,h/2-.015,.027,.032,sky)
    if(id==='sweetcorn')s.face(x,z+r+.005,.035,.006,.063,pine)
  }
}

const jars={water:[sky,navy,.231],travelDrops:[sea,navy,.119],fieldTonic:[brass,ink,.174],
  honey:[gold,brown,.142],marmalade:[orange,lemon,.134],crock:[0xb56742,0xc67747,.185]}
for(const [id,[c,cap,h]] of Object.entries(jars)){
  models[id]=(s,x,z)=>{
    const wide=id==='crock'||id==='honey'||id==='marmalade',r=wide?.077:id==='travelDrops'?.041:.055
    const neck=r*(wide?.83:.49),rim=h-.027
    s.pole(x,z,0,h*.14,r*.87,c,glass,10,r)
    s.pole(x,z,h*.14,h*.51,r,c,glass,10)
    s.pole(x,z,h*.65,rim-h*.65,r,c,glass,10,neck)
    s.pole(x,z,rim,.027,neck+.003,cap,metal,10)
    if(id==='crock'){
      s.pole(x,z,h,.002,neck*.76,brown,slab)
      s.pole(x,z,h+.002,.002,neck*.67,ink,slab)
      return
    }
    s.pole(x,z,h*.19,h*.37,r+.001,paper,cloth,10)
    s.face(x,z+r+.003,h*.26,r*.87,h*.2,id==='water'?blue:id==='fieldTonic'?pine:c)
    if(id==='travelDrops')s.pole(x,z,h,.032,.015,ink,slab,8,.01)
  }
}

// Produce shares the same faceted construction as the orchard, with
// the taper, stalk and leaf size fitted to each crop.
for(const [id,c] of Object.entries({apple:red,pear:0xacc355,lemon:lemon,tomato:0xc43824})){
  models[id]=(s,x,z)=>{
    const h=id==='pear'?.128:id==='tomato'?.079:.105,r=id==='tomato'?.057:.049
    const shoulder=id==='pear'?.51:id==='lemon'?.68:.89
    s.pole(x,z,0,h*.31,r*.57,c,slab,9,r)
    s.pole(x,z,h*.31,h*.42,r,c,slab,9,r*shoulder)
    s.pole(x,z,h*.73,h*.27,r*shoulder,c,slab,9,r*.37)
    if(id!=='lemon')s.rod(x,z,h,x+.011,z,h+.021,.006,brown,cloth)
    for(let i=0;i<(id==='tomato'?4:1);i++){
      const a=i*Math.PI/2
      s.box(x-.021*Math.cos(a),z-.021*Math.sin(a),h-.002,.054,.009,.019,pine,cloth,a+.37)
    }
  }
}
models.carrot=(s,x,z)=>{
  s.rod(x-.121,z,.009,x+.063,z,.04,.008,orange,slab,9,true,.039)
  for(const i of [0,1,2])s.box(x+.02-i*.044,z,.069-i*.015,.005,.005,.022-i*.004,wood,cloth,.05)
  for(const t of [-1,0,1])s.rod(x+.059,z,.047,x+.139,z+.038*t,.085,.011,pine,cloth,5,true)
}
models.sausage=(s,x,z)=>{
  for(const a of [-1,1]){
    const c=a<0?red:0xb54929
    s.rod(x+a*.083,z-.079,.024,x+a*.071,z+.037,.024,.024,c,slab,7,true)
    s.rod(x+a*.071,z+.037,.024,x+a*.031,z+.076,.024,.024,c,slab,7,true)
    s.rod(x+a*.083,z-.076,.024,x+a*.093,z-.102,.025,.009,cream,slab,6,true)
  }
  s.rod(x-.033,z+.075,.024,x+.033,z+.075,.024,.024,red,slab,7,true)
}
models.cheese=(s,x,z)=>{
  s.box(x,z,0,.164,.073,.109,lemon,slab)
  s.box(x,z,0,.168,.009,.112,orange,slab)
  for(const [a,b,r] of [[-.048,-.012,.018],[.038,-.026,.011],[.012,.019,.023]])
    s.pole(x+a,z+b,.073,.001,r,brass,slab,8)
}
models.milk=(s,x,z)=>{
  s.box(x,z,0,.096,.19,.096,paper,T.paper)
  s.box(x,z,.012,.075,.109,.098,blue,T.paper)
  s.badge(x,z+.05,.072,.025,cream,slab,9)
  s.box(x,z,.166,.098,.02,.098,blue,T.paper)
  s.box(x,z,.19,.096,.021,.065,cream,T.paper)
  s.box(x,z,.211,.096,.019,.016,sky,T.paper)
}
models.chocolate=(s,x,z)=>{
  s.box(x,z,0,.116,.028,.177,brown)
  for(const i of [-1,1])for(let j=0;j<2;j++)s.box(x+.027*i,z-.067+j*.041,.027,.049,.012,.033,wood,slab)
  s.box(x,z+.042,0,.124,.04,.102,0x96313d,cloth)
  s.flat(x,z-.004,.041,.12,.014,cream)
  s.flat(x,z+.047,.041,.043,.043,lemon,cloth,.75)
}
models.oats=(s,x,z)=>{
  for(const t of [-1,0,1]){
    const X=x+t*.034
    s.rod(x+t*.008,z+.109,.007,X,z-.084,.014,.005,brass,cloth)
    for(let i=0;i<4;i++)s.rod(X,z-.09+i*.018,.014,X+(i%2?-.021:.021),z-.113+i*.018,.017,.01,cream,cloth,5,true)
  }
  s.box(x,z+.04,0,.088,.027,.018,pine,cloth)
}
models.flour=(s,x,z)=>{
  s.box(x,z,0,.154,.184,.112,paper,T.paper)
  s.box(x,z,.033,.156,.096,.114,navy,T.paper)
  s.rod(x-.075,z,.185,x+.075,z,.185,.015,cream,cloth,6,true)
  s.face(x,z+.059,.049,.056,.059,lemon,T.paper)
  s.face(x,z+.06,.048,.006,.059,wood,T.paper)
}
models.seed=(s,x,z)=>{
  s.box(x,z,0,.137,.023,.187,brass,T.paper)
  s.flat(x,z+.006,.024,.109,.114,cream,T.paper)
  s.flat(x,z+.013,.025,.011,.067,pine,cloth)
  for(const sign of [-1,1])s.flat(x+sign*.023,z-.011,.026,.052,.026,pine,cloth,-.59*sign)
  s.flat(x,z-.073,.024,.135,.018,wood,T.paper)
}
models.spoiled=(s,x,z)=>{
  s.pole(x,z,0,.038,.099,0x6a7333,cloth,9,.064)
  s.pole(x+.038,z-.01,.022,.064,.051,0x4b552b,slab,7,.021)
  for(const i of [-1,1])s.pole(x-.021,z+.024*i,.036,.01,.013,0xb4b37b,slab,6)
}
const packs={coldPack:blue,fieldPad:pine,foilSheet:steel,heatPouch:red}
for(const [id,c] of Object.entries(packs)){
  models[id]=(s,x,z)=>{
    const h=id==='foilSheet'?.048:.036,finish=id==='foilSheet'?metal:cloth
    s.box(x,z,0,.143,h,.178,c,finish)
    for(const i of [-1,1]){
      s.box(x,z+i*.094,0,.159,h*.74,.022,c,finish)
      s.flat(x,z+i*.094,h*.74+.001,.125,.005,ink)
    }
    if(id==='fieldPad')aid(s,x,z,h+.001,paper)
    if(id==='coldPack'){
      for(const a of [0,1.047,2.094])s.flat(x,z,h+.001,.097,.011,paper,cloth,a)
    }
    if(id==='foilSheet'){
      s.box(x,z,0,.145,h+.002,.058,gold,cloth)
      s.flat(x-.015,z,h+.003,.093,.011,paper,T.paper)
    }
    if(id==='heatPouch'){
      s.box(x,z-.108,0,.061,.031,.031,ink,slab)
      for(let i=-1;i<=1;i++)s.flat(x+.024*i,z,h+.001,.013,.059,lemon,cloth,.24)
    }
  }
}
for(const [id,c] of Object.entries({comfortTin:blue,plasters:sea,sewing:0x276760,soap:paper,matches:wood})){
  models[id]=(s,x,z)=>{
    const h=id==='sewing'?.067:.041
    s.box(x,z,0,.149,h-.016,.098,c,slab)
    s.box(x,z,h-.016,.152,.016,.101,c,slab)
    if(id==='soap')s.box(x,z,0,.043,h+.001,.102,blue,cloth)
    if(id==='comfortTin'){
      for(const sign of [-1,1])s.pole(x+.031*sign,z-.024,h,.003,.015,brass,slab)
      s.pole(x,z,h+.002,.004,.035,lemon,slab,10)
      for(const sign of [-1,1])s.pole(x+.014*sign,z-.008,h+.006,.001,.004,ink,slab,6)
      s.pole(x,z+.011,h+.006,.001,.01,brown,slab,6)
    }
    if(id==='plasters'){
      s.flat(x,z,h+.001,.098,.037,brass,cloth,-.32)
      s.flat(x,z,h+.002,.039,.03,cream,cloth,-.32)
    }
    if(id==='sewing'){
      for(const i of [-1,0,1])s.box(x+i*.034,z,h,.026,.018,.067,[red,cream,blue][i+1],cloth)
      s.box(x,z,h+.018,.131,.007,.012,brass,metal)
    }
    if(id==='matches'){
      s.flat(x,z,h+.001,.12,.084,paper)
      s.flat(x,z,h+.002,.077,.06,red)
      s.box(x+.021,z,h+.003,.136,.007,.008,cream,cloth,-.41)
      s.box(x-.041,z+.027,h+.003,.025,.011,.013,red,cloth,-.41)
    }
  }
}
for(const [id,c] of Object.entries({boostGel:orange,muscleRub:0x89a269})){
  models[id]=(s,x,z)=>{
    const gel=id==='boostGel'
    s.box(x,z,0,.104,.033,.161,c,cloth)
    s.box(x,z+.082,0,.111,.014,.016,c,slab)
    s.box(x,z-.097,0,.047,.036,.035,gel?lemon:pine,slab)
    s.flat(x,z,.034,.067,.089,gel?red:cream,T.paper)
    s.flat(x,z,.035,.023,.072,gel?lemon:pine,cloth,.47)
    if(gel)s.flat(x,z,.036,.052,.013,lemon)
  }
}
models.ankleWrap=(s,x,z)=>{
  s.box(x,z,0,.118,.054,.156,cream,cloth)
  for(const i of [-1,1])s.flat(x,z,.055,.168,.027,sea,cloth,.82*i)
  s.flat(x,z+.064,.056,.112,.017,wood,cloth)
}

models.lens=(s,x,z)=>{
  s.pole(x,z,0,.111,.061,ink,metal,12)
  s.pole(x,z,.012,.028,.063,navy,metal,12)
  s.pole(x,z,.075,.02,.063,brass,metal,12)
  s.pole(x,z,.111,.002,.05,steel,metal,12)
  s.pole(x,z,.113,.002,.043,navy,glass,12)
  s.pole(x-.017,z-.014,.115,.001,.016,sky,glass,8)
}
for(const id of ['compass','watch']){
  models[id]=(s,x,z)=>{
    const c=id==='watch'?brass:steel
    s.pole(x,z,0,.041,.068,c,metal,14)
    s.pole(x,z,.041,.003,.057,paper,slab,14)
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4
      s.flat(x+.05*Math.sin(a),z+.05*Math.cos(a),.045,.006,.012,ink,slab,-a)
    }
    if(id==='compass'){
      s.flat(x,z,.046,.014,.091,red,cloth,.56)
      s.flat(x,z,.047,.009,.071,pine,cloth,-.93)
    }else{
      s.box(x,z-.076,.008,.047,.022,.024,c,metal)
      s.flat(x+.01,z+.006,.046,.035,.008,ink,cloth,.52)
      s.flat(x-.008,z-.017,.046,.007,.05,ink,cloth,-.49)
    }
    s.pole(x,z,.047,.006,.009,c,metal)
  }
}
models.cassette=(s,x,z)=>{
  s.box(x,z,0,.151,.023,.097,ink,slab)
  s.flat(x,z-.009,.024,.139,.064,cream)
  s.flat(x,z-.024,.025,.127,.018,red)
  for(const i of [-1,1]){
    s.pole(x+.037*i,z+.009,.025,.003,.017,ink,slab)
    s.pole(x+.037*i,z+.009,.028,.002,.01,steel,metal)
  }
}
models.cell=(s,x,z)=>{
  s.box(x,z,0,.062,.104,.042,ink,metal)
  s.box(x,z,.071,.063,.035,.043,brass,metal)
  s.face(x,z+.022,.023,.047,.018,lemon)
  for(const i of [-1,1])s.pole(x+.014*i,z,.106,.015,.009,steel,metal,6)
}
models.fuse=(s,x,z)=>{
  s.rod(x-.076,z,.026,x+.076,z,.026,.021,sky,glass,10,true)
  for(const sign of [-1,1]){
    s.rod(x+.052*sign,z,.026,x+.087*sign,z,.026,.026,brass,metal,8,true)
    s.box(x+sign*.107,z,.024,.041,.005,.016,steel,metal)
  }
  s.rod(x-.053,z,.047,x+.053,z,.047,.004,orange,metal)
}
models.bell=(s,x,z)=>{
  s.pole(x,z,0,.029,.067,ink,metal,12)
  s.pole(x,z,.029,.047,.062,brass,metal,12,.052)
  s.pole(x,z,.076,.025,.052,gold,metal,12,.023)
  s.pole(x,z,.101,.015,.012,ink,metal)
  s.rod(x,z,.038,x+.093,z,.033,.009,steel,metal)
  s.box(x+.109,z,.017,.038,.031,.041,ink,slab)
}
models.radio=(s,x,z)=>{
  s.box(x,z,0,.164,.145,.06,0x4d5b48,metal)
  s.face(x,z+.031,.09,.136,.037,ink)
  s.face(x,z+.032,.099,.113,.017,lemon)
  for(let i=0;i<4;i++)s.face(x,z+.031,.014+i*.017,.124,.008,ink)
  s.pole(x+.046,z,.145,.024,.021,ink,slab)
  s.rod(x-.061,z,.145,x-.084,z,.277,.005,steel,metal,5,true)
}
models.dice=(s,x,z)=>{
  for(const sign of [-1,1]){
    const X=x+sign*.04,Z=z+sign*.017
    s.box(X,Z,0,.068,.068,.068,sign<0?paper:red,slab)
    const dot=sign<0?ink:cream
    for(const i of [-1,1]){
      s.pole(X+.017*i,Z+.017*i,.068,.002,.007,dot,slab,7)
      if(sign>0)s.pole(X-.017*i,Z+.017*i,.068,.002,.007,dot,slab,7)
    }
    s.badge(X,Z+.035,.034,.008,dot)
  }
}
models.eightball=(s,x,z)=>{
  s.pole(x,z,0,.027,.032,ink,slab,12,.06)
  s.pole(x,z,.027,.04,.06,ink,slab,12)
  s.pole(x,z,.067,.031,.06,ink,slab,12,.032)
  s.pole(x,z,.098,.002,.026,cream,slab,12)
  for(const sign of [-1,1]){
    s.pole(x,z+.009*sign,.1,.001,.011,ink,slab,7)
    s.pole(x,z+.009*sign,.101,.001,.005,cream,slab,7)
  }
}

export const hasDisplayModel=id=>Object.hasOwn(models,id)
export function drawDisplay(s,id,x,z){
  models[id](s,x,z)
}
