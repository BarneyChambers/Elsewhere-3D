// Embedded as one function in the self-contained review page.
export function sceneClient(data){
  const get=id=>document.getElementById(id)
  const plan=get('plan'),lens=get('lens'),agent=get('agent')
  const ctx=plan.getContext('2d'),camera=lens.getContext('2d')
  const {report,box,radius,tiles,samples}=data,{actors}=report
  const origin=report.player.p,span=radius*2,side=span+1,size=plan.width
  const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v))
  const enabled=id=>get('layer-'+id).checked
  const colours=Object.fromEntries([...document.querySelectorAll('.legend input')].map(el=>
    [el.id.slice(6),el.nextElementSibling.style.getPropertyValue('--dot')]))
  const format=n=>Number(n).toFixed(2)
  const coords=p=>p.map(format).join(', ')
  const distance=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1])
  const step=(p,r,h)=>[p[0]+r*Math.sin(h),p[1]-r*Math.cos(h)]
  const sight=a=>a.hp<=0?'Down':a.attack>0?'Attacking':a.stagger>0?'Staggered':a.sight?'In sight':
    a.dormant?'Dormant':a.search?'Searching':a.memory?'Last known point':a.rally?'Rallying':a.forced?'Pursuing':a.alert>0?'Alert':'Roaming'
  const cursor=origin.slice()
  let zoom=1,left=box[0],top=box[1],scale=size/span,chosen=0,unit=1
  const pixel=p=>[(p[0]-left)*scale,(p[1]-top)*scale]
  const sampleIndex=p=>Math.round(p[0]-box[0])+Math.round(p[1]-box[1])*side

  function view(center=false){
    const width=span/zoom
    const offset=(v,start,low)=>clamp(center?v-width/2:clamp(start,v-width+1,v-1),low,low+span-width)
    left=offset(cursor[0],left,box[0])
    top=offset(cursor[1],top,box[1])
    scale=size/width
    get('scale').value=zoom+'×'
    get('out').disabled=zoom===1
    get('in').disabled=zoom===8
    draw()
  }
  function move(p,center=false){
    for(let i=0;i<2;i++)cursor[i]=box[i]+clamp(Math.round(p[i]-box[i]),0,span)
    view(center)
  }
  function setZoom(n){
    zoom=clamp(n,1,8)
    view(true)
  }

  function path(points,ink,width=1,fill=false){
    ctx.beginPath()
    points.forEach((p,i)=>ctx[i?'lineTo':'moveTo'](...pixel(p)))
    if(fill){ctx.fillStyle=ink;ctx.fill();return}
    ctx.strokeStyle=ink;ctx.lineWidth=width;ctx.stroke()
  }
  function dot(p,r,fill,edge='#0b181f'){
    ctx.beginPath();ctx.arc(...pixel(p),r*Math.sqrt(unit),0,Math.PI*2)
    ctx.fillStyle=fill;ctx.fill()
    ctx.strokeStyle=edge;ctx.lineWidth=2;ctx.stroke()
  }
  function text(x,y,label,colour='#ecf7f2'){
    ctx.font='600 '+Math.round(17*unit)+'px system-ui'
    ctx.lineJoin='round';ctx.lineWidth=5*unit;ctx.strokeStyle='#06181e';ctx.strokeText(label,x,y)
    ctx.fillStyle=colour;ctx.fillText(label,x,y)
  }
  function grid(){
    const water=enabled('water'),height=enabled('height')
    ctx.fillStyle='#071219'
    ctx.fillRect(0,0,size,size)
    for(let z=0;z<=span;z++)for(let x=0;x<=span;x++){
      const row=samples[x+z*side]
      if(!row)continue
      const [surface,,wet]=row
      const offset=clamp((surface-report.player.y)*2,-13,20)
      const [px,py]=pixel([box[0]+x,box[1]+z])
      const v=clamp(23+offset,10,40)
      ctx.fillStyle=water&&wet?'#1b5b8e':height?'hsl(179deg 17% '+v+'%)':'#10232e'
      ctx.fillRect(px-scale*.5,py-scale*.5,scale+1,scale+1)
    }
    const interval=zoom>=4?1:5
    for(let i=0;i<=span;i+=interval){
      path([[box[0]+i,box[1]],[box[0]+i,box[3]]],'#a3cbda20')
      path([[box[0],box[1]+i],[box[2],box[1]+i]],'#a3cbda20')
    }
    if(enabled('tiles')){
      ctx.setLineDash([10,6])
      for(const t of tiles){
        const [x,z]=pixel(t.box),w=(t.box[2]-t.box[0])*scale
        ctx.strokeStyle=colours.tiles;ctx.lineWidth=2
        ctx.strokeRect(x,z,w,w)
      }
      ctx.setLineDash([])
    }
  }

  function geography(){
    if(enabled('source'))for(const row of data.sources){
      if(row.point)dot(row.point,4,colours.source)
      else for(const segment of row.edges)path(segment,colours.source,2.2)
    }
    for(const w of data.walls){
      const dynamic=w.owner==='snapshot',layer=dynamic?'moving':'solid'
      if(!enabled(layer))continue
      const height=report.player.y
      ctx.globalAlpha=height>w.y+w.h||height+1.7<w.y?.21:.87
      path([w.a,w.b],colours[layer],clamp(2*w.r*scale,1.5,8))
    }
    ctx.globalAlpha=1
    if(enabled('probes'))for(const row of report.probes){
      const [x,y]=pixel(row.p)
      const changed=data.mismatches.some(m=>distance(m.expected.p,row.p)<.001)
      ctx.fillStyle=changed?'#ff9370':colours.probes
      ctx.fillRect(x-4,y-4,8,8)
      ctx.strokeStyle='#14212b';ctx.lineWidth=1;ctx.strokeRect(x-4,y-4,8,8)
    }
  }

  function figures(){
    if(enabled('camera')){
      const {eye,heading:h,halfField:f}=data
      const wedge=[eye]
      for(let j=0;j<=24;j++)wedge.push(step(eye,24,h-f+2*f*j/24))
      path(wedge,'#65edbe20',1,true)
      path([wedge[1],eye,wedge.at(-1)],colours.camera,1.7)
      path([eye,step(eye,4,h)],colours.camera,2.4)
      dot(eye,5,colours.camera)
    }
    if(enabled('actors'))for(const [i,z] of actors.entries()){
      const selected=i===chosen
      const target=z.sight?origin:z.search||z.memory||z.rally
      if(target){
        ctx.setLineDash([6,5])
        path([z.p,target],selected?'#fff5e6':'#ff7b9e6b',selected?2:1)
        ctx.setLineDash([])
        if(selected)dot(target,4,'#fff5e6')
      }
      path([z.p,step(z.p,1.45,z.yaw)],colours.actors,2)
      dot(z.p,selected?8:5,z.hp<=0?'#718891':colours.actors,selected?'white':undefined)
      if(selected){const [x,y]=pixel(z.p);text(x+12*unit,y+5*unit,'#'+(i+1))}
    }
    const h=report.player.yaw,r=12*Math.sqrt(unit)/scale
    const hero=[step(origin,r*1.4,h),step(origin,r,h+2.45),step(origin,r,h-2.45)]
    path(hero,'white',1,true)
    path([...hero,hero[0]],'#07171e',2)
    const [x,y]=pixel(cursor)
    ctx.beginPath();ctx.arc(x,y,17*Math.sqrt(unit),0,Math.PI*2)
    ctx.strokeStyle='#0f171c';ctx.lineWidth=5;ctx.stroke()
    ctx.strokeStyle='white';ctx.lineWidth=2;ctx.stroke()
    const units=zoom===8?1:zoom===4?2:5
    ctx.fillStyle='#f2f5ec';ctx.fillRect(24*unit,size-20*unit,units*scale,3*unit)
    text(24*unit,size-29*unit,units+' m')
    text(16*unit,26*unit,'↑ N')
  }

  function cameraView(){
    const w=lens.width,h=lens.height
    camera.fillStyle='#071219'
    camera.fillRect(0,0,w,h)
    for(const layer of ['solid','source','moving','actors']){
      if(!enabled(layer))continue
      camera.beginPath()
      for(const [a,b] of data.projected[layer]){
        camera.moveTo(a[0]*w,a[1]*h);camera.lineTo(b[0]*w,b[1]*h)
      }
      camera.lineWidth=layer==='actors'?4:layer==='solid'?1.2:2
      camera.strokeStyle=colours[layer];camera.stroke()
    }
    camera.fillStyle='white'
    camera.fillRect(w/2-10,h/2-1,20,2);camera.fillRect(w/2-1,h/2-10,2,20)
  }

  function edgeDistance(a,b){
    const x=b[0]-a[0],z=b[1]-a[1]
    const t=clamp(((cursor[0]-a[0])*x+(cursor[1]-a[1])*z)/(x*x+z*z||1),0,1)
    return distance(cursor,[a[0]+t*x,a[1]+t*z])
  }

  function readings(){
    const index=sampleIndex(cursor),sample=samples[index]
    const tile=tiles.find(t=>t.box[0]<=cursor[0]&&cursor[0]<t.box[2]&&t.box[1]<=cursor[1]&&cursor[1]<t.box[3])
    get('tile').textContent=tile?.key||'No tile'
    get('cursor').value=coords(cursor)+' m'+(sample?
      '\nTerrain '+format(sample[0])+' m · Floor '+format(sample[1])+' m\n'+(sample[2]?'Wet':'Dry')+' · '+(sample[3]?'Blocked':'Clear'):'\nOutside the captured tiles')
    let source,near=Infinity
    function consider(row,n){if(n<near){near=n;source=row}}
    for(const row of data.sources){
      if(row.point)consider(row,distance(cursor,row.point))
      else for(const pair of row.edges)consider(row,edgeDistance(...pair))
    }
    get('nearest').textContent=source?'Nearest source · '+source.label+' · '+format(near)+' m · '+source.id:'No nearby source outline'
    let face,d=Infinity
    for(const w of data.walls){
      const flat=Math.max(0,edgeDistance(w.a,w.b)-w.r),y=sample?.[1]??report.player.y
      const distance=Math.hypot(flat,Math.max(0,w.y-y-1.68,y-w.y-w.h))
      if(distance<d){face=w;d=distance}
    }
    get('blocker').textContent=face?'Nearest face · '+format(d)+' m · Elevation '+format(face.y)+' to '+format(face.y+face.h)+' m · '+(face.door||face.owner):'No nearby collider'
    if(agent){
      const z=actors[chosen]
      const notes=[z.id,coords(z.p)+' m · floor '+format(z.y)+' m',
        sight(z)+' · '+format(z.speed)+' m/s','Alert '+format(z.alert)+' · Attack '+format(z.attack),
        (z.sight?'Can see player':'No sight')+' · '+z.hp+' HP']
      for(const key of ['search','memory','rally','home'])if(z[key])
        notes.push(key[0].toUpperCase()+key.slice(1)+' '+coords(z[key]))
      get('intent').value=notes.join('\n')
    }
  }
  function drawPlan(){
    unit=clamp(715/Math.max(1,plan.clientWidth),1,2.8)
    if(ctx){grid();geography();figures()}
  }
  function draw(){
    drawPlan()
    if(camera)cameraView()
    readings()
  }
  if(agent){
    for(const [i,z] of actors.entries())agent.add(new Option('#'+(i+1)+' · '+sight(z)+' · '+format(distance(origin,z.p))+' m',i))
    agent.onchange=()=>{chosen=Number(agent.value);move(actors[chosen].p,true)}
  }
  for(const box of document.querySelectorAll('.legend input'))box.onchange=draw
  get('center').onclick=()=>{zoom=1;move(origin,true)}
  get('in').onclick=()=>setZoom(zoom*2)
  get('out').onclick=()=>setZoom(zoom/2)
  plan.onclick=e=>{
    const r=plan.getBoundingClientRect()
    const q=[left+(e.clientX-r.left)*size/r.width/scale,top+(e.clientY-r.top)*size/r.height/scale]
    if(agent&&enabled('actors')){
      let best=12*Math.sqrt(unit)/scale
      for(const [i,z] of actors.entries()){
        const n=distance(q,z.p)
        if(n<best){best=n;chosen=i;agent.value=String(i)}
      }
    }
    move(q)
  }
  plan.onkeydown=e=>{
    const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key]
    if(e.ctrlKey||e.altKey||e.metaKey)return
    if(delta)move(cursor.map((v,i)=>v+delta[i]*(e.shiftKey?5:1)))
    else if(e.key==='Home')get('center').click()
    else if(e.key==='+'||e.key==='=')setZoom(zoom*2)
    else if(e.key==='-')setZoom(zoom/2)
    else return
    e.preventDefault()
  }
  get('download').onclick=()=>{
    let url
    try{
      url=URL.createObjectURL(new Blob([get('payload').textContent],{type:'application/json'}))
      const a=document.createElement('a')
      a.href=url;a.download='Elsewhere-scene.json';a.click()
      get('saveNote').textContent='Check downloads for Elsewhere-scene.json.'
    }catch{
      get('raw').open=true;get('payload').focus()
      get('saveNote').textContent='Copy the compact scene data below.'
    }finally{if(url)setTimeout(()=>URL.revokeObjectURL(url),30000)}
  }
  if(typeof ResizeObserver==='function')new ResizeObserver(drawPlan).observe(plan)
  view()
}
