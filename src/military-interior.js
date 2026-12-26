import {add,roll} from './geo.js'
import {T} from './mesh.js'
import {installMachine} from './underworld-machinery.js'
import {mazeAxes,mazePoint} from './military-maze-plan.js'
import {threshold,workshop} from './military-maze-rooms.js'

const sides=[-1,1],coal=0x19292e,iron=0x35474b,rim=0x8a9693,paper=0xeae4cb,amber=0xe0a03f
const mint=0x87dfd3,blue=0x7bccec,ivory=0xffe2af
const warm=['quarters','mess','office','briefing']
const service=['workshop','air','archives']
const reverse=u=>[-u[0],-u[1]]

// The directory at the lift and the briefing room share a north-up
// diagram. In this frame +x points to the viewer's left. The real
// walls are fixed for the run, so this needs no extra camera or pass.
export function reserveBoard(k,maze,lobby=false){
  const {m,n,q,u,y,block,part,sign}=k,face=reverse(u)
  const x=lobby?1.04:1.32,z=-.283,h=lobby?1.88:2.49
  const w=lobby?4.26:5.68,r=(lobby?1.87:2.09)/(Math.max(maze.cols,maze.rows)*maze.step)
  const colours={front:blue,rear:0xf2ae5c,vault:0xffcd72,lobby:0x42dbc8}
  const centre=add(maze.origin,[maze.cols-1,maze.rows-1],maze.step*.5)
  block(0,z,h-1.27,w,.214,2.54,coal,T.enamel)
  m.panel(q(0,z-.11),face,y+h-1.184,w-.176,2.368,0x183139,T.display)
  for(const room of [...maze.suites,...maze.rooms,...maze.halls]){
    const a=x-(room.p[0]-centre[0])*r,b=(room.p[1]-centre[1])*r
    const ink=colours[room.kind]??(room.hall?0xa4bbbf:0x486571)
    n.panel(q(a,z-.119),face,y+h-b-room.h*r/2+.012,room.w*r-.024,room.h*r-.024,ink,T.display)
  }
  const key=[['B-40   /   '+(lobby?'ENTRY':'OPS'),paper],['A   PERSONNEL',blue],
    ['B   LOGISTICS',colours.rear],['LIFT   /   00',colours.lobby]]
  for(const [i,[name,fg]] of key.entries()){
    const a=lobby?-.99:-1.14
    sign(a,z-.17,h+.653-i*.502,lobby?1.75:2.31,.338,name,coal,fg)
    part(a+(lobby?.944:1.23),z-.194,h+.696-i*.502,.055,.061,.256,fg,T.light)
  }
}

