import {bounds,dist,middle} from './geo.js'
import {button,esc} from './icons.js'
import {$,update} from './hud.js'
import {relativePlace} from './map-controls.js'
import {drawMetroPlan,metroLocation,metroPlan,survivor} from './minimap.js'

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

export function floorKey({here,rooms},p){
  return `<div id="floorKey">
    <div class="note">Select a place to zoom in.</div>
    <div id="floorPlaces" role="group" aria-label="Centre on a room or stair">
    ${rooms.map(({p:q,name,state},i)=>`<button type="button" data-room="${i}"${here.room===name?' aria-current="location"':''}>
      <b>${i+1}</b><span>${esc(name)}${state?' · '+state:''}</span>
      <small>${esc(here.room===name?'Here':relativePlace(p,q))}</small></button>`).join('')}
    </div>
    <div class="note">Switch to Surface map for pins and routes.</div>
  </div>`
}

// Keep each view's camera and keyboard step. Switching views never
// moves a waypoint, changes a route or requests an underground route.
export function bindFloor(map,canvas){
  const {bunker}=map,grid=canvas.closest('.mapGrid'),step=$('mapStep')
  const original=['aria-label','aria-describedby','aria-keyshortcuts'].map(k=>[k,canvas.getAttribute(k)])
  let other={center:map.center,zoom:map.zoom,step:step.value}
  const display=floor=>{
    if(map.onFloor!==floor){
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
  map.center=bunker.centre.slice();map.zoom=1;step.value='5'
  display(true)
  return {
    tap(p){
      let hit,near=17
      for(const room of bunker.rooms){
        const d=dist(p,room.pixel)
        if(d<near){near=d;hit=room}
      }
      select(hit)
    },
    dispose(){floor.onclick=surface.onclick=places.onclick=null}
  }
}

export function drawFloor(map,c){
  const {bunker,center,g,k,w,h}=map
  const point=p=>[w/2+(p[0]-center[0])*k,h/2+(p[1]-center[1])*k]
  c.fillStyle='#0c1922';c.fillRect(0,0,w,h)
  c.save()
  c.translate(w/2,h/2);c.scale(k,k)
  drawMetroPlan(c,bunker.plan,center)
  c.restore()
  const player=point(g.p)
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
  c.fillStyle='#07131beb';c.fillRect(7,7,40,25);c.fillRect(7,h-41,Math.max(36,bar)+16,34)
  c.fillStyle='#fff0ca';c.font='600 12px Mono,monospace';c.fillText('N ↑',27,20)
  c.textAlign='left';c.fillText(metres+' m',15,h-29);c.fillRect(15,h-18,bar,2)
  update('mapPosition',esc(map.controls.position(true)))
}
