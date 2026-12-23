const paper=0xead7ae,white=0xf3ede0,steel=0xbac3bf,leaf=0x69844a,berry=0x662845
const honey=0xf0a536,bread=0xd59b52,brown=0x87512c,blue=0x32698c,meat=0xab4330
const scarlet=0xc63931,navy=0x3b6273,teal=0x3f897d
const packets={
  wheat:[bread,paper],rye:[teal,brown],oats:[0x498352,0xf0d79b],rawBarley:[honey,brown],rapeseed:[0xcca639,0x353029],
  pasta:[navy,honey],lentils:[meat,0xff8739],barley:[brown,paper],cornmeal:[teal,0xf2c033],
  splitPeas:[leaf,0xa6b944],blackTea:[navy,0x373233],spices:[0xe48a36,meat],
  salt:[0x648ca9,white],yeast:[scarlet,bread],raisins:[berry,0x4a2236],nuts:[leaf,bread],trailMix:[berry,bread]
}
const preserve={
  beetPickle:[0x8e1933,leaf,0xd53a67],jamBerry:[0xd92647,white,0xe34a4b],
  honey:[honey,brown,0xffca41],pickles:[0xb96675,navy,0xd58d95],
  chutney:[0x9e4e23,teal,honey],nutSpread:[0xb8793f,scarlet,0xe6bf73]
}
const cans={
  sweetcorn:[leaf,honey],chickpeas:[teal,paper],cocoa:[0xab4939,0x623423],
  peaches:[scarlet,0xff973b],tuna:[navy,0xca8567]
}
const squares={
  ryeBread:[0x573322,0xb07c42],crispbread:[0x7a4526,0xd2a56b],
  butter:[paper,0xf5d672],stockCube:[0xdda445,brown],oatBar:[0xbe8137,paper],
  cornbread:[0xa35d27,0xffcf62],raisinLoaf:[brown,0xe0ad67],brownie:[0x48281e,0x753921]
}

function grain({disc,rod,box},id,trim,c){
  if(id==='wheat'||id==='oats'||id==='rawBarley'){
    for(let i=-3;i<=3;i++){
      const x=i*13,z=i%3*7,y=45-Math.abs(i)*9
      rod([x*.73,-73,z*.5],[x,y,z],4,bread)
      if(id==='oats'){
        rod([x,y-8,z],[x+6,y+20,z+7],6,c,9)
        disc(x-4,y-6,z+10,8,21,paper,6,6)
      }else if(id==='rawBarley'){
        rod([x,y-12,z],[x*1.2,y+36,z],9,honey,4)
        for(const s of [-1,1])rod([x,y+11,z],[x*1.35+s*7,y+49,z+s*4],2,bread,1,4)
      }else{
        for(let j=0;j<3;j++)rod([x,y+j*9-9,z],[x+(j%2?-6:6),y+j*9+4,z],7,honey,4,5)
      }
    }
    box(0,-38,0,76,13,51,trim)
    box(0,-34,0,78,5,53,c)
  }else{
    disc(0,-64,0,40,27,brown,50,8)
    disc(0,-37,0,50,72,brown,36,8)
    disc(0,35,0,36,34,0xaa7144,49,7)
    box(0,-31,38,65,54,16,paper)
    for(let i=0;i<4;i++)rod([0,-24+i*10,48],[i%2?-13:13,-12+i*10,48],4,c)
  }
}
function dryGoods(k,id){
  const {box,disc,rod}=k,[trim,contents]=packets[id]
  if(['wheat','oats','rawBarley','rye'].includes(id))grain(k,id,trim,contents)
  else if(id==='salt'||id==='spices'){
    const salt=id==='salt',r=salt?51:35,neck=salt?24:31
    disc(0,-60,0,r-9,12,trim,r,8)
    disc(0,-48,0,r,78,trim,neck,8)
    disc(0,30,0,neck,20,trim,19,8)
    disc(0,50,0,24,13,salt?blue:brown)
    if(salt){
      for(const x of [-14,10])box(x,-17,33,19,17,15,contents,.44)
    }else{
      for(let i=0;i<3;i++)box(0,-20,33,8,36,6,honey,i*.31)
      rod([0,-4,31],[0,-4,35],22,contents,22,5)
      rod([0,-4,35],[0,-4,36],11,honey,11,5)
    }
  }else if(id==='nuts'||id==='trailMix'){
    const mix=id==='trailMix'
    disc(0,-54,0,23,77,trim,49,7)
    disc(0,23,0,49,13,paper,51,7)
    for(let i=0;i<7;i++){
      const a=2.4*i,r=14*Math.sqrt(i)
      disc(Math.cos(a)*r,26,Math.sin(a)*r,15,mix&&i%2?23:32,mix&&i%2?berry:contents,10,7)
    }
    if(mix)box(0,-22,41,59,29,6,paper)
  }else if(id==='blackTea'||id==='cornmeal'||id==='raisins'){
    const tea=id==='blackTea',h=tea?83:131
    box(0,-h/2,0,74,h,68,trim)
    for(const y of [-h/2,h/2])box(0,y-3,0,75,7,69,paper)
    if(tea){
      rod([1,44,1],[26,45,39],1,paper)
      rod([26,45,39],[26,3,39],1,paper)
      box(26,-19,39,18,22,3,honey)
      box(-11,-28,36,37,43,5,paper)
      rod([-18,-17,40],[-4,3,40],5,leaf,1)
    }else if(id==='raisins'){
      for(const [x,y] of [[-12,18],[12,15],[0,0],[-14,-10],[8,-27]])rod([x,y,34],[x,y,38],11,contents)
      rod([4,25,35],[21,42,35],7,leaf,1)
    }else{
      box(0,-26,34,45,56,5,paper)
      for(let i=-1;i<=1;i++)box(i*11,-14,37,9,34,4,contents)
      for(const y of [-4,6])box(0,y,39,33,2,3,brown)
    }
  }else{
    const tall=id==='pasta',flat=id==='yeast'
    const h=flat?44:tall?80:60,d=flat?9:43
    box(0,-h,0,77,h*2,d,trim)
    for(const y of [-h,h])box(0,y-4,0,83,9,d*.45,paper)
    box(0,-29,d/2,61,55,4,paper)
    if(tall){
      for(const x of [-18,0,18])rod([x-5,-20,25],[x+5,20,25],6,contents)
    }else if(flat){
      rod([-14,-2,8],[14,-2,8],11,contents)
      for(const x of [-8,8])box(x,3,16,3,7,4,brown)
    }else if(id==='barley'){
      for(let i=0;i<4;i++)rod([0,-23+i*10,25],[i%2?-13:13,-11+i*10,25],4,contents)
    }else{
      const peas=id==='splitPeas',seed=id==='rapeseed'
      for(const [x,y] of [[-13,-11],[13,-11],[0,12]])rod([x,y,d/2+2],[x,y,d/2+5],seed?6:12,contents,undefined,9)
      if(peas)for(const x of [-13,13])box(x,-23,27,3,23,3,leaf)
    }
  }
}

