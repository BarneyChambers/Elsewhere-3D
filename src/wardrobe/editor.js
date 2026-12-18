import {bodyTypes,buildFields,underwearField} from './physique.js'
import {fields,groups,profiles,changeBuild,generateDNA,encodeDNA,decodeDNA,varyDNA,cuts,pickIndex} from './dna.js'
import {presets} from './catalogue.js'
import {parseSurvivor} from './identity.js'
import {haircuts} from './portrait.js'

const seed=()=>crypto.getRandomValues(new Uint32Array(1))[0]
const all=fields.map((_,i)=>i)
const options=names=>names.map(n=>'<option>'+n+'</option>').join('')
const button=(id,name,title=name)=>'<button type="button" data-edit="'+id+'" title="'+title+'" aria-label="'+title+'">'+name+'</button>'
export const editorHTML=`
<section class="dnaPanel" hidden>
  <div class="dnaBar"><strong>Survivor studio</strong>${button('undo','↶','Undo')}${button('redo','↷','Redo')}${button('done','Done')}</div>
  <div class="dnaBar"><select aria-label="Build preset" id="dnaPreset">${options(Object.keys(profiles))}</select>
    ${button('roll','New survivor')}${button('original','Original rig')}</div>
  <div class="dnaBar">Variation <input type="range" aria-label="Variation" id="dnaAmount" min="0" max="100" value="100">
    <output id="dnaPercent">100%</output></div>
  <div class="dnaBar dnaViews">
    <div class="dnaTabs">${Object.keys(groups).map(k=>button(k,k)).join('')}</div>
    <div class="dnaLayers" role="group" aria-label="Clothing layer">
      ${button('outfit','Outfit')}${button('underwear','Bra + G-string')}
    </div>
  </div>
  <label class="dnaBar" id="buildRow" hidden>Physique
    <select id="dnaBuild" aria-label="Physique"><option value="" disabled>Custom</option>${options(Object.keys(bodyTypes))}</select>
  </label>
  <div id="dnaRows"></div>
  <div class="dnaBar"><select id="dnaStage" aria-label="Infection preview">${options(['Healthy','Infected I','Infected II','Infected III','Infected IV','Infected V','Infected VI'])}</select>${button('shuffle','Shuffle group')}${button('reset','Reset group')}</div>
  <div class="dnaBar"><input id="dnaCode" aria-label="Survivor code" placeholder="Paste a survivor code">
    ${button('import','Import')}${button('export','Export')}</div>
  <div id="dnaNote" role="status"></div>
</section>`

