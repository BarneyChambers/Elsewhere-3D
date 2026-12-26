import {button,esc} from '../icons.js'
import {keyName} from '../control-labels.js'
import {phrase} from '../message-format.js'
import {boatWater} from '../boat-water.js'
import {bankChoices} from './controls.js'
import {footingReport} from './footing.js'
import {bearing,depth,edgeName,gradeName,metres,rate} from './reading.js'
import {bankRange,swimmingFree} from './routes.js'

const line=(text,cls='')=>'<p class="'+cls+'">'+esc(text)+'</p>'
const pair=(title,value)=>'<div><dt>'+esc(title)+'</dt><dd>'+esc(value)+'</dd></div>'
const degree=n=>Math.round(n)+'°'
const compass=()=>phrase('shore.title','Bank guide')
const title=()=>phrase('shore.footing','Footing')

function pack(report){
  const {load,capacity,scale}=report
  return phrase('shore.pack','{weight} / {limit} kg · {pace}% pace',{
    weight:(load>capacity?Math.ceil(load*10)/10:load).toFixed(1),limit:capacity,pace:Math.round(scale*100)})
}

function factors(g,report){
  const reasons=[]
  if(report.load>report.capacity)reasons.push(phrase('shore.load','Overloaded'))
  if(g.pain>0)reasons.push(phrase('shore.pain','Pain'))
  if(g.wellbeing?.legs>0)reasons.push(phrase('shore.legs','Leg injury'))
  if(g.water<7)reasons.push(phrase('shore.thirst','Thirst'))
  return reasons.length?line(phrase('shore.slow','Slowing you down · {reasons}',{reasons:reasons.join(' · ')}),'shoreWarning'):''
}

function risks(report){
  if(!report.danger)return phrase('shore.explore','In Exploration, exposure cannot hurt you.')
  if(!report.wet)return phrase('shore.cold','Wading and swimming can drain warmth. At zero warmth you lose health. Get dry before resting.')
  if(!report.loss)return phrase('shore.sheltered','Sheltered from cold here. Check again out in the water.')
  const loss=report.loss.toFixed(2)
  return report.limit<=0?
    phrase('shore.exposed','No warmth left. Exposure is costing health now. Get dry and warm up.'):
    phrase('shore.heat','Losing {loss} warmth per game minute. About {seconds} s in the water at this rate before cold costs health.',
      {loss,seconds:Math.max(1,Math.round(report.limit))})
}

function edgeSection(view){
  if(view?.kind!=='water')return ''
  const current=view.flow.rate>.04?rate(view.flow.rate)+' '+bearing(view.flow.bearing,true):phrase('shore.noDrift','No drift seen')
  const far=view.exit?phrase('shore.exit','Dry again about {distance} ahead.',{distance:metres(view.exit)}):
    phrase('shore.unseen','No clear exit checked on this line.')
  const reading=phrase('shore.ahead','Looking {distance} toward {direction} · deepest sample {depth} · {current}',{
    distance:metres(view.extent),direction:bearing(view.bearing),depth:depth(view.peak),current})
  return line(reading+' '+far,'shoreLook')
}

function fieldGuide(g,report){
  const view=report.approach
  const grade=view?.kind==='grade'&&Math.abs(view.grade)>=1?gradeName(view.grade):''
  const lead=view&&edgeName(view)||grade||pack(report)
  const open=view&&view.kind!=='grade'?' open':''
  return '<details class="shoreCard shoreSteps"'+open+'><summary>'+esc(title()+' · '+lead)+'</summary>'+
    edgeSection(view)+
    '<dl>'+pair(phrase('shore.loadLabel','Pack'),pack(report))+pair(phrase('shore.walk','Walk'),rate(report.walk))+
    pair(phrase('shore.full','Deep swim'),rate(report.swim))+'</dl>'+factors(g,report)+
    line(phrase('shore.slopes','You can walk ordinary slopes in either direction. On a blocked face, turn across the hill. A drop from a roof or raised object leaves you airborne until you land.'))+
    line(phrase('shore.leap','On open ground {key} jumps with over 17 stamina and costs 14. At a climb prompt it takes the obstacle instead. Land before jumping again. Falls alone do no damage.',{key:keyName('jump')}))+
    line(phrase('shore.waterHelp','In water, stop moving and press {key} to face a bank. Swimming lets stamina recover. Your pack and injuries affect your pace in the water too.',{key:keyName('jump')}))+
    line(risks(report))+'</details>'
}

