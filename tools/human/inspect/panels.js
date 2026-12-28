import {profileNames,encodeAppearance} from '../../../Elsewhere/characters/appearance.js'
import {selectHumanLOD} from '../../../src/human/avatar.js'
import {controls,setControl,defaultWeights,preset} from './catalogue.js'

export const $=id=>document.getElementById(id)
export function element(tag,text,parent){
  const el=document.createElement(tag)
  if(text!==undefined)el.textContent=text
  parent?.append(el)
  return el
}
export function options(el,values){
  el.replaceChildren(...values.map(value=>new Option(String(value),value)))
}
export const pressed=(el,yes)=>el.setAttribute('aria-pressed',yes?'true':'false')
export const n1=n=>n.toFixed(1)
const mib=n=>n1(n/1048576)+' MiB'
const hex=n=>'#'+n.toString(16).padStart(6,'0')

export function parameterPanel(getPerson,change){
  const group=$('category'),search=$('search')
  options(group,[...new Set(controls.map(m=>m.category))])
  group.value='macro'
  function render(){
    const query=search.value.trim().toLowerCase()
    const fields=controls.filter(m=>query?(m.label+' '+m.category+' '+m.id).toLowerCase().includes(query):
      m.category===group.value)
    $('count').textContent=fields.length+' / '+controls.length
    const region=$('params')
    region.replaceChildren()
    if(!fields.length)element('p','No matching parameters.',region)
    const refresh=[]
    for(const m of fields){
      const row=element('div',undefined,region)
      row.className='param'
      const label=element('label',m.label,row)
      label.title=m.category+' / '+m.id
      const readout=element('output','',label)
      const actions=element('div',undefined,row)
      actions.className='actions'
      const input=element(m.choices?'select':'input',undefined,actions)
      label.htmlFor=input.id='param-'+m.id
      if(m.choices)options(input,m.choices)
      else if(m.color)input.type='color'
      else Object.assign(input,{type:'range',min:m.min,max:m.max,step:m.id==='age'||m.id==='infection'?1:.001})
      const reset=element('button','↺',actions)
      reset.title='Reset '+m.label
      reset.setAttribute('aria-label',reset.title)
      const sync=()=>{
        const p=getPerson(),value=(m.style?p.style:m.state?p.state:p.morphs)[m.id]??m.default
        input.value=m.color?hex(value):value
        readout.textContent=m.choices?'':m.color?hex(value):+value.toFixed(3)
      }
      refresh.push(sync)
      function apply(value){
        change(setControl(getPerson(),m,value,$('paired').checked))
        refresh.forEach(f=>f())
      }
      input.oninput=()=>apply(m.choices?input.value:m.color?parseInt(input.value.slice(1),16):input.valueAsNumber)
      reset.onclick=()=>apply(m.default)
      sync()
    }
  }
  search.oninput=render
  group.onchange=()=>{search.value='';render()}
  return render
}

export function populationPanel(set){
  options($('climate'),['mild','hot','arid','cold'])
  const fields=profileNames.map(name=>{
    const row=element('label',name,$('weights'))
    const input=element('input',undefined,row)
    Object.assign(input,{type:'number',min:0,max:100,step:1,value:defaultWeights[name]})
    return [name,input]
  })
  let population={options:{minAge:18,maxAge:90,diversity:1,climate:'mild'},weights:{...defaultWeights}}
  function open(){
    for(const [id,v] of Object.entries(population.options))$(id).value=v
    for(const [id,input] of fields)input.value=population.weights[id]
    $('options').showModal()
  }
  $('distribution').onclick=$('adjust').onclick=open
  $('apply').onclick=()=>{
    const [low,high,spread]=['minAge','maxAge','diversity'].map($)
    const first=fields[0][1]
    high.setCustomValidity(low.valueAsNumber>high.valueAsNumber?'Use an upper age at least as large as the lower age.':'')
    first.setCustomValidity(fields.some(([,input])=>input.valueAsNumber>0)?'':'Give at least one profile a positive weight.')
    for(const input of [low,high,spread,...fields.map(f=>f[1])]){
      input.required=true
      if(!input.reportValidity())return
    }
    population={weights:Object.fromEntries(fields.map(([id,input])=>[id,input.valueAsNumber])),
      options:{minAge:low.valueAsNumber,maxAge:high.valueAsNumber,diversity:spread.valueAsNumber,climate:$('climate').value}}
    $('options').close()
    set(population)
  }
  return ()=>population
}