// Keep undo at gesture granularity. The preview consumes at most one new
// definition per animation frame, even on high-frequency pointer devices.
export function mountEditor(fitting,app,stand){
  const box=stand.parentElement.nextElementSibling
  const find=id=>document.getElementById(id)
  const panel=box.querySelector('#dnaRows')
  const code=find('dnaCode'),note=find('dnaNote')
  const undo=[],redo=[],locks=new Set()
  let group='Look',gesture=false
  const initial=app.dna||generateDNA(seed())
  const current=()=>app.dna||initial
  const push=(stack,value)=>{stack.push(value);if(stack.length>48)stack.shift()}
  const change=(dna,record=true,outfit=app.outfit)=>{
    if(record&&(app.dna!==dna||outfit!==app.outfit)){
      push(undo,{dna:app.dna,outfit:app.outfit});redo.length=0
    }
    chooseRig(outfit)
    app.dna=dna
    fitting.dirty=true
    fitting.force=true
    note.textContent=dna?'Changes apply to this new survivor.':'Original rig selected.'
    code.value=''
  }
  const chooseRig=rig=>{
    if(rig===app.outfit)return
    find('outfit').value=app.outfit=rig
    fitting.load(rig)
  }
  const body=find('dnaBuild')
  const showType=values=>{
    body.value=Object.keys(bodyTypes).find(name=>buildFields.every((i,j)=>values[i]===bodyTypes[name][j]))||''
  }
  const showLayer=values=>{
    const underwear=!!app.dna&&values[underwearField]===1
    box.querySelector('[data-edit=outfit]').setAttribute('aria-pressed',String(!underwear))
    box.querySelector('[data-edit=underwear]').setAttribute('aria-pressed',String(underwear))
  }
  const render=()=>{
    const {values}=decodeDNA(current())
    find('buildRow').hidden=group!=='Build'
    showType(values)
    showLayer(values)
    for(const b of box.querySelectorAll('.dnaTabs button'))b.setAttribute('aria-pressed',String(b.dataset.edit===group))
    const female=app.outfit==='female-mechanic'
    const styles=haircuts(female),style=styles[pickIndex(values[21],styles.length)]
    const choices={37:cuts.map(n=>presets[n-1].name),21:styles,22:['Left','Right'],
      1:['Chestnut','Black','Walnut','Honey','Auburn','Mocha','Charcoal','Blond'],
      2:['Brown','Umber','Hazel','Olive','Slate','Espresso','Blue','Grey'],
      36:['Copper','Sienna','Peach','Umber','Bronze','Sand','Amber','Rose']}
    panel.innerHTML=groups[group].filter(i=>{
      if(i===31)return !female&&values[23]<11
      if(i===23)return !female
      if(i===32)return ['bob','lob','waves','fringe','coils','ponytail','braid','plaits'].includes(style)
      return true
    }).map(i=>{
      const label=fields[i]
      const list=choices[i]
      const input=list?'<select aria-label="'+label+'" data-trait="'+i+'">'+list.map((name,j)=>
        '<option value="'+Math.floor((j+.5)*64/list.length)+'" '+(pickIndex(values[i],list.length)===j?'selected':'')+'>'+name+'</option>').join('')+'</select>':
        '<input aria-label="'+label+'" data-trait="'+i+'" type="range" min="0" max="63" value="'+values[i]+'">'
      const number=group==='Build'?'<output aria-hidden="true">'+values[i]+'</output>':''
      return '<div class="dnaRow"><span>'+label+'</span>'+input+number+
        button('lock'+i,locks.has(i)?'◆':'◇','Toggle lock for '+label)+button('vary'+i,'⤨','Randomize '+label)+button('zero'+i,'↺','Reset '+label)+'</div>'
    }).join('')
    box.querySelector('[data-edit=undo]').disabled=!undo.length
    box.querySelector('[data-edit=redo]').disabled=!redo.length
  }
  const viewGroup=()=>fitting.setView(group!=='Look'&&group!=='Build')
  find('editBody').onclick=()=>{
    box.hidden=false
    if(!app.dna)change(initial)
    viewGroup()
    render()
  }
  body.onchange=()=>{
    const name=body.value
    change(changeBuild(current(),name,locks))
    fitting.setView(false)
    render()
    note.textContent=buildFields.some(i=>locks.has(i))?'Applied '+name+' to unlocked build controls.':'Applied '+name+'. Face and clothing kept.'
  }
  fitting.refreshEditor=render
  const stage=find('dnaStage')
  const preview=()=>{
    fitting.stage=stage.selectedIndex-1
    fitting.force=fitting.dirty=true
    note.textContent=fitting.stage<0?'Healthy preview.':'Preview only. Your survivor starts healthy.'
  }
  stage.onchange=preview
  fitting.stage=-1
  find('faceView').onclick=()=>fitting.setView(true)
  find('bodyView').onclick=()=>fitting.setView(false)
  find('studioLight').oninput=e=>{
    fitting.key.intensity=2.45*Number(e.target.value)
    fitting.force=true
  }
  find('dnaAmount').oninput=e=>find('dnaPercent').textContent=e.target.value+'%'
  panel.oninput=e=>{
    const i=Number(e.target.dataset.trait),data=decodeDNA(current())
    data.values[i]=Number(e.target.value)
    if(i===37)data.values[underwearField]=0
    change(encodeDNA(data),!gesture)
    if(i===37)showLayer(data.values)
    if(group==='Build'){
      e.target.nextElementSibling.value=e.target.value
      showType(data.values)
    }
    gesture=true
    box.querySelector('[data-edit=undo]').disabled=false
    box.querySelector('[data-edit=redo]').disabled=true
  }
  panel.onfocusout=()=>{gesture=false}
  panel.onchange=e=>{
    gesture=false
    if(['21','23'].includes(e.target.dataset.trait))render()
  }
  box.onclick=e=>{
    const action=e.target.closest('button')?.dataset.edit
    if(!action)return
    const i=Number(action.match(/\d+/)?.[0])
    if(action==='done'){box.hidden=true;stage.selectedIndex=0;preview();fitting.setView(false);return}
    if(action==='export'){
      if(!app.dna){note.textContent='Create a survivor before exporting.';return}
      code.value=app.outfit+'.'+app.dna;code.select()
      note.textContent='Copy this code to keep the rig, traits and clothing.'
      return
    }
    if(action==='import'){
      const data=parseSurvivor(code.value,app.outfit,[...find('outfit').options].map(o=>o.value))
      if(!data){note.textContent='Invalid survivor code.';return}
      change(data.dna,true,data.outfit)
    }else if(action==='outfit'||action==='underwear'){
      const data=decodeDNA(current()),underwear=action==='underwear'
      if(underwear||app.dna&&data.values[underwearField]){
        data.values[underwearField]=Number(underwear)
        change(encodeDNA(data))
        note.textContent=underwear?'Choose Outfit to put your clothes back on.':'Outfit restored.'
      }
      if(underwear&&group!=='Build'){
        group='Build'
        fitting.setView(false)
      }
    }else if(action==='original')change(undefined)
    else if(action==='undo'||action==='redo'){
      const backwards=action==='undo',stack=backwards?undo:redo
      if(stack.length){
        push(backwards?redo:undo,{dna:app.dna,outfit:app.outfit})
        const {dna,outfit}=stack.pop()
        change(dna,false,outfit)
      }
    }else if(Object.hasOwn(groups,action)){
      group=action
      viewGroup()
    }else if(action.startsWith('lock')){
      if(locks.has(i))locks.delete(i)
      else locks.add(i)
    }else if(action==='reset'||action.startsWith('zero')){
      const data=decodeDNA(current()),base=decodeDNA(initial)
      for(const j of action==='reset'?groups[group]:[i]){
        data.values[j]=base.values[j]
        if(j===37)data.seed=base.seed
      }
      change(encodeDNA(data))
    }else{
      const indices=action==='roll'?all:action==='shuffle'?groups[group]:[i]
      change(varyDNA(current(),seed(),find('dnaPreset').value,indices,locks,Number(find('dnaAmount').value)/100))
    }
    render()
  }
}
