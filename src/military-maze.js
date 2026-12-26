import {add,at,basis,bounds,dist,dist2,dot,middle,normal,roll,scale,sub,unit} from './geo.js'
import {fitSuite,reserveBoard} from './military-interior.js'
import {mazeCell,mazePlan,mazePoint,mazeSeed,reserveOutline} from './military-maze-plan.js'
import {mazeLift,mazeRoom,mazeSecret,workshop} from './military-maze-rooms.js'
import {T} from './mesh.js'

const ink=0x1e2a30,cream=0xe4e2d7,cyan=0x6adbff,grey=0x87908e,amber=0xeab04c
const coats=[0x3b665e,0x406079,0x8e5837,0x84693c]
const axis=[1,0],height=4.36
const reverse=u=>[-u[0],-u[1]]

// The slab and soffit follow the same rectangular blocks as the floor
// survey. No hidden sheet spans the space between two separate wings.
function walls(tile,maze){
  const {y,step,cols,rows,cells,origin}=maze,{base:m,near:n}=tile
  const edge=add(origin,[-1,-1],step*.5)
  for(const {p,w,h} of [...maze.halls,...maze.suites,...maze.rooms]){
    m.box(p,y-.16,w,.16,h,0x666d6c,T.slab)
    m.box(p,y+height,w,.16,h,0x585e5d,T.concrete,axis,true)
  }
  // Merge straight wall runs. A partition has two finished faces, a
  // perimeter wall one. No geometry or collision is needed in rock.
  for(const east of [true,false]){
    const u=east?axis:[0,1],v=normal(u)
    const along=east?cols:rows,across=east?rows:cols
    const atLine=(i,j)=>[edge[0]+(east?i:j)*step,edge[1]+(east?j:i)*step]
    const cell=(i,j)=>cells[east?j*cols+i:i*cols+j]
    const boundary=(i,j)=>{
      const a=j>0&&cell(i,j-1),b=j<across&&cell(i,j)
      if(b&(east?1:8))return 0
      return a?b?2:-1:b?1:0
    }
    for(let j=0;j<=across;j++){
      for(let i=0;i<along;){
        const from=i,type=boundary(i++,j)
        if(!type)continue
        while(i<along&&boundary(i,j)===type)i++
        const a=atLine(from,j),b=atLine(i,j),p=middle(a,b),len=(i-from)*step
        const coat=coats[(j>=across*.5?2:0)+(i+from>=along?1:0)]
        const side=type===2?roll(maze.seed,j+i*57)<.5?1:-1:type
        const inset=(east?1:-1)*side
        tile.solid(a,b,y,height,null,.123)
        m.box(p,y,len+.018,height,.246,grey,T.precast,u)
        for(const s of [-1,1]){
          if(type!==2&&s!==inset)continue
          const facing=s===1?u:reverse(u),pos=add(p,v,s*.128)
          m.panel(pos,facing,y+.034,len,.692,scale(coat,.63),T.seam,len/2,1)
          m.panel(pos,facing,y+1.265,len,.289,coat,T.enamel)
          n.panel(pos,facing,y+1.583,len,.048,cream,T.enamel)
          n.flat(add(p,v,s*.239),u,y+.008,len,.212,ink,T.drain,len/1.5,1)
        }
        for(const [z,h,r,c] of [[.378,3.732,.159,0x697678],[.745,3.857,.068,coat]]){
          const end=q=>at(add(q,v,z*inset),y+h)
          n.beam(end(a),end(b),r,c,T.metal,6,r,'both')
        }
      }
    }
  }
}
function blueArrow(m,p,u,y){
  // Pressed-metal backing under the luminous strips keeps the chevron
  // legible on the clinic tiles, worn concrete and service landings alike.
  const v=normal(u)
  for(const s of [-1,1]){
    const a=add(add(p,u,-.349),v,s*.409),b=add(p,u,.25)
    const d=unit(sub(b,a)),c=middle(a,b),l=dist(a,b)
    m.flat(c,d,y+.03,l+.079,.213,ink,T.enamel)
    m.flat(c,d,y+.035,l,.103,cyan,T.light)
  }
}
// Read the turn as seen by a survivor arriving from Personnel. Project
// the actual doorway onto the viewer's right, even on a mirrored plan.
function direction(maze,p,kind,label){
  const door=maze.rooms.find(r=>r.kind===kind).approach
  const offset=dot(sub(mazePoint(maze,door),p),normal(maze.u))
  if(offset<-.01)return '←    '+label
  return label+(offset>.01?'    →':'    ↑')
}

