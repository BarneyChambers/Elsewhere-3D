import {bounds,dist,middle,pad2} from './geo.js'
import {mazeCell} from './military-maze-plan.js'
import {button,esc} from './icons.js'
import {$,update} from './hud.js'
import {relativePlace} from './map-controls.js'
import {drawLiftGuide,drawMetroPlan,liftGuides,metroLocation,metroPlan,survivor} from './minimap.js'

// Only the current, streamed level is available. A floor can appear in
// several sectors. Its surveyed ID, not its owner tile, identifies it.
export function bunkerPlan(g){
  const here=g.space?.metro&&metroLocation(g)
  if(!here?.bunker)return
  const plan=metroPlan(g.space.metroSectors,g.space,here)
  const level=new Map()
  for(const s of [...plan.floors,...plan.stairs])if(s.branch===here.branch)level.set(s.id,s)
  if(!level.size)return
  const rooms=[],points=[]
  for(const s of level.values()){
    points.push(...s.p)
    const {a,b,start,end}=s.structure
    if(a){
      const up=Math.max(start,end)-here.y>.5,down=here.y-Math.min(start,end)>.5
      rooms.push({p:middle(a,b),name:up&&down?'Stairs':up?'Stairs up':'Stairs down'})
    }else if(s.planName){
      rooms.push({p:middle(s.p[0],s.p[2]),name:s.planName})
    }
  }
  if(here.maze){
    const maze=here.maze,stock=g.space.get(g.p).containers
    rooms.push({p:maze.p,name:'Lift',state:'Surface'})
    for(const r of maze.rooms){
      const key=here.branch+'/'+r.kind+'/reserve/'
      const cases=stock.filter(f=>f.reserve&&f.id.startsWith(key))
      const seen=cases.filter(f=>Object.hasOwn(g.cache??{},f.id)).length
      rooms.push({p:r.p,name:r.name,state:seen+'/'+cases.length})
    }
    const [x,z,X,Z]=bounds(points)
    return {here,plan,rooms,centre:[(x+X)/2,(z+Z)/2],width:X-x,height:Z-z}
  }
  // A closed blast door is visible from the security hall, but none
  // of the rooms, equipment or reference points behind it are.
  const id=here.branch+'/shelter'
  for(const sector of g.space.metroSectors){
    const door=sector.doors.find(d=>d.id===id&&Math.abs(d.y-here.y)<1.6)
    if(!door)continue
    const state=g.space.blocked.has(id)?'Blocked':g.space.open.has(id)?'Open':'Closed'
    rooms.push({p:door.p,name:'Shelter door',state})
    break
  }
  rooms.sort((a,b)=>a.name.localeCompare(b.name))
  const [x,z,X,Z]=bounds(points),centre=[(x+X)/2,(z+Z)/2]
  return {here,plan,rooms,centre,width:X-x,height:Z-z}
}

export function floorTools({here}){
  return `<div class="mapTools floorTools">
    <div role="group" aria-label="Map view">
      <button class="button" type="button" id="viewFloor" aria-pressed="true">Floor plan</button>
      <button class="button" type="button" id="viewSurface" aria-pressed="false">Surface map</button>
    </div>
    <div id="floorHere"><b>▲ You${here.room?' · '+esc(here.room):''}</b><br>${esc(here.label)} · ${here.depth} m underground</div>
    ${button('atlas','World atlas','map')}</div>`
}

function exitText(maze){
  return liftGuides.has(maze)?'Hide lift route':'Show lift route'
}

export function floorKey({here,rooms},p){
  return `<div id="floorKey">
    <div class="note">${here.maze?'<b>'+esc(here.maze.layout)+' · '+(here.maze.suites.length+here.maze.rooms.length)+
      ' rooms</b><br>Cases searched · Select a room to zoom in.':'Select a place to zoom in.'}</div>
    <div id="floorPlaces" role="group" aria-label="Centre on a room or stair">
    ${rooms.map(({p:q,name,state},i)=>`<button type="button" data-room="${i}"${here.room===name?' aria-current="location"':''}>
      <b>${i+1}</b><span>${esc(name)}${state?' · '+state:''}</span>
      <small>${esc(here.room===name?'Here':relativePlace(p,q))}</small></button>`).join('')}
    </div>
    ${here.maze?`<button type="button" class="button" id="liftRoute" aria-pressed="${liftGuides.has(here.maze)}">${exitText(here.maze)}</button>
    <div class="note">Follow blue arrows to the lift. The route also appears on your minimap when enabled.</div>`:
    '<div class="note">Switch to Surface map for pins and routes.</div>'}
  </div>`
}

