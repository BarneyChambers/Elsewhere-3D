import {fields,groups,profiles,generateDNA,encodeDNA,decodeDNA,varyDNA,cuts,pickIndex} from './dna.js'
import {presets} from './catalogue.js'
import {validDNA} from '../dna-format.mjs'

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
  <div class="dnaTabs">${Object.keys(groups).map(k=>button(k,k)).join('')}</div>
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
  const change=(dna,record=true)=>{
    if(record&&app.dna!==dna){push(undo,app.dna);redo.length=0}
    app.dna=dna
    fitting.dirty=true
    fitting.force=true
    note.textContent=dna?'Changes apply to this new survivor.':'Original rig selected.'
    code.value=''
  }
  const render=()=>{
    const {values}=decodeDNA(current())
    for(const b of box.querySelectorAll('.dnaTabs button'))b.setAttribute('aria-pressed',String(b.dataset.edit===group))
    panel.innerHTML=groups[group].filter(i=>app.outfit!=='female-mechanic'||i!==23&&i!==31).map(i=>{
      const label=fields[i]
      const input=i===37?'<select aria-label="Clothing" data-trait="37">'+cuts.map((n,j)=>
        '<option value="'+Math.floor((j+.5)*64/cuts.length)+'" '+(pickIndex(values[i],cuts.length)===j?'selected':'')+'>'+presets[n-1].name+'</option>').join('')+'</select>':
        '<input aria-label="'+label+'" data-trait="'+i+'" type="range" min="0" max="63" value="'+values[i]+'">'
      return '<div class="dnaRow"><span>'+label+'</span>'+input+
        button('lock'+i,locks.has(i)?'◆':'◇','Toggle lock for '+label)+button('vary'+i,'⤨','Randomize '+label)+button('zero'+i,'↺','Reset '+label)+'</div>'
    }).join('')
    box.querySelector('[data-edit=undo]').disabled=!undo.length
    box.querySelector('[data-edit=redo]').disabled=!redo.length
  }
  const view=close=>{
    fitting.close=close
    fitting.zoom=1
    fitting.pan=0
    fitting.yaw=close?-.12:-.43
    fitting.force=true
  }
  find('editBody').onclick=()=>{
    box.hidden=false
    if(!app.dna)change(initial)
    view(false)
    render()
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
  find('faceView').onclick=()=>view(true)
  find('bodyView').onclick=()=>view(false)
  find('studioLight').oninput=e=>{
    fitting.key.intensity=2.45*Number(e.target.value)
    fitting.force=true
  }
  find('dnaAmount').oninput=e=>find('dnaPercent').textContent=e.target.value+'%'
  panel.oninput=e=>{
    const i=Number(e.target.dataset.trait),data=decodeDNA(current())
    data.values[i]=Number(e.target.value)
    change(encodeDNA(data),!gesture)
    gesture=true
    box.querySelector('[data-edit=undo]').disabled=false
    box.querySelector('[data-edit=redo]').disabled=true
  }
  panel.onchange=panel.onfocusout=()=>{gesture=false}
  box.onclick=e=>{
    const action=e.target.closest('button')?.dataset.edit
    if(!action)return
    const i=Number(action.match(/\d+/)?.[0])
    if(action==='done'){box.hidden=true;stage.selectedIndex=0;preview();view(false);return}
    if(action==='export'){
      if(!app.dna){note.textContent='Create a survivor before exporting.';return}
      code.value=app.outfit+'.'+app.dna;code.select()
      note.textContent='Copy this code to keep the rig, traits and clothing.'
      return
    }
    if(action==='import'){
      const parts=code.value.trim().split('.')
      const dna=parts.pop(),rig=parts[0]??app.outfit
      if(!validDNA(dna)||parts.length>1||![...find('outfit').options].some(o=>o.value===rig)){
        note.textContent='Invalid survivor code.'
        return
      }
      if(app.outfit!==rig){
        find('outfit').value=app.outfit=rig
        fitting.load(rig)
      }
      change(dna)
    }else if(action==='original')change(undefined)
    else if(action==='undo'||action==='redo'){
      const backwards=action==='undo',stack=backwards?undo:redo
      if(stack.length){push(backwards?redo:undo,app.dna);change(stack.pop(),false)}
    }else if(Object.hasOwn(groups,action)){
      group=action
      view(!['Look','Build'].includes(group))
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
