import {garageVisit,fitHandling} from './garage.js'
import {roadTest} from './handling-run.js'
import {factory,sameSetup,setupFor,setupName,setups} from './tuning.js'
import {icon} from './icons.js'

const dials=[
  ['Gearing','Short','Long','Short gears pull harder. Longer gears lower revs at speed.'],
  ['Springs','Soft','Firm','Soft springs absorb bumps. Firm springs reduce roll and brake dive.'],
  ['Damping','Light','Heavy','Heavy damping slows the bounce after a bump.'],
  ['Steering','Slow','Quick','Set how quickly the wheels turn and how far they travel.'],
  ['Rear balance','Stable','Loose','A loose rear swings out further during a turn.']
]
function readout(i,n){
  if(!n)return 'Stock'
  return dials[i][n<0?1:2]+' '+Math.abs(n)
}
function slider([name,low,high,hint],i,value){
  return `<label class="benchDial" title="${hint}">
    <b>${name}</b><output for="dial${i}">${readout(i,value)}</output>
    <span>${low}</span>
    <input id="dial${i}" style="--filled:${(value+3)*100/6}%" aria-label="${name}" aria-valuetext="${readout(i,value)}" data-dial="${i}" type="range" min="-3" max="3" step="1" value="${value}">
    <span>${high}</span></label>`
}

function comparison(old,next){
  const max=Math.max(20,Math.ceil(Math.max(next.peak,old.peak)/10)*10)
  const path=points=>points.map((y,i)=>(i===0?'M':'L')+(30+353*i/(points.length-1)).toFixed(1)+' '+(75-y*65/max).toFixed(2)).join('')
  const metric=(label,key,places,suffix)=>{
    const value=n=>n[key].toFixed(places)+suffix
    return '<div><small>'+label+'</small><b>'+value(next)+'</b><s>'+value(old)+'</s></div>'
  }
  return `<div class="benchStats">
    ${metric('0–80 km/h','time',2,' s')}${metric('Body roll','roll',1,'°')}${metric('Peak slide','peak',1,'°')}
  </div>
  <div class="benchPlot">
    <header><b>Slide angle</b><span>Fitted</span><span>Preview</span></header>
    <svg viewBox="0 0 396 94" role="img" aria-label="Slide angle over three seconds">
      <path d="M30 10H383M30 42H383M30 75H383M30 10V75M148 10V75M265 10V75M383 10V75" stroke="#c0e9f742" fill="none"/>
      <path d="M146 10H183V75H146Z" fill="#ff9a4e22"/>
      <g fill="none" stroke-linejoin="round">
        <path d="${path(next.trace)}" stroke="#ffbd53" stroke-width="2.7"/>
        <path d="${path(old.trace)}" stroke="#a3e3f7" stroke-dasharray="4 4" stroke-width="1.65"/>
      </g>
      <g fill="#e4e1ce" font-size="10" font-family="monospace">
        <text x="1" y="14">${max}°</text><text x="7" y="78">0°</text>
        <text x="26" y="90">0s</text><text x="142" y="90">1s</text><text x="259" y="90">2s</text><text x="374" y="90">3s</text>
      </g>
    </svg>
    <div>60 km/h turn · handbrake for 0.32 s · dry asphalt</div>
  </div>`
}
function result(t){
  const current=sameSetup(t.draft,t.fitted)
  return comparison(t.baseline,current?t.baseline:roadTest(t.model,t.draft,t.variant))
}
const tip=t=>setupFor(t.draft)?.hint||'Custom setup. Compare the slide and roll with your current car.'
const prompt=t=>sameSetup(t.draft,t.fitted)?'Fitted':'Fit '+(setupFor(t.draft)?.name||'custom')
export function benchPanel(t,v,bay,tabs,close){
  const same=sameSetup(t.draft,t.fitted)
  const preset=setups.map((s,i)=>'<button data-do="setup:'+i+'" aria-pressed="'+sameSetup(t.draft,s.steps)+'">'+s.name+'</button>').join('')
  return `<div class="bench">
    <div class="bayTop">${tabs}<div class="benchChoices">${preset}</div></div>
    <div class="bayColumns"><section>${bay}<div id="testRun" aria-live="polite">${result(t)}</div></section>
      <section class="benchControls">
      <div class="benchCurrent">${icon('settings',17)} Fitted · ${setupName(v)}
      <button data-do="setup:revert">${icon('rotate',16)} Revert</button></div>
      ${dials.map((d,i)=>slider(d,i,t.draft[i])).join('')}
      <p class="note" id="tuneHint">${tip(t)}</p>
    </section></div>
    <div class="bayFoot"><span>Free adjustments · Test uses an empty car on road tyres.</span>
    <button class="button primary" data-do="setup:fit" ${same?'disabled':''}>${icon('craft')}<span>${prompt(t)}</span></button>
    ${close}</div></div>`
}

export function bindBench(app){
  const t=app.data.tuning,box=document.querySelector('.bench')
  if(!box)return
  const apply=box.querySelector('[data-do="setup:fit"]')
  const keys=box.querySelectorAll('.benchChoices button')
  const report=box.querySelector('#testRun')
  const note=box.querySelector('#tuneHint')
  for(const input of box.querySelectorAll('[data-dial]')){
    const i=+input.dataset.dial
    input.oninput=()=>{
      const n=t.draft[i]=input.valueAsNumber
      input.setAttribute('aria-valuetext',readout(i,n))
      input.style.setProperty('--filled',(n+3)*100/6+'%')
      input.parentElement.querySelector('output').textContent=readout(i,n)
      keys.forEach((key,k)=>key.setAttribute('aria-pressed',sameSetup(t.draft,setups[k].steps)))
      apply.disabled=sameSetup(t.draft,t.fitted)
      apply.querySelector('span').textContent=prompt(t)
      note.textContent=dials[i][3]
      report.innerHTML=result(t)
    }
  }
}
function onBench(v){
  const fitted=v.setup||factory
  return {id:v.id,variant:v.variant,model:v.model||0,fitted,draft:fitted.slice(),baseline:roadTest(v.model||0,fitted,v.variant)}
}
export function benchCommand(app,key,render){
  const {game:g,data}=app
  const v=garageVisit(g,data.pump)?.v,t=data.tuning
  if(key==='service'||!v)delete data.tuning
  else if(key==='handling'){
    if(!t||t.id!==v.id)data.tuning=onBench(v)
    data.rig=false
  }else if(t&&t.id===v.id){
    if(key==='fit'){
      if(fitHandling(g,data.pump,t.id,t.draft)){
        data.tuning=onBench(v)
        app.save()
      }
    }else if(key==='revert')t.draft=t.fitted.slice()
    else if(/^\d$/.test(key)&&setups[+key])t.draft=setups[+key].steps.slice()
  }
  render(app)
}