function jar({disc,box,rod},id){
  const [filling,lid,print]=preserve[id],h=id==='honey'?69:id==='nutSpread'?43:57
  disc(0,-h,0,33,10,steel,44)
  disc(0,10-h,0,44,h*2-28,filling)
  disc(0,-23,0,45,45,paper)
  disc(0,h-18,0,44,11,filling,35)
  disc(0,h-7,0,39,13,lid)
  if(id==='honey'){
    rod([0,0,41],[0,0,47],21,print,21,6)
    for(const y of [-8,0,8])box(0,y,48,24-Math.abs(y),3,3,brown)
  }else if(id==='nutSpread'){
    for(const x of [-8,8])rod([x,x,45],[x,x,48],12,print)
    rod([-13,-14,51],[12,15,51],2,brown)
  }else if(id==='chutney'){
    rod([0,-4,39],[0,-4,47],16,print)
    rod([0,11,47],[16,21,47],5,leaf,1)
  }else if(id==='jamBerry'){
    for(const x of [-9,9])rod([x,5,43],[x,5,48],12,print)
    rod([0,-19,45],[0,4,46],2,print,14)
    for(const x of [-7,2,9])box(x,-2,57,2,4,2,paper)
  }else{
    const beet=id==='beetPickle'
    for(let i=0;i<4;i++){
      const size=20-i*5
      rod([0,0,44+i],[0,0,45+i],size,i%2?print:beet?filling:paper,size,10)
    }
    if(beet)rod([-11,20,47],[9,29,42],5,leaf,1)
  }
}
function tin({disc,box,rod},id){
  const [label,filling]=cans[id],tuna=id==='tuna',base=tuna?-30:id==='cocoa'?-68:-54
  disc(0,base,0,44,50-base,label)
  for(const y of [base,49])disc(0,y,0,46,6,id==='cocoa'?meat:steel)
  disc(0,base+13,0,45,51,paper)
  const y=base+38
  if(id==='chickpeas'){
    for(const [x,j] of [[-10,10],[10,-10],[18,9],[-19,-9]])rod([x,y+j,36],[x,y+j,45],10,filling)
  }else if(id==='sweetcorn'){
    rod([0,y-16,43],[0,y+15,44],15,filling)
    for(const j of [-9,0,9])box(0,y+j,58,25,2,2,brown)
    box(0,y-16,60,2,30,2,brown)
  }else if(id==='peaches'){
    for(const x of [-10,10])rod([x,y,43],[x,y,46],16,filling,16,9)
    rod([0,y+12,47],[12,y+22,45],6,leaf,2)
  }else if(tuna){
    rod([-24,y,40],[9,y,47],14,navy,6)
    rod([9,y,47],[21,y,43],3,navy,12)
    rod([-16,y,50],[-16,y,55],3,paper)
  }else{
    rod([-11,y-13,45],[9,y+10,45],11,filling)
    rod([-10,y-12,56],[7,y+9,56],1,bread)
  }
  if(id!=='cocoa'){
    box(0,55,0,13,3,29,white)
    disc(0,58,-8,5,1,brown)
  }
}

