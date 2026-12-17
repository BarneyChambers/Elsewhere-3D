import {liftSequence} from './lift.js'
import {icon} from './icons.js'

export function liftControls(studio,rig,options,toast){
  const el=id=>document.getElementById(id)
  const open=el('previewLift'),bar=el('liftBar'),play=el('liftPlay'),seek=el('liftSeek')
  const spin=document.querySelector('[data-opt="roll"]'),steer=document.querySelector('[data-opt="steer"]')
  let sequence,rider,playing,time,request=0
  function playback(on){
    playing=on
    play.innerHTML=icon(on?'pause':'play')
    play.setAttribute('aria-label',on?'Pause pickup':time>=sequence.total?'Replay pickup':'Play pickup')
    rig.request()
  }
  function refresh(){
    if(!sequence)return
    const motion=sequence.sample(time)
    seek.value=Math.round(time*1000)
    seek.setAttribute('aria-valuetext',motion.phase+' · '+time.toFixed(2)+' seconds')
    el('liftPhase').textContent=motion.phase
    studio.update({motion,rider})
    rig.request()
  }
  function begin(side,at=0){
    sequence=liftSequence(studio.p,side)
    time=Math.min(at,sequence.total)
    seek.max=Math.ceil(sequence.total*1000)
    el('liftSide').title='Now falling to the '+(side===1?'right':'left')+'. Switch sides.'
    refresh()
  }
  function close(){
    request++
    open.disabled=false
    if(!sequence)return
    playing=false
    sequence=null
    bar.hidden=true
    rig.stage.classList.remove('lifting')
    spin.disabled=steer.disabled=false
    studio.update({motion:null,rider:options.rider||''})
    rig.request()
  }
  open.onclick=async()=>{
    const ticket=++request
    open.disabled=true
    rider=options.rider||'hiker'
    try{
      await studio.rider(rider)
      if(ticket!==request)return
      bar.hidden=false
      rig.stage.classList.add('lifting')
      spin.disabled=steer.disabled=true
      begin(Math.sin(rig.yaw)<0?1:-1)
      playback(!matchMedia('(prefers-reduced-motion: reduce)').matches)
      play.focus({preventScroll:true})
    }catch(error){
      console.error(error)
      close()
      toast('Could not preview this rider.')
    }
  }
  el('liftClose').onclick=()=>{close();open.focus({preventScroll:true})}
  el('liftSide').onclick=()=>{
    const end=time>=sequence.total
    begin(-sequence.side,end?Infinity:time)
    playback(playing&&time<sequence.total)
  }
  seek.oninput=()=>{
    time=Math.min(sequence.total,+seek.value*.001)
    playback(false)
    refresh()
  }
  play.onclick=()=>{
    if(time>=sequence.total)time=0
    playback(!playing)
  }
  return {
    close,refresh,
    get active(){return !!sequence},
    tick(dt){
      if(!playing)return
      time=Math.min(sequence.total,time+dt)
      refresh()
      if(time>=sequence.total)playback(false)
    }
  }
}
