import {add,dist2,heading,normal} from './geo.js'
import {mazeCell,mazePoint} from './military-maze-plan.js'
import {keyName} from './key-bindings.js'
import {cancelField} from './field-state.js'
import {together,resetCompanionMotion} from './company.js'

// Older checkpoints can be in a new partition or beyond the new
// perimeter. Look up the saved branch before asking for ground height.
// An abandoned bay recovers to the nearest clear centre on that deck.
export function resumeReserve(space,p,floor,radius=.33){
  const maze=space.get(p)?.underground?.find(deck=>deck.id===floor.id)?.maze
  if(!maze||!Number.isFinite(floor.y)||Math.abs(floor.y-maze.y)>1)return
  const cell=mazeCell(maze,p)
  if(cell>=0&&!space.solid(p,maze.y,radius,1.78))return
  let best,score=Infinity
  for(let i=0;i<maze.cells.length;i++)if(maze.cells[i]){
    const q=mazePoint(maze,i),d=dist2(p,q)
    if(d<score&&!space.solid(q,maze.y,.33,1.78)){
      best=q;score=d
    }
  }
  return best??maze.p.slice()
}

// A previous checkpoint can contain the old roster, a companion and
// loose kit. Only recover objects embedded in the rebuilt floor itself.
// Keep the actors' IDs, wounds, equipment and original case records.
export function restoreReserveOccupants(g,d){
  const deck=d.underground?.find(s=>s.maze)
  if(!deck||g.serverReplica)return
  const recover=(p,y)=>{
    if(!Number.isFinite(y)||Math.abs(y-deck.maze.y)>1)return
    return resumeReserve(g.space,p,{id:deck.id,y},.08)
  }
  for(const z of g.enemies)if(z.hp>0&&(z.metro||z.id?.startsWith(deck.branch+'/'))){
    const dest=recover(z.p,z.floorY)
    if(dest)z.p=dest
    if(z.home)z.home=recover(z.home,z.floorY)??z.home
  }
  const a=g.partner
  if(a&&!a.support){
    const dest=recover(a.p,a.y)
    if(dest){
      a.p=dest;a.y=deck.maze.y
      resetCompanionMotion(a)
    }
  }
  for(const drop of g.drops)if(!drop.support&&!drop.story){
    const dest=recover(drop.p,drop.y)
    if(dest)drop.p=dest
  }
}

export function liftOffer(g,f){
  if(g.air||g.vault||g.board||g.evading||g.flight||g.swimming||Math.abs(g.y+1.28-f.y)>.49)return
  const d=dist2(g.p,f.p)
  if(d>3.06**2||g.space.cast(g.p,g.y+1.29,f.p,f.y,.012,f.id)<.987)return
  // Face either the call panel or the centre of the door. Side selection
  // still gives the adjacent kit case priority when looking at the lid.
  const distance=Math.sqrt(d)
  const dot=(f.p[0]-g.p[0])*Math.sin(g.camYaw)-(f.p[1]-g.p[1])*Math.cos(g.camYaw)
  if(distance>1.13&&dot<distance*.3)return
  return {item:f,action:'fixture',label:f.name,d:distance,tier:2,score:distance-.42*dot}
}

export function useCommandLift(g,f){
  const a=g.space,d=a.get(g.p),deck=d?.underground?.find(s=>s.maze)
  if(!deck||!d.fixtures.includes(f)||!liftOffer(g,f)||g.dead||g.driving||g.pilot||g.helm||g.passenger)return false
  const up=d.fixtures.find(k=>k.id===deck.branch+'/lift/up'),{maze}=deck
  const source=f.ascent?a.metro(g.p,g.y)?.id===deck.id:f===up
  if(!up||!source||f.id!==deck.branch+'/lift/'+(f.ascent?'down':'up'))return false
  const ref=f.ascent?deck.datum:maze.y,dir=f.ascent?up.out:maze.u
  const origin=f.ascent?up.landing:maze.p
  const q=a.safeSpot(origin,.369,true,2.6,null,ref)
  if(!q||!f.ascent&&a.metro(q,ref)?.id!==deck.id){
    g.message('Lift landing obstructed',2)
    return false
  }
  const crew=together(g)
  cancelField(g)
  g.p=q;g.y=a.height(q,ref);g.room=g.prompt=g.aim=g.gesture=g.lastSearch=g.pinnedChoice=null
  g.support=g.descent=null
  g.speed=g.vertical=g.immersion=g.glasses=0;g.velocity=[0,0]
  g.sprint=g.crouch=g.air=g.vaultHint=false
  g.camYaw=g.yaw=g.skyYaw=heading(dir);g.pitch=.074;g.navVersion++
  if(crew){
    const t=g.partner
    t.p=a.safeSpot(add(q,normal(dir),.981),.35,true,1.26,null,ref)||q.slice()
    t.y=a.height(t.p,ref);t.yaw=g.yaw
    resetCompanionMotion(t)
  }
  if(g.mode==='survival')g.horde.seedArea()
  g.updateContext();g.onSave()
  g.message(f.ascent?'00 Command  ·  Surface':'B-40  ·  '+maze.layout+'  ·  Blue arrows to lift',3)
  return true
}

export function mazeGoal(g){
  if(g.flight||g.pilot||g.driving||g.helm)return
  const d=g.space.get(g.p)
  if(d?.garrison?.kind!=='command')return
  const deck=d.underground?.find(s=>s.maze)
  if(!deck)return
  if(Math.abs(g.y-deck.maze.y)<3.9&&g.space.metro(g.p,g.y)?.id===deck.id){
    const prefix=deck.branch+'/',caches=d.containers.filter(c=>c.id.startsWith(prefix)&&c.reserve)
    const count=caches.filter(c=>Object.hasOwn(g.cache,c.id)).length
    const deep=caches.filter(c=>c.id.startsWith(prefix+'vault/'))
    const found=deep.length&&deep.every(c=>Object.hasOwn(g.cache,c.id))
    return {title:found?'Return to the lift':'Find the B-40 vault',
      hint:count+'/'+caches.length+' searched  ·  '+keyName('map')+' Floor plan  ·  Blue arrows to lift'}
  }
  if(!g.militaryStart||g.marker||g.mission?.phase||!Object.hasOwn(g.cache,d.garrison.id+'/military/hq'))return
  const lift=d.fixtures.find(f=>f.type==='commandLift'&&!f.ascent)
  if(!lift||dist2(g.p,lift.p)>20**2||d.containers.some(c=>c.reserve&&c.id.startsWith(deck.branch+'/')&&Object.hasOwn(g.cache,c.id)))return
  return {title:'Optional  ·  B-40 reserve',hint:'Right wall  ·  '+keyName('use')+' Take the lift',p:lift.p}
}
