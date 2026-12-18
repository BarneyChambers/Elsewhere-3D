// Interpolate by edge time. A motorway and a village lane can have identical
// lengths but should not move the marker at the same speed.
export function tripFrame(trip,time){
  const {legs}=trip
  if(!legs.length)return {p:trip.p[0],metres:0,way:null,index:-1}
  const elapsed=Math.max(0,Math.min(time,trip.seconds))
  let low=0,high=legs.length-1
  while(low<high){
    const mid=(low+high)>>1
    if(elapsed<legs[mid].end)high=mid
    else low=mid+1
  }
  const {a,b,start,end,way,offset,metres}=legs[low]
  const t=(elapsed-start)/(end-start)
  return {p:a.map((x,i)=>x+(b[i]-x)*t),metres:offset+metres*t,way,index:low}
}

function districtSymbol(f){
  const t=f.tags
  if(f.kind==='point'){
    if(t.natural==='tree')return [7,'#4d8769',1.45]
    if(t.railway==='station'||t.public_transport==='station')return [12,'#ffe292',4]
    if(t.amenity||t.shop||t.tourism)return [11,'#ffcc88',1.55]
    return [11,'#82aaa3',.75]
  }
  if(f.kind==='area'){
    if(t.building||t['building:part'])return [6,t.amenity?'#9ab1a9':t.shop?'#809d9b':'#718e8c']
    if(t.natural==='water'||t.water||t.waterway)return [4,'#226583']
    if(t.leisure||t.natural==='wood'||t.landuse==='forest'||t.landuse==='grass')return [3,'#2f644f']
    if(t.landuse==='farmland'||t.landuse==='meadow')return [2,'#405d49']
    if(t.natural==='beach')return [3,'#9f9471']
    if(t.amenity==='parking')return [3,'#465b5e']
    if(t.highway)return [5,'#526d6e']
    if(t.landuse)return [1,['retail','industrial','commercial'].includes(t.landuse)?'#2b4849':'#224344']
    return [0,'#264849']
  }
  if(t.highway){
    if(/^(footway|path|cycleway|steps|pedestrian|track)$/.test(t.highway))return [8,'#93b1a2',.85]
    const major=/^(trunk|motorway|primary)/.test(t.highway)
    const wide=major||/^(secondary|tertiary)/.test(t.highway)
    return [t.bridge?10:9,major?'#e8c696':wide?'#dfe0c8':'#c1cbc0',major?5:wide?3.5:t.highway==='service'?1.5:2.25]
  }
  if(t.waterway)return [5,'#3983a2',t.waterway==='river'?5:2]
  if(t.railway)return [8,'#d4ac98',1.4]
  return [4,'#3c5d5b',.65]
}

function districtTitle(f){
  const t=f.tags
  return String(t.name||t.ref||t.amenity||t.shop||t.tourism||t.railway||t.highway||t.building||
    t.natural||t.landuse||t.waterway||t.leisure||f.kind).replaceAll('_',' ')
}

