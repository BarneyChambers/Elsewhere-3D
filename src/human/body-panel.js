import {bodyControls} from './creator.js'
import {defaults} from './humanoit/parameters.js'
import {builds,bodySession,bodyFitter} from './body-studio.js'
import {faceControls} from './humanoit/face.js'
import {readProject} from './humanoit/project.js'

const groups=[...new Set(bodyControls.map(c=>c.group))]
const controls=[...bodyControls,{id:'age',label:'Age',group:'Body',min:18,max:90,step:1}]
const faceGroups=[...new Set(faceControls.map(c=>c.group))]
const byId=new Map([...controls,...faceControls].map(c=>[c.id,c]))

// Small mirrored pattern pieces in the same proportions as the presets.
function figure({shoulders=0,frame=0,fullness=0,waist=0,hips=0,muscle=0,legLength=0}){
  const s=9+shoulders*.045+frame*.021+muscle*.014
  const w=5.6+waist*.043+fullness*.021
  const h=7.4+hips*.036+fullness*.017
  const y=32-legLength*.044
  const path='M0 8 H2.6 L3 10 '+s+' 12 Q'+(s+1)+' 13 '+(s+2)+' 18 L'+(h+5)+' 31 '+
    (h+2)+' 32 '+(s-1)+' 18 '+w+' 23 '+h+' '+y+' L'+(h-1)+' 44 6 57 7 60 H2 L1 '+(y+6)+' 0 '+(y+2)+' Z'
  return '<svg aria-hidden="true" viewBox="-20 0 40 61" fill="currentColor"><ellipse cx="0" cy="5" rx="4" ry="5"/>'+
    '<path d="'+path+'"/><path transform="scale(-1 1)" d="'+path+'"/></svg>'
}

export const bodyEntry='<button type="button" class="bodyEntry" data-sculpt="humanoit">'+
  '<span class="buildMark">'+figure(builds.Lean)+figure(builds.Strong)+figure(builds.Curvy)+'</span>'+
  '<span>Humanoit<small>6 builds · 29 body controls</small></span><b>Shape body&nbsp; ›</b></button>'
export const faceEntry='<button type="button" class="bodyEntry" data-sculpt="humanoit">'+
  '<span class="buildMark"><svg viewBox="0 0 36 42" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">'+
  '<path d="M18 2 Q3 2 4 17 L6 29 13 38 Q18 41 23 38 L30 29 32 17 Q33 2 18 2 M8 17 L12 16 16 18 15 25 19 26 M20 18 L24 16 28 17 M13 31 Q18 33 23 31"/>'+
  '<path d="M10 20 H14 M22 20 H26" stroke="#ffd588" stroke-width="3"/></svg></span>'+
  '<span>Humanoit<small>37 facial controls</small></span><b>Shape face&nbsp; ›</b></button>'
const buttons=Object.entries(builds).map(([name,recipe])=>
  '<button type="button" data-figure="'+name+'" aria-pressed="false">'+figure(recipe)+'<span>'+name+'</span></button>').join('')
const unit=id=>id==='height'?' cm':id==='age'?' yr':''
const format=(id,v)=>v+unit(id)
const progress=(c,v)=>100*(v-c.min)/(c.max-c.min)+'%'
function slider(c,v){
  const {id,min,max,label}=c
  return '<div class="sculptField"><label><span>'+label+'</span>'+
    '<input type="range" data-body="'+id+'" aria-label="'+label+'" aria-valuetext="'+format(id,v)+'" min="'+min+
    '" max="'+max+'" step="'+(c.metric?.1:1)+'" value="'+v+'" style="--progress:'+progress(c,v)+'"></label>'+
    '<input class="sculptNumber" type="text" inputmode="'+(c.metric?'decimal':'numeric')+'" data-body-value="'+id+
    '" aria-label="'+label+(c.metric?' in centimetres':id==='age'?' in years':' value')+'" value="'+format(id,v)+'" maxlength="9">'+
    '<button type="button" data-restore-body="'+id+'" aria-label="Reset '+label+'">↺</button></div>'
}

