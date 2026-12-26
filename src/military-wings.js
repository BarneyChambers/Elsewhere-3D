// A local five-metre structural grid starts at the service lift. Lay out
// complete wings, then set their handedness and compass bearing on site.
// Each frontage has a hall on one side. Unexcavated ground stays empty.
const layouts=['L plan','T plan','Twin wings','Offset wings','Horseshoe','Three wings','Core loop','Concourse']
const north=0,east=1,south=2,west=3

export function commandWings(r){
  const layout=r.pick(layouts),blocks=[]
  const hall=(kind,x,z,w,h)=>blocks.push({kind,x,z,w,h})
  // A door at the limit of a row gives the entire hall a destination.
  // Other entrances can move within the middle bays of their frontage.
  function room(kind,x,z,w,h,side,end=0){
    const run=side%2?h:w
    const door=end<0?0:end>0?run-1:run===2?r.int(0,1):r.int(1,run-2)
    blocks.push({kind,x,z,w,h,side,door})
  }
  // Divide a straight frontage into at least two bays per room.
  function split(total,n){
    const widths=Array(n).fill(2)
    for(let spare=total-2*n;spare>0;spare--){
      const least=Math.min(...widths)
      const choices=widths.flatMap((w,i)=>w===least?[i]:[])
      widths[r.pick(choices)]++
    }
    return widths
  }
  const pair=(a,b)=>r()<.5?[a,b]:[b,a]
  const plant=pair('air','radio'),offices=pair('briefing','control')
  const front=layout==='Offset wings'?r.int(9,11):r.int(11,13)
  const rear=layout==='Offset wings'?r.int(10,11):r.int(10,12)

  // Personnel. The clinic and intake are near the lift. Extra frontage
  // allows for a washroom between intake and the accommodation.
  hall('lobby',0,0,1,2)
  hall('front',0,2,front,1)
  const intake=front>=11&&r()<.76
  const entry=intake?pair('clinic','office'):['clinic']
  if(front>=entry.length*2+9&&r()<.55)entry.push('wash')
  let start=1
  for(const role of entry){
    room(role,start,0,2,2,south)
    start+=2
  }
  // Give both common rooms three to six bays even on a long frontage.
  const cut=r.int(Math.max(start+3,front-6),Math.min(start+6,front-3)),[a,b]=pair('quarters','mess')
  room(a,start,0,cut-start,2,south)
  room(b,cut,0,front-cut,2,south,1)

  // Keep the workshop by the generator and the guard post by both
  // strongrooms. Turn the whole group for a perpendicular service wing.
  function logistics(x,z,vertical,reverse=false){
    hall('rear',x,z,vertical?1:rear,vertical?rear:1)
    const armory=pair('security','stores')
    const row=[...pair('generator','workshop'),...armory,'vault']
    if(reverse&&!vertical)row.reverse()
    let i=0
    for(const role of row){
      const w=role==='workshop'?rear-8:2
      const end=!i?-1:i+w===rear?1:0
      if(vertical)room(role,x+(reverse?-2:1),z+i,2,w,reverse?east:west,end)
      else room(role,x+i,z+1,w,2,north,end)
      i+=w
    }
  }

  // A row of suites attached to a straight north-south passage.
  function flank(x,z,len,roles,left,depth=()=>r.int(2,3)){
    const sizes=split(len,roles.length)
    roles.forEach((role,i)=>{
      const w=depth(i)
      room(role,left?x-w:x+1,z,w,sizes[i],left?east:west)
      z+=sizes[i]
    })
  }
  if(layout==='L plan'||layout==='T plan'){
    // One continuous double-loaded hall either turns at the far end of
    // Personnel or meets it centrally. No second long transfer is needed.
    const elbow=layout==='L plan',x=elbow?front-3:r.int(5,front-5)
    const westStore=!elbow&&r()<.5
    logistics(x,3,true,westStore)
    const staff=[...offices,...plant]
    if(rear>=11&&r()<.6)staff.splice(2,0,'ready')
    flank(x,3,rear,staff,!westStore)
  }else if(layout==='Three wings'){
    // A service spine along the end wall feeds three separate wings.
    // Rock between the arms keeps the excavation shallow on either side.
    const spine=front-1,span=r.int(7,front-1),cross=5+r.int(2,3)
    const end=cross+5
    hall('link',spine,3,1,cross-3)
    hall('cross',spine-span,cross,span+1,1)
    hall('link',spine,cross+1,1,end-cross-1)
    for(const side of [north,south]){
      const row=side===north?plant:offices
      const rooms=[side===north?'archives':'ready',...row]
      if(span>=10&&side===south&&!intake)rooms.push('office')
      const widths=split(span,rooms.length)
      let x=spine-span
      rooms.forEach((role,i)=>{
        room(role,x,side===north?cross+1:cross-2,widths[i],2,side,i===0?-1:0)
        x+=widths[i]
      })
    }
    logistics(front-rear,end,false,true)
  }else if(layout==='Core loop'){
    // Two independent routes wrap an uncut rock core. The service and
    // command rooms line the outer faces of these two galleries.
    const shift=r.int(2,3),len=r.int(5,7)
    const left=shift+r.int(1,2),right=Math.max(left+4,front-r.int(2,3))
    hall('link',left,3,1,len)
    hall('link',right,3,1,len)
    flank(left,3,len,plant,true)
    flank(right,3,len,offices,false)
    logistics(shift,len+3,false)
  }else{
    // Two bars with a narrow, wide or end connection. Offsetting the
    // service wing changes both the perimeter and the line of approach.
    const broad=layout==='Concourse',end=layout==='Horseshoe'
    const len=broad?5:r.int(5,7),width=broad?r.int(3,4):1
    let x,shift
    if(broad){
      x=r.int(2,3);shift=-r.int(3,4)
    }else if(end){
      x=front-3;shift=front-rear
    }else if(layout==='Offset wings'){
      x=front-3;shift=Math.min(16-rear,front-r.int(4,5))
    }else{
      x=r.int(5,front-6);shift=x-Math.floor(rear/2)
    }
    hall(broad?'gallery':'link',x,3,width,len)
    flank(x,3,len,plant,true)
    flank(x+width-1,3,len,offices,false,()=>end?2:r.int(2,3))
    logistics(shift,len+3,false,broad||end)
  }
  return {layout,blocks}
}