// Keep each view's camera and keyboard step. Switching views never
// moves a waypoint, changes a route or requests an underground route.
export function bindFloor(map,canvas,saved){
  const {bunker}=map,grid=canvas.closest('.mapGrid'),step=$('mapStep')
  const original=['aria-label','aria-describedby','aria-keyshortcuts'].map(k=>[k,canvas.getAttribute(k)])
  let other=saved?.other||{center:map.center,zoom:map.zoom,step:step.value}
  const display=floor=>{
    if(map.onFloor!==floor){
      map.cancelGesture?.()
      const next=other
      other={center:map.center,zoom:map.zoom,step:step.value}
      map.center=next.center;map.zoom=next.zoom;step.value=next.step
      map.onFloor=floor
      map.searching=null
    }
    grid.classList.toggle('floorView',floor)
    $('panelTitle').textContent=map.title
    $('viewFloor').setAttribute('aria-pressed',String(floor))
    $('viewSurface').setAttribute('aria-pressed',String(!floor))
    $('floorHere').hidden=!floor
    $('surfaceTools').hidden=$('surfaceRoute').hidden=floor
    map.layout?.sync()
    if(floor){
      canvas.setAttribute('aria-label',map.title+' floor plan, north up')
      canvas.setAttribute('aria-describedby','floorHere mapPosition floorKeys')
      canvas.setAttribute('aria-keyshortcuts',$('floorKeys').dataset.keys)
    }else for(const [key,value] of original)canvas.setAttribute(key,value)
  }
  const switchTo=floor=>{
    display(floor)
    map.draw()
    canvas.focus({preventScroll:true})
    map.controls.announce((floor?'Floor plan. ':'Surface map. ')+map.controls.position())
  }
  const floor=$('viewFloor'),surface=$('viewSurface'),places=$('floorPlaces')
  const maze=bunker.here.maze,trace=maze&&$('liftRoute')
  if(trace)trace.onclick=()=>{
    const active=!liftGuides.has(maze)
    if(active)liftGuides.add(maze)
    else liftGuides.delete(maze)
    trace.setAttribute('aria-pressed',String(active))
    trace.textContent=exitText(maze)
    map.draw()
    map.controls.announce(active?'Blue route to the lift shown on floor plan and minimap.':'Lift route hidden.')
  }
  floor.onclick=()=>switchTo(true)
  surface.onclick=()=>switchTo(false)
  const select=room=>{
    if(!room)return
    map.center=room.p.slice()
    map.zoom=Math.max(2,map.zoom)
    map.draw()
    canvas.focus()
    map.controls.announce('Centred on '+room.name+'. '+map.controls.position())
  }
  places.onclick=e=>select(bunker.rooms[e.target.closest('[data-room]')?.dataset.room])
  if(saved)map.onFloor=saved.onFloor
  else{map.center=bunker.centre.slice();map.zoom=1;step.value='5'}
  display(map.onFloor)
  return {
    state(){return {onFloor:map.onFloor,other:{...other,center:other.center.slice()}}},
    tap(p){
      let hit,near=17
      for(const room of bunker.rooms){
        const d=dist(p,room.pixel)
        if(d<near){near=d;hit=room}
      }
      if(!hit&&maze){
        const cell=mazeCell(maze,[map.center[0]+(p[0]-map.w/2)/map.k,map.center[1]+(p[1]-map.h/2)/map.k])
        hit=maze.rooms.find(r=>r.cells.includes(cell))??maze.suites.find(r=>r.cells.includes(cell))
      }
      select(hit)
    },
    dispose(){
      floor.onclick=surface.onclick=places.onclick=null
      if(trace)trace.onclick=null
    }
  }
}

// The rails give the same grid reference as the location on the HUD.
// Keep labels in the margins when zoomed, independently of the survivor.
function coordinates(c,maze,point,w,h,k,cell){
  const [x,z]=point(maze.origin),step=maze.step*k
  if(step<15)return
  const left=Math.max(11,Math.min(w-11,x-step/2-13))
  const top=Math.max(11,Math.min(h-11,z-step/2-12))
  c.save()
  c.textAlign='center';c.textBaseline='middle';c.font='600 11px Mono,monospace'
  const badge=(a,b,text,current)=>{
    if(a<10||a>w-10||b<9||b>h-26)return
    c.fillStyle=current?'#ffc55f':'#0c1922de';c.fillRect(a-9,b-8,18,16)
    c.fillStyle=current?'#0c1922':'#b2ccd2';c.fillText(text,a,b)
  }
  for(let i=0;i<maze.cols;i++){
    badge(x+step*i,top,String.fromCharCode(65+i),i===cell%maze.cols)
  }
  for(let i=0;i<maze.rows;i++){
    badge(left,z+step*i,pad2(i+1),i===Math.floor(cell/maze.cols))
  }
  c.restore()
}

