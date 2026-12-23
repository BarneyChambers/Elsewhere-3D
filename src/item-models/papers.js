const white=0xffefc9,slate=0x313337,brass=0xd69032,orange=0xcf6725,brown=0x824228
const navy=0x354766,blue=0x518ab0,teal=0x437a74,green=0x648439,red=0xb9322a,rose=0xd97a68,plum=0x793651
const water=0x75bbca

// Relief printed onto a page, map, coupon, photograph or register. All
// marks are on the upper face. A millimetre between inks avoids flicker.
export function press({box,disc,rod},height){
  const stripe=(x,z,w,d,c,y=1,a=0)=>box(x,height+y-1,z,w,1.2,d,c,a)
  const seal=(x,z,r,c,y=2,n=12)=>disc(x,height+y-1,z,r,1.2,c,r,n)
  const pen=(c,r,...path)=>{
    for(let i=2;i<path.length;i+=2)rod([path[i-2],height+4,path[i-1]],[path[i],height+4,path[i+1]],r,c,r,5)
  }
  const type=(x,z,n,w,c=slate)=>{
    for(let i=0;i<n;i++)stripe(x-(i%3)*2,z+i*9,w-4*(i%3),3,c,2)
  }
  const tick=(x,z,c=red)=>pen(c,4,x-11,z,x-3,z+9,x+14,z-13)
  return {stripe,seal,pen,type,tick}
}

export function hardback(k,c,w=162,d=204,h=32){
  const {box}=k
  for(const y of [0,h-4])box(0,y,0,w,4,d,c)
  box(0,4,0,w-11,h-8,d-9,white)
  box(-w*.5+6,0,0,14,h+1,d,c)
  for(const z of [-d*.29,d*.29])box(-w*.5+6,0,z,15,h+2,5,brass)
  return press(k,h)
}

function booking(k,id){
  const {box,disc}=k
  if(id==='gigPass'){
    // Wristband, joined at the gold fastener.
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6
      box(Math.cos(a)*59,0,Math.sin(a)*59,6,38,33,teal,a)
    }
    box(0,3,61,34,29,8,brass)
    disc(0,27,65,6,4,navy)
    return
  }
  const ferry=id==='ferryStub',plane=id==='boardingPass',lottery=id==='prizeStrip'
  const c=ferry?teal:plane?white:lottery?orange:red
  const {stripe,seal,pen,type}=press(k,7)
  box(0,1,0,194,6,92,c)
  for(let i=-3;i<=3;i++)stripe(53,i*12,4,7,slate)
  if(plane){
    stripe(0,-37,194,14,blue)
    pen(navy,6,-76,0,1,0)
    pen(navy,5,-48,-24,-26,0,-49,26)
    for(let i=0;i<4;i++)stripe(19+i*7,3,3+i%2,47,slate)
  }else if(ferry){
    stripe(-17,11,87,14,white)
    stripe(-16,-4,54,18,navy)
    stripe(-3,-19,9,19,brass)
    pen(water,3,-74,23,-51,28,-28,23,3,28,23,24)
  }else if(lottery){
    box(-122,0,42,115,6,79,brass,.37)
    box(103,0,-37,115,6,77,red,-.29)
    pen(white,6,-42,-15,-16,5,-40,29)
    type(16,0,3,29)
  }else{
    stripe(-14,0,83,64,white)
    seal(-10,0,23,red,3,3)
    for(const x of [-75,74])stripe(x,3,23,6,white)
  }
}