// The two main galleries use different fascia colours. A sign faces
// approaching traffic on both sides of each connection to the rear wing.
function portal(tile,maze,p,v,exit,wall=false){
  const {base:m,near:n}=tile,{y}=maze,u=[v[1],-v[0]],q=basis(p,u)
  const text=exit?'A   /   PERSONNEL':wall?'B   /   LOGISTICS':direction(maze,p,'vault','B   /   VAULT')
  const tint=exit?0x275966:0x724928,glow=exit?cyan:0xffcd76
  m.box(p,y+3.036,4.266,.798,.193,ink,T.enamel,u,true)
  m.box(p,y+3.033,4.273,.062,.221,glow,T.light,u,true)
  tile.label(q(0,-.103),u,y+3.167,4.036,.553,text,tint,-1,{ink:glow,glow:true})
  tile.label(q(0,.103),u,y+3.167,4.036,.553,'↑   LIFT   /   EXIT',0x285868,1,{ink:cyan,glow:true})
  for(const s of [-1,1]){
    n.pole(q(s*1.795,0),y+3.832,.529,.049,ink,T.metal,4)
    m.flat(q(s*1.723,0),u,y+.021,.153,1.141,glow,T.enamel)
  }
}

// A 15–25 m clear span needs actual supports. The column grid leaves
// both walking lanes and the centre line of every doorway unobstructed.
function concourse(tile,maze,hall){
  const {base:m,near:n}=tile,{y}=maze,v=maze.u,u=[v[1],-v[0]],q=basis(hall.p,u)
  const edge=(v[0]?hall.h:hall.w)/2
  m.flat(hall.p,u,y+.009,2*edge,25,0x8a867d,T.terrazzo,edge,12.5)
  for(const s of [-1,1]){
    const z=7.5*s
    m.box(q(0,z),y+3.921,2*edge-.25,.439,.678,0x636e6e,T.precast,u,true)
    for(const t of [-1,1]){
      const x=(edge-5)*t,p=q(x,z)
      m.box(p,y,.878,4.02,.878,0x8a9090,T.precast,u)
      m.box(p,y,1.124,.518,1.124,ink,T.precast,u)
      m.box(p,y+1.086,.898,.391,.898,0x366573,T.enamel,u)
      m.box(p,y+3.451,1.141,.511,1.141,0x687275,T.precast,u,true)
      for(const a of [-1,1]){
        n.box(q(x+.336*a,z),y+.214,.076,3.094,.907,0x475257,T.metal,u)
        n.box(q(x,z+a*.46),y+2.557,.51,.103,.054,cyan,T.light,u)
      }
      tile.obstacle(p,u,1.124,1.124,y,4.02)
      maze.fittings.push([p[0],p[1],1.124,1.124])
    }
    m.flat(q(0,s*10.214),u,y+.014,2*edge-.62,.114,cream,T.enamel)
    m.flat(q(s*(edge-.616),0),u,y+.014,.123,20.4,cream,T.enamel)
  }
  // The arrival board and grouped waiting seats are in the lee of the
  // columns. The four door-to-door crossing lanes remain open.
  const x=edge-5
  for(const s of [-1,1]){
    const z=s*2.5,a=-s*x,p=q(a,z)
    m.box(p,y,3.41,.198,.878,ink,T.treadPlate,u)
    m.box(p,y+.198,3.237,2.291,.319,ink,T.seam,u,true)
    for(const side of [-1,1]){
      const entries=[['B-40   /   DIRECTORY',0x17232b,cream],['A      CLINIC     /     LIFT',0x214f61,cyan],['B      STORES    /   VAULT',0x684c31,0xffc274]]
      for(const [i,[text,bg,fg]] of entries.entries())
        tile.label(q(a,z+.17*side),u,y+1.89-i*.503,3.1,.443,text,bg,side,{ink:fg,glow:true})
      n.box(q(a,z+.172*side),y+2.403,3.181,.078,.057,cream,T.light,u,true)
    }
    tile.obstacle(p,u,3.41,.878,y,2.51)
    maze.fittings.push([p[0],p[1],u[0]?3.41:.878,u[0]?.878:3.41])
    const bench=q(-a,z)
    m.box(bench,y+.383,3.514,.132,.741,ink,T.metal,u,true)
    for(let i=-1;i<=1;i++){
      const c=i*1.155-a
      m.box(q(c,z),y+.508,1.074,.653,.142,0x456364,T.cloth,u,true)
      m.box(q(c,z+s*.284),y+.581,1.074,.16,.647,0x496565,T.cloth,u,true)
      n.box(q(c,z),y,.116,.385,.486,ink,T.metal,u)
    }
    tile.obstacle(bench,u,3.533,.771,y,1.228)
    maze.fittings.push([bench[0],bench[1],u[0]?3.533:.771,u[0]?.771:3.533])
  }
  portal(tile,maze,q(0,10.97),v,false)
  for(const z of [-2.5,2.5])m.box(q(0,z),y+4.107,2*edge-.29,.24,.28,ink,T.metal,u,true)
}