export function recipePanel(getPerson,set){
  $('code').onclick=()=>{
    $('human').value=encodeAppearance(getPerson())
    $('copyStatus').textContent=''
    $('recipe').showModal()
    $('human').select()
  }
  $('load').onclick=()=>{
    let person
    try{person=preset($('human').value)}
    catch{$('copyStatus').textContent='Invalid H1 code. Check the complete code and version.';return}
    $('recipe').close()
    set(person)
  }
  $('copy').onclick=async()=>{
    $('human').select()
    try{
      await navigator.clipboard.writeText($('human').value)
      $('copyStatus').textContent='Copied.'
    }catch{$('copyStatus').textContent='The browser blocked copying. Copy the selected text with the keyboard.'}
  }
}

export function info(title){
  const body=$('detailBody')
  body.replaceChildren()
  $('detailTitle').textContent=title
  $('details').showModal()
  return body
}
export function assetPanel(lib,clips,manifest,loadMs){
  const {core,rig,outfit}=lib
  const body=info('Asset banks')
  const textures=Object.entries(outfit.maps)
  element('pre',[
    'MPFB2 '+core.revision,
    'Public HM08 · CC0 · '+n1(loadMs)+' ms to decode',
    core.targets.length+' targets · '+core.modifiers.length+' controls · '+core.expressions.length+' expression channels',
    'Body triangles by level    '+core.lods.map(index=>index.length/3).join(' / '),
    'Texture base levels    '+mib(textures.reduce((n,[,m])=>n+4*m.image.width*m.image.height,0))+' RGBA8',
    'Hero level at 600, 200, 110, 60, 20 px    '+
      [600,200,110,60,20].map(pixels=>selectHumanLOD({hero:true,pixels})).join(' / '),
    'Level 4 uses the in-game crowd proxy. This viewer stops at level 3.'
  ].join('\n'),body)
  function block(title,items){
    const wrap=element('details',undefined,body)
    element('summary',title+' · '+items.length,wrap)
    element('pre',items.join('\n'),wrap)
  }
  block('Compressed banks and SHA-256',manifest.map(m=>m.id+'    '+m.bytes+' B\n'+m.sha256))
  block('Joints',rig.joints.map(({name,parent},i)=>i+'  '+name+'  →  '+(rig.joints[parent]?.name??'root')))
  block('Fitted pieces',Object.values(outfit.items).map(m=>m.id+'  /  '+m.slot+'  /  '+m.index.length/3+' tri'))
  block('Textures',textures.map(([id,m])=>id+'   '+m.image.width+' × '+m.image.height))
  block('Animation clips',[...clips].map(([name,clip])=>name+'    '+clip.duration.toFixed(2)+' s'))
  block('Expression channels',core.expressions)
}

export function showCoverage(fit,stats){
  const body=info('Clothing fit')
  const {width,height,pixels,gaps,leaks,area}=fit
  const grid=element('div',undefined,body)
  grid.className='fit'
  const surface=element('canvas',undefined,grid)
  surface.width=width;surface.height=height
  const context=surface.getContext('2d'),image=context.createImageData(width,height)
  for(let a=0,j=0;a<pixels.length;a+=3,j+=4){
    image.data[j]=pixels[a];image.data[j+1]=pixels[a+1];image.data[j+2]=pixels[a+2];image.data[j+3]=255
  }
  context.putImageData(image,0,0)
  const text=element('div',undefined,grid)
  element('pre',[
    'Protected area (pink)    '+leaks+' px','Outline gaps (yellow)    '+gaps+' / '+area+' px',
    'Hidden body triangles    '+stats.masked,'Foot support             '+n1(stats.foot*100)+' cm',
    'Shoe clearance           '+n1(stats.clearance*100)+' cm','','Batch       Triangles     Vertices',
    ...stats.batches.map(b=>b.name.padEnd(12)+String(b.triangles).padStart(9)+String(b.vertices).padStart(13))
  ].join('\n'),text)
  if(fit.contacts.length){
    element('pre',['Visible samples · source vertices',...fit.contacts.slice(0,8).map(c=>
      String(c.samples).padStart(4)+' px   '+c.vertices.join('  '))].join('\n'),text)
  }
  element('p','Projection at the current angle and pose. Coverage includes the worn equipment and level '+stats.lod+' mesh. Hair cards are opaque here. '+
    'Outline gaps can include shoe silhouettes. Inspect seams in surface view and recheck from other angles.',text)
}
