import {at,basis,dot,sub,TAU} from './geo.js'
import {T} from './mesh.js'
import {installMachine} from './underworld-machinery.js'
import {reserve} from './underworld-reserves.js'
import {mazeAxes,mazePoint} from './military-maze-plan.js'

const coal=0x172228,steel=0x58636b,cream=0xe6e0cd,ochre=0xe8a430,red=0xb84836
const light=0xc8edff,mint=0x60ecda,cyan=0x64d4ff,teal=0x276779,sides=[-1,1]
const colours={clinic:0x298b82,generator:0xb64f30,stores:0x73804d,vault:0xc78423}
const inks={clinic:mint,generator:0xff8e48,stores:0xdbffaf,vault:0xffd585}

// Local z points through the doorway. Every fitting stays out of the
// cell-centre aisles, even if a room is mirrored or rotated by the plan.
export function workshop(tile,deck,p,dir,kind){
  const v=dir,u=[v[1],-v[0]],q=basis(p,u),y=deck.maze.y
  const {base:m,near:n}=tile,point=(x,z,h)=>at(q(x,z),y+h)
  const box=batch=>(x,z,h,w,d,t,c,tex=T.metal)=>batch.box(q(x,z),y+h,w,t,d,c,tex,u,h>0)
  const beam=batch=>(a,b,r,c,s=6,cap=true)=>batch.beam(point(...a),point(...b),r,c,T.metal,s,r,cap)
  const block=box(m),part=box(n)
  function obstacle(p,axis,w,d,h){
    tile.obstacle(p,axis,w,d,y,h)
    if(colours[kind]&&h<3)deck.maze.fittings.push([p[0],p[1],axis[0]?w:d,axis[0]?d:w])
  }
  const barrier=(x,z,w,d,h)=>obstacle(q(x,z),u,w,d,h)
  const colour=colours[kind]??teal,ink=inks[kind]??mint
  function sign(x,z,h,w,t,text,tint=coal,fg=cream,side=-1){
    block(x,z,h-.048,w+.118,.103,t+.096,tint,T.enamel)
    tile.label(q(x,z+side*.058),u,y+h,w,t,text,tint,side,{ink:fg,glow:true})
  }
  function lamp(x,z,h,width,c){
    block(x,z,h,width+.12,.294,.126,coal)
    block(x,z,h-.055,width,.197,.061,c,T.light)
    tile.lights.push({metro:true,p:q(x,z),y:y+h-.091,kind:'strip',ink:c})
  }
  function stripes(x,z,h,w,side=-1){
    m.panel(q(x,z),[side*u[0],side*u[1]],y+h,w,.21,coal,T.enamel)
    const a=(i,b)=>point(x-w*.5+i,z+.005*side,h+b)
    for(let i=.027;i+.275<w;i+=.339){
      const quad=[a(i,0),a(i+.159,0),a(i+.277,.21),a(i+.118,.21)]
      n.quad(...(side<0?quad.reverse():quad),ochre,T.enamel)
    }
  }
  const branch={id:deck.branch+'/'+kind,code:deck.code,depth:40,type:'military'}
  function cache(x,z,slot){
    // Matching skids keep this case solid for movement. The interaction
    // ray ignores precisely those skids when reaching across the lid.
    const [w,d,h]={aid:[.66,.4,.29],supply:[.88,.48,.38],relic:[1.04,.56,.52],arsenal:[1.28,.58,.44]}[slot]
    const axis=[-u[0],-u[1]]
    reserve(tile,branch,slot,q(x,z),y,axis)
    tile.obstacle(q(x,z),u,w+.025,d+.04,y,h+.02,branch.id+'/reserve/'+slot)
    m.flat(q(x,z),u,y+.022,w+.42,d+.36,0x303436,T.metal)
    for(const s of sides)m.flat(q(x+s*(w+.32)/2,z),u,y+.025,.048,d+.28,ink,T.light)
  }
  function rack(s,type,i){
    const p=q(s*4.014,.64),axis=[-s*v[0],-s*v[1]]
    installMachine(tile,branch,p,y,axis,type,i,'en')
    obstacle(p,axis,3.31,1.47,2.38)
  }
  return {tile,m,n,q,point,u,y,block,part,beam:beam(m),wire:beam(n),barrier,sign,lamp,stripes,
    cache,rack,ink,colour}
}

