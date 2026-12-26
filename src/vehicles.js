import {selectedQuality,flashesAllowed} from './display-options.js'
import {Euler,Matrix4} from 'three'
import {classics} from './classics.js'
import {VehicleShadows} from './vehicle-shadows.js'
import {TouringFleet} from './caravan-view.js'
import {carRotation} from './driver.js'
import {dist2} from './geo.js'
import {coats,depotCoats} from './garage.js'
import {suspension,vehicleFit} from './vehicle-surface.js'
import {arrivalHeight} from './exploration-cars.js'
import {MotorBand} from './coach/pool.js'
import {militarySpec} from './range.js'
import {CarrierMounts} from './mount-view.js'
import {patina,transfers,coachSheet} from './coach/finish.js'

export {suspension}
// The same spatial grid fades the shadow away as the skids lift clear.
const skids={z:1.46,axle:[-1.62,1.41],span:3.03}
// The legacy survey fixture remains available for chassis-fit tests. The
// game now ships no vehicle GLBs, material maps or per-model loaders.
export const vehicleAssets=['rusty-abandoned-car','rusty-abandoned-suv','rusty-old-pickup-truck','rusty-old-van',
  '1990s-family-sedan','1980s-boxy-station-wagon','compact-cargo-van','compact-pickup-truck',...classics.map(v=>v.file)]

