import {mainMenu,update,$} from './hud.js'
import {esc,identifier} from './icons.js'
import {downloadJSON,downloadNotice} from './browser-actions.js'
import {importName,localStamp,worldTime} from './save-status.js'
import {backupFilename,runId} from './saves.js'
import {modes} from './play-glossary.js'
import {panelRequest,backupBody,exportProblem,openRun,deleteRun,readBackup,readCheckpoint,earlierCheckpoint,confirmCheckpoint} from './run-session.js'

// Keep selection, file IO and save ownership outside input dispatch.
// Each operation checks its original panel before applying an async result.

export async function prepareSaves(app){
  // Startup and recovery can both be looking for the next survivor.
  // Only the latest refresh may choose Continue or report read errors.
  const previous=app.saved,request=app.saveRefresh={}
  const current=()=>app.saveRefresh===request&&(!app.game||app.game.dead)&&!app.loading&&app.saved===previous
  try{
    for(const entry of await app.records.list()){
      if(!current())return
      try{
        const {saved:last,recovery}=await readCheckpoint(app.records,entry)
        if(!current())return
        if(recovery||entry.degraded)app.saveWarning=true
        app.saved=last;mainMenu(last,app.settings)
        return
      }catch{if(current())app.saveWarning=true}
    }
  }catch{if(current())app.saveWarning=true}
}

export async function showSaves(app,notice='',stopped){
  const current=panelRequest(app)
  let entries
  try{entries=await app.records.list()}
  catch(error){
    if(!current())return
    app.show('importFailed','Saved games unavailable. Check storage access and try again. '+error.message)
    return
  }
  if(!current())return
  const failed=stopped&&entries.find(e=>e.id===stopped)
  if(failed&&!failed.degraded&&failed.others?.some(e=>e.at<failed.at))failed.stopped=true
  app.saveNotice=[notice,app.records.degraded?'One save location is unavailable. This list may be incomplete. Retry before deleting a survivor.':'',
    app.records.unreadable?'Some local checkpoints could not be read. Keep the originals and try an exported backup.':''].filter(Boolean).join(' ')
  app.show('saves',entries)
}

export async function recoverSaves(app){
  if(app.panelId!=='error'||app.data?.room||app.online)return
  const g=app.game
  const id=g&&g===app.failedRun&&!g.dead&&!g.benchmark&&app.data?.checkpoint&&runId(g)
  const pending=app.lastWrite
  app.home()
  const current=panelRequest(app)
  await Promise.resolve(pending).catch(()=>{})
  if(current())await showSaves(app,'',id)
}

export async function reviewEarlier(app,index,locks){
  if(app.panelId!=='saves'||!app.data[index]?.stopped)return
  const current=panelRequest(app)
  try{
    const result=await earlierCheckpoint(app.records,app.data[index],locks)
    if(!current())return
    const fileOrigin=app.fileOrigin?.('earlierRun:'+index)
    app.show('runCopy',{...result,seed:result.saved.seed,locked:true,fileOrigin})
  }catch(error){if(current())app.exportStatus(error.message)}
}

export async function recoveryReady(app,current=panelRequest(app),locks){
  if(app.panelId!=='runCopy'||!app.data?.locked)return true
  app.exportStatus('Checking this checkpoint…')
  return previewReady(app,app.data,current,locks)
}

async function previewReady(app,preview,current,locks){
  try{
    if(preview.stopped)await earlierCheckpoint(app.records,preview.stopped,locks,preview)
    else await confirmCheckpoint(app.records,preview)
    return current()
  }catch(error){
    if(current())app.exportStatus(error.message)
    return false
  }
}

export async function removeSurvivor(app){
  if(app.panelId!=='confirmDelete'||!app.data?.entry)return
  const {entry}=app.data
  const current=panelRequest(app),opening=app.opening={}
  let message
  try{
    try{
      await deleteRun(app.records,entry)
      message='Deleted the selected survivor from this browser.'
    }catch(error){message=error.message}
    if(!current())return
    app.saved=null
    await prepareSaves(app)
    if(current())await showSaves(app,message)
  }finally{if(app.opening===opening)app.opening=false}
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
  const {saved,release}=result
  if(!current()){release?.();return}
  if(!release){
    const index=app.panelId==='saves'?app.data.findIndex(e=>e.id===id):-1
    const fileOrigin=index>=0?app.fileOrigin?.('loadRun:'+index):undefined
    app.show('runCopy',{...result,seed:saved.seed,locked:true,fileOrigin})
    return
  }
  await app.start({seed:saved.seed,mode:saved.mode,nonce:saved.nonce,saved,release})
}

// A saved row can outlive another tab's commit or death. Never substitute
// an older, conflicting or newly saved version for the selected download.
export async function archiveSelection(app,index){
  const list=app.data,entry=list?.[index]
  if(app.panelId!=='saves'||!entry)return
  const current=panelRequest(app)
  try{
    const latest=(await app.records.list(entry.id)).find(row=>row.id===entry.id)
    if(!current())return
    if(!latest||latest.at!==entry.at||latest.degraded&&!entry.degraded){
      app.exportStatus('Saved games changed. Reopen the list and choose again.')
      return
    }
    const result=await readCheckpoint(app.records,latest)
    if(!current())return
    if(result.recovery){
      const fileOrigin=app.fileOrigin?.('archive:'+index)
      app.show('runCopy',{...result,seed:result.saved.seed,locked:true,fileOrigin})
      return
    }
    await exportSurvivor(app,result.saved,current,result)
  }catch(error){
    if(current()&&app.data===list)app.exportStatus(exportProblem(error))
  }
}

export function otherCheckpoint(app){
  const {choices,choice=0}=app.data||{}
  if(app.panelId!=='runCopy'||!choices?.length)return
  const next=(choice+1)%choices.length
  app.show('runCopy',{...app.data,...choices[next],choice:next})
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
        esc(modes[savedRun.mode][0])+' · '+worldTime(savedRun)+
        (app.singleCopy?'<br>Only one local copy. Export a backup from Saved games.':'')+'</span>')
      app.menuNotice=setTimeout(()=>{if(!app.game&&!app.panelId)update('messages','')},5500)
    }
    if(list)app.lobby()
  }else{
    if(app.online)app.saveProblem=app.online.saveProblem||'The world server did not confirm the save.'
    app.show('saveFailed')
  }
}

export async function exportSurvivor(app,selected,current,review){
  if(!current())return
  const preview=review||(app.panelId==='exportReview'||app.panelId==='runCopy'&&app.data?.locked?app.data:null)
  if(preview&&preview.saved!==selected){
    app.exportStatus('The selection changed. Reopen Saved games and choose again.')
    return
  }
  const leave=app.panelId==='leaveWorld'&&$('panel').querySelector('[data-do="quit"]')
  if(leave)leave.disabled=true
  app.exportStatus('Preparing your backup…')
  try{
    const source=selected||app.game||app.saved
    const name=backupFilename(source,Date.now(),preview?.choices)
    const label=source.town+' · '+modes[source.mode][0]+' · '+worldTime(source)
    const data=await backupBody(app,selected,current)
    // Encoding and verifying a large file can take time. Check the local
    // source after that work, immediately before offering the download.
    if(!current()||!data)return
    if(preview&&!await previewReady(app,preview,current))return
    if(current()){
      const size=data.length>1024*512?(new Blob([data]).size/1048576).toFixed(2)+' MiB · ':''
      app.exportStatus(label+' · Backup checked · '+size+downloadNotice(downloadJSON(document,data,name),name))
    }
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
