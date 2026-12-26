import {esc} from '../icons.js'
import {carName} from '../motor-record.js'
import {describe,sample,signedTime} from './playback.js'

const colours=['#ffbd51','#95e1ff','#eaacff','#93efb7','#ff928d','#fff0a3','#c8bdff','#aef5e8']

// One time origin, one car. Each direct hit has its own approach buffer.
// Only use the earliest approach. For the rest of the scene merge actual
// samples, including any after a bike has already stopped moving.
export function chainLine(group){
  const first=group[0],frames=[],hits=[]
  for(const c of group){
    const delay=c.start-first.start
    hits.push(delay)
    for(const f of c.frames){
      if(c!==first&&f.t<0)continue
      frames.push({...f,t:f.t+delay})
    }
  }
  frames.sort((a,b)=>a.t-b.t)
  const kept=frames.filter((f,i)=>!i||f.t>frames[i-1].t+1e-8)
  const from=kept[0].t,end=kept.at(-1).t,times=kept.map(f=>f.t)
  const jumps=from<0?[['Approach',from]]:[]
  hits.forEach((t,i)=>jumps.push(['Hit '+(i+1),t]))
  if(end>hits.at(-1))jumps.push([group.every(c=>c.ended==='At rest')?'Last stop':'Last frame',end])
  return {jumps,from,end,times,hits,group,driver:{...first,frames:kept,end}}
}
export function chainPose(line,t){
  const pose=sample(line.driver,t)
  pose.chain=line.group.map((c,i)=>{
    const time=t-line.hits[i]
    const local=Math.abs(time)<1e-8?0:time>=c.end-1e-8?c.end:time
    const state=sample(c,local)
    return {cut:c,pose:state,colour:colours[i],time:local,phase:local<0?'Parked':describe(c,local)}
  })
  pose.bike=pose.chain[0].pose.bike
  return pose
}

export function chainCards(group){
  const first=group[0]
  return `<div class="cutChain" role="group" aria-label="Jump to each bike’s first hit">
    ${group.map((c,i)=>`<button type="button" data-hit="${i}" style="--trail:${colours[i]}">
      <b>${i+1} · ${esc(carName(c.bike))}</b><small>${c.parent==null?'Car':'Via '+(c.parent+1)} · ${signedTime(c.start-first.start)}</small>
      <span data-state></span></button>`).join('')}
  </div>`
}
export function chainPins(group){
  return '<div class="cutPins" role="group" aria-label="Select a numbered bike">'+
    group.map((c,i)=>`<button type="button" data-pin="${i}" hidden style="--trail:${colours[i]}"
      aria-label="Jump to hit ${i+1} · ${esc(carName(c.bike))}">${i+1}</button>`).join('')+'</div>'
}
export function placePins(pins,points){
  for(const [i,[x,y,lit,active]] of points.entries()){
    const el=pins[i]
    el.style.left=x*100+'%';el.style.top=y*100+'%'
    el.classList.toggle('hit',lit)
    el.setAttribute('aria-pressed',active)
    el.hidden=false
  }
}
export function showChain(links,rows){
  let count=0
  for(const [i,row] of rows.entries()){
    const {pose,phase,time}=row
    const button=links[i]
    const status=phase+' · '+pose.metres.toFixed(2)+' m'
    const output=button.lastElementChild
    if(output.textContent!==status)output.textContent=status
    button.classList.toggle('hit',time>=0)
    button.setAttribute('aria-pressed',Math.abs(time)<.00051)
    if(time>=0)count++
  }
  return count+' / '+rows.length+' hit'
}

// Keep the numbered buttons upright and clickable above the flipped
// readback. Only their leader lines are drawn into the canvas itself.
export function markers(ctx,rows,project){
  const {width:w,height:h}=ctx.canvas
  const ratio=w/ctx.canvas.clientWidth,r=ratio*12,placed=[]
  const centres=rows.map(({pose:{bike:v}})=>project(v.x,v.y+.33,v.z))
  ctx.save()
  for(const [i,row] of rows.entries()){
    const [px,py]=centres[i]
    const ink=row.time<0?'#b3c6c9':row.colour
    let best=Infinity,x=px,y=py
    for(let j=0;j<24;j++){
      const a=Math.PI*2*j/8,d=r*(2.42+Math.floor(j/8)*1.2)
      const u=px+d*Math.sin(a),v=py+d*Math.cos(a)
      if(u<r+2||u>w-r-2||v<r+2||v>h-r-2||u<Math.min(w*.55,145*ratio)&&(v<r+28*ratio||v>h-36*ratio))continue
      const cost=d+placed.reduce((n,[x,y])=>n+12*Math.max(0,2.25*r-Math.hypot(x-u,y-v)),0)
        +centres.reduce((n,[x,y])=>n+3*Math.max(0,1.8*r-Math.hypot(x-u,y-v)),0)
      if(cost<best){best=cost;x=u;y=v}
    }
    placed.push([x,y])
    ctx.beginPath();ctx.moveTo(px,py);ctx.lineTo(x,y)
    ctx.strokeStyle=ink;ctx.lineWidth=ratio*1.3;ctx.stroke()
  }
  ctx.restore()
  return placed.map(([x,y],i)=>[x/w,1-y/h,rows[i].time>=0,Math.abs(rows[i].time)<.00051])
}