export function mountDistrictMap(openDistrict,entries){
  const ui=id=>document.getElementById(id)
  const sheet=ui('sheet'),ctx=sheet.getContext('2d')
  const image=document.createElement('canvas')
  const under=image.getContext('2d')
  const human=value=>Number(value).toLocaleString('en-GB',{maximumFractionDigits:0})
  const clock=seconds=>Math.floor(seconds/60)+'m '+String(Math.floor(seconds%60)).padStart(2,'0')+'s'
  const limit=(v,a,b)=>Math.min(b,Math.max(a,v))
  const centre=b=>[(b[0]+b[2])/2,(b[1]+b[3])/2]
  const label=name=>name.replaceAll('-',' ').replace('slips','motorway').replace('small','small crop')
    .replace(/\b[a-z]/g,c=>c.toUpperCase())
  const clean=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim()
  let entry,client,bounds,objects,index,selected,target,mode
  let trip,a,b,elapsed=0,playing=false,last=0,animation=0
  let W,H,ratio,scale,focus,cursor,zoom=1
  const xy=p=>[W/2+scale*(p[0]-focus[0]),H/2-10+scale*(p[1]-focus[1])]
  const inside=p=>p[0]>=bounds[0]&&p[1]>=bounds[1]&&p[0]<=bounds[2]&&p[1]<=bounds[3]
  const bounded=p=>p.map((v,i)=>limit(v,bounds[i],bounds[i+2]))
  const pointAt=(x,y)=>[focus[0]+(x-W/2)/scale,focus[1]+(y-H/2+10)/scale]
  function trace(c,path,close=false){
    c.moveTo(...xy(path[0]))
    for(let i=1;i<path.length;i++)c.lineTo(...xy(path[i]))
    if(close)c.closePath()
  }
  function shape(c,f,size=3){
    c.beginPath()
    if(f.kind==='point')c.arc(...xy(f.p[0]),size,0,2*Math.PI)
    else{
      trace(c,f.p,f.kind==='area')
      for(const ring of f.holes||[])trace(c,ring,true)
    }
  }
  function paper(){
    const c=under
    c.setTransform(ratio,0,0,ratio,0,0)
    c.fillStyle='#102a2e'
    c.fillRect(0,0,W,H)
    const [l,t]=xy(bounds),[r,d]=xy(bounds.slice(2))
    c.save()
    c.beginPath()
    c.rect(l,t,r-l,d-t)
    c.clip()
    c.fillStyle='#1d3b3e'
    c.fillRect(l,t,r-l,d-t)
    c.lineJoin=c.lineCap='round'
    const factor=limit(Math.sqrt(scale),.74,2.15)
    for(const {f,symbol:[layer,colour,width]} of objects){
      shape(c,f,(width||1)*factor)
      if(f.kind==='line'){
        c.lineWidth=width*factor
        if(layer===9||layer===10){
          c.strokeStyle='#182f32'
          c.lineWidth+=2
          c.stroke()
          c.lineWidth-=2
        }
        c.strokeStyle=colour
        if(f.tags.tunnel||f.tags.railway)c.setLineDash([4,4])
        c.stroke()
        c.setLineDash([])
      }else{
        c.fillStyle=colour
        c.fill('evenodd')
        if(layer===6){
          c.strokeStyle='#203c40'
          c.lineWidth=.65
          c.stroke()
        }
      }
    }
    // Print a sparse layer of names without painting over one another.
    const used=new Set(),rects=[]
    c.textAlign='center'
    c.textBaseline='middle'
    for(const {f} of objects){
      const name=f.tags.name
      if(!name||used.has(name)||(!f.tags.highway&&!f.tags.place&&!f.tags.railway))continue
      const p=f.p[Math.floor(f.p.length/2)]
      const [x,y]=xy(p)
      c.font=f.tags.place?'600 14px system-ui':'500 11px system-ui'
      const half=c.measureText(name).width/2
      if(x-half<Math.max(7,l+7)||x+half>Math.min(W-7,r-7)||y<Math.max(46,t+7)||y>Math.min(H-49,d-7))continue
      if(rects.some(q=>Math.abs(x-q.x)<half+q.half+18&&Math.abs(y-q.y)<30))continue
      rects.push({x,y,half})
      used.add(name)
      c.strokeStyle='rgba(13,40,43,.9)'
      c.lineWidth=4
      c.strokeText(name,x,y)
      c.fillStyle='#f5f2df'
      c.fillText(name,x,y)
      if(used.size>=Math.floor(W*H/21500))break
    }
    c.restore()
    c.strokeStyle='#6b9990'
    c.lineWidth=1
    c.strokeRect(l,t,r-l,d-t)
    const metres=[.25,.5,1,2,5,10,20,50,100,200,500,1000].filter(d=>d*scale<Math.min(100,W*.28)).at(-1)
    if(metres){
      const bar=metres*scale
      c.fillStyle='#10282cef'
      c.fillRect(9,H-47,Math.max(70,bar+18),38)
      c.fillStyle='#fcf7db'
      c.font='11px ui-monospace,monospace'
      c.fillText(metres+' m',17,H-29)
      c.fillRect(17,H-20,bar,2)
      c.fillRect(17,H-24,2,6)
      c.fillRect(15+bar,H-24,2,6)
    }
  }
  function pin(point,text,fill){
    if(!point)return
    const [x,y]=xy(point)
    ctx.beginPath()
    ctx.arc(x,y,11,0,Math.PI*2)
    ctx.fillStyle=fill
    ctx.fill()
    ctx.strokeStyle='#12292d'
    ctx.lineWidth=2
    ctx.stroke()
    ctx.font='bold 13px system-ui'
    ctx.textAlign='center'
    ctx.textBaseline='middle'
    ctx.fillStyle='#112b2d'
    ctx.fillText(text,x,y)
  }
  function draw(){
    ctx.setTransform(1,0,0,1,0,0)
    ctx.drawImage(image,0,0)
    ctx.setTransform(ratio,0,0,ratio,0,0)
    ctx.lineJoin=ctx.lineCap='round'
    if(selected){
      shape(ctx,selected,6)
      ctx.lineWidth=selected.kind==='line'?5:2
      ctx.strokeStyle='#fae58c'
      ctx.fillStyle='#fbc24870'
      if(selected.kind!=='line')ctx.fill('evenodd')
      ctx.stroke()
    }
    let frame
    if(trip){
      frame=tripFrame(trip,elapsed)
      ctx.beginPath()
      trace(ctx,trip.p)
      ctx.strokeStyle='#592d25'
      ctx.lineWidth=8
      ctx.stroke()
      ctx.strokeStyle='#fb794f'
      ctx.lineWidth=5
      ctx.stroke()
      if(elapsed>0){
        ctx.beginPath()
        ctx.moveTo(...xy(trip.p[0]))
        for(let i=0;i<frame.index;i++)ctx.lineTo(...xy(trip.legs[i].b))
        ctx.lineTo(...xy(frame.p))
        ctx.strokeStyle='#ffcf87'
        ctx.lineWidth=3
        ctx.stroke()
      }
    }
    pin(a,'A','#fdf0ce')
    pin(b,'B','#fa8859')
    if(frame&&elapsed>0&&elapsed<trip.seconds){
      const {a:from,b:to}=trip.legs[frame.index]
      ctx.save()
      ctx.translate(...xy(frame.p))
      ctx.rotate(Math.atan2(to[1]-from[1],to[0]-from[0]))
      ctx.beginPath()
      ctx.moveTo(11,0)
      ctx.lineTo(-7,-7)
      ctx.lineTo(-4,0)
      ctx.lineTo(-7,7)
      ctx.closePath()
      ctx.fillStyle='#fffdf2'
      ctx.strokeStyle='#182c30'
      ctx.lineWidth=2
      ctx.stroke()
      ctx.fill()
      ctx.restore()
    }
    if(document.activeElement===sheet&&sheet.matches(':focus-visible')){
      const [x,y]=xy(cursor)
      ctx.beginPath()
      ctx.moveTo(x-13,y)
      ctx.lineTo(x+13,y)
      ctx.moveTo(x,y-13)
      ctx.lineTo(x,y+13)
      for(const [width,colour] of [[4,'#102327'],[2,'#fff7da']]){
        ctx.strokeStyle=colour
        ctx.lineWidth=width
        ctx.stroke()
      }
    }
  }
  function layout(){
    const box=sheet.getBoundingClientRect()
    W=box.width
    H=box.height
    ratio=Math.min(2,window.devicePixelRatio||1)
    image.width=sheet.width=Math.round(W*ratio)
    image.height=sheet.height=Math.round(H*ratio)
    scale=zoom*Math.min(Math.max(1,W-36)/(bounds[2]-bounds[0]),Math.max(1,H-116)/(bounds[3]-bounds[1]))
    ui('minus').disabled=zoom<=1
    ui('plus').disabled=zoom>=8
    sheet.classList.toggle('zoomed',zoom>1)
    ui('caption').textContent=human(bounds[2]-bounds[0])+' × '+human(bounds[3]-bounds[1])+' m'
    paper()
    draw()
  }
  function magnify(amount){
    zoom=limit(zoom*amount,1,8)
    focus=zoom===1?centre(bounds):cursor
    layout()
  }
  function fit(){
    zoom=1
    focus=cursor=centre(bounds)
    layout()
  }
  function tell(text){
    ui('notice').textContent=text
  }
  function selectMode(next){
    mode=next
    for(const id of ['inspect','start','end'])ui(id).setAttribute('aria-pressed',String(id===mode))
    if(mode==='inspect')tell('Select a feature on the map to see its details.')
    else tell('Select '+(mode==='start'?'a starting point':'an end point')+' within 60 m of a street.')
  }
  function pause(){
    cancelAnimationFrame(animation)
    playing=false
    ui('play').textContent=trip&&elapsed===trip.seconds?'Replay':'Play trip'
  }
  function position(){
    if(!trip?.seconds){
      ui('progress').value=0
      ui('progress').removeAttribute('aria-valuetext')
      ui('street').textContent=''
      return
    }
    const frame=tripFrame(trip,elapsed)
    ui('progress').value=Math.round(1000*elapsed/trip.seconds)
    const current=client.feature(frame.way)
    const text=human(frame.metres)+' m · '+clock(elapsed)+(current?' · '+districtTitle(current):'')
    if(ui('street').textContent!==text){
      ui('progress').setAttribute('aria-valuetext',text)
      ui('street').textContent=text
    }
  }
  function roads(){
    const list=ui('itinerary')
    list.replaceChildren()
    const rows=[]
    for(const leg of trip?.legs||[]){
      if(!leg.way)continue
      const prev=rows.at(-1)
      if(prev&&prev.way===leg.way)prev.metres+=leg.metres
      else rows.push({way:leg.way,metres:leg.metres,start:leg.start,p:leg.a})
    }
    for(const row of rows){
      const f=client.feature(row.way)
      const li=document.createElement('li'),btn=document.createElement('button')
      const name=document.createElement('span'),len=document.createElement('small')
      name.textContent=districtTitle(f)
      len.textContent=human(row.metres)+' m'
      btn.append(name,len)
      btn.title=f.id
      btn.addEventListener('click',()=>{
        elapsed=row.start
        pause()
        position()
        show(f,row.p)
        cursor=row.p
        if(zoom>1)focus=row.p
        layout()
        tell('Selected '+districtTitle(f)+' on your trip.')
      })
      li.append(btn)
      list.append(li)
    }
    ui('routeList').hidden=!rows.length||!!clean(ui('search').value)
  }
  function refresh(){
    pause()
    elapsed=0
    trip=a&&b?client.route(a,b,.001):null
    roads()
    const active=!!trip?.seconds
    for(const id of ['play','progress','pace'])ui(id).disabled=!active
    ui('metres').textContent=trip?human(trip.metres)+' m':'—'
    ui('duration').textContent=trip?clock(Math.round(trip.seconds)):'—'
    ui('roads').textContent=trip?human(trip.ways.length):'—'
    ui('play').textContent='Play trip'
    position()
    draw()
    if(!entry.streets.edges.length)tell('No driving streets in this district. Select a feature to explore it.')
    else if(!a||!b)tell('Choose both endpoints to plan a trip.')
    else if(!trip)tell('No legal driving route connects these points within this district. Move A or B to another street.')
    else if(!active)tell('Both pins are at the same point. Choose another street.')
    else tell('Play the trip or move A and B to plan your own drive.')
  }
  function tick(now){
    if(!playing)return
    elapsed=Math.min(trip.seconds,elapsed+(now-last)*Number(ui('pace').value)/1000)
    last=now
    position()
    draw()
    if(elapsed>=trip.seconds){
      pause()
      tell('Arrived at B. Replay the trip or choose another end point.')
    }else animation=requestAnimationFrame(tick)
  }
  function reset(){
    a=entry.journey?.start||null
    b=entry.journey?.end||null
    selectMode('inspect')
    show(null)
    fit()
    refresh()
  }
  function place(point,which){
    const here=client.route(point,point)
    if(!here){
      tell('No driving street within 60 m. Try closer to a road.')
      return
    }
    const snapped=here.p[0]
    if(which==='start')a=snapped
    else b=snapped
    selectMode(a&&b?'inspect':a?'end':'start')
    refresh()
    if(trip?.seconds)tell((which==='start'?'Start':'End')+' moved to a road '+human(here.snap[0])+' m from your selection.')
  }
  function show(f,point){
    selected=f
    target=point
    ui('details').hidden=!f
    for(const el of ui('hits').querySelectorAll('button')){
      if(el.dataset.key===f?.id)el.setAttribute('aria-current','true')
      else el.removeAttribute('aria-current')
    }
    if(!f)return
    ui('place').textContent=districtTitle(f)
    ui('identity').textContent=f.id
    const fields=ui('tags')
    fields.replaceChildren()
    for(const [k,v] of Object.entries(f.tags)){
      const term=document.createElement('dt'),value=document.createElement('dd')
      term.textContent=k
      value.textContent=String(v)
      fields.append(term,value)
    }
  }
  function pick(p){
    if(!inside(p)){
      tell('Choose a point within the district border.')
      return
    }
    cursor=p
    if(mode!=='inspect')return place(p,mode)
    const f=client.at(p,8/scale)
    show(f,p)
    tell(f?'Selected '+districtTitle(f)+'. Details follow the search box.':'No feature here. Try a street or building.')
    draw()
  }
  function search(){
    const query=clean(ui('search').value)
    const hits=ui('hits')
    hits.replaceChildren()
    if(!query){
      ui('count').textContent=''
      ui('routeList').hidden=!trip?.legs.length
      return
    }
    ui('routeList').hidden=true
    const exact=client.feature(ui('search').value.trim())
    const matches=exact?[exact]:index.filter(row=>row.text.includes(query)).map(row=>row.f)
    const count=matches.length
    ui('count').textContent=count===0?'No matching feature':
      (count>20?'First 20 of ':'')+human(count)+(count===1?' match':' matches')
    for(const f of matches.slice(0,20)){
      const item=document.createElement('li'),button=document.createElement('button'),type=document.createElement('small')
      button.textContent=districtTitle(f)
      button.dataset.key=f.id
      button.title=f.id
      if(f===selected)button.setAttribute('aria-current','true')
      type.textContent=f.kind
      button.append(type)
      button.addEventListener('click',()=>{
        const point=f.p[Math.floor(f.p.length/2)]
        show(f,point)
        cursor=point
        if(zoom>1)focus=point
        selectMode('inspect')
        tell('Selected '+districtTitle(f)+'.')
        layout()
      })
      item.append(button)
      hits.append(item)
    }
  }
  function change(){
    pause()
    entry=entries[Number(ui('region').value)]
    client=openDistrict(entry.world,entry.streets)
    bounds=client.bounds
    objects=entry.world.features.map(f=>({f,symbol:districtSymbol(f)})).sort((a,b)=>a.symbol[0]-b.symbol[0])
    index=entry.world.features.map(f=>({f,text:clean([f.id,f.kind,...Object.entries(f.tags).flat()].join(' '))}))
    ui('seed').textContent=client.seed
    ui('total').textContent=human(client.size)+' features'
    ui('version').textContent='Atlas '+client.version+' · '+client.generatorId.slice(0,12)
    ui('search').value=''
    search()
    const none=!entry.streets.edges.length
    ui('drive').textContent=none?'Feature survey':'Road trip'
    for(const id of ['start','end','anchor','reset','summary','transport','street'])ui(id).hidden=none
    reset()
  }
  for(const [i,item] of entries.entries())ui('region').add(new Option(label(item.name),i))
  ui('region').addEventListener('change',change)
  ui('search').addEventListener('input',search)
  ui('search').addEventListener('keydown',e=>{
    if(e.key==='Enter')ui('hits').querySelector('button')?.click()
  })
  for(const id of ['start','end','inspect'])ui(id).addEventListener('click',()=>selectMode(id))
  ui('from').addEventListener('click',()=>place(target,'start'))
  ui('to').addEventListener('click',()=>place(target,'end'))
  ui('plus').addEventListener('click',()=>magnify(2))
  ui('minus').addEventListener('click',()=>magnify(.5))
  ui('fit').addEventListener('click',fit)
  ui('reset').addEventListener('click',reset)
  ui('play').addEventListener('click',()=>{
    if(playing)return pause()
    if(!trip?.seconds)return
    if(elapsed>=trip.seconds)elapsed=0
    playing=true
    ui('play').textContent='Pause'
    last=performance.now()
    animation=requestAnimationFrame(tick)
    tell('Following the selected streets from A to B.')
  })
  ui('progress').addEventListener('input',()=>{
    if(!trip)return
    elapsed=trip.seconds*Number(ui('progress').value)/1000
    pause()
    position()
    draw()
  })
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})
  let drag=null,shifted=false
  sheet.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0)return
    shifted=false
    if(zoom>1)drag={id:e.pointerId,x:e.clientX,y:e.clientY,focus}
  })
  window.addEventListener('pointermove',e=>{
    if(e.pointerId!==drag?.id||!e.buttons)return
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y
    if(!shifted&&Math.hypot(dx,dy)<5)return
    shifted=true
    focus=cursor=bounded([drag.focus[0]-dx/scale,drag.focus[1]-dy/scale])
    paper()
    draw()
  })
  function release(e){
    if(e.pointerId===drag?.id)drag=null
  }
  window.addEventListener('pointerup',release)
  window.addEventListener('pointercancel',release)
  sheet.addEventListener('click',e=>{
    if(shifted)return
    const box=sheet.getBoundingClientRect()
    pick(pointAt(e.clientX-box.left,e.clientY-box.top))
  })
  sheet.addEventListener('focus',draw)
  sheet.addEventListener('blur',draw)
  sheet.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.altKey||e.metaKey)return
    const direction={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key]
    if(direction){
      e.preventDefault()
      cursor=bounded(cursor.map((v,i)=>v+direction[i]*(e.shiftKey?32:5)/scale))
      const [x,y]=xy(cursor)
      if((x<12||y<12||x>W-12||y>H-12)&&zoom>1){
        focus=cursor
        paper()
      }
      draw()
    }else if(e.key==='Enter'||e.key===' '){
      e.preventDefault()
      pick(cursor)
    }else if(e.key==='+'||e.key==='=')magnify(2)
    else if(e.key==='-')magnify(.5)
    else if(e.key==='Escape')fit()
  })
  change()
  new ResizeObserver(layout).observe(sheet)
}