function card(k,id){
  const colours={libraryCard:green,coachPass:orange,dentalCard:blue,eyeChart:slate,swimPass:teal,
    photoSlip:navy,laundrySlip:water,parcelSlip:orange,boutCard:navy}
  const {box,rod}=k,c=colours[id]
  const tall=id==='eyeChart'||id==='coachPass'
  const w=tall?114:161,d=tall?159:101
  box(0,0,0,w,6,d,white)
  const {stripe,seal,pen,type,tick}=press(k,6)
  stripe(0,-d*.5+11,w,22,c)
  switch(id){
    case 'libraryCard':
      type(-24,-11,6,89)
      stripe(43,19,48,35,red,3,.21)
      stripe(43,19,41,12,white,4,.21)
      break
    case 'coachPass':
      stripe(0,5,89,71,orange)
      stripe(0,-9,74,19,blue,2)
      for(const x of [-26,26])seal(x,36,9,slate,3)
      type(0,55,2,78)
      break
    case 'dentalCard':
      for(const x of [-43,-19]){
        seal(x,0,20,water)
        pen(blue,5,x-8,5,x,32,x+12,0)
      }
      stripe(41,0,45,16,brass)
      stripe(41,0,16,46,brass,2)
      break
    case 'eyeChart':
      for(let i=0;i<4;i++){
        const n=i+1,w=27-i*4,z=-31+28*i
        for(let j=0;j<n;j++){
          const x=(j-i/2)*22
          stripe(x-w/2,z,4,w,c)
          for(const sign of [-1,0,1])stripe(x,z+sign*w*.42,w,3,c)
        }
      }
      break
    case 'photoSlip':
      type(-44,-8,5,55)
      box(27,8,-16,97,5,112,white,.22)
      box(27,13,-19,84,2,92,blue,.22)
      box(31,15,2,50,2,44,green,.73)
      k.disc(48,15,-43,12,3,brass)
      break
    case 'swimPass':
      stripe(0,5,147,74,blue)
      pen(water,7,-65,9,-31,-3,0,7,41,-3,65,8)
      pen(navy,5,-47,12,-5,-19,17,1)
      seal(37,8,12,brass,3)
      break
    case 'parcelSlip':
      stripe(-14,6,88,58,orange)
      pen(brown,4,-58,-23,-14,13,29,-23)
      pen(red,5,51,-14,51,9)
      seal(51,24,6,red)
      break
    case 'laundrySlip':
      for(let j=-2;j<=2;j++)stripe(51,5+16*j,4,9,slate)
      stripe(-16,9,37,48,c)
      stripe(-16,-7,74,19,c,2)
      for(const x of [-69,63])rod([x,7,37],[x+6,7,37],3,navy)
      break
    case 'boutCard':
      for(const x of [-33,33]){
        type(x,-7,5,50)
        tick(x,5,x<0?red:teal)
      }
      break
  }
}

function map(k,id){
  const tide=id==='tideTable',art=id==='galleryGuide'
  const c=art?plum:tide?blue:green
  for(const s of [-1,0,1]){
    const x=74*s,y=s?2:10
    k.box(x,y-2,0,74,8,182,white)
    const {stripe,pen,seal}=press(k,y+6)
    stripe(x,0,68,165,c)
    if(tide){
      stripe(x,-44,68,45,navy,2)
      pen(water,7,x-31,4,x,17-s*12,x+32,5)
      if(!s)seal(0,-33,21,brass,3)
    }else if(art){
      stripe(x,-39,68,71,teal,2)
      if(!s)seal(0,-13,26,orange,3)
      pen(white,6,x-29,43,x,9,x+29,44)
    }else{
      pen(brown,8,x-31,-15,x,24,x+31,-21)
      pen(white,6,x-31,31,x,59,x+30,34)
      pen(red,4,x-28,29-37*s,x,20-37*s,x+30,7-37*s)
    }
  }
}

const slips={shiftSheet:teal,rxSlip:green,petCard:green,weatherCard:blue,starChart:navy,
  repairOrder:brass,waybill:brown,fuelSlip:orange,tillRoll:red,seedList:green,powerPermit:brass,flourOrder:0xb5945c}