export function mountBodyPanel({fitting,stage,read,write,getDraft,report}){
  let bank,fitter,state,root,face=false,group='Body',faceGroup='Proportions',query=''
  // Draft profiles are immutable. The draft already bounds the undo stack.
  // A WeakMap lets undo/redo restore exact controls without saving editor data.
  const sessions=new WeakMap()
  function sync(){
    const profile=getDraft().profile
    if(bank!==fitting.library.core){
      bank=fitting.library.core
      fitter=bodyFitter(bank)
    }
    state=sessions.get(profile)
    if(!state||state.bank!==bank){
      const session=bodySession(read(),fitter)
      state={session,values:session.initial,bank}
      sessions.set(profile,state)
    }
  }
  function apply(values,gesture){
    write(state.session.edit(values),gesture)
    state={...state,values}
    sessions.set(getDraft().profile,state)
    highlight()
  }
  function highlight(){
    for(const b of root.querySelectorAll('[data-figure]')){
      const preset=builds[b.dataset.figure]
      const selected=bodyControls.every(({id,metric})=>metric||state.values[id]===(preset[id]??0))
      b.setAttribute('aria-pressed',String(selected))
    }
  }
  function matches(){
    return (face?faceControls:controls).filter(c=>(c.group+' '+c.id+' '+c.label).toLowerCase().includes(query))
  }
  function populate(){
    const active=face?faceGroup:group
    for(const b of root.querySelectorAll('[data-zone]'))b.setAttribute('aria-pressed',String(b.dataset.zone===active))
    const rows=matches().filter(c=>query||c.group===active)
    root.querySelector('.buildRows').innerHTML=rows.map(c=>slider(c,state.values[c.id])).join('')||
      '<p>No matching controls in this section.</p>'
    highlight()
  }
  function update(id,value,gesture){
    const c=byId.get(id)
    apply({...state.values,[id]:value},gesture)
    const el=root.querySelector('[data-body="'+id+'"]')
    el.value=value
    el.style.setProperty('--progress',progress(c,value))
    el.setAttribute('aria-valuetext',format(id,value))
    root.querySelector('[data-body-value="'+id+'"]').value=format(id,value)
  }
  function preview(){
    const current=root.querySelector('[data-infection]')
    current.value=String(stage.selectedIndex)
    current.classList.toggle('infected',stage.selectedIndex>0)
  }
  function render(el,portrait,search){
    sync()
    face=portrait
    query=search.trim().toLowerCase()
    const area=face?'Face':'Body'
    el.innerHTML='<section class="humanoitPanel" aria-label="Humanoit '+area+' editor">'+
      '<div class="buildHeading"><button type="button" data-sculpt="humanoit">‹ '+area+'</button><strong>Humanoit</strong>'+
      '<output id="standingHeight" aria-label="Standing height"></output></div>'+
      (face?'':'<div class="buildChoices" role="group" aria-label="Build presets">'+buttons+'</div>')+
      '<div class="buildActions"><label>Preview <select data-infection aria-label="Body preview">'+
      [...stage.options].map((o,i)=>'<option value="'+i+'">'+(i?'Zombie '+o.textContent.split(' ').at(-1):'Survivor')+'</option>').join('')+
      '</select></label><button type="button" data-project="open">Import .humanoit</button>'+
      '<input type="file" data-project-file accept=".humanoit,.json" aria-label="Humanoit project" hidden></div>'+
      '<div class="projectNote" hidden><p role="status"></p>'+
      '<button type="button" data-project="apply" hidden>Apply settings</button>'+
      '<button type="button" data-project="cancel">Cancel</button></div>'+
      '<div class="buildZones'+(face?' faceZones':'')+'" role="group" aria-label="'+area+' region">'+(face?faceGroups:groups).map(g=>
        '<button type="button" data-zone="'+g+'">'+(g==='Body'?'Build':g)+'</button>').join('')+'</div>'+
      '<div class="buildRows"></div></section>'
    root=el.firstElementChild
    if(query)for(const row of root.querySelectorAll('.buildChoices,.buildActions,.buildZones'))row.hidden=true
    const picker=root.querySelector('[data-project-file]'),note=root.querySelector('.projectNote')
    const submit=note.querySelector('[data-project="apply"]')
    let pending,requested
    const dismiss=()=>{
      requested=pending=null
      note.hidden=true
      picker.value=''
    }
    picker.onchange=async()=>{
      const request=requested={},before=getDraft().profile
      pending=null
      submit.hidden=true
      note.hidden=false
      const message=note.querySelector('p')
      message.textContent='Reading local project…'
      try{
        const result=await readProject(picker.files[0],state.values.height)
        if(!picker.isConnected||request!==requested)return
        if(before!==getDraft()?.profile)throw Error('The character changed. Select the project again.')
        pending={...result,before}
        const {bodyCount,faceCount,engine,values}=result
        message.textContent=engine+' · '+bodyCount+' body · '+faceCount+' face'+
          (values.age?' · Age '+values.age:'')+'. Keeps your outfit, hair and colours. No meshes or attachments.'
        submit.hidden=false
      }catch(error){
        if(picker.isConnected&&request===requested)message.textContent=error.message
      }finally{if(request===requested)picker.value=''}
    }
    preview()
    populate()
    root.oninput=e=>{
      const id=e.target.dataset.body
      if(id)update(id,Number(e.target.value),'body:'+id)
    }
    root.onfocusin=e=>{if(e.target.dataset.bodyValue)e.target.select()}
    root.onkeydown=e=>{
      const input=e.target,id=input.dataset.bodyValue
      if(!id||!['Enter','Escape'].includes(e.key))return
      e.stopPropagation()
      e.preventDefault()
      if(e.key==='Escape')input.value=format(id,state.values[id])
      input.blur()
    }
    root.onchange=e=>{
      const input=e.target,id=input.dataset.bodyValue
      if(input.hasAttribute('data-infection')){
        stage.selectedIndex=Number(input.value)
        stage.dispatchEvent(new Event('change',{bubbles:true}))
        preview()
      }
      if(!id)return
      const c=byId.get(id)
      const text=input.value.trim().replace(',','.').replace(/\s*(?:cm|yr)$/i,'')
      const v=Number(text)
      if(!text||!Number.isFinite(v)||v<c.min||v>c.max||!Number.isInteger(v*(c.metric?10:1))){
        input.value=format(id,state.values[id])
        report('Enter '+c.min+' to '+c.max+unit(id)+'.')
      }else if(v!==state.values[id])update(id,v)
      else input.value=format(id,v)
    }
    root.onclick=e=>{
      const b=e.target.closest('button')
      if(!b||b.dataset.sculpt)return
      e.stopPropagation()
      const {zone,figure,restoreBody,project}=b.dataset
      if(project==='open')picker.click()
      else if(project==='cancel')dismiss()
      else if(project==='apply'&&pending){
        if(getDraft().profile!==pending.before)report('Character changed. Select the project again.')
        else{
          apply({...state.values,...pending.values})
          populate()
          report('Humanoit settings applied. Undo to revert.')
        }
        dismiss()
      }else if(zone){
        if(face)faceGroup=zone
        else group=zone
        populate()
      }else if(figure){
        apply({...state.values,...defaults,...builds[figure],height:state.values.height})
        populate()
      }else if(restoreBody)update(restoreBody,state.session.initial[restoreBody])
    }
  }
  return {render,reset(){
    const next={...state.values}
    for(const {id} of matches())next[id]=state.session.initial[id]
    apply(next)
  },refresh(){sync();populate()},
  clear(){root=state=bank=fitter=null;group='Body';faceGroup='Proportions'}}
}
