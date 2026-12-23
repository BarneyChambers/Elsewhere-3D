import {preserves} from './preserves.js'
import {labels} from './preserve-labels.js'

const palette={
  copper:0xc37c39,pine:0x346541,scarlet:0xe44131,wheat:0xe0ad57,navy:0x2d5882,
  lime:0xc3d659,orange:0xee872c,sea:0x35afaa,rose:0xf68a8c,plum:0x7c508a,gold:0xf6be34,
  berry:0xb33a76,wine:0x8c193d,sage:0xa6be71,leaf:0x6da23a,lemon:0xffda46,rust:0xbe4325,
  ink:0x332e34,sky:0x61b1df,cream:0xffeec2,linen:0xf3c799,cocoa:0x8f4937
}
const paper=0xfff1ca
function mark({rod},z,kind,c){
  const stroke=(x,y,a,b,r,col,end=r)=>rod([x,y,z],[a,b,z],r,col,end,7)
  const dot=(x,y,r,col,depth=2)=>rod([x,y,z-2],[x,y,z+depth],r,col,r,12)
  const sprig=(x,y)=>stroke(x,y,x+10,y+7,4,palette.pine,1)
  switch(kind){
    case 'peach':
      dot(-4,-3,13,c)
      dot(6,-3,10,c,4)
      sprig(-4,9)
      break
    case 'apple':case 'tomato':
      dot(-6,-3,11,c);dot(6,-3,11,c)
      sprig(-1,7)
      if(kind==='tomato')stroke(-2,6,-12,8,3,palette.pine,1)
      else stroke(-3,6,0,1,1,0x783523)
      break
    case 'pear':case 'fig':case 'radish':
      dot(0,kind==='radish'?1:-5,12,c)
      if(kind==='radish')stroke(0,-7,0,-18,6,c,1)
      else stroke(0,-3,2,10,11,c,4)
      if(kind==='fig')dot(0,-5,6,0xe78167,5)
      else sprig(1,10)
      break
    case 'grapes':case 'cluster':case 'florets':
      for(let i=0;i<3;i++)for(let j=0;j<=i;j++)dot((j-i/2)*10,10*i-13,6,c,2+j)
      sprig(-3,10)
      break
    case 'wheel':case 'loop':case 'half':
      dot(0,-2,15,c)
      if(kind==='wheel'){
        for(const i of [-1,0,1])stroke(-11,-2-i*9,11,-2+i*9,1,0x8f571f)
      }else dot(0,-2,kind==='loop'?6:10,paper,4)
      sprig(-4,11)
      break
    case 'spears':case 'pods':
      for(let i=-1;i<=1;i++)stroke(i*10,-14,i*6,11,4,c,kind==='pods'?1:4)
      break
    case 'root':
      stroke(-10,-16,4,6,2,c,12)
      sprig(2,10);sprig(-1,11)
      break
    case 'chilli':case 'aubergine':
      stroke(-12,-14,6,7,kind==='aubergine'?9:2,c,7)
      sprig(5,9)
      break
    case 'pumpkin':case 'pepper':
      dot(-9,-2,8,c);dot(9,-2,8,c);dot(0,-2,13,c,4)
      sprig(0,9)
      break
    case 'mushroom':
      stroke(0,-16,0,4,7,0xd69442,3)
      stroke(-14,1,14,1,5,c)
      dot(0,5,10,c)
      break
    case 'strawberry':
      stroke(0,-15,0,6,3,c,14)
      sprig(0,7)
      break
    case 'sprig':
      for(let i=-1;i<=1;i++)stroke(0,-10,i*13,12-Math.abs(i)*8,6,c,1)
      break
    default:
      dot(0,-2,14,c)
      sprig(1,10)
  }
}

export function preserveModel(k,id){
  if(!Object.hasOwn(labels,id))return
  const {disc,box}=k
  const [shade,trim,shape,ink]=labels[id],c=palette[shade],lid=palette[trim]
  const {kind}=preserves[id]
  if(kind==='dried'){
    // The fold is pinched flat at the top and held by a sleeve.
    box(0,-54,0,81,82,40,c)
    box(0,-52,0,86,6,43,c)
    box(0,28,0,80,16,28,c)
    box(0,44,0,86,16,18,lid)
    box(0,47,10,75,3,4,paper)
    box(0,-25,20,48,46,2,paper)
    mark(k,24,shape,palette[ink])
  }else{
    const tall=kind==='brine',wide=kind==='relish'
    const r=tall?39:wide?49:46
    const h=id==='brambleJelly'?96:id==='gardenMix'?115:tall?133:wide?96:111,b=-h/2
    disc(0,b,0,r-9,10,c,r,16)
    disc(0,b+10,0,r,h-38,c,r,16)
    disc(0,-b-28,0,r,12,c,r-8,16)
    disc(0,-b-16,0,r-5,7,c)
    disc(0,-b-9,0,r-2,10,lid,r-3,16)
    if(wide)disc(0,-b+1,0,11,7,lid,14,10)
    else if(!tall){
      disc(0,-b-17,0,r+2,11,lid,r-5,11)
      disc(0,-b-9,0,r-3,3,paper)
    }else disc(0,-b-2,0,r-1,2,paper)
    disc(0,-24,0,r+1,45,paper,r+1,16)
    disc(0,-29,0,r+1,3,lid,r+1,16)
    mark(k,r+2,shape,palette[ink])
  }
  return true
}
