import {esc} from '../icons.js'
import {kmh} from './playback.js'
import {brakes,fractions,matchCourse} from './rematch.js'
import {slopes,strips} from './trial.js'

export const laneNames=['Street','Coast','Your test']
const brakeLabel=t=>t<0?'Coast':t===0?'At impact':'After '+t+' s'
const speedLabel=(c,pct)=>kmh(c.contact.car.speed*pct/100)
const percent=n=>Math.abs(n*100).toFixed(1)+'%'
function slopeLabel(ref){
  const {rise,bank}=ref
  const along=Math.abs(rise)>.0005?(rise>0?'Up ':'Down ')+percent(rise):''
  const across=Math.abs(bank)>.0005?percent(bank)+(bank>0?' left':' right'):''
  return [along,across].filter(Boolean).join(' · ')||'Level'
}
function roadText(ref,choice){
  return choice.road===-1?ref.label:strips[choice.road]
}
function hillText(ref,choice){
  return choice.grade===-1?slopeLabel(ref):slopes[choice.grade][0]
}
export function reading(choice){
  return choice.speed+'% · '+brakeLabel(choice.brake)
}
export function laneCondition(study,i){
  const ref=matchCourse(study.source)
  if(i===0)return [study.source.place,study.source.surface].filter(Boolean).join(' · ')||'Recorded street'
  if(i===1)return ref.label+' · '+slopeLabel(ref)
  return [roadText(ref,study.choice),hillText(ref,study.choice),brakeLabel(study.choice.brake)].join(' · ')
}
export function comparisonControls({source,choice}){
  const ref=matchCourse(source)
  const select=(key,name,rows)=>`<label>${name}
    <select name="${key}">${rows.map(([k,label])=>`<option value="${k}"${k===choice[key]?' selected':''}>${esc(label)}</option>`).join('')}</select>
  </label>`
  const allowed=fractions.filter(n=>source.closing*n/100>=.44)
  return `<div class="cutSetup cutMatch" role="group" aria-label="Change your test">
    ${select('speed','Impact speed',allowed.map(n=>[n,n+'% · '+speedLabel(source,n)]))}
    ${select('brake','Brake',brakes.map(t=>[t,brakeLabel(t)]))}
    ${select('road','Surface',[[-1,'Match · '+ref.label],...strips.map((label,i)=>[i,label])])}
    ${select('grade','Slope',[[-1,'Match · '+slopeLabel(ref)],...slopes.map(([label],i)=>[i,label])])}
    <button type="button" data-do="motors:changeHit">Run test</button>
    <p class="cutFail" role="status" hidden></p>
  </div>`
}
export function readChange(el){
  if(!el)return
  const choice={}
  for(const item of el.querySelectorAll('select')){
    if(!['speed','brake','road','grade'].includes(item.name)||item.value==='')return
    choice[item.name]=Number(item.value)
  }
  return choice
}
export function rematchResult(study){
  const {list,choice,source}=study
  const [,base,test]=list
  const delta=Number(test.metres.toFixed(2))-Number(base.metres.toFixed(2))
  const both=base.ended==='At rest'&&test.ended==='At rest'
  const heading=!both?'Incomplete run · compare at the same time':
    !delta?'Same bike travel to the nearest centimetre':
      'Bike moved '+Math.abs(delta).toFixed(2)+' m '+(delta>0?'farther':'less')+' in your test'
  const direction=source.strike.long<0?' in reverse':''
  return `<div class="cutDelta" role="status">
    <b>${heading}</b>
    <span>${kmh(test.contact.car.speed)}${direction} · ${brakeLabel(choice.brake)} · ${esc(roadText(matchCourse(source),choice))}</span>
    <span>Coast ${base.metres.toFixed(2)} m · Your test ${test.metres.toFixed(2)} m</span>
  </div>`
}
export function rematchNote(study){
  const ref=matchCourse(study.source)
  const grade=ref.limited?' The slope is limited to 28%.':''
  return 'Street shows your recording from contact. Coast repeats the hit with no braking. Your test changes the selected conditions. Both strip runs use fresh, empty copies on a clear road without walls, traffic or other bikes.'+grade+' Choose Paths to compare all three from above.'
}