// True vertical section along this course. Draw water over the local
// bed and stop the fill at the measured exit. Keep all facts in the
// neighbouring text as well, including when depths are estimates.
function section(g,r){
  const samples=r.samples.filter((a,i,list)=>!(i%Math.ceil(list.length/42))||i===list.length-1)
  let high=-Infinity,low=Infinity,peak=0,estimated=false,unknown=false
  const data=samples.map(({p,m,level,depth})=>{
    const water=depth&&boatWater(g.space,p)
    if(depth&&!water)unknown=true
    if(water?.estimated)estimated=true
    const d=water?.depth??depth*.89
    low=Math.min(low,level-d)
    high=Math.max(high,level)
    peak=Math.max(peak,d)
    return {m,level,d}
  })
  const x=m=>+(5+350*m/r.length).toFixed(1),y=v=>+(8+56*(high-v)/Math.max(.55,high-low)).toFixed(1)
  const points=data.map(q=>x(q.m)+','+y(q.level-q.d)).join(' ')
  const surface=data.filter(q=>q.d>0)
  if(!surface.length)return ''
  const edge=x(r.metres),top=y(surface.at(-1).level)
  const wet=surface.map(q=>x(q.m)+','+y(q.level)).join(' ')+' '+edge+','+top
  const land=r.ladder?'<path d="M342 3V67M356 3V67M342 12h14M342 23h14M342 34h14M342 45h14M342 56h14" stroke="#ffca54" stroke-width="2.4"/>':
    r.wetEnd?'':'<path d="M'+edge+' 4V68" stroke="#ffe4a9" stroke-dasharray="3 3"/>'
  const chart='<svg viewBox="0 0 360 72" preserveAspectRatio="none" aria-hidden="true">'+
    '<path d="M5 72V8H355V72" fill="#d4ecff0c"/>'+
    '<polygon points="5,72 '+wet+' '+edge+',72" fill="#2986a8"/>'+
    '<polyline points="'+wet+'" fill="none" stroke="#95eeff" stroke-width="2"/>'+
    '<polygon points="5,72 '+points+' 355,72" fill="#505844"/>'+
    '<polyline points="'+points+'" fill="none" stroke="#dfcc94" stroke-width="2"/>'+land+
    '<circle cx="5" cy="'+y(data[0].level)+'" r="4" fill="#f5efe0"/></svg>'
  const deep=unknown?phrase('shore.unsounded','Immersion only · depth unknown'):
    estimated?phrase('shore.estimated','Est. depth up to {depth}',{depth:metres(peak)}):
    phrase('shore.sounded','Depth up to {depth}',{depth:metres(peak)})
  const end=r.ladder?phrase('shore.ladderEnd','Climb out · 18 stamina'):r.entry?phrase('shore.entryEnd','Still in water'):
    r.shoal?phrase('shore.shoalEnd','Still wet · {depth} deep',{depth:metres(r.shoal.to)}):
    phrase('shore.dryEnd','Dry · peak slope {angle}',{angle:degree(r.grade)})
  return '<div class="shoreProfile">'+chart+'<div><span>'+esc(deep)+'</span><span>'+esc(end)+'</span></div></div>'
}

