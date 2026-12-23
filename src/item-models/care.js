const red=0xb13a28,white=0xfff7db,linen=0xd9b887,blue=0x3a698b,teal=0x227b79,plum=0x833056
const band=0x905838,iron=0x39424b,steel=0x989ea1,brass=0xcf9636,green=0x6d973f

function badge({box},y,z,w,c=white){
  box(0,y-w/2,z,w*.37,w,5,c)
  box(0,y-w*.17,z,w,w*.34,6,c)
}

export function caseShape(k,c,large=false){
  const {box,rod}=k,r=large?152:113,h=large?182:154,d=large?158:104
  box(0,0,0,2*r,h,d,c)
  box(0,h-56,0,2*r+5,7,d+6,iron)
  box(0,h-49,0,2*r+6,43,d+8,c)
  for(const x of [-1,1]){
    box(x*r*.66,h-76,d/2+6,23,49,11,brass)
    box(x*r*.66,h-57,d/2+12,12,13,4,iron)
    rod([x*45,h,0],[x*45,h+40,0],8,iron)
  }
  rod([-47,h+39,0],[47,h+39,0],11,iron)
  return [h,d/2]
}

export function firstAid(k,id){
  const {box,rod,disc,oval}=k
  switch(id){
    case 'kit':{
      const [h,z]=caseShape(k,teal)
      badge(k,h*.46,z+6,76)
      break
    }
    case 'wrap':
    case 'bandage':
    case 'rescueRoll':{
      const rescue=id==='rescueRoll',plain=id==='wrap',r=rescue?63:48
      if(rescue){
        rod([-92,0,0],[92,0,0],r,red,r,12)
        for(const x of [-63,49])rod([x,0,0],[x+16,0,0],r+3,iron,r+3,12)
        for(let i=0;i<4;i++)rod([-92-i,0,0],[-93-i,0,0],47-i*11,i%2?red:linen,47-i*11,12)
        badge(k,0,r+2,55)
      }else{
        const h=plain?55:89
        disc(0,0,0,r,h,white)
        for(let i=0;i<4;i++)disc(0,h+i,0,42-i*8,1,i%2?linen:white)
        disc(0,h+4,0,14,1,plain?band:linen)
        if(plain)box(41,1,45,98,52,5,white)
        else disc(0,32,0,r+2,28,teal)
      }
      break
    }
    case 'wristSplint':
    case 'shinBrace':{
      const shin=id==='shinBrace',h=shin?311:174,c=shin?red:blue
      box(0,0,0,105,h,46,c)
      for(const x of [-29,29])box(x,0,21,11,h+16,12,steel)
      for(const y of [h*.2,h*.62]){
        box(0,y,0,115,28,62,c)
        box(38,y+2,32,24,23,9,white)
      }
      if(!shin)rod([42,104,0],[76,143,0],17,c,23)
      break
    }
    case 'chestWrap':
    case 'ribBrace':{
      const brace=id==='ribBrace',c=brace?iron:linen
      for(let i=0;i<3;i++)box(0,i*37,0,217+i*8,34,90,c)
      if(brace){
        for(const x of [-71,71]){
          rod([x,105,0],[x*1.18,181,0],19,iron)
          rod([x*1.18,181,0],[x*.39,136,0],19,iron)
        }
        for(const y of [14,61])box(0,y,0,238,23,96,red)
      }else rod([-99,85,20],[73,130,33],14,white)
      box(0,28,48,30,52,11,steel)
      break
    }
    case 'serum':
    case 'vaultSerum':{
      const sealed=id==='vaultSerum',c=sealed?teal:plum
      disc(0,0,0,36,86,c)
      disc(0,86,0,36,21,c,sealed?27:20)
      disc(0,107,0,sealed?29:23,23,sealed?teal:red)
      disc(0,118,0,sealed?30:24,5,white)
      disc(0,21,0,37,53,sealed?0x39b5b9:0x5e3b56)
      badge(k,47,38,37)
      break
    }
    case 'tablets':
      box(0,0,0,94,6,155,steel)
      for(const x of [-21,21])for(const z of [-49,0,49]){
        if(x*z>0){
          rod([x-14,14,z],[x,14,z],10,white)
          rod([x,14,z],[x+14,14,z],10,red)
        }else{
          disc(x,6,z,15,7,white)
          box(x,13,z,30,1,2,band,.57)
        }
      }
      break
    case 'salve':
      disc(0,0,0,59,47,green)
      disc(0,47,0,62,22,brass)
      disc(0,69,0,51,2,white)
      rod([-21,74,12],[27,74,-13],10,green,2)
      break
    case 'tonic':
    case 'feverStrip':{
      const fever=id==='feverStrip',c=fever?teal:blue,h=fever?93:139
      box(0,0,0,98,h,21,c)
      box(0,24,0,99,h-48,22,white)
      for(const y of [6,h-15])box(0,y,0,102,8,24,steel)
      if(fever)rod([0,41,13],[0,67,13],14,teal,1)
      else{
        rod([-10,61,14],[14,107,14],9,brass,6)
        rod([-5,36,14],[9,71,14],3,brass,12)
      }
      break
    }
    case 'breather':
      oval(0,0,0,64,123,0x543563)
      disc(0,111,0,37,23,plum,51)
      disc(0,102,0,46,12,brass)
      for(let i=-1;i<=1;i++){
        rod([0,61,61],[i*23,42,61],7,green,1)
        rod([i*12,71,61],[i*18,78,61],7,plum)
      }
      break
    default:return false
  }
  return true
}
