import {esc} from './icons.js'
import {bindings} from './key-bindings.js'
import {controlGroups} from './control-actions.js'
import {tapTimes,dodgeTimes} from './effort.js'

export function actionDetails(s){
  const hold=on=>on?'Toggle':'Hold'
  const aim=['Tap for sights, hold for shoulder. Tap limit '+tapTimes[s.aimTiming||0]+' ms',
    'Toggle shoulder aim','Toggle first person','Hold for shoulder aim'][s.aimMode||0]
  const timing=dodgeTimes[s.dodgeTiming||0]
  const mouse='Also use the mouse'
  return {
    next:'Tab also works',previous:'Shift + Tab also works',back:'Escape always works',
    journal:'In a solo world, open the Journal and choose Team for co-op.',
    confirm:'Native buttons also accept Space',forward:hold(s.toggleForward),gas:hold(s.toggleForward),
    walk:hold(s.toggleWalk),creep:hold(s.toggleWalk),sprint:hold(s.toggleSprint),pedal:hold(s.toggleSprint),
    steady:hold(s.toggleBreath)+' for up to eight seconds',handbrake:hold(s.toggleBrake),rear:hold(s.toggleRear),
    lookLeft:mouse,lookRight:mouse,lookUp:mouse,lookDown:mouse,
    attack:'Press, click or hold to repeat',shove:'Also middle click with hands or blade',
    aim:aim+'. Right mouse also works',
    guard:['Toggle, or hold right mouse','Toggle with key or right mouse','Hold key or right mouse'][s.guardMode||0],
    dodge:'Hold a direction or default to back.'+(timing?' Also double-tap a direction within '+timing+' ms'+
      (s.toggleForward?' except forward':'')+'.':''),
    use:'Open doors, search raiders, board vehicles or steal a slow car at the driver’s door.',glasses:'Requires field glasses or the keeper’s brass scope',
    heal:'Uses a bandage, wrap or kit',exit:'Wait until stopped',sleep:'Up to two hours',
    downshift:'Manual gears or scroll',upshift:'Manual gears or scroll',burnout:'Hold to apply power and brake',
    ahead:'Hold for power',astern:'Slow, then reverse',harbour:'Hold to limit speed near shore',
    boatBrake:'Hold until stopped',leaveHelm:'Wait for a stop at a bank or ladder',
    marineFuel:'Stop first. Use a fuel can or battery',marineRepair:'Stop first. Use a repair kit',
    motors:'Opens the Boat Yard while aboard',helmView:'Personal view for every seat',
    thrust:'Hold while taking off',climb:'Lift at rotation speed',powerUp:'Airborne only. Scroll also works',
    powerDown:'Airborne only. Scroll also works',centre:'Resets mouse steering and camera',
    faster:'Scroll also works',slower:'Scroll also works',share:'Opens the link before copying',
    ride:'At a camp object or near a driver in co-op',monitor:'Dedicated sessions only',
    mark:'Also left click',lower:'Also right click',place:'Also left click',cancel:'Also right click'
  }
}

export function controlGuide(s){
  const notes=actionDetails(s)
  const row=({id,name})=>{
    const keys=bindings.map.get(id).map((_,i)=>'<kbd>'+esc(bindings.label(id,i,true))+'</kbd>').join(' or ')
    return '<div class="controlEntry" data-action="'+id+'"><div>'+esc(name)+
      (notes[id]?'<span>'+esc(notes[id])+'</span>':'')+'</div><div>'+keys+'</div></div>'
  }
  return '<section class="controlGuide" aria-labelledby="controlTitle"><h3 id="controlTitle">Controls</h3>'+
    '<label>Find a control<input id="controlSearch" type="search" placeholder="Try dodge, camera or brake"></label>'+
    '<div class="note" role="status" id="controlCount"></div>'+
    controlGroups.map(({title,actions})=>'<details class="controlGroup"><summary>'+esc(title)+'</summary>'+
      '<div class="controlList">'+actions.map(row).join('')+'</div></details>').join('')+'</section>'
}

const arrows={'←':'left arrow','→':'right arrow','↑':'up arrow','↓':'down arrow'}

// Keep every group collapsed until requested. A search expands matching
// groups, then restores the reader's previous choices when cleared.
export function bindControlSearch(host){
  const input=host.querySelector('#controlSearch')
  if(!input)return
  const groups=Array.from(host.querySelectorAll('.controlGroup'))
  const status=host.querySelector('#controlCount')
  const jump=host.querySelector('#movementJump')
  if(jump){
    const go=movement=>{
      if(input.value){input.value='';input.oninput()}
      let target=input
      if(movement){
        const group=host.querySelector('[data-action="forward"]').closest('details')
        group.open=true
        target=group.querySelector('summary')
      }
      target.focus({preventScroll:true})
      target.scrollIntoView({block:'start'})
    }
    jump.onclick=()=>go(true)
    host.querySelector('#controlsJump').onclick=()=>go(false)
  }
  let prior
  input.oninput=()=>{
    const query=input.value.trim().toLowerCase()
    if(query&&!prior)prior=groups.map(g=>g.open)
    let count=0
    groups.forEach((group,index)=>{
      const name=group.querySelector('summary').textContent.toLowerCase()
      let found=0
      for(const row of group.querySelectorAll('[data-action]')){
        const text=row.textContent.toLowerCase()
        // Use the displayed keys so the names follow swaps and second keys.
        const named=query.includes('arrow')&&text.replace(/[←→↑↓]/g,key=>' '+arrows[key]+' ').includes(query)
        row.hidden=!name.includes(query)&&!text.includes(query)&&!named
        if(!row.hidden)found++
      }
      count+=found
      group.hidden=!found
      if(prior)group.open=query?found>0:prior[index]
    })
    if(!query)prior=null
    status.textContent=!query?'':!count?'No matching controls. Try a shorter search.':count+' control'+(count===1?'':'s')
  }
}
