// Inserted in the bundled 2D viewer only. When exported and opened as a
// separate document, all controls and standalone operations remain native.
if(window.parent!==window){
  const sendView=()=>window.parent.postMessage({source:'elsewhere-atlas',generator:GENERATOR_ID,seed:state.seed,x:state.x,y:state.y,z:state.z,
    journey:journey?.p||null,plan:journey?.legs||journey?.roadbook?journey:null,mode:travelMode},'*')
  const marker=document.createElement('div'),target=document.createElement('div')
  marker.style.cssText='position:absolute;left:0;top:0;pointer-events:none;width:17px;height:17px;background:#146f77;border:2px solid white;box-shadow:0 0 0 2px #153f4d,0 2px 8px #0005;clip-path:polygon(50% 0,100% 100%,50% 78%,0 100%);z-index:1'
  target.style.cssText='box-sizing:border-box;position:absolute;left:50%;top:50%;pointer-events:none;width:23px;height:23px;transform:translate(-50%,-50%);border:2px solid #d3541b;border-radius:50%;box-shadow:0 0 0 2px #fffc,inset 0 0 0 1px #fffc;z-index:1'
  marker.hidden=true
  vp.insertBefore(marker,map.nextSibling)
  vp.insertBefore(target,map.nextSibling)
  let previous='',previousTrip
  const place=()=>{
    const p=worldProgress?.p
    marker.hidden=!(worldProgress?.seed===state.seed&&p)
    if(!marker.hidden){
      const [x,z]=screen(p)
      marker.style.transform='translate('+x+'px,'+z+'px) translate(-50%,-50%) rotate('+(worldProgress.camYaw||0)+'rad)'
    }
  }
  setInterval(()=>{
    const key=[state.seed,state.x,state.y,state.z,travelMode,map.clientWidth,map.clientHeight].join('/')
    if(previous!==key||previousTrip!==journey){previous=key;previousTrip=journey;sendView();place()}
  },105)
  addEventListener('message',e=>{
    if(e.source!==window.parent||e.data?.source!=='elsewhere-game'||e.data.generator!==GENERATOR_ID)return
    if(e.data.action==='view')sendView()
    if(e.data.action==='progress'&&e.data.seed===state.seed){worldProgress=e.data.progress;place()}
    if(e.data.action==='focus')jumpTo(e.data.x,e.data.y,17.4)
  })
  const closeKeys=(window.frameElement?.dataset.closeKeys||'KeyN').split(' ')
  addEventListener('keydown',event=>{
    if(document.getElementById('share-view')?.open||event.isComposing||event.ctrlKey||event.altKey||event.metaKey)return
    if(event.target?.matches?.('input,textarea,select,[contenteditable]')||routeMode||active)return
    const close=event.key==='Escape'||closeKeys.includes(event.code)||event.shiftKey&&closeKeys.includes('Shift+'+event.code)
    if(!close||event.repeat)return
    event.preventDefault()
    event.stopImmediatePropagation()
    window.parent.postMessage({source:'elsewhere-close'},'*')
  },true)
}