// Furniture fits either along the perimeter or between four structural
// bays. Don't use the crossing aisles for props or sentry positions.
function furnish(tile,deck,room,k,v,W,D){
  const {q,u,y,m,n,block,part,beam,wire,sign}=k
  const {maze}=deck,{kind}=room
  const branch={type:'military',depth:40,id:deck.branch+'/'+kind}
  const front=-D/2,back=D/2,left=-W/2,right=W/2
  const face=reverse(u)
  const footprint=(p,axis,w,d,h)=>{
    tile.obstacle(p,axis,w,d,y,h)
    // The survey shows furniture to scale. Secret compartments and
    // their openings do not get an icon or an inventory entry.
    maze.fittings.push([p[0],p[1],axis[0]?w:d,axis[0]?d:w])
  }
  const solid=(x,z,w,d,h)=>footprint(q(x,z),u,w,d,h)
  function machine(x,z,axis,type,i,w,d,h,style='military'){
    const p=q(x,z)
    installMachine(tile,{...branch,type:style},p,y,axis,type,i,'en')
    footprint(p,axis,w,d,h)
  }
  function cabinets(x,z,w,tint){
    const cnt=Math.floor(w/.65)
    block(x,z,0,w,.78,2.02,tint,T.seam)
    solid(x,z,w,.8,2.04)
    for(let i=0;i<cnt;i++){
      const a=x-w/2+w*(i+.5)/cnt
      n.panel(q(a,z-.397),face,y+1.475,w/cnt-.172,.269,coal,T.louver)
      n.panel(q(a,z-.401),face,y+1.284,.241,.091,paper,T.enamel)
      part(a+.167,z-.412,.844,.061,.05,.186,iron)
    }
  }
  function bench(x,z,dining){
    const w=3.46
    block(x,z,.817,w,1.18,.089,dining?0xb39363:0x74918a,dining?T.wood:T.enamel)
    for(const s of sides){
      block(x+s*1.34,z,0,.106,1.04,.82,iron)
      if(dining){
        block(x,z+s*1.034,.436,3.25,.425,.092,0x805931,T.wood)
        block(x+s*1.34,z,.206,.086,2.28,.098,iron)
        for(const t of sides)part(x+s*1.34,z+t*1.034,.288,.087,.081,.149,iron)
      }
    }
    if(dining){
      const a=roll(maze.seed,room.cell+Math.round(x+2*z))>.5?.7:-.7
      part(x+a,z+.126,.91,.54,.345,.029,0xb5b6aa,T.metal)
      n.pole(q(x+a-.414,z),y+.91,.164,.062,0xa7b5b2,T.enamel,7)
    }else{
      part(x,z,.91,2.34,.94,.02,0x4d716b,T.display)
      for(let i=-2;i<=2;i++)n.flat(q(x+i*.44,z),u,y+.934,.011,.937,0xb2d3b7,T.enamel)
      for(let i=-1;i<=1;i++)n.flat(q(x,z+i*.31),u,y+.934,2.32,.01,0xb2d3b7,T.enamel)
      for(const s of sides){
        part(x+.54*s,z+.26*s,.938,.167,.104,.046,s>0?amber:blue,T.display)
        part(x+s*1.42,z-.213,.907,.39,.521,.027,paper,T.paper)
      }
    }
    solid(x,z,w,dining?2.49:1.18,.91)
  }
  function seats(x,z){
    // Fold-down seats fastened to the same rail as the desk. Both
    // rows fit between the marked aisles even in a 10 m room.
    block(x,z-.965,.293,2.47,.159,.133,iron)
    for(const s of sides){
      const a=x+s*.827
      block(a,z-1.073,.455,.654,.555,.104,0x365259,T.cloth)
      block(a,z-1.341,.529,.642,.115,.573,0x405b62,T.cloth)
      part(a,z-1.092,.083,.137,.146,.381,iron)
      part(a,z-1.086,0,.482,.437,.085,iron)
    }
    solid(x,z-1.1,2.454,.74,1.112)
  }
  function desk(x,z){
    block(x,z,.821,3.58,1.26,.108,rim,T.enamel)
    for(const s of sides){
      block(x+s*1.321,z,0,.774,1.132,.83,iron,T.metal)
      for(let i=0;i<3;i++){
        part(x+s*1.321,z-.579,.063+i*.254,.702,.03,.216,0x53676b)
        part(x+s*1.321,z-.607,.202+i*.254,.308,.032,.04,rim)
      }
      part(x+s*.827,z+.13,.949,1.28,.169,.783,coal)
      n.panel(q(x+s*.827,z+.038),face,y+1.053,1.142,.578,s>0?0x447274:0x4b788f,T.display)
      for(let i=0;i<4;i++)n.panel(q(x+s*.827,z+.027),face,y+1.134+i*.1,1.01-i*.131,.021,mint,T.display)
      part(x+s*.827,z-.326,.935,.772,.251,.051,coal,T.louver)
    }
    solid(x,z,3.61,1.28,1.74)
    seats(x,z)
  }
  // Long walls receive locker-bunk pairs or a serving line. The
  // barracks remain recognisable when mirrored across the central hall.
  if(kind==='quarters'){
    for(const s of sides)for(let i=0;i<D/5;i++){
      machine(s*(right-1.003),front+2.5+5*i,s>0?reverse(v):v,'bunk',i+(s>0?10:0),3.19,1.37,2.06)
    }
    for(let i=1;i<W/5;i++){
      const x=left+5*i
      cabinets(x,back-.656,3.1,0x586954)
      // Paired bunk islands repeat with the bay spacing. Ladders face
      // out into the two longitudinal aisles.
      for(const s of sides)machine(x,s*.771,s>0?face:u,'bunk',20+i*2+(s>0?1:0),3.19,1.39,2.06)
    }
    sign(0,back-.223,2.676,4.44,.562,'QUARTERS   /   02',iron,ivory)
  }else if(kind==='mess'){
    const w=W-3.36
    block(0,back-.862,0,w,1.13,1.045,0x566f71,T.seam)
    block(0,back-.862,1.045,w+.05,1.23,.079,rim)
    block(0,back-.82,2.31,w,1.33,.65,iron,T.louver)
    solid(0,back-.862,w,1.24,1.13)
    for(let i=1;i<W/5;i++){
      const x=left+i*5
      part(x,back-1.016,1.125,1.26,.668,.073,coal)
      for(const s of sides)part(x+s*.301,back-1.016,1.198,.493,.591,.044,0xbcb6a3)
      // Stainless hot wells, a warming light and stacked field cups.
      part(x,back-.82,1.968,2.934,.676,.093,iron)
      part(x,back-.82,1.933,2.556,.563,.044,ivory,T.light)
      for(const s of sides){
        part(x+s*1.334,back-.65,1.12,.062,.068,.85,rim)
        m.pole(q(x+s*.958,back-.956),y+1.126,.37,.17,paper,T.ceramic,8)
      }
      bench(x,0,true)
    }
    sign(0,back-1.561,2.402,3.96,.46,'MESS  /  CANTEEN',0x415d56,ivory)
  }else if(kind==='wash'){
    block(0,back-.738,.688,W-1.3,1.04,.182,0xd4dbd4,T.porcelain)
    solid(0,back-.738,W-1.3,1.06,.87)
    for(const s of sides){
      const a=s*(right-1.12)
      block(a,0,0,1.71,3.62,.132,0x91a099,T.ceramic)
      for(const t of [-1,0,1])block(a,t*1.78,.112,1.694,.096,2.39,0x6e8a87,T.enamel)
      for(const t of sides){
        part(a+s*.528,t*.84,.96,.093,.077,1.433,rim)
        part(a+s*.397,t*.84,2.353,.391,.091,.094,rim)
        part(a+s*.268,t*.84,2.28,.173,.174,.091,coal)
      }
      solid(a,0,1.72,3.71,2.51)
      for(const x of [s*1.15,s*3.21]){
        part(x,back-.744,.874,1.136,.693,.048,0x617772,T.frosted)
        part(x,back-.244,1.254,1.329,.107,1.09,0x819ea6,T.frosted)
        part(x,back-.431,.881,.084,.078,.289,rim)
      }
    }
    sign(0,back-.212,2.881,3.92,.61,'WASH   /   03',iron,mint)
  }else if(kind==='control'||kind==='security'){
    machine(0,back-.794,u,'watch',0,8.43,1.02,4.16)
    for(let x=left+5;x<right;x+=5)for(let z=front+5;z<back;z+=5){
      if(kind==='control'&&z===back-5&&Math.abs(x)<=2.5)bench(x,z,false)
      else desk(x,z)
    }
  }else if(kind==='air'){
    // Low-clearance twin air handlers with an extract trunk and
    // removable filter panels. The tall station plant would hit the slab.
    for(const s of sides){
      const x=s*(right-1.12)
      block(x,0,.021,1.74,3.36,2.91,0x3a6863,T.seam)
      solid(x,0,1.74,3.36,2.94)
      block(x,0,2.93,1.45,1.579,1.413,rim,T.seam)
      beam([x,-1.62,1.73],[x,-1.814,1.73],.791,iron,12)
      beam([x,-1.801,1.73],[x,-1.862,1.73],.703,coal,12)
      for(let i=-3;i<=3;i++){
        const a=i*.167,h=Math.sqrt(.474-a*a)
        wire([x+a,-1.88,1.73-h],[x+a,-1.88,1.73+h],.027,rim,4)
      }
      part(x,-1.718,.36,1.314,.092,.22,amber,T.enamel)
    }
    // Auxiliary filter skid between the clear aisles.
    for(let x=left+5;x<right;x+=5){
      const z=front+5
      block(x,z,.014,3.432,1.614,.195,iron,T.treadPlate)
      for(const s of sides){
        const a=x+s*.792
        m.pole(q(a,z),y+.191,2.51,.667,0x637c76,T.seam,10)
        for(const h of [.271,1.044,2.433])n.pole(q(a,z),y+h,.106,.681,iron,T.metal,10)
        beam([a,z,2.677],[a,z,4.337],.227,rim,8)
        part(a,z-.656,1.403,.544,.093,.772,iron,T.louver)
        part(a,z-.718,2.037,.342,.057,.045,amber,T.light)
      }
      solid(x,z,3.432,1.614,2.712)
    }
    sign(0,back-.199,2.96,5.38,.672,'AIR FILTRATION',iron,mint)
  }else if(kind==='radio'||kind==='workshop'||kind==='archives'||kind==='ready'){
    const type=kind==='ready'?'ordnance':'bay'
    const style=kind==='radio'?'military':'depot'
    for(let i=1;i<W/5;i++){
      machine(left+i*5-.81,back-1.196,u,type,i,3.256,1.75,2.559,style)
    }
    for(let i=1;i<D/5;i++){
      const z=front+5*i
      if(kind==='archives'||kind==='ready')machine(left+1.215,z,v,type,i+20,3.256,1.75,2.559,style)
      else if(kind==='radio'){
        for(let x=left+5;x<right;x+=5)desk(x,z)
      }else desk(left+5,z)
    }
    if(kind==='workshop'){
      block(right-1,0,0,1.2,3.174,1.24,0x995c36,T.hatch)
      part(right-1,0,1.24,1.36,3.33,.115,rim,T.treadPlate)
      solid(right-1,0,1.36,3.33,1.357)
    }
  }else{
    if(kind==='briefing'){
      reserveBoard(workshop(tile,deck,q(0,back),v,kind),maze)
    }else cabinets(0,back-.733,W-2.4,0x647b73)
    for(let x=left+5;x<right;x+=5)for(let z=front+5;z<back;z+=5){
      if(kind==='briefing'){
        bench(x,z,false)
        seats(x,z)
      }else desk(x,z)
    }
  }
}

