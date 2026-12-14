// Injected only into the bundled viewer. Keep the original repository untouched.
if(parent!==window){
  const sendView=()=>parent.postMessage({source:'elsewhere-atlas',seed:state.seed,x:state.x,y:state.y,z:state.z,
    journey:journey?.p||null,mode:travelMode},'*')
  let previous=''
  setInterval(()=>{
    const key=[state.seed,state.x,state.y,state.z,journey?.metres,travelMode].join('/')
    if(previous!==key){previous=key;sendView()}
  },155)
  addEventListener('message',e=>{
    if(e.source!==parent||e.data?.source!=='elsewhere-game')return
    if(e.data.action==='view')sendView()
    if(e.data.action==='progress'&&e.data.seed===state.seed)worldProgress=e.data.progress
    if(e.data.action==='focus')jumpTo(e.data.x,e.data.y,17.4)
  })
  addEventListener('keydown',event=>{
    if(event.key==='Escape'&&!routeMode&&![...document.querySelectorAll('.panel')].some(p=>!p.hidden&&p.offsetWidth))
      parent.postMessage({source:'elsewhere-close'},'*')
  },true)
}

