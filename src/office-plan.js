import {officeStation} from '../Elsewhere/src/installation.js'
import {basis,dist2,hash,random} from './geo.js'
import {floorSpace,item,overlap} from './interior-space.js'
import {alongRun,privateRoom} from './room-runs.js'

function bays(site,mode,width,depth){
  const {front,into,point}=site
  const rotate=mode==='pods'
  const u=rotate?into:front
  const ac=rotate?site.depth:site.width,run=rotate?site.width:site.depth
  const q=basis(point(.5,.5),u)
  const rows=[],row=mode==='clerical'
  const d=depth+.033,pitch=row?d+1.429:d*2+1.418
  const n=Math.max(1,Math.floor((run+.582)/pitch))
  const spacing=width+.043,pairs=Math.max(1,Math.floor((ac-1.477)/(2*spacing)))
  for(let k=0;k<n;k++){
    const z=pitch*(k-(n-1)*.5)
    for(const hand of [1,-1]){
      for(let j=0;j<pairs;j++){
        // A continuous centre aisle and a cross aisle after every three bays.
        const x=hand*(.82+spacing*(j+.5)+Math.floor(j/3)*1.27)
        if(x*hand>ac/2)continue
        const spots=[]
        for(const dir of row?[k%2?1:-1]:[1,-1]){
          const p=q(x,row?z:z+dir*d*.5)
          spots.push({p,u:dir===1?u:[-u[0],-u[1]]})
        }
        rows.push(spots)
      }
    }
  }
  return rows
}

export function lightGrid(site,office){
  const {width,depth,front,point,safe}=site
  const panels=office.panels=[]
  const cols=Math.floor(width/3.051),rows=Math.floor(depth/3.051)
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const x=.5+((i-(cols-1)*.5)*3.05+.304)/width
    const z=.5+(j-(rows-1)*.5)*3.05/depth
    const p=point(x,z)
    const lamp={p,u:front,w:1.27,d:.674}
    if(!safe(lamp))continue
    if(site.room.workplace&&(site.pieces.some(f=>f.h>2.21&&overlap(lamp,f,.045))||
      site.zones.some(q=>q.door&&overlap(lamp,q))))continue
    if(office.warm&&site.pieces.some(f=>f.group==='dining'&&dist2(f.p,p)<1.168))continue
    if(i===1&&j===1&&office.crt&&width>=10&&depth>=11){
      // Keep the blades entirely clear of private room walls and columns.
      if(!site.pieces.some(f=>f.h>2.23&&Math.hypot(p[0]-f.p[0],p[1]-f.p[1])<Math.max(f.w,f.d)/2+1.24)){
        office.fan=p
        continue
      }
    }
    panels.push(p)
  }
  if(!panels.length){
    // The regular grid can miss the entire occupied arm of a U plan.
    // Use the same reachable cells as the player to site a small globe.
    const {grid,room,entrance,pieces}=site
    if(!site.walk())return
    for(const target of [room.center,entrance,...pieces.map(f=>f.p)]){
      const p=grid.approach({p:target,u:front,w:.5,d:.5,entrance:target})
      if(p&&safe({p,u:front,w:.452,d:.452})){
        office.globe=p
        break
      }
    }
    office.globe??=entrance
  }
}

export function officePlan(room,e,grid){
  const site=floorSpace(room,e,grid),{point,available,entrance,zones}=site
  const b=room.brief,r=random(hash('bureau',b.seed))
  const system=['benches','pods','clerical'][room.variant]
  const crt=b.fittingsYear<1998||!b.renovated&&r()<.279
  const office=room.office={system,crt,stations:0}
  const width=r(1.57,1.91),depth=r(1.337,1.475)
  const desk={activity:'office',chair:true,crt,group:'work'}
  const hand=b.riser>0?1:0
  const deskAt=(q,u)=>[
    item('desk',q(-.28,-.826),u,1.94,1.374,1.357,{...desk,zone:'study'}),
    item('files',q(1.113,-1.163),u,.648,.686,1.319,{records:true})
  ]
  if(available>65){
    const privateDesk=privateRoom(site,'study',point(hand,.95),3.86,3.388,deskAt,'glass')||
      privateRoom(site,'study',point(1-hand,.91),3.86,3.388,deskAt,'glass')
    if(privateDesk)office.stations++
  }
  if(available>192){
    const meet=(q,u)=>[item('table',q(-.242,-.528),u,2.355,1.872,.805,
      {group:'meeting',chairs:6,zone:'meeting'})]
    privateRoom(site,'meeting',point(1-hand,.972),4.473,3.977,meet,'glass')
  }
  const reception=alongRun(site,'counter',[1.82,.714,1.049],entrance,{zone:'reception',params:{service:true}})||
    alongRun(site,'files',[.673,.593,1.325],entrance,{zone:'reception'})
  if(!room.fittings.some(f=>f.type==='table')){
    alongRun(site,'table',[1.676,.807,.805],point(.4,.28),{zone:'sorting',params:{group:'post'}})
  }
  const groups=bays(site,system,width,depth)
  for(const row of groups){
    if(office.stations>=32)break
    for(const {p,u} of row){
      const f=item('desk',p,u,width,depth,1.329,{...desk,screen:system==='pods',bank:true})
      if(site.accept(f,null,.018))office.stations++
    }
  }
  // Use wall benches where the bay grid landed in a stair or light well.
  const min=Math.min(8,Math.max(1,Math.floor(available/24)))
  for(let j=0;j<min+2&&office.stations<min;j++){
    const target=point(j%2,r(.14,.86))
    const deskOnWall=alongRun(site,'desk',[1.574,1.337,1.339],target,{params:desk,zone:'work'})
    if(deskOnWall)office.stations++
  }
  for(let i=0;i<Math.min(7,Math.ceil(available/39));i++){
    const target=point(hand,r(.29,.91))
    alongRun(site,'files',[r(.56,.746),.623,r(1.123,1.538)],target,{height:1.29,params:{records:true}})
  }
  alongRun(site,'bookcase',[1.36,.45,1.936],point(1-hand,.68),{height:1.9})
  if(available>94){
    alongRun(site,'armchair',[.886,.808,.82],entrance,{params:{seat:.439}})
    alongRun(site,'plant',[.543,.551,1.094],entrance,{wantsLight:5})
    alongRun(site,'kitchenette',[1.569,.616,.899],point(hand,.89),{zone:'break'})
  }
  if(office.stations)zones.push({role:'office',p:point(.5,.5),u:site.front,w:site.width,d:site.depth})
  let index=0
  for(const f of room.fittings)if(f.type==='desk'){
    f.stationKit=officeStation(b,f.w,index++)
    f.crt=f.stationKit.machine==='crt'
  }
  lightGrid(site,office)
  return reception
}
