import {icon,esc,button} from './icons.js'
import {$,square,update} from './hud.js'
import {unpack} from './files.js'
import {TAU,clamp,dist,street,water,width,readableDistance,tileAt,sub,add,facing,heading,turn,dir} from './geo.js'

let viewerURL
export class Atlas{
  constructor(app){
    this.app=app
    addEventListener('message',e=>{
      if(!this.frame||e.source!==this.frame.contentWindow)return
      const q=e.data
      if(q?.source==='elsewhere-close'){app.close();return}
      if(q?.source!=='elsewhere-atlas'||!Number.isFinite(q.x)||!Number.isFinite(q.y)||typeof q.seed!=='string')return
      this.view=q
      const g=app.game
      const same=g&&g.seed===q.seed
      const route=same&&q.journey?.length>1
      update('where3d',esc(q.seed)+'<small>'+q.x.toFixed(1)+' E  /  '+q.y.toFixed(1)+' S</small>')
      update('atlasActions',(same?button('pinAtlas',route?'Follow route':'Set waypoint',route?'map':'pin'):'')+
        button('travel',same?'Travel here':'Play here','compass','primary'))
      if(same&&!this.sent){this.send('progress',{seed:g.seed,progress:g.snapshot()});this.sent=true}
    })
  }
  send(action,data={}){this.frame?.contentWindow?.postMessage({source:'elsewhere-game',action,...data},'*')}
  async show(seed,p){
    const el=$('atlas')
    this.view=null;this.sent=false
    el.hidden=false
    el.innerHTML=`<div class="atlasbar">${button('close','Back','back')}<div id="where3d">Loading atlas…</div><div id="atlasActions" class="row"></div></div><iframe title="Elsewhere world atlas"></iframe><div id="aimcenter">${icon('crosshair',27)}</div>`
    this.frame=el.querySelector('iframe')
    if(!viewerURL)viewerURL=URL.createObjectURL(new Blob([await unpack('atlas')],{type:'text/html'}))
    if(!this.frame)return
    this.frame.src=viewerURL+'#'+new URLSearchParams({seed,x:p[0],y:p[1],z:16.5})
  }
  hide(){
    this.frame?.remove()
    this.frame=null;$('atlas').hidden=true
  }
}
export class FieldMap{
  constructor(game){
    this.g=game;this.zoom=1.1;this.center=game.p.slice()
  }
  html(){
    return `<div class="split" style="margin-bottom:14px"><div class="note">Select a point to navigate. Drag to pan or scroll to zoom.</div>
      <div class="tools">${square('recenter','crosshair','Centre on survivor')}${button('atlas','World atlas','map')}</div></div>
      <canvas id="fieldmap" aria-label="Local street map"></canvas>
      <div class="split" style="margin-top:14px;flex-wrap:wrap"><div class="tiny" id="routestatus"></div><div class="tools">${button('clearPin','Clear','x')}${button('navigate','Walk route','run','primary')}</div></div>`
  }
  bind(){
    const canvas=$('fieldmap')
    let drag
    canvas.onpointerdown=e=>{
      drag={x:e.offsetX,y:e.offsetY,p:this.center};canvas.setPointerCapture(e.pointerId)
    }
    canvas.onpointermove=e=>{
      if(!drag)return
      this.center=[drag.p[0]-(e.offsetX-drag.x)/this.k,drag.p[1]-(e.offsetY-drag.y)/this.k];this.draw()
    }
    canvas.onpointerup=e=>{
      if(!drag)return
      if(Math.hypot(e.offsetX-drag.x,e.offsetY-drag.y)<5){
        this.g.marker=[this.center[0]+(e.offsetX-this.w/2)/this.k,this.center[1]+(e.offsetY-this.h/2)/this.k]
        this.g.route=null;this.draw()
      }
      drag=null
    }
    canvas.onwheel=e=>{e.preventDefault();this.zoom=clamp(this.zoom*Math.exp(-e.deltaY*.0013),.46,4);this.draw()}
    this.draw()
  }
  draw(){
    const el=$('fieldmap')
    if(!el)return
    const w=this.w=el.clientWidth,h=this.h=el.clientHeight,g=this.g
    const c=el.getContext('2d'),k=this.k=h/294*this.zoom
    el.width=Math.round(w*2);el.height=Math.round(h*2)
    c.scale(2,2);c.fillStyle='#101917';c.fillRect(0,0,w,h)
    const point=p=>[(p[0]-this.center[0])*k+w/2,(p[1]-this.center[1])*k+h/2]
    const shape=(p,closed=false)=>{
      const path=new Path2D()
      if(!p?.length)return path
      path.moveTo(...point(p[0]));for(let j=1;j<p.length;j++)path.lineTo(...point(p[j]))
      if(closed)path.closePath()
      return path
    }
    const fs=[]
    for(const d of g.space.sectors.values()){
      const [x,z]=point(d.origin)
      c.fillStyle='#28332d';c.fillRect(x-64*k,z-64*k,128*k+.6,128*k+.6)
      fs.push(...d.features)
    }
    for(const building of [false,true])for(const f of fs)if(f.kind==='area'&&!!f.tags.building===building){
      const t=f.tags
      if(!building&&t.natural==='wood')continue
      const a=shape(f.p,true)
      for(const ring of f.holes||[])a.addPath(shape(ring,true))
      c.fillStyle=building?(t.building==='retail'?'#867158':'#67695d'):t.water?'#345561':t.landuse==='industrial'?'#393b31':t.leisure?'#3a4f3c':'#343f37'
      c.fill(a,'evenodd')
      if(building){c.lineWidth=.7;c.strokeStyle='#99958188';c.stroke(a)}
    }
    c.lineCap=c.lineJoin='round'
    for(const f of fs)if(f.kind==='line'&&(f.tags.highway||f.tags.railway||f.tags.aeroway)){
      c.lineWidth=Math.max(1,width(f.tags)*k)
      c.strokeStyle=f.tags.railway?'#191d19':street(f.tags)?'#787764':'#9695845e'
      c.stroke(shape(f.p))
    }
    c.lineWidth=.61;c.strokeStyle='#afb59d19'
    for(let x=0;x<w;x+=50*k){c.beginPath();c.moveTo(x,0);c.lineTo(x,h);c.stroke()}
    for(let z=0;z<h;z+=50*k){c.beginPath();c.moveTo(0,z);c.lineTo(w,z);c.stroke()}
    const texts=[],label=(p,text,color='#eee8d8',force=false)=>{
      const [x,y]=point(p)
      if(!force&&texts.some(q=>Math.abs(x-q[0])<137&&Math.abs(y-q[1])<23))return
      if(x<0||x>w||y<0||y>h)return
      texts.push([x,y]);c.textAlign='center';c.font='600 15px Barlow,sans-serif';c.fillStyle=color
      c.strokeStyle='#152020';c.lineWidth=3;c.strokeText(text,x,y-9);c.fillText(text,x,y-9)
    }
    const dot=(p,c1,r=4)=>{
      const [x,y]=point(p)
      c.beginPath();c.arc(x,y,r,0,TAU);c.fillStyle=c1;c.fill();c.lineWidth=1.5;c.strokeStyle='#11221d';c.stroke()
    }
    for(const f of fs)if(f.kind==='point'&&(f.tags.shop||f.tags.amenity&&f.tags.name)){
      const p=f.p[0],color=['pharmacy','doctors','dentist'].includes(f.tags.amenity)?'#df8776':'#cfbd88'
      dot(p,color,3)
      if(this.zoom>1.31)label(p,f.tags.name,color)
    }
    for(const f of fs)if(f.kind==='line'&&street(f.tags)&&f.tags.name){
      const p=f.p[0],q=f.p.at(-1)
      if(dist(p,q)>69)label([(p[0]+q[0])/2,(p[1]+q[1])/2],f.tags.name,'#eee5ce')
    }
    for(const b of g.structures)dot(b.p,'#bbe1b4')
    for(const b of Object.values(g.vehicles))dot(b.p,'#a4c7d5')
    const objective=g.objective()
    if(objective.p){dot(objective.p,'#f29756',6);label(objective.p,objective.title,'#ffae72',true)}
    if(g.marker){
      c.setLineDash(g.route?[]:[4,4]);c.strokeStyle='#b1e1de';c.lineWidth=2.5
      c.stroke(shape(g.route||[g.p,g.marker]));c.setLineDash([])
      dot(g.marker,'#d3fffb',6);label(g.marker,readableDistance(dist(g.p,g.marker)),'#d3fffb',true)
    }
    const [x,y]=point(g.p)
    c.save();c.translate(x,y);c.rotate(g.camYaw)
    c.beginPath();c.moveTo(0,-12);c.lineTo(8,9);c.lineTo(0,5);c.lineTo(-8,9);c.closePath()
    c.fillStyle='#f3f1e4';c.strokeStyle='#122824';c.lineWidth=2;c.stroke();c.fill();c.restore()
    c.fillStyle='#d9dacb';c.font='500 12px Mono';c.textAlign='left';c.fillText('N ↑',16,26)
    c.fillRect(18,h-18,50*k,2);c.fillText('50 m',18,h-27)
    update('routestatus',g.route?'Following route':g.marker?'Waypoint  ·  '+readableDistance(dist(g.p,g.marker)):esc(g.street||g.town))
  }
}