// Scale room names against the short side of the room. At closer
// zoom the full department names replace the compact labels.
function commandNames(c,maze,point,k,player){
  const small={quarters:'Bunks',control:'Ops',security:'Guard',air:'Filters',stores:'Stores',
    workshop:'Shop',mess:'Mess',generator:'Power',briefing:'Brief'}
  c.save()
  c.textAlign='center';c.textBaseline='middle'
  for(const hall of maze.halls){
    const name={front:'A    /    PERSONNEL',rear:'B    /    LOGISTICS',gallery:'CONCOURSE',cross:'C    /    CROSS HALL'}[hall.kind]
    if(!name||k<5.6||liftGuides.has(maze))continue
    const [x,y]=point(hall.p)
    if(Math.hypot(x-player[0],y-player[1])<63)continue
    c.save();c.translate(x,y)
    if(hall.h>hall.w&&hall.kind!=='gallery')c.rotate(-Math.PI/2)
    c.font='600 '+Math.min(14,k*1.36)+'px Mono,monospace'
    c.fillStyle=hall.kind==='rear'?'#ffdd9e':'#c3e6eb'
    c.fillText(name,0,0,Math.max(hall.w,hall.h)*k-16)
    c.restore()
  }
  for(const room of [...maze.suites,...maze.rooms]){
    const special=maze.rooms.includes(room)
    const [x,y]=point(room.p),width=room.w*k-9,h=room.h*k
    const z=y+(special?18:0)
    if(width<30||h<(special?57:30)||Math.abs(player[0]-x)<width*.5&&Math.abs(player[1]-z)<16)continue
    const font=Math.min(14,Math.max(9,k*1.42))
    c.font='600 '+font+'px system-ui,sans-serif'
    let text=room.name.toUpperCase()
    if(c.measureText(text).width>width)text=(small[room.kind]||room.name).toUpperCase()
    const span=Math.min(c.measureText(text).width,width)
    c.fillStyle=special?'#06111763':'#102633c4'
    c.fillRect(x-span/2-3,z-font*.75,span+6,font*1.5)
    c.fillStyle=special?'#fff5da':'#d2e4e7'
    c.fillText(text,x,z,span)
  }
  c.restore()
}

export function drawFloor(map,c){
  const {bunker,center,g,k,w,h}=map
  const point=p=>[w/2+(p[0]-center[0])*k,h/2+(p[1]-center[1])*k]
  c.fillStyle='#0c1922';c.fillRect(0,0,w,h)
  c.save()
  c.translate(w/2,h/2);c.scale(k,k)
  drawMetroPlan(c,bunker.plan,center)
  c.restore()
  const {maze,cell}=bunker.here
  const player=point(g.p)
  if(maze){
    coordinates(c,maze,point,w,h,k,cell)
    commandNames(c,maze,point,k,player)
    if(liftGuides.has(maze))drawLiftGuide(c,maze,cell,point)
  }
  c.textAlign='center';c.textBaseline='middle';c.font='700 13px Mono,monospace'
  for(const [i,room] of bunker.rooms.entries()){
    const p=room.pixel=point(room.p)
    if(dist(p,player)<24){
      c.beginPath();c.moveTo(...p)
      p[1]=player[1]+(player[1]<40?27:-27)
      c.lineTo(...p);c.strokeStyle='#fff0ca';c.lineWidth=1.5;c.stroke()
    }
    c.beginPath();c.arc(...p,10,0,Math.PI*2)
    c.fillStyle='#102b38';c.fill()
    c.lineWidth=1.7;c.strokeStyle='#a0f6ed';c.stroke()
    c.fillStyle='#fcf5db';c.fillText(String(i+1),p[0],p[1]+.5)
  }
  c.save();c.translate(...player);c.scale(.62,.62)
  survivor(c,g.camYaw,0,0)
  c.restore()
  const metres=[20,10,5,2,1].find(n=>n*k<Math.min(125,w/3))||1,bar=metres*k
  c.font='600 12px Mono,monospace'
  if(maze){
    // Keep the room markers and grid references clear at phone widths.
    c.fillStyle='#07131beb';c.fillRect(0,h-22,w,22)
    c.fillStyle='#fff0ca';c.fillText(metres+' m',25,h-10);c.fillRect(49,h-12,bar,2)
    c.fillText(w>335?'W ←   N ↑   E →':'N ↑',w-(w>335?75:24),h-10)
  }else{
    c.fillStyle='#07131beb';c.fillRect(7,7,40,25);c.fillRect(7,h-41,Math.max(36,bar)+16,34)
    c.fillStyle='#fff0ca';c.fillText('N ↑',27,20)
    c.textAlign='left';c.fillText(metres+' m',15,h-29);c.fillRect(15,h-18,bar,2)
  }
  update('mapPosition',esc(map.controls.position(true)))
}
