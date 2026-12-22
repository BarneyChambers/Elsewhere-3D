// Inserted in the bundled 2D viewer only. When exported and opened as a
// separate document, all controls and standalone operations remain native.
if(window.parent!==window){
  const frame=window.frameElement,host=frame?.closest('#atlas')
  const seed=document.getElementById('seed')
  const edited=()=>seed.value!==state.seed
  window.atlasView=()=>({source:'elsewhere-atlas',generator:GENERATOR_ID,seed:state.seed,x:state.x,y:state.y,z:state.z,
    journey:journey?.p||null,plan:journey?.legs||journey?.roadbook?journey:null,mode:travelMode,pending:edited()})
  const sendView=()=>window.parent.postMessage(window.atlasView(),'*')
  // The map, seed editor and tool buttons stay in the original document.
  // Reserve the ends of its toolbar for the game's Back and travel controls.
  if(host){
    const bar=host.querySelector('.atlasbar'),where=host.querySelector('#where3d')
    const style=document.createElement('style')
    style.textContent=`
      #toolbar{height:var(--bar-height);padding:0 var(--bar-right) 0 var(--bar-left);gap:12px;
        background:#0b2532;color:#f7edd4;border-bottom:1px solid #dfae68}
      #toolbar .brand,#toolbar .divider{display:none}
      #toolbar #seed-form{flex:1;min-width:0;max-width:430px;color:#fff;background:#061925;border-color:#a58459;
        border-radius:1px;height:38px}
      #toolbar #seed-form:focus-within{border-color:#ffcf69;box-shadow:0 0 0 1px #ffcf69}
      #toolbar #seed-form label,#toolbar #random{color:#ffcf69}
      #toolbar #seed-form input{flex:1;width:auto;color:#fff;min-width:25px}
      #toolbar #apply{border-radius:1px;background:#ffcf69;color:#321918}
      #toolbar button:focus-visible{outline:2px solid #ffcf69;outline-offset:2px}
      #toolbar nav button{border:1px solid #a58459;background:#0b2532;border-radius:1px;color:#f7edd4;
        text-transform:uppercase;font:600 12px system-ui,sans-serif;letter-spacing:.045em;padding:0 11px;
        gap:7px;height:38px;width:auto;margin:0}
      #toolbar nav button:is(:hover,[aria-expanded=true]),#toolbar #random:hover{background:#74351d;color:#fff}
      .short-bar #toolbar nav button{padding:0;width:35px;justify-content:center}
      .short-bar #toolbar nav button span{display:none}
      .two-rows #toolbar{padding:var(--bar-height) 9px 5px;height:calc(var(--bar-height) + 47px)}
      .two-rows #toolbar #seed-form{max-width:none}
      body.clean::before{content:"";background:#0b2532;flex:none;height:var(--bar-height)}
      #map:focus-visible{outline:3px solid #ae5721;outline-offset:-3px}
    `
    document.head.append(style)
    const layout=()=>{
      const box=frame.getBoundingClientRect()
      const left=Math.ceil(bar.firstElementChild.getBoundingClientRect().right-box.left+12)
      const right=Math.ceil(box.right-where.getBoundingClientRect().left+12)
      const root=document.documentElement
      const stacked=box.width-left-right<340
      root.style.setProperty('--bar-left',left+'px')
      root.style.setProperty('--bar-right',right+'px')
      root.style.setProperty('--bar-height',Math.ceil(bar.getBoundingClientRect().height)+'px')
      root.classList.toggle('two-rows',stacked)
      root.classList.toggle('short-bar',(stacked?box.width:box.width-left-right)<560)
      // Wrapping the controls changes the available canvas height even
      // when the iframe itself has not resized. Keep its centre on target.
      if(map.style.width&&(map.clientWidth!==vp.clientWidth||map.clientHeight!==vp.clientHeight))
        window.dispatchEvent(new Event('resize'))
    }
    const resize=new ResizeObserver(layout)
    for(const el of [bar,...bar.children,frame,vp])resize.observe(el)
    addEventListener('pagehide',()=>resize.disconnect(),{once:true})
    layout()
    // The iframe is a new focus scope each time it opens. Do not steal
    // focus back from a player who has already started editing the seed.
    requestAnimationFrame(()=>{
      if(document.activeElement===document.body)map.focus({preventScroll:true})
    })
    seed.addEventListener('input',sendView)
  }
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
    const key=[state.seed,state.x,state.y,state.z,travelMode,edited(),map.clientWidth,map.clientHeight].join('/')
    if(previous!==key||previousTrip!==journey){previous=key;previousTrip=journey;sendView();place()}
  },105)
  addEventListener('message',e=>{
    if(e.source!==window.parent||e.data?.source!=='elsewhere-game'||e.data.generator!==GENERATOR_ID)return
    if(e.data.action==='view')sendView()
    if(e.data.action==='applySeed'){
      if(edited())document.getElementById('seed-form').requestSubmit()
      sendView()
    }
    if(e.data.action==='progress'&&e.data.seed===state.seed){worldProgress=e.data.progress;place()}
    if(e.data.action==='focus')jumpTo(e.data.x,e.data.y,17.4)
  })
  const closeKeys=(window.frameElement?.dataset.closeKeys||'KeyN').split(' ')
  addEventListener('keydown',event=>{
    if(document.getElementById('share-view')?.open||event.isComposing||event.ctrlKey||event.altKey||event.metaKey)return
    if(event.target?.matches?.('input,textarea,select,[contenteditable]')||routeMode||active||document.body.classList.contains('clean'))return
    if(event.key==='Tab'&&event.target===map&&host){
      const target=host.querySelector(event.shiftKey?'[data-do="close"]':'[data-do="travel"]')
      if(target){
        event.preventDefault()
        target.focus({preventScroll:true})
      }
      return
    }
    const close=event.key==='Escape'||closeKeys.includes(event.code)||event.shiftKey&&closeKeys.includes('Shift+'+event.code)
    if(!close||event.repeat)return
    event.preventDefault()
    event.stopImmediatePropagation()
    window.parent.postMessage({source:'elsewhere-close'},'*')
  },true)
}