function baked({box,disc,rod},id){
  const [edge,centre]=squares[id]
  if(id==='stockCube'){
    for(const x of [-19,19]){
      box(x,-19,0,36,38,36,edge)
      box(x,-11,0,37,13,37,centre)
      for(const z of [-19,19])box(x,-4,z,7,4,2,white)
    }
  }else if(id==='crispbread'){
    for(let i=0;i<4;i++){
      disc(0,i*20-40,0,42,17,edge,49)
      disc(0,i*20-23,0,49,4,centre,46)
    }
    for(let i=0;i<13;i++)disc(Math.cos(i*2.4)*10*Math.sqrt(i),41,Math.sin(i*2.4)*10*Math.sqrt(i),3,2,edge,3,5)
  }else if(id==='butter'){
    box(0,-38,0,114,17,69,steel)
    box(0,-21,0,107,56,64,centre)
    box(0,35,0,34,3,65,edge)
    box(0,-23,0,36,59,67,edge)
  }else if(id==='ryeBread'||id==='raisinLoaf'){
    const dark=id==='ryeBread'
    box(0,-53,0,77,80,81,edge)
    rod([0,24,-40],[0,24,40],39,edge,39,14)
    box(0,-44,41,63,72,5,centre)
    rod([0,24,40],[0,24,44],32,centre,32,14)
    for(let i=0;i<12;i++){
      const x=Math.cos(i*2.4)*Math.sqrt(i)*8,y=Math.sin(i*2.4)*Math.sqrt(i)*11
      rod([x,y,42],[x,y,45],dark?2:5,dark?paper:berry)
    }
    if(dark)for(const z of [-24,0,24])box(0,58,z,41,6,7,bread,.26)
  }else if(id==='oatBar'){
    box(0,-63,0,46,133,42,edge)
    box(0,-68,0,51,55,47,centre)
    box(0,-32,0,53,11,49,teal)
    for(let i=0;i<5;i++)for(const x of [-12,12])rod([x,i*13,21],[x,i*13,23],4,i%2?paper:brown)
  }else{
    const cake=id==='brownie'
    box(0,-39,0,97,66,94,centre)
    box(0,27,0,98,11,95,edge)
    if(cake){
      for(let i=0;i<7;i++)box(Math.cos(i*2.4)*14*Math.sqrt(i),38,Math.sin(i*2.4)*14*Math.sqrt(i),
        11,6,9,i%2?brown:0x331c17,i*.41)
    }else for(const [x,y] of [[-25,-12],[9,8],[31,0],[-16,12]])rod([x,y,47],[x,y,49],6,edge)
  }
}

export function cupboard(k,id){
  if(Object.hasOwn(packets,id))dryGoods(k,id)
  else if(Object.hasOwn(preserve,id))jar(k,id)
  else if(Object.hasOwn(cans,id))tin(k,id)
  else if(Object.hasOwn(squares,id))baked(k,id)
  else if(id==='oil'||id==='vinegar'){
    const oil=id==='oil',tint=oil?honey:0xba602f,r=oil?36:31,trim=oil?leaf:paper
    const {disc,rod}=k
    disc(0,-82,0,r,102,tint)
    disc(0,-51,0,r+1,48,trim)
    disc(0,20,0,r,27,tint,16)
    disc(0,47,0,16,31,tint)
    disc(0,78,0,18,15,oil?leaf:scarlet)
    rod([0,-27,r],[0,-27,r+4],15,oil?honey:scarlet)
    if(oil)rod([0,-20,r+4],[0,-6,r+3],9,honey,1)
    else rod([0,-11,r+5],[13,-3,r+2],5,leaf,2)
  }else return false
  return true
}
