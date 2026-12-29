// No raw network messages or invitation identifiers in the monitor. Only
// allocate a DOM surface and draw spatial probes if the user enables it.
const ms=n=>Number.isFinite(n)?n.toFixed(1)+' ms':'—'
const KiB=n=>(n/1024).toFixed(1)
function contactInset(ctx,shot){
  if(!shot?.predictedCapsules&&!shot?.capsules)return
  ctx.save()
  ctx.beginPath();ctx.rect(215,0,85,156);ctx.clip()
  ctx.fillStyle='#0f2b32';ctx.fillRect(215,0,85,156)
  ctx.translate(257,78)
  ctx.lineCap='round'
  for(const [profile,color] of [[shot.predictedCapsules,'#6bd9ff66'],[shot.capsules,'#ffba5066']]){
    ctx.strokeStyle=color
    for(const [x,y,u,v,r] of profile||[]){
      ctx.lineWidth=r*.92
      ctx.beginPath();ctx.moveTo(x*.46,-y*.46);ctx.lineTo(u*.46,-v*.46);ctx.stroke()
    }
  }
  ctx.fillStyle='white';ctx.fillRect(-5,-.5,10,1);ctx.fillRect(-.5,-5,1,10)
  ctx.fillStyle='#6bd9ff';ctx.fillText('Local',-39,73)
  ctx.fillStyle='#ffba50';ctx.fillText('Server',1,73)
  ctx.restore()
}
export class NetworkMonitor{
  since=performance.now()
  pending=new Map()
  sent=0
  incoming=0
  inputs=0
  snapshots=0
  rejected=0
  gaps=0
  jitter=0
  frames=0
  rates={}
  toggle(){
    if(this.box){this.hide();return}
    const box=this.box=document.createElement('aside')
    box.style.cssText='position:fixed;right:12px;top:12px;z-index:9999;pointer-events:none;color:#f2f6f2;background:#081a1ee8;padding:12px 14px;font:12px/1.55 monospace;white-space:pre;border-left:3px solid #ffa856'
    this.text=document.createElement('div')
    const map=this.map=document.createElement('canvas')
    map.width=300;map.height=156
    box.append(this.text,map)
    document.body.append(box)
  }
  hide(){
    this.box?.remove()
    this.map=this.text=this.box=null
  }
  action(seq,data,owner=false){
    // Only a confirmed owner decision or a seat reset settles a bound action.
    // Do not retain a command body, world, room or invite in the monitor.
    if(this.pending.size>=128){
      for(const [key,row] of this.pending)if(!row.owner){
        this.pending.delete(key)
        break
      }
    }
    this.pending.set(seq,{at:performance.now(),kind:data.cmd,key:data.k,...owner&&{owner:true}})
  }
  settle(seq,decision){
    const action=this.pending.get(seq)
    if(!action?.owner||decision.pending)return
    this.pending.delete(seq)
    if(decision.ui==='clear'){
      this.lastAction={...action,ok:decision.ok,ms:performance.now()-action.at}
      if(!decision.ok)this.rejected++
    }
  }
  receive(m,now,context){
    const prior=this.net
    this.net=m.net
    this.snapshots++
    if(prior&&this.lastAt!=null){
      const expected=(m.tick-this.tick)*1000/prior.hz
      this.jitter+=.125*(Math.abs(now-this.lastAt-expected)-this.jitter)
    }
    if(context.last)this.gaps+=Math.max(0,m.data.seq-context.last-1)
    this.tick=m.tick;this.lastAt=now
    for(const [seq,ok] of m.decisions||[]){
      const a=this.pending.get(seq)
      if(!a||a.owner)continue
      this.lastAction={...a,ok,ms:now-a.at}
      if(!ok)this.rejected++
    }
    context.pendingCrouch=false
    for(const [seq,a] of this.pending){
      if(a.owner)continue
      if(seq<=m.actionAck||now-a.at>4000)this.pending.delete(seq)
      else if(a.key==='KeyC')context.pendingCrouch=true
    }
  }
  frame(s,now,dt){
    this.frames++
    const seconds=(now-this.since)/1000,g=s.game,p=s.replica?.prediction
    if(seconds>=1){
      this.rates={fps:Math.round(this.frames/seconds),up:KiB(this.sent/seconds),down:KiB(this.incoming/seconds),
        inputs:Math.round(this.inputs/seconds),snapshots:Math.round(this.snapshots/seconds),
        corrections:Math.round(((p?.corrections||0)-(this.prior||0))/seconds)}
      this.prior=p?.corrections||0
      this.frames=this.sent=this.incoming=this.inputs=this.snapshots=0
      this.since=now
    }
    if(!this.box||!g||!p||now<this.next)return
    this.next=now+150
    const n=this.net||{},r=this.rates,a=g.shots,v=s.motion,shot=a?.trace.at(-1)
    this.text.textContent=[
      'ELSEWHERE   /   '+(s.origin.startsWith('https:')?'WSS':'WS')+' v2   ·   F8 to close',
      'RTT '+ms(s.rtt)+'   jitter '+ms(this.jitter),
      'TCP loss unavailable   frame gaps '+this.gaps,
      '↓ '+(r.down||0)+'   ↑ '+(r.up||0)+' KiB/s   queue '+KiB(s.ws?.bufferedAmount||0)+' KiB',
      'Server '+n.hz+' Hz   step '+ms(n.stepMs)+'   fan-out '+ms(n.frameMs),
      'Late '+n.late+'   heap '+n.heap+' MiB   client '+(performance.memory?Math.round(performance.memory.usedJSHeapSize/1048576)+' MiB':'—'),
      'Frames '+r.snapshots+'/s   input '+r.inputs+'/s   ack '+s.replica.ack,
      'Playback '+ms(v.delay)+'   remote event '+ms(v.eventAge),
      'Error '+p.error.toFixed(3)+' m   corrections '+r.corrections+'/s   visible '+p.visible,
      'Replay '+p.steps.length+'   actions '+this.pending.size+'   rejected '+this.rejected,
      'Players '+n.active+'   nearby '+(g.peers?.length||0)+'   infected '+g.enemies.length+'/'+n.zombies,
      'FPS '+r.fps+'   frame '+ms(dt*1000)+'   mouse → draw '+ms(this.mouse),
      'Move → draw '+ms(this.move)+'   action ack '+ms(this.lastAction?.ms),
      'Shots '+a.predicted+'   rejected '+a.rejected+'   corrected '+a.corrected,
      'Shot → draw '+ms(shot?.drawMs)+'   audio dispatch '+ms(shot?.audioMs),
      'Marker '+ms(shot?.hitMs)+'   confirm '+ms(shot?.ms)+'   rewind '+ms(shot?.rewindMs),
      shot?'#'+shot.serial+'   '+shot.status+'   '+(shot.outcome?.reason||shot.reason||'')+
        '   '+String(shot.targets?.[0]?.[0]??'').slice(0,32):'No shots',
      'White local · gold server · blue peers · red infected'
    ].join('\n')
    const ctx=this.map.getContext('2d')
    ctx.clearRect(0,0,300,156)
    const xy=p=>[150+(p[0]-g.p[0])*.75,78+(p[1]-g.p[1])*.75]
    function dot(p,color,r=2){
      if(!p)return
      ctx.fillStyle=color;ctx.beginPath();ctx.arc(...xy(p),r,0,Math.PI*2);ctx.fill()
    }
    ctx.strokeStyle='#55696f'
    ctx.beginPath();ctx.arc(150,78,93*.75,0,Math.PI*2);ctx.stroke()
    for(const z of g.enemies)dot(z.p,z.hp<=0?'#899':'#ff7364',1.6)
    for(const peer of g.peers||[])dot(peer.p,'#6bd9ff',3)
    for(const e of g.effects.flying)dot(e.p,'#eda',2)
    const hit=shot?.outcome?.point||shot?.point
    if(hit?.p){ctx.strokeStyle='#ffba50';ctx.beginPath();ctx.moveTo(150,78);ctx.lineTo(...xy(hit.p));ctx.stroke()}
    dot(p.authority,'#ffa856',5);dot(g.p,'white',2)
    contactInset(ctx,shot)
  }
}
