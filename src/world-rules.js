import {esc} from './icons.js'

// Time is always measured by the normal world clock. These switches change
// costs and seeded encounters, never the positions of features on the map.
const supply=[0,1,3,5,8,14,30,-1]
const choices={
  power:['Mains power',supply],
  water:['Mains water',supply],
  needs:['Hunger and thirst',[.5,.75,1,1.5,2]],
  learning:['Skill gains',[.5,1,1.5,2,3]],
  population:['Infected presence',[0,.25,.5,.75,1]]
}
export const ruleTerms=[
  ['power',choices.power[0],'Choose when household power shuts off in a new survival run.'],
  ['water',choices.water[0],'Choose when household water shuts off in a new survival run.'],
  ['needs',choices.needs[0],'Change how quickly hunger and thirst build up.'],
  ['learning',choices.learning[0],'Change the skill practice earned from activities.'],
  ['population',choices.population[0],'Change local infected encounters and reinforcements at the relay.']
]
export const journeys={
  'Cross country':{power:5,water:8,needs:1,learning:1,population:1},
  'Open roads':{power:-1,water:-1,needs:.5,learning:2,population:.25},
  'Last light':{power:1,water:3,needs:1.5,learning:1,population:1},
  'After the grid':{power:0,water:0,needs:1,learning:1.5,population:.5}
}
export const standardRules=journeys['Cross country']
export const legacyRules={...standardRules,power:-1,water:-1}
export function validRules(r){
  return !!r&&typeof r==='object'&&!Array.isArray(r)&&Object.keys(r).length===Object.keys(choices).length&&
    Object.entries(choices).every(([k,[,values]])=>Object.hasOwn(r,k)&&values.includes(r[k]))
}
export function journeyName(r){
  return Object.keys(journeys).find(key=>Object.keys(choices).every(k=>r[k]===journeys[key][k]))||'Custom'
}
function label(key,n){
  if(choices[key][1]===supply)return n===-1?'Always on':n===0?'Off at start':'Off on day '+(n+1)
  return Math.round(n*100)+'%'
}
export function rulesSummary(r){
  return Object.entries(choices).slice(2).map(([key,[name]])=>name+' '+label(key,r[key])).join(' · ')
}
export function changeRule(r,key,value){
  if(key==='preset')return Object.hasOwn(journeys,value)?{...journeys[value]}:r
  if(!Object.hasOwn(choices,key)||value==='')return r
  const next={...r,[key]:Number(value)}
  return validRules(next)?next:r
}
export function rulesPanel(r=standardRules,expanded=false){
  const name=journeyName(r)
  const select=(key,title,values,chosen)=>'<label class="split"><span>'+title+'</span>'+
    '<select data-rule="'+key+'" id="rule-'+key+'">'+values.map(v=>'<option value="'+esc(v)+'"'+
    (v===chosen?' selected':'')+(v==='Custom'?' disabled':'')+'>'+esc(key==='preset'?v:label(key,v))+'</option>').join('')+'</select></label>'
  return '<details class="journey"'+(expanded?' open':'')+'><summary>Survival settings · '+name+'</summary>'+
    select('preset','Journey',name==='Custom'?['Custom',...Object.keys(journeys)]:Object.keys(journeys),name)+
    Object.entries(choices).map(([key,[title,values]])=>select(key,title,values,r[key])).join('')+
    '<p class="note">Settings stay with this survivor. Infected presence affects encounters and both relay waves.</p></details>'
}
