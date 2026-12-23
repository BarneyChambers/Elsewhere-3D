import {mainMenu,update,$} from './hud.js'
import {esc,identifier} from './icons.js'
import {downloadJSON,downloadNotice} from './browser-actions.js'
import {importName,localStamp,worldTime} from './save-status.js'
import {backupFilename} from './saves.js'
import {modes} from './play-glossary.js'
import {panelRequest,backupBody,exportProblem,openRun,deleteRun,readBackup,validateLocalRun} from './run-session.js'

// Keep selection, file IO and save ownership outside input dispatch.
// Each operation checks its original panel before applying an async result.

export async function prepareSaves(app){
  const previous=app.saved
  try{
    for(const entry of await app.records.list()){
      try{
        const last=validateLocalRun(await app.records.get(entry),entry.seed)
        if((!app.game||app.game.dead)&&!app.loading&&app.saved===previous){
          app.saved=last;mainMenu(last,app.settings)
        }
        break
      }catch{app.saveWarning=true}
    }
  }catch{app.saveWarning=true}
}

export async function showSaves(app,notice=''){
  const current=panelRequest(app)
  let entries
  try{entries=await app.records.list()}
  catch(error){
    if(!current())return
    app.show('importFailed','Saved games unavailable. Check storage access and try again. '+error.message)
    return
  }
  if(!current())return
  app.saveNotice=notice
  app.show('saves',entries)
}

export async function removeSurvivor(app){
  const {entry}=app.data
  app.opening=true
  let message
  try{
    try{
      await deleteRun(app.records,entry)
      message='Deleted the selected survivor from this browser.'
    }catch(error){message=error.message}
    app.saved=null
    await prepareSaves(app)
    await showSaves(app,message)
  }finally{app.opening=false}
}

export async function openSelection(app,id){
  const opening=app.opening={}
  try{await continueRun(app,id)}
  finally{if(app.opening===opening)app.opening=false}
}

export async function continueRun(app,id){
  const current=panelRequest(app)
  let result
  try{result=await openRun(app.records,id)}
  catch(error){
    if(current())await showSaves(app,'Could not open that survivor. '+error.message)
    return
  }
  const {saved,release,degraded,changed,omittedTrail}=result
  if(!current()){release?.();return}
  if(!release){
    app.show('runCopy',{saved,seed:saved.seed,locked:true,degraded,changed,omittedTrail})
    return
  }
  await app.start({seed:saved.seed,mode:saved.mode,nonce:saved.nonce,saved,release})
}

export async function saveAndQuit(app){
  if(app.game?.benchmark){app.home();return}
  app.show('saving')
  const current=panelRequest(app),saved=await app.save()
  if(!current())return
  if(saved){
    const list=app.online?.durable&&app.online.host
    const savedRun=!app.online&&app.saved
    app.home()
    if(savedRun){
      clearTimeout(app.menuNotice)
      update('messages','<span class="save-confirmation"><strong>Saved on this device</strong> · '+
        esc(localStamp(savedRun.savedAt))+'<br>'+identifier(savedRun.town)+' · '+
        esc(modes[savedRun.mode][0])+' · '+worldTime(savedRun)+'</span>')
      app.menuNotice=setTimeout(()=>{if(!app.game&&!app.panelId)update('messages','')},5500)
    }
    if(list)app.lobby()
  }else{
    if(app.online)app.saveProblem=app.online.saveProblem||'The world server did not confirm the save.'
    app.show('saveFailed')
  }
}

export async function exportSurvivor(app,selected,current){
  const leave=app.panelId==='leaveWorld'&&$('panel').querySelector('[data-do="quit"]')
  if(leave)leave.disabled=true
  app.exportStatus('Preparing your backup…')
  try{
    const source=selected||app.game||app.saved
    const name=backupFilename(source)
    const label=source.town+' · '+modes[source.mode][0]+' · '+worldTime(source)
    const data=await backupBody(app,selected,current)
    if(current()&&data)app.exportStatus(label+' · '+downloadNotice(downloadJSON(document,data,name),name))
  }catch(error){if(current())app.exportStatus(exportProblem(error))}
  finally{if(leave&&current())leave.disabled=false}
}

export async function importSurvivor(app,e){
  const file=e.target.files[0]
  if(!file)return
  e.target.value=''
  const fileOrigin=app.fileOrigin('import'),name=importName(file)
  const current=panelRequest(app)
  try{
    const data=await readBackup(file,current)
    if(current())app.show('runCopy',{...data,fileOrigin,name})
  }catch(e){if(current())app.show('importFailed',{fileOrigin,name,problem:e.message})}
}
