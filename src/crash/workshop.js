import {carName} from '../motor-record.js'
import {bicycles,motorbikes,isBike} from '../cycles/catalogue.js'
import {typeFor} from '../coach/catalogue.js'
import {esc,icon} from '../icons.js'
import {bodies,strips,slopes,angles,offsets,speeds,positionName,standardTrial,runTrial,validTrial} from './trial.js'

export function trialLink(v){
  return `<button type="button" class="cutLink cutTest" data-do="motors:strip">
    ${icon(isBike(v)?'motorbike':'car',20)}<strong>Impact tests</strong>
    <span>Try ${esc(carName(v))} on a private test strip</span><b>Test →</b></button>`
}

const names={car:'Car',bike:'Parked bike',angle:'Orientation',speed:'Approach',road:'Surface',offset:'Position',grade:'Slope'}
const roadNames=strips.map((s,i)=>[i,s])
const cars=bodies.map(k=>[k,typeFor(k).name])
const list=a=>a.map(({key,name})=>[key,name])
const bikes=list(motorbikes),pedals=list(bicycles)
const compare=['superbike','citybike','sidecar']
const choices=(id,title,options)=>options.length?`<optgroup label="${title}">${options.map(([v,text])=>
  `<option value="${v}"${v===id?' selected':''}>${esc(text)}</option>`).join('')}</optgroup>`:''
export function trialControls(book,cut){
  const v=book.preview,opt=cut.trial
  const current=[['current',carName(v)]]
  const select=(k,values,title=names[k],extra='')=>`<label>${names[k]}
    <select name="${k}">${choices(opt[k],title,values)}${extra}</select></label>`
  return `<div class="cutSetup" role="group" aria-label="Test conditions">
    ${select('car',cars,'Factory cars',isBike(v)?'':choices(opt.car,'Motor book',current))}
    ${select('bike',bikes,'Motorbikes',choices(opt.bike,'Bicycles',pedals)+(isBike(v)?choices(opt.bike,'Motor book',current):''))}
    ${select('speed',speeds.map(s=>[s,Math.abs(s)+' km/h'+(s<0?' reverse':'')]))}
    ${select('angle',angles.map(t=>[t,t+'°'+(t===90?' across':t===0?' ahead':t===180?' facing':'')]))}
    ${select('offset',offsets.slice(0,3).map(m=>[m,positionName(m)]),'From centre',
      choices(opt.offset,'10 cm overlap',offsets.slice(3).map(m=>[m,positionName(m)])))}
    ${select('road',roadNames)}
    ${select('grade',slopes.map(([title],i)=>[i,title]))}
    <button type="button" data-do="motors:test">Run test</button>
    <button type="button" data-do="motors:three" title="Use this car against a bicycle, superbike and sidecar">Compare three</button>
    <p class="cutFail" role="status" hidden></p>
  </div>`
}
export function readSetup(el){
  const s={}
  for(const item of el.querySelectorAll('select')){
    const k=item.name
    if(Object.hasOwn(standardTrial,k))s[k]=k==='bike'||k==='car'||k==='offset'&&offsets.includes(item.value)?
      item.value:Number(item.value)
  }
  return s
}

export function testStrip(book,action,values){
  const v=book.preview
  const entry=action==='strip'
  if(!v||(!entry&&!book.trials))return false
  const plan=entry?{...standardTrial,[isBike(v)?'bike':'car']:'current'}:values
  if(!plan||!validTrial(plan,v))return false
  const trials=action==='three'?compare.map(bike=>runTrial({...plan,bike},v)):[runTrial(plan,v)]
  if(!trials.every(Boolean))return false
  // A rerun replaces its own identical settings. Two previous, different
  // results stay available for direct comparison on this visit.
  const old=entry?[]:book.trials.filter(c=>Object.keys(standardTrial).some(k=>c.trial[k]!==plan[k]))
  book.trials=action==='three'?trials:[...trials,...old].slice(0,3)
  book.replay=0
  return true
}