export function mazeLift(tile,deck){
  const {p,u}=deck.maze
  const {m,q,y,u:right,block,part,barrier,sign,lamp,stripes}=workshop(tile,deck,p,u,'lift')
  // Slab-sided lift with a recessed sliding pair. The call button is
  // close enough to reach from the landing without stepping into a wall.
  block(0,-2.208,0,4.62,.326,4.24,coal,T.seam)
  barrier(0,-2.097,4.62,.548,4.24)
  for(const s of sides){
    block(.664*s,-1.978,.018,1.29,.161,2.74,steel,T.seam)
    block(.096*s,-1.887,.136,.067,.039,2.52,coal)
    block(1.424*s,-1.946,0,.217,.249,2.98,teal)
    part(1.424*s,-1.81,.377,.059,.039,2.09,cyan,T.light)
    for(let i=0;i<4;i++)part(.69*s,-1.886,.231+.072*i,.704,.033,.029,coal)
    m.flat(q(1.42*s,-1.045),right,y+.012,.081,1.55,cyan,T.light)
  }
  block(0,-1.962,2.754,3.132,.31,.278,steel)
  stripes(0,-1.8,2.78,3.014,1)
  block(1.862,-1.896,.769,.422,.286,.922,steel)
  block(1.862,-1.749,1.16,.294,.028,.222,mint,T.light)
  for(const dx of [-.079,.079])part(1.862+dx,-1.735,.977,.089,.035,.087,cream)
  tile.fixtures.push({id:deck.branch+'/lift/down',type:'commandLift',p:q(1.862,-1.711),
    y:y+1.28,name:'Lift  ·  00 Command',ascent:true})
  sign(0,-1.932,3.134,3.58,.577,'↑    00  /  COMMAND',coal,cyan,1)
  sign(0,1.738,2.927,4.047,.496,'B-40    /    RESERVE',coal,cream)
  sign(0,1.875,2.927,4.047,.496,'LIFT    /    EXIT    ↑',teal,cream,1)
  for(const s of sides){
    part(1.734*s,1.805,3.481,.055,.112,.869,steel)
    const axis=[u[0]*s,u[1]*s]
    tile.label(q(s*2.351,0),axis,y+1.58,3.24,.44,'BLUE   ›   LIFT',teal,1,{ink:cyan,glow:true})
  }
  lamp(0,-.43,3.74,2.26,light)
}

export function threshold(k,x,room){
  const {tile,m,q,u,y,colour,ink,block,part,barrier,stripes,lamp,sign}=k
  for(const s of sides){
    block(x+s*1.972,-5,0,1.084,.538,4.36,steel,T.precast)
    barrier(x+s*1.972,-5,1.084,.538,4.36)
    block(x+s*1.492,-5,0,.235,.694,3.19,coal)
    block(x+s*1.542,-5.359,.253,.111,.03,2.57,ink,T.light)
    for(const h of [.373,1.341,2.352])part(x+s*1.98,-5.28,h,.758,.113,.128,colour)
    m.flat(q(x+s*1.017,-5),u,y+.013,.096,2.7,colour,T.enamel)
  }
  block(x,-5,3.03,3.05,.566,1.335,coal)
  tile.solid(q(x-1.52,-5),q(x+1.52,-5),y+3.03,1.33,null,.28)
  stripes(x,-5.297,3.084,2.918)
  sign(x,-5.347,3.445,4.344,.614,room.name.toUpperCase(),coal,ink)
  sign(x,-4.648,3.424,3.491,.518,'↑   LIFT',teal,cyan,1)
  lamp(x,-5.693,4.02,2.303,ink)
  // The blue arrows continue from the room to the adjacent passage.
  for(let i=0;i<3;i++)m.flat(q(x,-4.612+i*.22),u,y+.024,.79-i*.14,.089,cyan,T.light)
}