function order(k,id){
  const {box,rod}=k,c=slips[id]
  const clip=['repairOrder','waybill','shiftSheet'].includes(id),receipt=id==='fuelSlip'||id==='tillRoll'
  const w=receipt?102:155,d=receipt?255:195
  if(clip){
    box(0,0,0,w+27,16,d+23,brown)
    box(0,20,-98,83,8,29,slate)
  }
  const base=clip?16:0
  box(0,base,0,w,5,d,white)
  const {stripe,seal,pen,type,tick}=press(k,base+5)
  stripe(0,19-d/2,w-11,11,c)
  type(0,d/2-40,3,w-32)
  switch(id){
    case 'waybill':
      stripe(0,-7,76,68,brown)
      stripe(0,-7,15,68,brass,2)
      stripe(29,0,11,38,brass,2)
      break
    case 'shiftSheet':
      type(-13,-46,8,90)
      tick(37,22)
      stripe(0,-29,61,22,red,3)
      stripe(0,-29,22,61,red,4)
      break
    case 'rxSlip':
      rod([-34,11,17],[0,11,-5],16,red)
      rod([0,11,-5],[34,11,-27],16,slate)
      break
    case 'petCard':
      seal(0,8,27,brass)
      for(let i=-1;i<=1;i++)seal(i*27,-38+Math.abs(i)*9,10,orange)
      break
    case 'weatherCard':
      for(let i=-2;i<=2;i++)stripe(i*24,-12,3,87,water)
      pen(red,5,-60,25,-41,-30,-23,12,-5,-48,56,34)
      break
    case 'starChart':
      seal(0,-14,59,c,2,14)
      pen(brass,7,-41,-31,40,-31,-25,20,0,-51,26,20,-41,-31)
      break
    case 'repairOrder':
      pen(blue,8,-39,30,28,-32,44,-31)
      pen(blue,7,27,-31,28,-48)
      type(-21,-54,2,56)
      break
    case 'fuelSlip':
      stripe(-7,-19,37,69,orange)
      stripe(-7,-31,24,18,white,2)
      pen(slate,4,12,-11,28,8,32,4,26,-19)
      break
    case 'tillRoll':
      type(0,-73,13,67)
      rod([-51,22,-103],[51,22,-103],22,white,22,12)
      break
    case 'seedList':
      stripe(0,12,56,33,brown)
      pen(green,6,0,13,0,-46)
      for(const s of [-1,1])pen(green,6,0,-18,37*s,-38)
      break
    case 'powerPermit':
      pen(slate,8,16,-62,-20,-10,13,-10,-13,39)
      break
    case 'flourOrder':
      for(let i=-2;i<=2;i++)pen(brass,5,0,i*14,21*(i%2?1:-1),i*14-16)
      break
  }
}

const cards=['libraryCard','coachPass','dentalCard','eyeChart','swimPass','photoSlip','laundrySlip','parcelSlip','boutCard']
export function printed(k,id){
  if(['gigPass','boardingPass','boxStub','prizeStrip','ferryStub'].includes(id))booking(k,id)
  else if(cards.includes(id))card(k,id)
  else if(['trailMap','tideTable','galleryGuide'].includes(id))map(k,id)
  else if(Object.hasOwn(slips,id))order(k,id)
  else if(id==='tyreTag'||id==='baggageTag'){
    const tyre=id==='tyreTag'
    k.box(0,0,0,99,13,145,tyre?brass:orange)
    k.disc(0,13,-49,13,5,slate)
    for(const x of [-1,1])k.rod([x*9,17,-49],[0,26,-105],5,brown)
    if(tyre){
      k.disc(0,13,18,39,7,slate)
      k.disc(0,20,18,17,3,white)
    }else press(k,13).type(0,-12,7,63)
  }else if(['patternBook','menuCard','playbill','setList','danceCard'].includes(id)){
    const {stripe,seal,pen,type}=hardback(k,id==='patternBook'?brown:id==='danceCard'?rose:red)
    if(id==='setList'){
      stripe(0,0,113,178,white)
      type(0,20,4,85)
      pen(plum,6,-19,0,-19,-44,28,-61,28,-8)
      for(const x of [-24,22])seal(x,0,11,plum,3)
    }else if(id==='playbill'){
      seal(0,0,53,brass)
      for(const x of [-22,22])seal(x,-11,9,slate,3)
      pen(red,5,-22,17,0,27,22,17)
    }else if(id==='menuCard'){
      stripe(0,9,85,29,white)
      stripe(0,27,53,12,brass)
      pen(white,6,14,6,45,-44)
    }else if(id==='patternBook'){
      stripe(0,0,51,103,plum)
      stripe(0,-31,101,37,plum,2)
      stripe(0,6,51,12,brass,3)
    }else for(const x of [-21,21]){
      stripe(x,36,19,16,brown)
      seal(x,0,16,brown,2,8)
      stripe(x,14,21,22,brown)
    }
  }else return false
  return true
}