export class Fleet{
  shadows=new VehicleShadows()
  mounts=new CarrierMounts()
  m=new Matrix4()
  euler=new Euler()
  candidates=[]
  slots=[]
  remote=new Set()
  passengerDoors=new Map()
  origins=new WeakMap()
  // Cache the first loaded district on the vehicle, across LOD changes and
  // travel between sectors. A peer can change cars on one interpolated pose.
  sheet(g,v){
    const car=(v.source&&g.vehicles[v.source])||v
    const old=this.origins.get(car)
    if(old&&old.id===car.id)return old.sheet
    const tile=g.space.get?.(car.p)
    if(!tile)return 0
    const sheet=coachSheet(tile.census?.language)
    this.origins.set(car,{id:car.id,sheet})
    return sheet
  }
  async init(view){
    if(this.bands)return
    const textures={coachPatina:{value:patina()},coachTransfers:{value:transfers()}}
    this.bands=[15,31,240].map((n,lod)=>new MotorBand(view,textures,n,lod))
    this.touring=new TouringFleet(view)
  }
  sync(view,g,peerCar){
    const origin=view.origin,q=view.quality,fine=[11,17,23][q]**2,near=[24,38,56][q]**2
    const far=[88,126,169][selectedQuality(view)]**2
    this.omitted=this.deferred=this.nearOmitted=0
    const bands=this.bands,steady=!flashesAllowed(view.settings),still=view.settings?.motion===false
    for(const b of bands)b.begin()
    const list=this.candidates,slots=this.slots
    const selected=g.prompt?.item?.id
    let count=0
    const doors=this.passengerDoors
    doors.clear()
    if(g.rideBoard?.door)doors.set(g.rideBoard.id,g.rideBoard)
    if(g.peers)for(const a of g.peers)if(a.rideBoard?.door)doors.set(a.rideBoard.id,a.rideBoard)
    const addCandidate=(v,drivable)=>{
      const d=dist2(g.p,v.p)
      if(d>far)return
      // Sort references, keeping the slots in encounter order. A change
      // in distance or boarding priority need not reconstruct boot IDs.
      const item=slots[count]??={}
      list[count++]=item
      if(item.id!==v.id||!item.boot){
        item.id=v.id
        item.boot='boot/'+v.id
      }
      item.v=v;item.d=d;item.drivable=drivable
      item.priority=v.id!=null&&(v.getaway||v.id===g.driving||v.id===g.board?.id||v.id===g.partner?.board?.id||
        v.id===selected||item.boot===selected)
    }
    for(const tile of g.space.sectors.values())for(const v of tile.wrecks)addCandidate(v,false)
    // At the shared spawn, avoid drawing a second body over the same car.
    // Local boarding and driving retain their original cabin and doors.
    const remote=this.remote
    remote.clear()
    // Peer presentation is interpolated behind physics. At speed those
    // positions can differ by several metres, but represent one car.
    if(peerCar)for(const car of Array.isArray(peerCar)?peerCar:[peerCar]){
      const parked=g.vehicles[car.source]
      if(parked&&(g.serverReplica||Math.abs(parked.y-car.y)<1&&dist2(parked.p,car.p)<1.5**2)){
        if(parked.id===g.driving||parked.id===g.board?.id||remote.has(parked))continue
        remote.add(parked)
      }
      addCandidate(car,true)
    }
    for(const id of Object.keys(g.vehicles)){
      const v=g.vehicles[id]
      if(!remote.size||!remote.has(v))addCandidate(v,true)
    }
    if(g.traffic)for(const v of g.traffic.cars.values())addCandidate(g.traffic.pose(v),true)
    for(const v of Object.values(g.wreckage))addCandidate(v,false)
    slots.length=list.length=count
    list.sort((a,b)=>Number(b.priority)-Number(a.priority)||a.d-b.d)
    const shadows=this.shadows
    shadows.begin(origin,g.p)
    let budget=[5,8,10][q]
    const board=g.board,partner=g.partner?.board
    for(const {v,d,drivable,priority,boot} of list){
      const driver=v.id===g.driving
      const lod=driver||d<fine&&bands[0].count<[4,8,12][q]?0:
        d<near&&bands[1].count<[8,17,25][q]?1:2
      const band=bands[lod]
      if(band.count>=band.capacity-12&&lod===2){
        this.omitted++
        if(priority||d<100)this.nearOmitted++
        continue
      }
      const key=band.key(v,!drivable)
      // Always draw the immediate foreground. Stream the outer street over
      // several frames when loading or fast-travelling into a busy district.
      if(!band.records.has(key)&&!priority&&--budget<0&&d>10**2){this.deferred++;continue}
      const m=this.m
      // Tilt the body to the common terrain, including on graded mountain roads.
      if(v.ride===undefined||v.pitch===undefined||v.id===g.driving&&v.springY===undefined){
        suspension(g.space,v,vehicleFit[v.model||0])
      }
      m.makeRotationFromEuler(carRotation(v,this.euler))
      const slide=v.tumble?.offset||0
      m.setPosition(v.p[0]-origin[0]-v.u[1]*slide,v.y+v.ride+(g.arrival?.id===v.id?arrivalHeight(g.time-g.arrival.time):0),v.p[1]-origin[1]+v.u[0]*slide)
      const a=m.elements
      const rolling=!!v.source&&v.id==='peer/'+v.source
      const running=driver||!!v.traffic&&!v.parked||rolling
      const finish=coats[v.finish]?v.finish:depotCoats[v.operator]
      const cargo=g.cache?.[boot]
      const options={running,driver,rolling,steady,still,sheet:this.sheet(g,v),cockpit:driver&&g.cockpit&&!g.rearView&&!g.photo,time:g.time,coat:coats[finish]?.[1],
        loaded:!!cargo&&Object.keys(cargo).length>0}
      if(board?.hand&&board.id===v.id&&board.rise===1)options.hand=true
      if(board||partner||v.peerDoor)for(const door of [board,partner,v.peerDoor]){
        if(door?.id===v.id&&door.door)options[door.side<0?'left':'right']=door.angle
      }
      const guest=doors.size&&doors.get(v.source??v.id)
      if(guest)options[guest.side<0?'left':'right']=guest.angle
      const fit=band.add(key,v,!drivable,m,options)
      // An interpolated peer pose may only have the original bay's ID.
      const source=v.source&&g.vehicles[v.source]||v
      const sight=g.gunner?.sight&&g.gunner.id===v.id&&!g.photo
      if(drivable&&source.military==='carrier'&&militarySpec(source)&&!sight)this.mounts.add(view,source,m,driver||d<near,v)
      shadows.add(a[12],a[13],a[14],v,fit)
    }
    this.mounts.finish()
    this.touring.sync(g,shadows,origin)
    if(g.planes)for(const v of g.planes.values()){
      if(v.type==='kestrel'&&v.agl<.85)shadows.add(v.p[0]-origin[0],v.y,v.p[1]-origin[1],v,skids)
    }
    shadows.finish()
    for(const b of bands)b.flush()
  }
}