function halls(tile,deck){
  const {maze}=deck
  const {base:m,near:n}=tile,{seed,y,step}=maze
  const links=new Set(maze.halls.filter(h=>h.kind==='link').flatMap(h=>h.cells))
  const approach=new Set([...maze.rooms,...maze.suites].map(r=>r.approach))
  const passage=new Set(maze.halls.flatMap(h=>h.cells))
  for(const hall of maze.halls){
    const {kind}=hall
    if(kind==='gallery')concourse(tile,maze,hall)
    const long=kind==='front'||kind==='rear'||kind==='cross'
    const axial=kind==='rear'&&(maze.u[0]?hall.w>hall.h:hall.h>hall.w)
    if(long){
      // Keep two continuous floor stripes through the intersections.
      const u=hall.w>hall.h?axis:[0,1],v=normal(u),length=Math.max(hall.w,hall.h)-.54
      const tone=kind==='rear'?amber:kind==='front'?0x72bfca:cream
      for(const s of [-1,1]){
        m.flat(add(hall.p,v,1.663*s),u,y+.012,length,.136,tone,T.enamel)
        n.flat(add(hall.p,v,1.831*s),u,y+.013,length,.039,cream,T.enamel)
      }
    }
    for(const [index,i] of hall.cells.entries()){
      if(i===maze.entry)continue
      const p=mazePoint(maze,i),back=mazePoint(maze,maze.back[i]),u=unit(sub(back,p))
      const next=mazeCell(maze,add(p,maze.u,step))
      const prev=mazeCell(maze,add(p,maze.u,-step))
      const doorway=kind==='rear'&&(axial?index===0:links.has(prev))
      const lobby=kind==='lobby'
      if(lobby||doorway){
        const wall=doorway&&!axial&&!approach.has(i)
        portal(tile,maze,add(p,maze.u,lobby?1.81:-1.77),maze.u,lobby,wall)
        if(wall){
          const board=workshop(tile,deck,add(p,maze.u,step*.5),maze.u,'junction')
          board.sign(0,-.209,2.038,3.786,.636,direction(maze,p,'vault','VAULT'),0x724928,0xffcd76)
          board.sign(0,-.209,1.272,3.786,.586,direction(maze,p,'generator','GENERATOR'),ink,cream)
        }
      }
      const junction=axial?index===0:long&&(passage.has(next)||passage.has(prev))
      // Only mark turns, regular intervals and the approach to a door.
      // Keep the centre of the broad concourse clear of repeated decals.
      if(kind!=='gallery'?(junction||approach.has(i)||index%2===0||!long):index%3===0)blueArrow(m,p,u,y)
      const fit=long?index%2===0||junction:kind!=='gallery'||index%2===0
      if(fit&&!lobby){
        const hot=roll(seed,307+i)<.052
        const colour=hot?0xff9c6b:kind==='rear'?0xffdeae:0xcdeafa
        m.box(p,y+3.793,2.143,.14,.349,ink,T.metal,u,true)
        m.box(p,y+3.735,2.012,.066,.263,colour,T.light,u,true)
        for(const s of [-1,1])n.pole(add(p,u,s*.754),y+3.93,.431,.031,ink,T.metal,4,.031,false)
        tile.lights.push({kind:'strip',p,y:y+3.689,metro:true,ink:colour,flicker:hot})
      }
      if(!long||index!==0&&index!==hall.cells.length-1||axial&&index===0)continue
      const wall=unit(sub(p,hall.p)),side=normal(wall),point=add(p,wall,step*.5-.151)
      if(kind==='front'&&index===0){
        // Hang the orientation board across from the lift. If a door
        // lands here, put it around the corner on the same landing.
        const turn=approach.has(i)||passage.has(next)
        const dir=turn?wall:maze.u
        const board=workshop(tile,deck,add(p,dir,step*.5),dir,'directory')
        reserveBoard(board,maze,true)
        if(turn)continue
      }
      const code=kind==='front'?'A  /  PERSONNEL':kind==='rear'?'B  /  LOGISTICS':'C  /  CROSS HALL'
      m.box(point,y+1.938,3.81,.868,.098,ink,T.metal,side,true)
      tile.label(add(point,wall,-.061),side,y+2.056,3.622,.633,code,ink,1,{ink:cream,glow:true})
      n.panel(add(point,wall,-.063),side,y+1.971,3.652,.061,kind==='rear'?amber:cyan,T.light)
    }
  }
}

