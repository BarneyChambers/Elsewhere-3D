import {captureScene} from './scene-report.js'

// Keep the normal support report unchanged. Only explicitly opted-in,
// paused, local sessions can preview a reproducible gameplay snapshot.
export function sceneTools(app,search=globalThis.location?.search||''){
  if(!app.dragOnly||!app.game?.ready||app.playing||app.online||app.game.serverReplica||
    new URLSearchParams(search).get('inspect')!=='on')return ''
  return '<details class="dataGuide" id="sceneTools"><summary>Scene inspection</summary>'+
    '<p>Use a test world. The scene includes its seed, exact position, camera, clock and nearby infected. It stays separate from the support report.</p>'+
    '<button type="button" class="button" id="previewScene">Preview scene</button>'+
    '<p role="status" class="note" id="sceneStatus"></p><div id="scenePreview" hidden>'+
    '<textarea readonly id="sceneBody" aria-label="Scene file preview"></textarea>'+
    '<div class="actions"><button type="button" class="button" id="saveScene">Save scene</button></div></div></details>'
}

export function bindSceneTools(app,panel){
  const find=id=>panel.querySelector('#'+id)
  if(!find('sceneTools'))return
  const box=find('scenePreview'),body=find('sceneBody'),status=find('sceneStatus')
  find('previewScene').onclick=()=>{
    try{
      if(!sceneTools(app))throw Error('Pause a solo test before capturing.')
      body.value=captureScene(app.game,app.view,globalThis.GAME_FILES?.release)
      box.hidden=false
      status.textContent='Review this file before sharing it. It cannot restore a saved survivor.'
      body.focus()
      body.setSelectionRange(0,0)
      body.scrollTop=0
    }catch(error){
      box.hidden=true
      body.value=''
      status.textContent=error.message
    }
  }
  find('saveScene').onclick=()=>{
    if(box.hidden||!body.value)return
    let url
    try{
      const a=document.createElement('a')
      url=URL.createObjectURL(new Blob([body.value],{type:'application/json'}))
      a.href=url
      a.download='Elsewhere-scene.json'
      a.click()
      status.textContent='Check downloads for Elsewhere-scene.json.'
    }catch{
      body.select()
      status.textContent='Download unavailable. Copy the selected scene instead.'
    }finally{
      if(url)setTimeout(()=>URL.revokeObjectURL(url),30000)
    }
  }
}
