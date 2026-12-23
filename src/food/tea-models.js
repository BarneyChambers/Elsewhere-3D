// The top of every cup sits 71 mm above the grip. Sections give the
// tumbler, bowl, footed glass and small porcelain cups distinct profiles.
const milk=0xfff3cf,white=0xffffef,cream=0xfad582,honey=0xf2a032,ochre=0xcc6824
const coffee=0x522619,tea=0x9a371b,red=0xc72824,ruby=0x971836,black=0x261921
const steel=0x91a3aa,glass=0xbbe2df,blue=0x28508f,sky=0x58acc0,teal=0x267d74
const leaf=0x458638,pea=0x89ad48,gold=0xf8cb42,toast=0xb25420,dough=0xf6bd72
const cups={
  // bottom, lower radius, waist height, waist radius, rim, body, trim, liquid, handle
  tarragonFizz:[-66,31,-11,34,39,0xd8c354,teal,0xe5d75f],
  kuemmelTee:[-34,32,4,50,49,milk,blue,0xc9812e,21],
  appleShrub:[-58,29,21,43,44,honey,glass,0xea922f],
  chocolateNaranja:[-42,35,-7,45,47,0x266080,milk,coffee,23],
  lingonSaft:[-62,31,38,44,36,ruby,glass,0xad2442],
  misoCup:[-22,37,14,65,73,black,red,0xcf9653],
  gingerDates:[-39,29,17,48,50,white,red,0xc36923],
  haldiDoodh:[-60,33,16,40,44,steel,gold,0xffca32],
  sumacCooler:[-76,27,27,38,43,0xb92549,glass,ruby],
  gurCha:[-27,27,22,48,45,0xb2542b,cream,0xd18a50],
  galao:[-71,32,0,35,39,0xd9a768,glass,cream],
  esAsem:[-54,36,7,39,42,0xb45022,sky,0xa03a13,19],
  elaichiChai:[-31,29,16,45,49,teal,gold,0xcb773c,23],
  grechkaTea:[-64,33,26,35,36,0xb77126,steel,0xcd7827,23],
  elmaCayi:[-45,34,15,25,37,tea,gold,0xbe4515],
  conPanna:[-14,28,19,39,41,white,leaf,coffee,17]
}
function serve(k,id){
  const {disc,box,rod}=k
  const [base,foot,h,waist,r,body,trim,liquid,handle]=cups[id]
  disc(0,base,0,foot,7,trim)
  disc(0,base+7,0,foot-2,h-base-7,body,waist)
  disc(0,h,0,waist,65-h,body,r)
  disc(0,65,0,r+1,6,trim)
  disc(0,70,0,r-3,1.2,liquid)
  if(handle){
    const x=Math.max(r,waist),a=base+(66-base)*.22,b=51
    rod([foot-5,a,0],[x+handle,a+3,0],6,body)
    rod([x+handle,a+3,0],[x+handle+6,b-3,0],6,body)
    rod([x+handle+6,b-3,0],[r-3,b,0],6,body)
  }
  const dot=(x,z,r,c,y=71)=>disc(x,y,z,r,2,c,r,8)
  switch(id){
    case 'tarragonFizz':
      for(let n=-1;n<=1;n++)box(9*n,71,6*n,7,4,27,leaf,.4+n)
      disc(0,base+9,0,foot+1,7,glass)
      break
    case 'kuemmelTee':
      disc(0,5,0,waist+1,7,blue)
      for(let i=-2;i<=2;i++)box(13*i,71,12*Math.cos(i*2),3,2,10,coffee,i*.7)
      break
    case 'appleShrub':
      rod([-7,71,6],[15,71,9],14,red,15,9)
      rod([-7,72,6],[15,72,9],12,milk,13,9)
      disc(0,21,0,waist+1,6,glass)
      break
    case 'chocolateNaranja':
      dot(1,4,27,0x773520)
      rod([-27,74,14],[-12,78,-7],4,honey)
      rod([-12,78,-7],[22,75,-12],4,ochre)
      for(let i=-1;i<=1;i++)box(i*17,1,43,8,21,6,cream,i*.43)
      break
    case 'lingonSaft':
      dot(-9,4,10,red)
      dot(12,-7,9,ruby)
      dot(5,15,8,red)
      disc(0,38,0,waist+1,6,glass,waist)
      break
    case 'misoCup':
      disc(0,44,0,71,5,red,72)
      for(let i=-1;i<=1;i++){
        box(38*i,68,-13+7*i*i,15,9,17,milk,i)
        box(27*i,71,24,11,4,32,0x243a21,.25+i*.82)
      }
      break
    case 'gingerDates':
      disc(0,18,0,waist+1,5,red)
      dot(-13,-8,11,ruby)
      dot(14,5,12,tea)
      box(-7,72,22,23,3,13,cream,.26)
      for(const x of [-1,1])rod([x*8,11,44],[x*8,37,45],4,red)
      break
    case 'haldiDoodh':
      dot(0,0,30,cream)
      for(let i=-1;i<=1;i++)dot(11*i,7*i,4,honey,73)
      disc(0,14,0,waist+1,14,0xb3bcc3,waist+2)
      break
    case 'sumacCooler':
      dot(-9,7,22,gold)
      dot(-9,7,17,milk,73)
      for(let i=-1;i<=1;i++)box(-9,75,7,2,1,32,honey,1.05*i)
      box(17,67,-16,17,12,13,glass,.45)
      break
    case 'gurCha':
      disc(0,13,0,46,4,tea,47)
      disc(0,28,0,49,5,tea)
      for(const x of [-24,-8,8,24])dot(x,11,5,cream)
      break
    case 'galao':
      disc(0,-42,0,33,19,0xf5deac,34)
      disc(0,46,0,39,16,milk,40)
      dot(0,1,25,milk)
      dot(-4,0,13,0xc18543,73)
      break
    case 'esAsem':
      for(let i=-1;i<=1;i++)box(14*i,67,13-i*i*25,17,13,17,glass,i*.67)
      disc(0,base+8,0,foot+1,5,sky)
      break
    case 'elaichiChai':
      disc(0,16,0,waist+1,6,trim,waist+2)
      for(let i=-1;i<=1;i++)box(15*i,71,7*i*i,9,4,17,pea,.6+i*.87)
      rod([0,41,44],[0,41,49],11,cream)
      break
    case 'grechkaTea':
      disc(0,base+7,0,36,52,steel)
      for(let i=-2;i<=2;i++)box(i*12,base+10,34-i*i*2,5,40,6,0x525966,.3*i)
      disc(0,base+52,0,39,6,cream)
      break
    case 'elmaCayi':
      disc(0,base-5,0,54,6,white,57)
      disc(0,14,0,27,5,gold)
      dot(-6,4,19,gold)
      dot(-6,4,14,cream,73)
      break
    case 'conPanna':
      disc(0,base-5,0,59,6,leaf,65)
      disc(0,71,0,30,9,milk,26)
      disc(0,80,0,24,10,white,15)
      disc(3,90,2,14,9,milk,4)
      break
  }
}

