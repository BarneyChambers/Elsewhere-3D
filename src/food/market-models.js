// Millimetres relative to the hand. Short tins, wide crocks and paper
// wrappings have different rims, closures and relief marks on the front.
const paper=0xffeacd,ivory=0xfff8e2,red=0xcf3926,blue=0x255a80,green=0x327346
const olive=0x8da342,sage=0xacbe79,teal=0x299e90,berry=0x85203f,crimson=0xad112c
const gold=0xffbb39,brown=0x733922,toast=0xc77739,black=0x2d2022,metal=0xadafa4
const orange=0xe56923,lemon=0xffdf65,leaf=0x70aa48,rye=0xca9c60,sand=0xecbb76
const jars={
  dijon:[38,94,0xe9a42c,blue],kraut:[46,121,0xf0cb7b,red],greenOlives:[43,125,0x8c9135,green],
  lingonberryJam:[43,102,0x941338,berry],ghee:[46,98,0xf9c12a,red],tahini:[39,105,0xd8b78a,teal],
  pickledMushrooms:[48,117,0xb97336,sage],pepperPaste:[41,97,0xd84123,lemon],tomatoChutney:[40,110,red,green]
}
function jar({disc,box,rod},id){
  const [r,h,c,lid]=jars[id],y=-h/2
  disc(0,y,0,r-6,7,c,r)
  disc(0,y+7,0,r,h-27,c)
  disc(0,y+h-20,0,r,9,c,r-7)
  disc(0,y+h-11,0,r-3,12,lid)
  disc(0,y+h,0,r-8,2,ivory)
  disc(0,y+h+2,0,r*.35,1,lid)
  disc(0,y+14,0,r+1,h-47,paper,r+1,18)
  const dot=(x,v,a,color)=>rod([x,v,r-6],[x,v,r+3],a,color,a,9)
  const stripe=(p,q,a,col)=>rod([p[0],p[1],r+3],[q[0],q[1],r+3],a,col,a,6)
  switch(id){
    case 'dijon':
      box(-1,-21,r+3,40,9,4,blue)
      for(let i=-1;i<=1;i++)dot(11*i,2-Math.abs(i)*4,7,gold)
      break
    case 'kraut':
      dot(0,-6,19,green)
      for(let i=-1;i<=1;i++){
        stripe([-16,i*8],[-1,i*8-10],3,sage)
        stripe([-1,i*8-10],[14,i*8+1],3,sage)
      }
      break
    case 'greenOlives':
      for(const [x,v] of [[13,-12],[-14,-7],[2,6]]){
        dot(x,v,10,green)
        rod([x,v,r+2],[x,v,r+6],4,red,4,7)
      }
      break
    case 'lingonberryJam':
      dot(-10,-12,10,crimson);dot(10,-10,9,berry)
      stripe([0,-5],[-11,8],5,green);stripe([0,-5],[11,8],5,leaf)
      break
    case 'ghee':
      box(0,-16,r+2,35,19,5,gold)
      box(0,3,r+1,35,5,6,lemon)
      box(0,-19,r+4,20,4,3,red)
      break
    case 'tahini':
      for(const [x,v] of [[-14,-17],[0,-19],[-2,-3],[13,-8]])stripe([x,v],[x+5,v+8],3,toast)
      break
    case 'pickledMushrooms':
      for(const [x,v] of [[-11,-5],[12,1]]){
        box(x,v-17,r+2,8,19,6,rye)
        disc(x,v,r+2,12,9,brown,5,8)
      }
      break
    case 'pepperPaste':
      for(let i=-1;i<=1;i++)dot(i*9,-6,9,red)
      box(0,4,r+3,6,8,5,green)
      break
    case 'tomatoChutney':
      dot(0,-9,16,red)
      for(let i=-1;i<=1;i++)stripe([0,-2],[i*14,7-Math.abs(i)*5],3,green)
  }
}
const sauces={
  maltVinegar:[31,165,brown,blue],mustardOil:[34,158,0xcd8f21,green],sweetSoy:[32,174,black,red],
  piriPiri:[24,153,red,gold],soySauce:[41,142,black,red]
}
function bottle({disc,rod,box},id){
  const [r,h,c,lid]=sauces[id],y=-h/2
  const spout=id==='soySauce',neck=spout?19:13,top=spout?-.24*h:.08*h
  disc(0,y,0,r-5,7,c,r)
  disc(0,y+7,0,r,top-y-7,c)
  disc(0,top,0,r,.28*h-top,c,neck)
  disc(0,.28*h,0,neck,.18*h,c)
  disc(0,.4*h,0,neck+3,.11*h,lid)
  if(spout){
    box(0,.435*h,0,86,12,16,red)
    box(0,.42*h,0,58,8,29,crimson)
  }
  const mid=spout?-49:-34,band=spout?30:38
  disc(0,mid-band/2,0,r+2,band,ivory,r+2,12)
  const mark=(x,v,size,col)=>rod([x,v+mid,r-7],[x,v+mid,r+4],size,col,size,8)
  if(id==='maltVinegar')for(const x of [-7,7]){
    mark(x,4,6,toast)
    rod([x,mid,r+3],[x*.58,mid-11,r+2],2,green)
  }
  if(id==='sweetSoy'){
    mark(0,-4,11,gold)
    disc(0,mid-1,r+2,10,14,gold,2,7)
  }
  if(id==='mustardOil'){
    for(let i=0;i<5;i++)mark(Math.cos(i*1.256)*9,Math.sin(i*1.256)*9,6,lemon)
    mark(0,0,5,brown)
  }
  if(id==='piriPiri'){
    rod([-10,mid+7,r+3],[-4,mid-4,r+3],5,crimson)
    rod([-4,mid-4,r+3],[12,mid+4,r+1],5,crimson,1)
    box(-10,mid+8,r+3,4,6,3,green)
  }
  if(spout)for(let i=-1;i<=1;i++)mark(10*i,2-i*i*4,6,brown)
}
const sacks={
  caraway:[66,94,toast,brown],sumac:[71,86,berry,crimson],basmati:[87,127,teal,ivory],
  buckwheat:[80,119,brown,toast],bulgur:[83,112,sand,gold],semolina:[82,123,blue,lemon]
}
function sachet({box,rod,cut},id){
  const [w,h,c,seed]=sacks[id]
  const d=w*.27
  cut([[-w*.45,-d],[w*.45,-d],[w*.5,0],[w*.45,d],[-w*.45,d],[-w*.5,0]],-h*.47,h*.79,c)
  cut([[-d,h*.32],[d,h*.32],[4,h*.45],[-4,h*.45]],-w*.45,w*.9,c,c,true)
  box(0,h*.42,0,w*.95,h*.09,11,c)
  box(0,-h*.23,d,w*.71,h*.42,2,paper)
  box(0,-h*.24,d,w*.77,5,4,seed)
  const n=id==='basmati'?7:id==='sumac'?10:id==='semolina'?5:id==='caraway'?4:6
  for(let i=0;i<n;i++){
    const x=13*Math.sin(i*2.4),y=9*Math.cos(i*2.4)-3+i%2*6
    const r=id==='caraway'?2:id==='buckwheat'?6:4
    rod([x-4,y-3,d+3],[x+3,y+5,d+4],r,seed,id==='buckwheat'?1:r*.77,5)
  }
}
function herbs({box,rod},id){
  const broad=id==='basil',frond=id==='dill'
  for(let i=-2;i<=2;i++){
    const x=i*(frond?20:16),y=(broad?62:78)-Math.abs(i)*10,z=9*Math.sin(i*4)
    rod([i*4,-63+i*3,2*i],[0,-13,0],2.3,0x688439,3.4,5)
    rod([0,-13,0],[x,y,z],2.6,green,1,5)
    for(const s of [-1,1])for(let n=0;n<(frond?3:2);n++){
      const t=.34+n*.22,h=t*y
      const color=(n+i)%2?leaf:broad?green:sage
      const r=broad?10:frond?2.2:5
      rod([x*t,h-13,z*t],[x*(t+.27)+s*17,h+(frond?21:13),z+s*4],r,color,r*.3,5)
    }
  }
  box(0,-24,0,28,16,28,red,-.2)
  box(0,-16,15,13,8,6,crimson)
}
function produce({rod,oval,box,disc,cut},id){
  switch(id){
    case 'miso':
      disc(0,-38,0,49,61,toast,59)
      disc(0,-27,0,52,36,ivory,58)
      disc(0,23,0,61,13,red)
      disc(0,36,0,54,2,orange)
      for(const x of [-12,1,14])rod([x,-10,51],[x,-9,59],8,brown)
      break
    case 'nori':
      for(let i=0;i<5;i++)box(i-2,-58,i*3-8,79,118+i%3*3,3,i%2?0x385842:0x1b4034,i*.01)
      box(0,-27,0,89,25,25,sage)
      box(0,-20,13,63,9,1,green)
      break
    case 'yeastSpread':
      disc(0,-39,0,39,48,black,44)
      disc(0,-27,0,42,29,lemon,45)
      disc(0,9,0,44,12,black,32)
      disc(0,21,0,37,17,gold)
      rod([0,-13,40],[0,-13,49],14,berry,14,4)
      box(0,-15,49,13,5,3,lemon)
      break
    case 'jaggery':
      box(4,-36,-4,82,70,64,0xc07835,.17)
      box(-22,-38,26,44,27,38,toast,-.22)
      for(let i=0;i<6;i++)box(25-8*i,31,22-i%2*9,6+i%3*3,5,9,sand,i)
      break
    case 'saltCod':
      box(0,-70,0,86,137,27,rye,-.07)
      box(-22,-56,12,43,111,9,paper)
      box(17,-49,13,40,94,10,ivory)
      for(let i=0;i<4;i++)box(-6,10+i*11,18,66,3,2,rye)
      box(0,-29,0,93,31,46,blue,-.05)
      box(1,-18,24,58,7,2,ivory)
      break
    case 'ginger':
      rod([-31,-47,0],[19,34,4],22,rye,18)
      rod([-18,-22,0],[-56,-11,-12],16,sand,13)
      rod([8,9,0],[41,-19,10],17,rye,13)
      rod([12,22,0],[45,37,-8],16,sand,14)
      rod([41,34,-8],[54,53,2],13,sand,10)
      rod([10,25,0],[0,57,11],14,rye,12)
      rod([-35,-51,-1],[-31,-47,0],19,lemon,22)
      for(const i of [-2,-1,0,1])rod([i*8,i*14,0],[i*8+2,i*14+3,0],21,toast,20)
      break
    case 'cardamom':
      for(let i=-1;i<=1;i++){
        const x=i*24,z=-6+i*i*13,h=66-i*i*19
        rod([x*.6,-42,z],[x,1,z],5,olive,19)
        rod([x,1,z],[x*1.6,h,z-8],19,sage,4)
        rod([x,-36,z+8],[x,1,z+19],2,green)
        rod([x,1,z+19],[x*1.6,h,z-4],2,green,1)
      }
      break
    case 'tamarind':
      for(const [x,y,z] of [[-28,20,-9],[0,37,0],[25,13,2],[30,-19,-3],[9,-49,4],[-27,-35,16]])
        oval(x,y-21,z,23,43,y===-35?brown:toast)
      break
    case 'paprika':
    case 'turmeric':{
      const spice=id==='paprika',c=spice?red:gold
      const w=spice?38:34,h=spice?54:49
      cut([[-w,-17],[-w+6,-23],[w-6,-23],[w,-17],[w,17],[w-6,23],[-w+6,23],[-w,17]],-h,2*h,c)
      for(const y of [-h,h-6])box(0,y,0,2*w+2,6,48,metal)
      box(0,-26,24,w*1.28,55,2,paper)
      disc(0,h,0,15,8,c)
      if(spice){
        rod([-15,6,25],[2,-9,26],8,red,7)
        rod([2,-9,26],[15,3,26],7,crimson,1)
        rod([-15,4,26],[-11,15,26],3,green)
      }else for(const x of [-13,-2,9])rod([x-5,-10,26],[x+6,10,26],5,orange,4)
      break
    }
    default:return false
  }
  return true
}

