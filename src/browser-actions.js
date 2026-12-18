// Trigger downloads only from a player action. A successful click is not
// confirmation that the browser wrote a file. Keep the source until the
// page has had time to read it, even if the click throws.
export function downloadJSON(doc,text,name){
  let url,link
  try{
    link=doc.createElement('a')
    link.href=url=URL.createObjectURL(new Blob([text],{type:'application/json'}))
    link.download=name
    link.hidden=true
    doc.body?.append(link)
    link.click()
    return true
  }catch{return false}
  finally{
    link?.remove?.()
    if(url)setTimeout(()=>URL.revokeObjectURL(url),30000)
  }
}

export function downloadNotice(sent,name){
  return sent?'Check downloads for '+name+'. If it is missing, allow downloads and try again.':
    'Download unavailable. Allow downloads in this browser and try again. Your work is unchanged.'
}

// These permission prompts can outlive the screen that started them.
async function bounded(request){
  let timer
  try{
    const limit=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Request expired')),5000)})
    return await Promise.race([request,limit])
  }finally{clearTimeout(timer)}
}

const copies=new WeakMap()
export async function copyText(field,note,success,browser=globalThis.navigator){
  if(!field?.value||!note)return
  const task={},value=field.value
  copies.set(field,task)
  const current=()=>copies.get(field)===task&&field.isConnected&&note.isConnected&&field.value===value
  try{
    await bounded(browser.clipboard.writeText(value))
    if(current())note.textContent=success
  }catch{
    if(!current())return
    note.textContent='Use Copy or press Ctrl+C or ⌘C on the selected text.'
    let target=field
    if(typeof field.select!=='function'){
      // A guest selector holds several different private invitations.
      // Expose only the selected one and keep it out of translated text.
      target=field.ownerDocument.createElement('input')
      target.readOnly=true
      target.value=value
      target.spellcheck=false
      target.translate=false
      target.dir='ltr'
      target.setAttribute('aria-label','Private invitation to copy')
      note.append(target)
    }
    target.focus()
    target.select()
  }finally{if(copies.get(field)===task)copies.delete(field)}
}

export async function fullscreen(doc){
  const exit=!!doc.fullscreenElement
  try{
    await bounded(exit?doc.exitFullscreen():doc.documentElement.requestFullscreen())
    if(!!doc.fullscreenElement!==exit)return ''
  }catch{/* Windowed play stays available. */}
  return exit?'Could not leave fullscreen. Press Escape or try the fullscreen button again.':
    'Fullscreen unavailable. Retry with the fullscreen button or stay in this window.'
}