// A few bites fit directly in the hand. Larger combinations sit on a
// small plate or inside a paper sleeve that keeps their parts together.
function bite({box,disc,rod,cut},id){
  function saucer(c=teal,r=68,y=-18){
    disc(0,y,0,r-20,5,c,r)
    disc(0,y+5,0,r-3,3,milk)
    disc(0,y+8,0,r-10,2,c)
  }
  const toastMark=(x,y,z,w,d,c,a)=>box(x,y,z,w,2,d,c,a)
  switch(id){
    case 'mustardTwists':
      for(const t of [-1,1])for(let n=0;n<7;n++){
        const p=n%2?1:-1
        box(t*(22+n*1.1),-24+n*3,49-16*n,38,19,24,p>0?honey:dough,.39*p)
        box(t*(22+n*1.1)-7*p,-5+n*3,48-16*n,13,3,21,ochre,.39*p)
      }
      break
    case 'krautPocket':
      cut([[-68,0],[-58,-23],[-26,-43],[15,-46],[51,-30],[68,0],[45,19],[-52,17]],-19,32,toast,dough)
      for(let i=-4;i<=4;i++)box(i*13,13,11,7,4,12,ochre,.11*i)
      for(let i=-1;i<=1;i++)box(i*22,12,-14,7,4,23,coffee,.54)
      box(57,-11,0,16,14,18,cream,.6)
      break
    case 'yeastPinwheel':
      disc(0,-16,0,52,23,toast,59)
      disc(0,7,0,59,13,dough,55)
      for(let i=0;i<20;i++){
        const point=t=>[Math.cos(t*.583)*(6+2.17*t),20,Math.sin(t*.583)*(6+2.17*t)]
        rod(point(i),point(i+1),4,coffee,4,4)
      }
      break
    case 'oliveToast':
      box(0,-21,0,106,21,86,toast,-.18)
      box(0,0,0,95,6,79,cream,-.18)
      box(0,6,0,87,7,72,red,-.18)
      for(const [x,z] of [[-27,-22],[14,-20],[-3,1],[29,16],[-24,17]]){
        disc(x,13,z,12,7,pea,11,8)
        disc(x,20,z,5,1,leaf,5,7)
      }
      break
    case 'dillCrisp':
      box(0,-13,0,111,11,76,toast,.08)
      for(let i=-1;i<=1;i++){
        const z=i*i*25-14
        disc(i*32,-2,z,23,9,white)
        disc(i*32,7,z,13,2,gold)
        toastMark(i*27,9,z,5,27,leaf,.9+i*1.1)
        toastMark(i*27+8,10,z,4,20,leaf,.55-i*.85)
      }
      break
    case 'senbei':
      for(let i=-1;i<=1;i++){
        const x=23*i,z=-11*i,y=16*i-6
        disc(x,y,z,39,13,ochre,43,10)
        disc(x,y+13,z,40,2,dough,37,10)
        box(x,y-1,z+22,35,18,34,0x173028,i*.15)
      }
      break
    case 'congYouBing':
      saucer(red,76,-20)
      disc(-12,-10,0,52,17,dough,54)
      disc(-12,7,0,50,4,cream)
      for(let i=-2;i<=2;i++){
        toastMark(16*i-12,11,i*i*5-18,10,22,leaf,i)
        toastMark(16*i-12,11,31-i*i*11,10,14,ochre,.3-i*.5)
      }
      disc(52,-10,0,19,18,blue,23)
      disc(52,8,0,19,1,coffee)
      break
    case 'paratha':
      for(let i=-1;i<=1;i++){
        const p=[[61,-3],[19,52],[-56,28],[-60,-19],[-28,-48],[26,-47]]
        cut(p.map(([x,z])=>[x+z*.19*i,z-x*.19*i]),i*10-5,10,ochre,i===1?dough:cream)
      }
      for(let i=-2;i<=2;i++)disc(i*18-2,15,-29+3*i*i,7,1,toast,8,6)
      box(2,15,4,27,6,25,gold,.17)
      break
    case 'tahiniBiscuits':
      for(const t of [-1,1]){
        const x=t*24,z=-t*17,y=t*11-8
        disc(x,y,z,37,12,toast,41,10)
        disc(x,y+12,z,41,9,dough,36,10)
        for(let n=-2;n<=2;n++)toastMark(x+9*n,y+21,z+9*n%17,5,11,milk,n)
      }
      break
    case 'alooChop':
      saucer(blue,64,-23)
      for(const [x,z] of [[-30,-9],[21,-20],[10,27]]){
        disc(x,-13,z,18,17,toast,26,8)
        disc(x,4,z,26,19,ochre,15,8)
        toastMark(x,23,z,16,15,honey,.5)
      }
      break
    case 'bacalhauToast':
      box(0,-21,0,94,19,84,toast,.22)
      box(0,-2,0,91,4,76,dough,.22)
      for(let i=-2;i<=2;i++){
        box(i*15,2,7*i,17,13,57,milk,i*.19)
        box(i*15,15,6*i,11,4,12,red,.22)
      }
      break
    case 'kecapSkewer':
      rod([-26,-10,100],[22,9,-96],3,dough,2)
      for(let i=-2;i<=2;i++){
        box(i*7,-18+3*i,-27*i,47,34,28,i%2?tea:toast,.21+i*.11)
        box(i*7,16+3*i,-27*i,42,4,10,coffee,.29)
        if(i!==2)box(i*7+3,-9+3*i,-27*i-13,53,19,6,leaf,.21)
      }
      break
    case 'riceCutlet':
      for(const t of [-1,1]){
        const x=25*t,z=13*t,y=t*16-12
        disc(x,y,z,35,24,toast,41,9)
        disc(x,y+24,z,41,7,dough,34,9)
        for(let i=-2;i<=2;i++)toastMark(x+10*i,y+31,z+6*i,5,14,white,1.12*i)
      }
      break
    case 'pirozhok':
      cut([[-69,-3],[-25,-38],[22,-35],[67,0],[25,39],[-21,36]],-21,35,toast,dough)
      rod([-62,13,0],[64,13,0],8,ochre,8,8)
      for(let i=-3;i<=3;i++)box(i*14,17,0,8,6,14,toast,.62)
      break
    case 'biberliEkmek':
      disc(0,-14,0,58,17,toast,67,13)
      disc(0,3,0,68,8,dough,64,13)
      disc(0,11,0,55,6,red,58,12)
      for(let i=-2;i<=2;i++){
        toastMark(i*19,16,i*i*6-28,8,24,milk,i)
        toastMark(i*18,17,30-i*i*4,7,17,ochre,1-i)
      }
      break
    case 'semolinaBiscuit':
      for(let i=-1;i<=1;i++){
        const x=i*28,y=i*i*-8,z=-i*12
        box(x,y-12,z,27,22,92,dough,-.16)
        box(x,y+10,z,26,4,81,cream,-.16)
        for(const t of [-1,1])toastMark(x-3*t,y+14,z+18*t,15,7,gold,.4)
      }
      break
    default:return false
  }
  return true
}

export function teaModel(k,id){
  if(!Object.hasOwn(cups,id))return bite(k,id)
  serve(k,id)
  return true
}