// The vault has its own armoured strongroom door, slid inside the wall
// beside the entrance. A two-ring lock and radial pins face the cases.
function vault(k,x){
  const {block,part,q,m,y,u,sign,beam,wire,rack,cache}=k
  const latch=-Math.sign(x)*1.86
  block(latch,-4.568,.091,3.207,.566,3.431,steel,T.seam)
  k.barrier(latch,-4.568,3.207,.58,3.52)
  beam([latch,-4.314,1.827],[latch,-4.104,1.827],1.324,coal,20)
  beam([latch,-4.108,1.827],[latch,-4.033,1.827],1.127,0x847357,20)
  beam([latch,-4.049,1.827],[latch,-3.807,1.827],.242,coal,10)
  const point=(i,r,z)=>[latch+Math.sin(i*TAU/12)*r,z,1.827+Math.cos(i*TAU/12)*r]
  for(let i=0;i<12;i++){
    wire(point(i,.611,-3.732),point(i+1,.611,-3.732),.036,ochre)
    if(i%2===0)wire([latch,-3.838,1.827],point(i,.611,-3.732),.033,steel)
    const [a,,b]=point(i,1.205,-4.075)
    part(a,-4.083,b,.098,.123,.1,ochre)
  }
  for(const s of sides){
    rack(s,'ordnance',s>0?0:1)
    block(3.94*s,4.344,0,1.46,.916,3.33,steel,T.louver)
    k.barrier(3.94*s,4.344,1.46,.916,3.33)
    for(const h of [.31,.88,1.45,2.02,2.59]){
      part(3.94*s,3.866,h,1.051,.057,.414,coal,T.seam)
      part(3.59*s,3.825,h+.254,.216,.047,.058,h===1.45?red:mint,T.light)
    }
    block(2.991*s,4.813,.15,.111,.048,3.888,ochre,T.light)
    m.flat(q(s*2.117,2.4),u,y+.014,.113,3.52,ochre,T.enamel)
  }
  sign(0,4.737,2.119,5.261,1.06,'00   /   PRIORITY',coal,0xffdb79)
  sign(0,4.746,1.33,3.89,.474,'STRATEGIC  RESERVE',steel,cream)
  for(let i=0;i<9;i++)part((i-4)*.373,4.728,3.587,.201,.087,.16,ochre,T.light)
  for(const z of [.621,4.17])m.flat(q(0,z),u,y+.014,4.32,.113,ochre,T.enamel)
  cache(-1,3.42,'arsenal');cache(1,3.42,'relic')
}

function clinic(k){
  const {block,part,barrier,beam,sign,cache}=k
  for(const s of sides){
    const x=4.006*s
    block(x,.21,.629,1.252,2.48,.14,steel)
    block(x,.21,.77,1.19,2.344,.197,cream,T.cloth)
    block(x,.681,.971,1.207,1.444,.083,teal,T.cloth)
    part(x,-.624,.97,1.048,.439,.139,light,T.cloth)
    barrier(x,.21,1.258,2.48,1.054)
    for(const side of sides)for(const z of [-.939,1.364])
      beam([x+side*.577,z,.021],[x+side*.577,z,1.186],.048,steel)
    const a=x-s*.571
    beam([a,-.967,1.146],[a,-.967,2.412],.031,steel)
    part(a,-.827,2.352,.056,.453,.042,cream)
    part(a,-.731,1.862,.247,.112,.48,mint,T.frosted)
    block(x,4.25,0,1.39,.964,2.491,0x6d9194,T.seam)
    barrier(x,4.25,1.39,.964,2.491)
    for(let i=0;i<6;i++)part(x,3.758,.21+i*.366,1.211,.054,.322,cream)
  }
  block(0,4.768,1.558,1.93,.034,.581,mint,T.light)
  block(0,4.763,.88,.592,.054,1.935,mint,T.light)
  sign(0,4.783,3.303,3.4,.503,'ISOLATION   /   04',teal)
  cache(0,3.4,'aid')
}

