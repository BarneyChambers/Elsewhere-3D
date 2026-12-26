import {add,dist2,random} from '../geo.js'
import {doorPhase} from '../interaction.js'
import {shadeCode,shadeOpening} from '../window-dressing.js'
import {paneKey} from '../windows.js'
import {roomTrim} from '../room-style.js'
import {furnishingHeight} from '../interior-art.js'
import {officeBlinds} from '../ceiling.js'

// Read the assembled floor. Its address, pane indices, curtain stream and
// office blind order must be the same ones the visible lining uses.
function windowLight(room,wall,cut,code,blinds,drapes){
  const {a,u,inward}=wall,{x,w,b,h}=cut
  const limit=(x,w)=>furnishingHeight(room,add(add(a,u,x),inward,.231),u,w,.18)
  // Untiered rooms draw each curtain independently. Consume those four
  // samples once per pair, even when a cupboard leaves the rod bare.
  const pair=drapes&&drapes()<.64?shadeOpening(0,cut,false,
    (x,w)=>furnishingHeight(room,add(add(a,u,x),inward,.28),u,w,.126),room.y,drapes):null
  const rows=blinds&&w>=.53?blinds(h):0
  const {rail=.61,mullions=[0]}=roomTrim(room)
  const sash=room.shire&&cut.panes
  const bars=sash?cut.panes-1:mullions.length
  const cross=sash?(cut.retail?.77:.671):rail
  const boards=cut.boards?.length||0
  function measure(broken){
    const eye=pair||shadeOpening(code,cut,broken,limit,room.y)
    // Venetian slats scatter light between the blades. Only the clear
    // opening below them should project a sharp pool on the floor.
    const width=Math.max(.021,eye.w-.065)
    const clear=Math.max(0,eye.h-(rows?.126+rows*.082:0)-.051)
    const sides=(w-eye.w)*.139*h+(eye.hems||0)*.861
    const slats=(h-clear)*.181+(eye.gap||0)*.69
    const glass=broken?1:.824
    const area=(width*(clear+slats)+sides)*glass*Math.max(.02,1-.19*boards/h)
    const vertical=broken?0:Math.min(2,bars)
    const centre=eye.offset?add(a,u,x+eye.offset):null
    return {width,clear,area,centre,rail:broken?0:cross*h,bars:vertical,
      beam:boards?0:clear<=.02?0:glass,sill:b+.024}
  }
  return {intact:measure(false),broken:measure(true)}
}

export function lightCuts(room){
  const items=[],blinds=officeBlinds(room)
  const root=room.stairs?.id||room.id,level=room.level||0
  const domestic=!room.store&&!room.hall&&!room.office&&!room.workplace
  const drapes=domestic&&room.tier==null?random(room.salt):null
  for(const [index,wall] of room.walls.entries()){
    for(const cut of wall.holes){
      const {x,w,h,door}=cut,p=add(wall.a,wall.u,x)
      if(door){
        // Some wings have an open stair passage. Only an actual front
        // leaf or roller may block a cut. The garage has its own key.
        const id=room.garage&&dist2(p,room.garage.door)<.01?room.id+'/garage':
          room.door&&dist2(p,room.door)<.01?room.id:null
        items.push({p,wall,cut,id,door:true,
          intact:{width:w-.087,clear:h-.046,sill:.01,area:w*h,beam:1,rail:0,bars:0}})
      }else{
        const id=paneKey({room:root,wall:index},cut,level)
        const code=domestic&&room.tier!=null?shadeCode(room.salt,index,x,room.tier):0
        items.push({p,wall,cut,id,...windowLight(room,wall,cut,code,blinds,drapes)})
      }
    }
  }
  return {items,panels:room.pockets?.map(f=>({f,id:f.id}))||[],revision:0}
}

// Collision changes on use. Wait for the visible leaf to clear its
// frame as well, including a reversed pocket or a peer's moving shutter.
export function lightThrough(g,id){
  if(!id)return true
  if(g.space.blocked.has(id))return false
  const open=g.space.open.has(id)
  return g.doorTimers?.[id]?.until>g.time?doorPhase(g,id,open)>.56:open
}

// Do not poll the world or build a key string per frame. A window board
// can be recovered without the underlying broken-pane list changing.
export function updateCuts(plan,g){
  const {space,brokenPanes}=g
  let changed=false
  for(let i=0;i<plan.items.length;i++){
    const port=plan.items[i],id=port.id
    const source=port.door?(lightThrough(g,id)?port.intact:null):
      space.patches?.size&&space.patches.has(id)?null:brokenPanes?.[id]?port.broken:port.intact
    if(source!==port.source){
      changed=true;port.source=source
      if(port===plan.leaf?.port)plan.revision++
    }
  }
  for(let i=0;i<plan.panels.length;i++){
    const panel=plan.panels[i],closed=!lightThrough(g,panel.id)
    if(closed!==panel.closed){changed=true;panel.closed=closed;plan.revision++}
  }
  return changed
}