function residents(tile,deck){
  const {maze,branch}=deck,{y}=maze
  const assigned=new Set()
  function post(cell,id,dormant){
    assigned.add(cell)
    tile.spawns.push({id:branch+'/'+id,p:mazePoint(maze,cell),y,metro:branch,military:true,dormant})
  }
  // These IDs follow the Signals Command duty roster. The vault guard
  // wears the engineer's blast kit and the stores guard has a bomb suit.
  for(const room of maze.rooms){
    const cell=room.cells.find(i=>Math.abs(i-room.cell)!==1&&Math.abs(i-room.cell)!==maze.cols&&i!==room.cell)
    post(cell,({vault:'black6',stores:'detail5',clinic:'aid0',generator:'works7'})[room.kind],false)
    if(room.kind==='vault')post(room.approach,'watch4',true)
  }
  const blocked=new Set(maze.rooms.flatMap(r=>r.cells))
  const available=maze.cells.map((_,i)=>i).filter(i=>maze.cells[i]&&!blocked.has(i)&&i!==maze.secret&&
    dist2(mazePoint(maze,i),maze.p)>=16**2)
  available.sort((a,b)=>roll(maze.seed,a)-roll(maze.seed,b))
  let taken=0
  for(const i of available){
    const p=mazePoint(maze,i)
    if([...assigned].some(j=>dist2(mazePoint(maze,j),p)<10**2))continue
    post(i,'sentry'+taken,taken%3!==0)
    if(++taken===8)break
  }
}

// The service lift stays inside the command sector. Its mesh, guards,
// graph and stashes all use the same run nonce and vertical reference.
export function militaryMaze(tile,f,p,y){
  const maze=mazePlan(mazeSeed(tile,f),tile.origin,p,y-40)
  const branch=f.id+'/maze',[floor,...holes]=reserveOutline(maze)
  const deck={id:branch+'/floor',branch,site:'COMMAND RESERVE',code:'B-40',datum:y,kind:'metro',
    p:floor,holes,box:bounds(floor),stacked:true,military:true,clearance:height,structure:{start:maze.y},maze}
  ;(tile.underground??=[]).push(deck)
  const first=tile.solids.length
  walls(tile,maze)
  halls(tile,deck)
  mazeLift(tile,deck)
  for(const room of maze.rooms)mazeRoom(tile,deck,room)
  const fit=tile.solids.length
  for(const room of maze.suites)fitSuite(tile,deck,room)
  for(let i=fit;i<tile.solids.length;i++)if(tile.solids[i].h>=3.9&&tile.solids[i].h<height)tile.solids[i].fitting=true
  mazeSecret(tile,deck)
  residents(tile,deck)
  for(let i=first;i<tile.solids.length;i++){
    tile.solids[i].branch=branch
    tile.solids[i].metro=true
  }
  return maze
}