function generator(k){
  const {block,part,beam,wire,barrier,stripes,sign,cache}=k
  for(const s of sides){
    const x=4.007*s
    block(x,.21,0,1.54,5.42,.38,coal,T.treadPlate)
    barrier(x,.21,1.55,5.42,2.06)
    beam([x,-1.883,1.143],[x,2.366,1.143],.719,s===1?teal:red,12)
    for(const z of [-1.651,-.12,1.463,2.211])
      wire([x,z,1.143],[x,z+.087,1.143],.752,steel,12)
    beam([x,-1.928,1.143],[x,-1.803,1.143],.51,coal,12)
    beam([x,-1.948,1.143],[x,-1.916,1.143],.346,steel,9)
    for(const z of [-1.213,.266,1.921]){
      beam([x,z,1.76],[x,z,4.337],.178,coal,8)
      part(x,z,2.34,.41,.41,.118,ochre)
    }
    block(s*2.433,4.342,0,2.142,.863,2.54,steel,T.louver)
    barrier(s*2.433,4.342,2.142,.863,2.54)
    stripes(s*2.433,3.892,.312,1.937)
    for(let i=0;i<5;i++)part(s*2.433+(i-2)*.289,3.89,2.08,.163,.063,.086,i===0?red:mint,T.light)
  }
  sign(0,4.793,3.072,3.71,.582,'AUX  /  600 V',red)
  cache(0,3.4,'supply')
}
function stores(k){
  const {rack,block,part,barrier,cache,sign}=k
  for(const s of sides){
    rack(s,s===1?'bay':'ordnance',2)
    for(const x of [1,3.09]){
      const rows=x===1?2:3
      const a=s*x
      for(let i=0;i<rows;i++){
        const h=i*.743
        block(a,4.168,h,1.935,1.254,.689,0x635943,T.wood)
        block(a,4.168,h+.686,1.948,1.269,.058,steel)
        for(const t of sides)part(a+t*.63,4.168,h,.083,1.277,.733,coal)
        part(a,3.532,h+.208,.446,.053,.173,cream,T.paper)
      }
      barrier(a,4.168,1.944,1.271,rows*.743)
    }
  }
  sign(0,4.782,2.835,4.351,.65,'DISPATCH   /   R-12')
  cache(0,1.601,'arsenal')
}

export function mazeRoom(tile,deck,room){
  const {maze}=deck,v=mazeAxes[room.d].map(t=>-t)
  const k=workshop(tile,deck,room.p,v,room.kind),{m,n,q,u,y,block,lamp,colour,ink}=k
  const x=dot(sub(mazePoint(maze,room.cell),room.p),u)
  m.flat(room.p,u,y+.007,9.638,9.638,room.kind==='clinic'?0xa4aba4:0x666967,room.kind==='clinic'?T.ceramic:T.treadPlate,5,5)
  for(const s of sides){
    block(s*4.77,0,3.67,.22,9.65,.39,colour,T.enamel)
    block(0,s*4.773,3.67,9.63,.214,.39,colour,T.enamel)
    block(0,s*2.66,4.079,9.81,.21,.274,coal)
    lamp(0,s*2.66,3.938,3.105,ink)
    m.flat(q(4.452*s,0),u,y+.013,.162,9.17,colour,T.enamel)
    for(let i=0;i<3;i++)n.flat(q(s*1.49,(i-1)*2),u,y+.013,.084,1.24,cream,T.mark)
  }
  threshold(k,x,room)
  ;({clinic,generator,stores,vault})[room.kind](k,x)
}

export function mazeSecret(tile,deck){
  const {maze}=deck,i=maze.secret,p=mazePoint(maze,i)
  const d=maze.secretDir
  const k=workshop(tile,deck,p,mazeAxes[d],'secret'),{block,barrier,part,cache}=k
  // Torn-open ventilation cabinet. The blue-lit seal and a loose panel
  // reward inspecting the back wall of a service room.
  block(0,2.239,.12,2.571,.212,2.463,coal,T.louver)
  for(const s of sides){
    block(s*1.271,1.837,0,.164,.984,2.89,steel)
    barrier(s*1.271,1.837,.164,.984,2.89)
    part(s*1.181,1.852,.51,.043,.743,.089,mint,T.light)
  }
  block(0,1.834,2.732,2.68,.987,.16,steel)
  block(.651,1.902,.347,.902,.077,2.385,0x425055,T.louver)
  cache(-.28,1.463,'relic')
}