export function fitSuite(tile,deck,room){
  const {maze}=deck,v=mazeAxes[room.d^2],{kind}=room
  const w=v[0]?room.h:room.w,d=v[0]?room.w:room.h
  const k=workshop(tile,deck,room.p,v,kind),{m,q,u,y,block,lamp}=k
  const lab=service.includes(kind),living=warm.includes(kind),ink=lab?amber:living?ivory:blue
  const colour=lab?0x9d582f:living?0x6d7458:0x335e79
  const mid=add(mazePoint(maze,room.cell),v,2.5)
  const entry=workshop(tile,deck,mid,v,kind)
  threshold({...entry,colour,ink},0,room)
  m.flat(room.p,u,y+.007,w-.325,d-.325,lab?0x686c66:living?0x9b9280:0x717f83,
    lab?T.treadPlate:kind==='wash'?T.ceramic:T.terrazzo,w/2,d/2)
  for(const s of sides){
    block(s*(w*.5-.25),0,3.58,.202,d-.35,.41,colour,T.enamel)
    block(0,s*(d*.5-.249),3.58,w-.37,.178,.41,colour,T.enamel)
    m.flat(q(s*(w*.5-.568),0),u,y+.012,.132,d-1.08,colour,T.enamel)
  }
  for(let i=0;i<d/5;i++){
    const z=2.5-d*.5+i*5
    block(0,z,4.061,w-.282,.232,.28,iron)
    if(w>=15)for(const s of sides)lamp(s*w*.236,z,3.924,3.14,ink)
    else lamp(0,z,3.924,3.42,ink)
  }
  furnish(tile,deck,room,k,v,w,d)
}
