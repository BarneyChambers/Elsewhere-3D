import {clamp} from '../geo.js'
import {startAngle} from './camera.js'
import {CrashStage} from './stage.js'
import {sample,kmh,describe,signedTime,tilt} from './playback.js'
import {linePoses,stepTime,timeline} from './lineup.js'
import {jumpButtons,replayCuts} from './panel.js'
import {pileUp} from './record.js'
import {chainLine,chainPose,placePins,showChain} from './pile-up.js'

export function bindReplay(app){
  const canvas=document.getElementById('cutModel')
  if(!canvas)return
  const root=canvas.closest('.cutRoom')
  const list=replayCuts(app.game,app.motors),index=app.motors.replay
  const cut=list[index]
  if(!cut||!app.view?.fleet?.bands)return
  const get=q=>root.querySelector(q),all=q=>root.querySelectorAll(q)
  const rail=get('.cutTime input'),play=get('[data-cut="play"]'),rate=get('.cutTime select')
  const readings=Object.fromEntries([...all('[data-reading]')].map(el=>[el.dataset.reading,el]))
  const scale=get('.cutScale')
  const follow=get('[data-cut="follow"]')
  const restart=get('[data-cut="all"]')
  const paths=()=>root.classList.contains('cutPaths')
  const orbitHelp=canvas.getAttribute('aria-label')
  const group=()=>root.classList.contains('cutGroup')
  const opts={mode:group()?'Together':'Pair',angle:startAngle(cut),pitch:.446,index}
  const comparison=app.motors.rematch
  const scene=!comparison&&!cut.trial&&pileUp(cut)
  const links=all('[data-hit]'),pins=all('[data-pin]'),chain=scene&&chainLine(scene)
  const offset=scene?cut.start-scene[0].start:0
  const solo=timeline([cut]),combined=list.length>1&&timeline(list)
  let line=group()?combined:solo
  const live=[...all('.cutRow')].map(el=>({
    travel:el.querySelector('[data-travel]'),bar:el.querySelector('.cutBar i'),
    speed:el.querySelector('[data-speed]'),phase:el.querySelector('[data-phase]')
  }))
  let stage,disposed=false,busy=false,dirty=false,playing=false,frame=0,last=0,now=0,drag
  const panel=document.getElementById('panel')
  const close=new MutationObserver(()=>{
    if(!canvas.isConnected||panel.hidden||app.panelId!=='journal'){
      close.disconnect();resize.disconnect();disposed=true
      cancelAnimationFrame(frame)
      if(!busy)stage?.dispose()
    }
  })
  close.observe(panel,{childList:true,attributes:true,attributeFilter:['hidden']})
  const resize=new ResizeObserver(()=>request())
  resize.observe(canvas)

  function show(pose,rows){
    const {car,bike,metres}=pose,t=now
    const event=line.jumps.find(([,time])=>Math.abs(t-time)<.00051)
    const action=pose.chain?showChain(links,pose.chain):
      rows?event?.[0]||(t<0?'Approach':paths()?'Paths':'Together'):describe(cut,t)
    const clock=signedTime(t)
    const values={action,clock,car:kmh(car.speed),health:Math.round(car.hp)+'%',
      bike:kmh(bike.speed),frame:Math.round(bike.hp)+'%',lean:tilt(bike),path:metres.toFixed(2)+' m'}
    for(const [id,v] of Object.entries(values))if(readings[id].textContent!==v)readings[id].textContent=v
    rail.value=String(Math.round(t*1000))
    let caption=action+' '+clock
    if(rows){
      for(const [i,row] of rows.entries()){
        const el=live[i],travel=row.metres.toFixed(2)+' m',speed=kmh(row.bike.speed)
        el.bar.style.transform='scaleX('+(row.metres/line.metres)+')'
        el.travel.textContent=travel+' · '+speed
        el.speed.textContent=tilt(row.bike)+' tilt · Car '+kmh(row.driver.speed)
        el.phase.textContent=describe(row.cut,t)
        caption+=', bike '+(i+1)+' '+speed+', travel '+travel
      }
    }else if(pose.chain)caption+=', car '+values.car+', '+pose.chain.map((r,i)=>'bike '+(i+1)+' '+r.phase).join(', ')
    else caption+=', car '+values.car+', bike '+values.bike+', travel '+values.path
    rail.setAttribute('aria-valuetext',caption)
    for(const btn of all('[data-moment]'))btn.setAttribute('aria-pressed',Math.abs(t-Number(btn.dataset.moment))<.00051)
  }
  function pause(){
    playing=false;play.textContent='Play';last=0
  }
  async function paint(timestamp){
    frame=0
    if(disposed||busy||!canvas.isConnected)return
    if(playing&&document.hidden)pause()
    if(playing&&last&&timestamp-last<48&&!dirty){
      frame=requestAnimationFrame(paint)
      return
    }
    if(playing){
      const speed=Number(rate.value)||.5
      now=Math.min(line.end,now+(last?Math.min(130,timestamp-last)*speed/1000:0))
      last=timestamp
      if(now>=line.end)pause()
    }
    const pile=line===chain
    const pose=pile?chainPose(chain,now):sample(cut,now),rows=group()&&linePoses(list,now)
    if(comparison){
      const view=comparison.view??={}
      view.mode=opts.mode;view.angle=opts.angle;view.pitch=opts.pitch
      view.follow=opts.follow;view.speed=rate.value
      view.atEnd=now===line.end;view.time=now
    }
    opts.stacked=!!rows&&(paths()||canvas.clientWidth<488)
    root.classList.toggle('cutStack',opts.stacked)
    show(pose,rows)
    busy=true;dirty=false
    try{
      stage??=new CrashStage(app.view,Math.max(2*list.length,links.length+1))
      const ruler=await stage.render(canvas,pile?chain.driver:cut,pose,opts,rows)
      if(ruler&&!disposed){
        if(ruler.pins&&line===chain)placePins(pins,ruler.pins)
        scale.hidden=!!ruler.group&&!ruler.paths
        if(!scale.hidden){
          scale.style.width=ruler.pc+'%'
          scale.textContent=ruler.length+' m'
        }
        get('.cutMessage').hidden=true
      }
    }catch(error){
      if(!disposed){
        const message=get('.cutMessage')
        message.textContent='3D view unavailable. The recorded readings still work.'
        message.hidden=false;scale.hidden=true
        pause()
        console.warn('Impact replay',error)
      }
    }finally{
      busy=false
      if(disposed)stage?.dispose()
      else if(playing||dirty)frame=requestAnimationFrame(paint)
    }
  }
  function request(){
    dirty=true
    if(!frame&&!busy&&!disposed)frame=requestAnimationFrame(paint)
  }
  function seek(t){
    pause()
    now=clamp(t,line.from,line.end)
    request()
  }
  rail.oninput=()=>seek(rail.value===rail.min?line.from:rail.value===rail.max?line.end:Number(rail.value)/1000)
  rail.onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return
    e.preventDefault()
    const forward=['ArrowRight','ArrowUp'].includes(e.key)
    seek(stepTime(line.times,now,forward))
  }
  play.onclick=()=>{
    if(playing){pause();return}
    if(now>=line.end)now=line.from
    playing=true;play.textContent='Pause';request()
  }
  if(restart)restart.onclick=()=>{
    seek(line.from)
    play.click()
  }
  const marks=get('.cutMarks')
  marks.onclick=e=>{
    const btn=e.target.closest('[data-moment]')
    if(btn)seek(Number(btn.dataset.moment))
  }
  for(const b of links)b.onclick=()=>seek(chain.hits[Number(b.dataset.hit)])
  for(const b of pins)b.onclick=()=>seek(chain.hits[Number(b.dataset.pin)])
  let previousOrbit
  for(const button of all('[data-camera]'))button.onclick=()=>{
    opts.mode=button.dataset.camera
    const lanes=opts.mode==='Paths'
    const pile=opts.mode==='Pile-up'
    const together=lanes||opts.mode==='Together'
    if(follow)follow.hidden=!lanes
    if(restart)restart.hidden=!pile
    root.classList.toggle('cutPaths',lanes)
    canvas.setAttribute('aria-label',lanes?'Paths from above. Drag horizontally to seek or use the arrow keys to step through time.':orbitHelp)
    const next=pile?chain:together?combined:solo
    if(line!==next){
      if(pile){
        previousOrbit={angle:opts.angle,pitch:opts.pitch}
        opts.angle=startAngle(scene[0]);opts.pitch=1.02
        now+=offset
      }else if(line===chain){
        Object.assign(opts,previousOrbit)
        now-=offset
      }
      root.classList.toggle('cutGroup',together)
      root.classList.toggle('cutPile',pile)
      const hit=get('[data-do="motors:matchHit"] span')
      if(hit&&scene){
        const n=scene.findIndex(c=>c.bike.id===cut.bike.id)
        hit.textContent=pile?'Test '+links[n].firstElementChild.textContent:'Test this hit'
      }
      if(scene)get('.cutTitle b').textContent=pile?'Pile-up · '+scene.length+' bikes':'Impact replay'
      const lane=get('[data-lane]')
      if(lane)lane.textContent=together?'Same contact point':lane.dataset.lane
      line=next
      rail.min=String(Math.round(line.from*1000));rail.max=String(Math.round(line.end*1000))
      marks.innerHTML=jumpButtons(line)+'<span>'+(pile?'Select a number to jump to the hit · drag to rotate':'Drag to rotate · dots every 0.1 s')+'</span>'
      now=clamp(now,line.from,line.end)
    }
    if(together)marks.querySelector('span').textContent=lanes?'Bike in colour · car in grey · drag to seek':'Bikes centred · bars show distance'
    for(const b of all('[data-camera]'))b.setAttribute('aria-pressed',b===button)
    request()
  }
  if(follow)follow.onclick=()=>{
    opts.follow=!opts.follow
    follow.setAttribute('aria-pressed',!!opts.follow)
    request()
  }
  get('[data-cut="reset"]').onclick=()=>{
    get('[data-camera="Pair"]').click()
    opts.angle=startAngle(cut);opts.pitch=.446
  }
  function orbit(angle,pitch){
    opts.angle=angle;opts.pitch=clamp(pitch,.196,1.48)
    request()
  }
  canvas.onpointerdown=e=>{
    if(e.button!==0||drag)return
    canvas.setPointerCapture(e.pointerId)
    drag={x:e.clientX,y:e.clientY,id:e.pointerId,time:now,...opts}
    if(paths())pause()
  }
  canvas.onlostpointercapture=canvas.onpointerup=canvas.onpointercancel=e=>{
    if(drag?.id===e.pointerId)drag=null
  }
  canvas.onpointermove=e=>{
    if(drag?.id!==e.pointerId)return
    if(paths())seek(drag.time+(e.clientX-drag.x)*(line.end-line.from)/Math.max(1,canvas.clientWidth))
    else orbit(drag.angle+(e.clientX-drag.x)*.014,drag.pitch+(e.clientY-drag.y)*.009)
  }
  canvas.onkeydown=e=>{
    if(!['ArrowRight','ArrowLeft','ArrowUp','ArrowDown'].includes(e.key))return
    e.preventDefault()
    if(paths())return seek(stepTime(line.times,now,e.key==='ArrowRight'||e.key==='ArrowUp'))
    orbit(opts.angle+(e.key==='ArrowLeft'?-.18:e.key==='ArrowRight'?.18:0),
      opts.pitch+(e.key==='ArrowUp'?.14:e.key==='ArrowDown'?-.14:0))
  }
  // A rerun replaces just the third result. Keep the viewer's camera,
  // playback rate and exact inspection time. A stop stays at the new end.
  const resume=comparison?.resume
  if(resume){
    delete comparison.resume
    opts.angle=resume.angle;opts.pitch=resume.pitch
    rate.value=resume.speed
    const mode=[...all('[data-camera]')].find(b=>b.dataset.camera===resume.mode)
    mode?.click()
    opts.follow=!!resume.follow
    follow?.setAttribute('aria-pressed',opts.follow)
    now=resume.atEnd?line.end:clamp(resume.time,line.from,line.end)
  }
  request()
}