const plates={
  dijonChicken:blue,dillCakes:green,gingerFish:teal,codCakes:0x699bbb,basilPasta:red
}
const bowls={
  krautHash:[orange,sand],smokyBeans:[green,red],goldenRice:[blue,gold],sesameBowl:[teal,rye],
  tamarindNoodles:[crimson,brown],cardamomKheer:[0x6d4177,paper],mushroomKasha:[sage,toast],kisir:[ivory,orange]
}
function serving({disc,rod,box,cut,reduced},id){
  const plate=plates[id],bowl=bowls[id]
  if(plate){
    disc(0,-27,0,43,9,plate,51,16)
    disc(0,-18,0,51,13,plate,91,16)
    disc(0,-5,0,90,2,ivory,85,16)
    disc(0,-3,0,81,1,plate,81,16)
    disc(0,-2,0,76,1,paper,73,16)
  }
  if(bowl){
    const [glaze,col]=bowl
    disc(0,-41,0,42,9,glaze,45,14)
    disc(0,-32,0,45,49,glaze,78,14)
    disc(0,1,0,68,6,paper,72,14)
    disc(0,17,0,78,5,glaze,79,14)
    disc(0,21,0,72,4,col,68,14)
  }
  switch(id){
    case 'dijonChicken':
      for(let i=-1;i<=1;i++){
        const x=i*36
        cut([[x-15,-36],[x+8,-43],[x+19,-10],[x+14,34],[x,46],[x-15,36]],0,23-i*3,toast,sand)
        for(let j=-1;j<=1;j++)box(x,22-i*3,j*19,25,3,5,brown,.28)
        disc(x+5,25-i*3,-14+i*6,15,3,gold,12,8)
        box(x,27-i*3,-16,17,4,6,green,i*.45)
      }
      break
    case 'dillCakes':
      for(const [x,z,n] of [[-30,-16,0],[27,-7,9],[-3,24,21]]){
        disc(x,n,z,34,16,toast,36,11)
        disc(x,n+16,z,33,4,sand,29,10)
        for(let i=0;i<4;i++)box(x+15*Math.cos(i*2),n+19,z+17*Math.sin(i*2),9,3,4,leaf,i)
        disc(x+3,n+20,z,11,8,berry,7,9)
      }
      break
    case 'gingerFish':
      cut([[-62,-5],[-39,-32],[-9,-39],[20,-25],[39,-3],[15,26],[-22,31],[-51,16]],0,22,rye,ivory)
      cut([[26,-7],[59,-32],[54,27],[28,7]],1,15,teal)
      disc(-39,22,-7,5,2,black,4,8)
      for(let i=-2;i<=2;i++){
        box(-7+i*8,23+i*.5,0,6,4,41,lemon,.56+i*.09)
        box(-10+i*7,26+i,-2,4,3,34,leaf,-.23+i*.26)
      }
      break
    case 'codCakes':
      for(const [x,z,a] of [[-30,-21,.08],[18,-24,.6],[-8,27,.39]]){
        const dx=Math.sin(a)*19,dz=Math.cos(a)*19
        rod([x-dx,21,z-dz],[x+dx,21,z+dz],22,toast,20,10)
        for(const side of [-1,1])rod([x+side*dx,21,z+side*dz],[x+side*1.57*dx,20,z+side*1.57*dz],20,sand,9,9)
        box(x,42,z,12,3,9,rye,a)
      }
      disc(42,1,18,15,5,red,12)
      break
    case 'basilPasta':
      for(let i=0;i<7;i++){
        const x=39*Math.cos(i*2.4),z=39*Math.sin(i*2.4)
        for(let j=0;j<3;j++){
          const a=j*1.6+i
          rod([x+15*Math.cos(a),10,z+15*Math.sin(a)],[x+15*Math.cos(a+1.6),10,z+15*Math.sin(a+1.6)],9,i%2?gold:sand,10,6)
        }
      }
      for(const a of [-2,.35,2.25])rod([0,15,0],[34*Math.cos(a),23,34*Math.sin(a)],11,green,2)
      break
    case 'krautHash':
      for(let i=0;i<7;i++){
        const a=i*2.4,x=37*Math.cos(a),z=37*Math.sin(a)
        box(x,24,z,23,12+i,28,i%2?sand:toast,a)
        box(x,39+i/3,z,15,3,33,ivory,a+.4)
        box(x-2,41+i/3,z+6,11,2,4,brown,a)
      }
      break
    case 'smokyBeans':
      for(let i=0;i<10;i++){
        const x=45*Math.cos(i*2.4),z=43*Math.sin(i*2.4)
        disc(x,23,z,12,13,i%2?toast:orange,9,8)
      }
      for(const [x,z] of [[-16,5],[17,-5],[8,27],[-22,-30]]){
        disc(x,25,z,13,14,olive,11,8)
        disc(x,39,z,5,1,crimson,5,7)
      }
      break
    case 'goldenRice':
      disc(0,23,0,62,18,gold,42,12)
      for(let i=0;i<22;i++){
        const a=i*2.4,r=23+i%5*8
        box(Math.cos(a)*r,47-r*.36,Math.sin(a)*r,12,6,5,i%3===0?lemon:sand,a+.82)
      }
      box(-6,40,-6,33,15,27,lemon,.3)
      break
    case 'sesameBowl':
      for(let i=0;i<13;i++){
        const a=i*2.4,r=12+i%4*13
        disc(r*Math.cos(a),25,r*Math.sin(a),11,12,sand,8,7)
      }
      for(let i=0;i<5;i++){
        const x=(i-2)*18
        rod([x,36,-33],[x+12,40,31],6,paper,4,5)
        box(x,40,9*i-14,7,4,7,berry,i)
      }
      break
    case 'tamarindNoodles':
      for(let i=0;i<(reduced?3:6);i++){
        const x=Math.cos(i*2.4)*32,z=Math.sin(i*2.4)*35
        for(let j=0;j<4;j++){
          const a=i+1.5*j
          rod([x+22*Math.cos(a),26+i*2,z+22*Math.sin(a)],[x+22*Math.cos(a+1.5),29+i*2,z+22*Math.sin(a+1.5)],6,i%2?toast:rye,7,6)
        }
        box(x,36+i,z,22,6,12,green,i*1.32)
      }
      break
    case 'cardamomKheer':
      for(let i=0;i<15;i++){
        const a=i*2.4,r=12+i%6*8
        box(r*Math.cos(a),24,r*Math.sin(a),14,4,5,i%4?ivory:gold,a)
      }
      for(const [x,z] of [[21,-9],[-25,17],[-10,-26]]){
        rod([x-13,29,z+7],[x,30,z],2,olive,8)
        rod([x,30,z],[x+11,30,z-7],8,sage,3)
      }
      break
    case 'mushroomKasha':
      for(const [x,z,r,y] of [[17,-23,22,37],[-31,-9,19,31],[6,25,24,41]]){
        disc(x,25,z,9,y-23,paper,7,7)
        disc(x,y,z,r,10,brown,r*.71,9)
        disc(x,y+10,z,r*.71,7,toast,r*.25,9)
      }
      for(let i=0;i<10;i++)box(47*Math.cos(i*.628),25,47*Math.sin(i*.628),9,6,8,rye,i)
      break
    case 'kisir':
      disc(0,24,0,61,13,red,43)
      for(let i=0;i<17;i++){
        const a=i*2.4,r=19+i%5*9
        box(Math.cos(a)*r,r>43?29:37,Math.sin(a)*r,13,6,8,i%3?orange:leaf,a)
      }
      rod([28,36,-16],[44,48,-35],13,green,2)
      rod([-33,33,0],[-56,52,-14],14,leaf,3)
      break
    case 'savouryMelt':
      box(0,-24,0,112,23,99,toast,.14)
      box(-2,-2,1,106,8,92,brown,.14)
      box(3,6,0,95,13,88,gold,.42)
      for(let i=-2;i<=2;i++)box(14*i,17,11*i,7,4,12,toast,.62+i*.39)
      break
    case 'yakiOnigiri':
      cut([[-65,-35],[-53,-54],[53,-54],[65,-35],[19,45],[0,55],[-19,45]],-25,50,ivory,sand,'front')
      box(0,-54,0,64,43,62,0x183b30)
      for(let i=-2;i<=2;i++){
        box(10*i,19-i*i*2,26,6,5,4,toast,.5)
        box(18*i,-7-i*i*3,26,8,5,4,rye,.3)
      }
      break
    default:return false
  }
  return true
}

export function marketModel(k,id){
  if(Object.hasOwn(jars,id))jar(k,id)
  else if(Object.hasOwn(sauces,id))bottle(k,id)
  else if(Object.hasOwn(sacks,id))sachet(k,id)
  else if(['basil','tarragon','dill'].includes(id))herbs(k,id)
  else return produce(k,id)||serving(k,id)
  return true
}
