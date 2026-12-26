import {DataTexture,LinearFilter,Vector4} from 'three'
import {dist2} from '../geo.js'
import {garageDrop} from '../garage-space.js'
import {lightThrough,updateCuts} from './cuts.js'
import {floorPlan} from './plan.js'
import {neighbouringShade} from './neighbours.js'
import {bytes,rows,side,storeys} from './layout.js'
import {transferBuffer,transfer} from './field.js'
import {FloorLights} from './lamps.js'

const vector=()=>({value:new Vector4(0,0,0,0)})
// Follow the same connected floors the renderer already shows. The
// cyclic address keeps the current flight intact when changing floors.
export class RoomDaylight{
  constructor(){
    this.lights=new FloorLights()
    this.uniforms={
      ...this.lights.uniforms,
      daylightMap:{value:null},daylightLinks:vector(),
      daylightFrame:vector(),daylightTerms:vector(),
      lowerFrame:vector(),lowerTerms:vector(),upperFrame:vector(),upperTerms:vector()
    }
    this.distance=25
  }

  offer(g,active,room){
    if(active){
      if(!active.stairs||active.stairs!==room.stairs)return
      const level=(room.level||0)-(active.level||0)
      if(level===-1)this.below=room
      else if(level===1)this.above=room
      return
    }
    // Looking in through an open door, the visitor should already see
    // the floor finish. Never light a building from a tunnel or flyover.
    if(g.flight||room.level||!room.door||Math.abs(room.y-g.y)>1.17)return
    let d=dist2(g.p,room.door)
    if(d>=this.distance||!lightThrough(g,room.id))d=25
    if(room.garage){
      const bay=dist2(g.p,room.garage.door)
      if(bay<d&&lightThrough(g,room.id+'/garage'))d=bay
    }
    if(d<this.distance){this.distance=d;this.approach=room}
  }

  entrance(g){
    return g.driving||g.helm||g.pilot||g.trainTrip?null:this.approach
  }

  get approachLight(){
    return Math.min(1,(25-this.distance)/16)
  }

  allocate(){
    const data=new Uint8Array(bytes*storeys)
    this.slots=Array.from({length:storeys},(_,i)=>({data:data.subarray(i*bytes,(i+1)*bytes)}))
    this.field=transferBuffer(this.slots[0].data)
    const map=this.uniforms.daylightMap.value=new DataTexture(data,side,rows*storeys)
    map.magFilter=map.minFilter=LinearFilter
  }

  write(room,g,origin,frame,terms){
    frame.w=0
    if(!room?.walls?.length||!room.fittings||!room.box||room.level<0)return 0
    if(!this.slots)this.allocate()
    const index=(room.level||0)%storeys,slot=this.slots[index]
    slot.seen=g.time||0
    const fresh=slot.plan?.room!==room
    if(fresh)slot.plan=floorPlan(room)
    const plan=slot.plan,shaded=neighbouringShade(plan,g.space)
    if(updateCuts(plan,g)||shaded||fresh){
      this.field.data=slot.data
      transfer(this.field,plan,fresh)
      slot.change=fresh?-Infinity:slot.seen
      this.dirty=true
    }
    const blend=Math.min(1,Math.max(0,((g.time||0)-slot.change)*3.16))
    const wear=room.brief?.wear??.41
    terms.set(room.stairs?.ceiling||2.92,room.garage?garageDrop:0,blend*blend*(3-2*blend),wear)
    frame.set(plan.x-origin[0],plan.z-origin[1],room.y,1/plan.span)
    return index*rows
  }

  sync(room,g,origin,buried=false,slots,primary){
    const u=this.uniforms,links=u.daylightLinks.value
    this.dirty=false
    if(buried)room=this.approach=this.below=this.above=null
    links.x=this.write(room||this.approach,g,origin,u.daylightFrame.value,u.daylightTerms.value)
    links.y=this.write(this.below,g,origin,u.lowerFrame.value,u.lowerTerms.value)
    links.z=this.write(this.above,g,origin,u.upperFrame.value,u.upperTerms.value)
    links.w=!u.daylightFrame.value.w?0:room?1:this.approachLight
    this.lights.sync(links.w?this.slots[links.x/rows].plan:null,slots,primary)
    if(this.dirty)u.daylightMap.value.needsUpdate=true
    if(this.slots)for(let i=0;i<storeys;i++){
      const slot=this.slots[i]
      if(slot.plan&&g.time-slot.seen>2.7)slot.plan=null
    }
    this.approach=this.below=this.above=null
    this.distance=25
  }

  reset(){
    this.lights.reset()
    this.slots=this.field=this.approach=this.below=this.above=null
    this.distance=25
    this.uniforms.daylightLinks.value.w=0
    this.uniforms.daylightFrame.value.w=0
    this.uniforms.lowerFrame.value.w=this.uniforms.upperFrame.value.w=0
    this.uniforms.daylightMap.value?.dispose()
    this.uniforms.daylightMap.value=null
  }
}