function pick(option,report){
  const {route:r,key,stroke}=option
  const destination=r.ladder?phrase('shore.ladderName','Quay ladder {bearing}',{bearing:bearing(r.bearing)}):
    r.entry?phrase('shore.return','Toward your entry'):
    r.shoal?phrase('shore.sound','Toward shallower water'):phrase('shore.landingName','Bank {bearing}',{bearing:bearing(r.bearing)})
  const crossing=r.seconds<1?phrase('shore.shortTime','{distance} · under 1 s',{distance:metres(r.metres)}):
    phrase('shore.time','{distance} · about {seconds} s',{distance:metres(r.metres),seconds:Math.round(r.seconds)})
  const bend=r.points.length===3?line(phrase('shore.bend','One turn around an obstruction.')):''
  const risk=report.limit<=r.seconds?line(phrase('shore.chill','Warmth may run out on this leg.'),'shoreWarning'):''
  const label=phrase('shore.faceCourse','Face {course}',{course:bearing(stroke.yaw)})
  return '<li><div><strong>'+esc(destination)+'</strong><span>'+esc(crossing)+'</span>'+bend+risk+'</div>'+
    button('shore:'+key,label,'compass')+'</li>'
}

function crossings(app,g,report){
  const choices=bankChoices(g)
  if(!choices.length){
    const full=swimmingFree(g)
    const message=full?phrase('shore.noExit','No clear bank found within {range} m. No reliable slope toward shallower water. Look for a low bank or a landing and check again.',{range:bankRange}):
      phrase('shore.busy','Finish your action before sighting a bank.')
    return line(message,'shoreWarning')
  }
  const lead=choices[0].route
  const note=lead.ladder?
    phrase('shore.rungs','Swim to the yellow rails. At the ladder, release forward and press {key} to climb onto the quay.',{key:keyName('jump')}):
    lead.entry?
    phrase('shore.lastDry','You entered the water {distance} away. Only the next {leg} toward that point are checked. You will still be in water. This bearing lasts for this swim and clears on reload.',
      {distance:metres(lead.entry),leg:metres(lead.metres)}):lead.shoal?
    phrase('shore.probe','No clear bank found within {range} m. Depth falls from {from} to {to} along this leg. The end is still in water. Check again there.',
      {range:bankRange,from:metres(lead.shoal.from),to:metres(lead.shoal.to)}):
    phrase('shore.course','The first profile follows the suggested crossing. Face the stroke angle to offset drift. Times assume a steady pace and the present current.')
  const motion=app.settings?.toggleForward?
    phrase('shore.latched','Choose a heading, then tap {key} to swim. Tap again to stop.',{key:keyName('forward')}):
    phrase('shore.follow','Choose a heading, then hold {key} or the swim button. Release to stop stroking.',{key:keyName('forward')})
  return line(note,lead.wetEnd?'shoreWarning':'')+section(g,lead)+
    '<ol>'+choices.map(option=>pick(option,report)).join('')+'</ol>'+line(motion)+
    line(phrase('shore.cancel','The guide turns as you swim. Look around, sidestep or press {key} to steer yourself. The current can carry you even at rest.',{key:keyName('jump')}))
}

export function footingPanel(app,g){
  const report=footingReport(g)
  if(!report)return ''
  const {wet,stroke}=report
  if(!wet)return fieldGuide(g,report)
  const drift=wet.rate>.04?rate(wet.rate)+' '+bearing(wet.bearing,true):phrase('shore.still','Still water')
  const changed=app.data?.shoreChanged?line(phrase('shore.refresh','Conditions changed. Check the new headings before choosing.'),'shoreWarning'):''
  const strong=wet.rate>=stroke?line(phrase('shore.strong','The current is faster than your stroke. Aim across and downstream.'),'shoreWarning'):''
  const heat=line(risks(report),report.limit<35?'shoreWarning':'')
  return '<section class="shoreCard"><h3>'+esc(compass())+'</h3>'+changed+
    '<dl>'+pair(phrase('shore.depth','Water depth'),depth(wet))+pair(phrase('shore.current','Drift'),drift)+
    pair(phrase('shore.stroke','Your stroke'),rate(stroke))+pair(phrase('shore.burden','Load'),pack(report))+'</dl>'+
    strong+factors(g,report)+heat+crossings(app,g,report)+
    line(phrase('shore.stamina','You recover stamina while swimming. Sprinting and jumping resume on dry ground.'))+'</section>'
}
