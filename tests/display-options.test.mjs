import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {Matrix4,Object3D,PerspectiveCamera,Scene,Vector3,Vector4} from 'three'
import {applyDisplay,displayDefaults,flashesAllowed,loadDisplay} from '../src/display-options.js'
import {panel,settingsContent} from '../src/panels.js'
import {LampPool} from '../src/local-lights.js'
import {Plumes} from '../src/plumes.js'
import {View} from '../src/renderer.js'
import {blink,indicate,lampBits,lampPower} from '../src/vehicle-electrics.js'
import {Fitting} from '../src/fitting.js'

test('motion follows the operating system until explicitly set, with independent flashes and reset',()=>{
  const saved={motion:false,volume:.17}
  assert.deepEqual(loadDisplay(saved),{...displayDefaults,...saved,motionMode:1})
  assert.equal(loadDisplay({motion:true}).motionMode,0)
  assert.equal(loadDisplay({motion:false,motionMode:0}).motionMode,0)
  assert.equal(loadDisplay({motionMode:'1',flashMode:-1}).motionMode,0)
  assert.equal(loadDisplay({motionMode:'1',flashMode:-1}).flashMode,0)
  const status={},root={dataset:{},querySelector:id=>id==='#effectStatus'?status:null}
  for(const motionMode of [0,1,2])for(const flashMode of [0,1,2]){
    const s=loadDisplay({motionMode,flashMode})
    for(const reduce of [false,true,false]){
      applyDisplay(s,reduce,root)
      const moves=[!reduce,false,true][motionMode],flashes=[moves,false,true][flashMode]
      assert.equal(s.motion,moves)
      assert.equal(flashesAllowed(s),flashes)
      assert.deepEqual(root.dataset,{motion:moves?'full':'reduced',flashes:flashes?'full':'reduced',text:'100',hud:'100',contrast:'standard'})
      assert.equal(status.textContent,'Motion '+root.dataset.motion+' · Flashes '+root.dataset.flashes)
      const next=loadDisplay(JSON.parse(JSON.stringify(s)))
      applyDisplay(next,!reduce,root)
      assert.equal(next.motion,[reduce,false,true][motionMode])
    }
    Object.assign(s,displayDefaults)
    applyDisplay(s,true,root)
    assert(!s.motion&&!flashesAllowed(s))
    applyDisplay(s,false,root)
    assert(s.motion&&flashesAllowed(s))
  }
  const html=settingsContent({motionMode:2,flashMode:1})
  for(const [key,mode] of [['motionMode',2],['flashMode',1]]){
    const options=html.split('data-option="'+key+'"')[1].split('</select>')[0]
    assert(options.includes('value="'+mode+'" selected'))
    assert.equal(options.match(/ selected/g).length,1)
  }
})

test('menus and HUD scale independently and invalid values cannot obscure the settings panel',()=>{
  const root={dataset:{},querySelector:()=>null}
  for(const textScale of [100,125,150,200])for(const hudScale of [100,125,150,200]){
    const s=loadDisplay({textScale,hudScale,highContrast:true})
    applyDisplay(s,false,root)
    assert.equal(root.dataset.text,''+textScale)
    assert.equal(root.dataset.hud,''+hudScale)
    assert.equal(root.dataset.contrast,'high')
    const html=settingsContent(s)
    for(const [key,n] of Object.entries({textScale,hudScale})){
      const options=html.split('data-option="'+key+'"')[1].split('</select>')[0]
      assert(options.includes('value="'+n+'" selected>'+n+'%'))
    }
    assert.match(html,/data-option="highContrast" checked/)
  }
  const css=readFileSync(new URL('../src/accessibility.css',import.meta.url),'utf8')
  assert(css.includes(':root[data-text="200"]{--menu-scale:2}'))
  assert(css.includes(':root[data-hud="200"]{--hud-scale:2}'))
  const prior={textScale:200,hudScale:125,quality:1}
  assert.deepEqual(loadDisplay(JSON.parse(JSON.stringify(prior))),{...displayDefaults,...prior})
  assert.equal(loadDisplay({...prior,textScale:175}).textScale,100)
  const invalid=loadDisplay({textScale:'150',hudScale:0,highContrast:'true'})
  assert.deepEqual(invalid,displayDefaults)
})

test('narrow Settings rows reserve a full decimal beside each sound slider',()=>{
  const levels={volume:.53,effects:.93,ambience:.85,interface:.82,score:.69}
  const html=settingsContent(levels)
  const css=readFileSync(new URL('../src/accessibility.css',import.meta.url),'utf8')
  const readout=css.match(/\.sheet label\.setting \.row>b\{([^}]+)\}/)?.[1]||''
  assert.match(readout,/flex:none/)
  const columns=Number(readout.match(/min-width:(\d+)ch/)?.[1])
  for(const [key,value] of Object.entries(levels)){
    assert(html.includes(`<span class="row"><b id="n-${key}" aria-hidden="true">${value}</b><input type="range" data-option="${key}"`),key)
    assert(columns>=String(value).length,key)
  }
})

test('device reset opens a separate confirmation with Cancel first and explains accessibility changes',t=>{
  const old=Object.getOwnPropertyDescriptor(globalThis,'document')
  t.after(()=>{if(old)Object.defineProperty(globalThis,'document',old);else delete globalThis.document})
  const host={querySelectorAll:()=>[]}
  globalThis.document={getElementById:()=>host}
  const settings=Object.freeze({...displayDefaults,textScale:150,hudScale:150,mute:true,highContrast:true,captionMode:2})
  panel({panelId:'settings',settings})
  assert.match(host.innerHTML,/data-do="defaults"/)
  assert.doesNotMatch(host.innerHTML,/data-do="applyDefaults"/)
  assert.match(host.innerHTML,/id="settingsStatus" role="status"/)
  panel({panelId:'defaults',settings})
  assert.deepEqual([...host.innerHTML.matchAll(/data-do="(.*?)"/g)].map(m=>m[1]),['close','applyDefaults'])
  for(const phrase of ['Cancel','100%','High contrast','captions','Motion','Sound','keyboard','Saved games','Reset settings'])
    assert(host.innerHTML.includes(phrase),phrase)
})

test('music level preserves its value and describes the inactive Ambient score setting',()=>{
  for(const music of [true,false]){
    const content=settingsContent({score:.47,music})
    const slider=content.match(/<input type="range" data-option="score"[^>]*>/)[0]
    assert.match(slider,/value="0.47"/)
    assert.doesNotMatch(slider,/disabled/)
    assert.equal(slider.includes('aria-describedby="scoreState"'),!music)
    assert.equal(content.includes('id="scoreState" class="note" role="status" hidden'),music)
    const state=content.match(/data-option="score"[^>]*><b id="scoreOff" aria-hidden="true"( hidden)?>Off<\/b>/)
    assert.ok(state)
    assert.equal(!!state[1],music)
    assert.match(content,/Ambient score is off.*under Sound/)
  }
})

test('steady warning lights stay legible through an off phase and expire at the same time',()=>{
  for(const [direction,left,right] of [[-1,1,0],[1,0,1],[2,1,1]]){
    const v={brake:true,gear:-1}
    indicate(v,direction,3)
    assert.equal(blink(v,3.4),0)
    assert.equal(blink(v,3.4,true),direction)
    assert.equal(lampBits(v,3.4,true,false,true),17+4*left+8*right)
    assert.deepEqual(lampPower(v,3.4,new Vector4(),true).toArray(),[left,right,1,1])
    assert.equal(blink(v,v.signalUntil,true),0)
    assert.equal(blink(v,3.4),0)
  }
  const bank=()=>({value:Array.from({length:6},()=>new Vector4())})
  const u={pools:bank(),paintLight:bank(),day:{value:.4},steadyLights:{value:0}}
  const lamps=new LampPool(),lights=[{p:[0,0],y:2,metro:true,signal:true,flicker:true,kind:'strip'}]
  const sample=time=>{
    lamps.write(u,lights,{p:[0,0],time,y:0},[0,0])
    return u.pools.value[0].w
  }
  assert(sample(.11)<sample(.28))
  u.steadyLights.value=1
  assert.equal(sample(.92),sample(1.29))
  assert(sample(1.3)>1)
})

test('reduced flashes remove bright bursts and reflected light while keeping visible smoke and health cues',()=>{
  const value=value=>({value})
  const view={scene:new Scene(),origin:[0,0],settings:{motion:true},uniforms:{
    blastLight:value(new Vector4()),day:value(.6),cloud:value(null),
    lampAxis:value(new Vector3()),sun:value(new Vector3()),directSun:value(0)
  },screen:{sunFacing:{},lensPower:{},boost:{},damage:{},lowLife:{}},eyeView:{}}
  const plumes=new Plumes(view),g={time:.05,p:[0,0],health:20,damage:1,effects:{flying:[],blasts:[]}}
  for(const kind of ['flash','stun','blast']){
    g.effects.blasts=[{kind,time:0,p:[1,1],ground:0,y:0,size:1,seed:3}]
    const before=structuredClone(g)
    view.settings.flashMode=2
    plumes.update(view,g)
    const count=plumes.count
    assert(view.uniforms.blastLight.value.w>0)
    View.prototype.atmosphere.call(view,g)
    assert.equal(view.screen.damage.value,1)
    view.settings.flashMode=1
    plumes.update(view,g)
    assert.equal(view.uniforms.blastLight.value.w,0)
    assert(plumes.count>0&&plumes.count<count,kind)
    View.prototype.atmosphere.call(view,g)
    assert.equal(view.screen.damage.value,0)
    assert(view.screen.lowLife.value>0)
    assert.deepEqual(g,before)
  }
})

function survivorPreview(width=400,height=300){
  const fitting=new Fitting(),head=new Object3D()
  head.position.set(.08,1.68,.1)
  const canvas={isConnected:true,clientHeight:height,setPointerCapture(){},parentElement:{clientWidth:width,clientHeight:height}}
  Object.assign(fitting,{rig:{root:new Object3D(),head,focus:new Vector3()},force:true,
    cam:new PerspectiveCamera(31,1,.06,16),
    gl:{domElement:canvas,setSize(){},render(scene,cam){cam.updateMatrixWorld()}},
    bend:{lerp(){}},face:{animate(){}},mixer:{update(){}}})
  fitting.bindControls(canvas)
  return fitting
}

test('leaving a full-body walk restores the previous portrait without resetting preview lighting or infection',()=>{
  const f=survivorPreview()
  f.draft={}
  f.setView(true)
  f.turn(.35)
  f.zoomBy(1.36)
  f.pan=.035
  f.revealHeadgear=true
  const view=()=>[f.zoom,f.yaw,f.pan,f.inspectHead,f.revealHeadgear,f.pose]
  const old=view(),back=f.rememberView()
  f.setView(false)
  f.pose=1
  f.stage=3
  f.key={intensity:1.2}
  let next
  f.transition=()=>{next=f.pose}
  back()
  assert.deepEqual(view(),old)
  assert.equal(next,0)
  assert.equal(f.stage,3)
  assert.equal(f.key.intensity,1.2)
})

test('scrolling out from a face close-up fits the whole survivor from crown to soles',()=>{
  const fitting=survivorPreview(300,400)
  fitting.setView(true)
  fitting.draw(100,false)
  const project=y=>new Vector3(0,y,.22).project(fitting.cam).y
  assert(project(0)<-1)
  for(let i=0;i<24;i++)fitting.gl.domElement.onwheel({deltaY:100,preventDefault(){}})
  fitting.draw(200,false)
  assert(Math.abs(project(0))<.9,'soles outside preview at '+project(0))
  assert(Math.abs(project(1.95))<.9,'crown outside preview at '+project(1.95))
})

test('zooming out after a vertical drag and using Full body both frame wide and tall previews',()=>{
  for(const [width,height,deltaMode,deltaY] of [[255,500,1,3],[400,255,2,1]]){
    const fitting=survivorPreview(width,height)
    const canvas=fitting.gl.domElement
    const visible=()=>{
      const sole=new Vector3(.25,0,.4).project(fitting.cam)
      const crown=new Vector3(0,1.95,.22).project(fitting.cam)
      const elbow=new Vector3(.68,1.25,.35).project(fitting.cam)
      assert(sole.y>-.95&&sole.y<-.3)
      assert(crown.y>.3&&crown.y<.95)
      assert(Math.abs(elbow.x)<.95)
    }
    fitting.setView(true)
    canvas.onpointerdown({pointerId:1,clientX:0,clientY:0})
    canvas.onpointermove({clientX:50,clientY:-350})
    canvas.onpointerup()
    for(let i=0;i<12;i++)canvas.onwheel({deltaMode,deltaY,preventDefault(){}})
    fitting.draw(100,false)
    visible()
    fitting.setView(true)
    fitting.draw(200,false)
    const face=fitting.rig.head.position.clone().project(fitting.cam)
    assert(Math.hypot(face.x,face.y)<.01)
    fitting.setView(false)
    fitting.draw(300,false)
    visible()
  }
})

test('Nose & lips keeps the nose tip and smile in frame throughout six zoom steps',()=>{
  for(const [width,height] of [[778,636],[320,155],[295,495]]){
    const fitting=survivorPreview(width,height)
    const {head}=fitting.rig
    fitting.draft={}
    fitting.section='Profile'
    fitting.trackHead(head,new Matrix4())
    fitting.setView(true)
    fitting.dirty=false // Project the landmarks without generating a dressed mesh.
    const project=(x,y,z)=>head.localToWorld(new Vector3(x,y,z)).project(fitting.cam)
    for(let i=0;i<=6;i++){
      if(i)fitting.zoomBy(1.36)
      for(const yaw of [-.46,0,.46]){
        head.rotation.set(.06,yaw,.04)
        fitting.force=true
        fitting.draw(100,false)
        // Cover short and long faces, the nose tip, and both lip corners.
        for(const [x,y,z] of [[0,.07,.175],[0,.058,.16],[-.027,.041,.146],[.027,.041,.146],[0,.02,.154]]){
          const p=project(x,y,z)
          assert(Math.abs(p.x)<.95&&Math.abs(p.y)<.95&&Math.abs(p.z)<1,JSON.stringify({i,width,yaw,p}))
        }
      }
    }
    fitting.section='Eyes'
    fitting.force=true
    fitting.draw(100,false)
    assert(Math.abs(project(0,.104,.066).y)<.01)
  }
})

test('the skinned preview curls the hands smoothly with the sprint blend',()=>{
  const preview=survivorPreview()
  preview.rig.clock={value:0}
  preview.rig.curl=new Vector3()
  const sprint={weight:0,isRunning(){return this.weight>0},getEffectiveWeight(){return this.weight}}
  preview.actions=[null,null,sprint]
  const bend=weight=>{
    sprint.weight=weight
    preview.force=true
    preview.draw(100,false)
    return preview.rig.curl.x
  }
  const walk=bend(0),blend=bend(.5),run=bend(1)
  assert(walk<blend&&blend<run)
  assert.equal(bend(0),walk)
})

test('the still survivor preview settles each selected pose once and dragging leaves time fixed',()=>{
  const deltas=[],speech=[],rig=survivorPreview()
  rig.rig.head.position.z=0
  rig.face.animate=(time,dt,{talking})=>speech.push(talking)
  rig.mixer.update=dt=>deltas.push(dt)
  for(const pose of [0,1,2,3]){
    rig.pose=pose;rig.force=rig.poseChanged=true
    rig.draw(100,false)
    rig.draw(250,false)
    rig.force=true;rig.draw(300,false)
  }
  assert.deepEqual(deltas,[.31,0,.31,0,.31,0,.31,0])
  assert.deepEqual(speech,[false,false,false,false,false,false,true,true])
  const distance=rig.cam.position.z
  rig.zoom=2;rig.force=true;rig.draw(320,false)
  assert.equal(rig.cam.position.z,distance/2)
  assert.equal(deltas.at(-1),0)
  rig.draw(350,true)
  assert(deltas.at(-1)>0)
})

test('wheel, camera buttons and a pinch share the full-body limits without dropping a pointer',()=>{
  const fitting=survivorPreview(460,540),c=fitting.gl.domElement
  const event=(pointerId,clientX,clientY=100)=>({pointerId,clientX,clientY})
  fitting.zoomBy(1.5)
  assert.equal(fitting.zoom,1.5)
  const yaw=fitting.yaw
  c.onpointerdown(event(1,100))
  c.onpointerdown(event(2,200))
  c.onpointermove(event(2,300))
  assert.equal(fitting.zoom,3)
  assert.equal(fitting.yaw,yaw)
  c.onpointerup(event(2,300))
  c.onpointermove(event(1,110))
  assert(Math.abs(fitting.yaw-yaw-.14)<.001)
  c.onpointercancel(event(1,110))
  const end=fitting.yaw
  c.onpointermove(event(1,150))
  assert.equal(fitting.yaw,end)
  fitting.zoomBy(.001)
  const min=fitting.zoom
  c.onwheel({deltaY:200,preventDefault(){}})
  assert.equal(fitting.zoom,min)
  assert(min<1)
})

test('the preview floor follows the shadow plane across tall and compact setup panels',()=>{
  const fitting=survivorPreview(310,556),el=fitting.gl.domElement.parentElement
  const props={}
  let writes=0
  el.style={setProperty:(key,value)=>{props[key]=parseFloat(value)/100;writes++}}
  for(const [w,h] of [[310,556],[430,285],[250,485],[730,750]]){
    el.clientWidth=w;el.clientHeight=h
    fitting.setView(false)
    fitting.draw(100,false)
    const top=props['--floor-top'],ry=props['--floor-height']/2,rx=props['--floor-width']/2
    assert(ry>0&&rx>0&&top+ry<1)
    for(const x of [-.34,.34])for(const z of [-.19,.23]){
      const foot=new Vector3(x,0,z).project(fitting.cam)
      assert(Math.hypot(.5*foot.x/rx,(.5-.5*foot.y-top)/ry)<1)
    }
    const last=writes
    fitting.draw(150,true)
    assert.equal(writes,last,'an idle animation does not restyle the floor')
  }
})

test('setup scrolls on touch and wheel, while the studio still allows panning and zoom',()=>{
  const fitting=survivorPreview(),canvas=fitting.gl.domElement
  canvas.closest=()=>({scrollHeight:830,clientHeight:350})
  const drag=()=>{
    canvas.onpointerdown({pointerType:'touch',pointerId:1,clientX:21,clientY:220})
    canvas.onpointermove({pointerType:'touch',pointerId:1,clientX:21,clientY:50})
    canvas.onpointerup({pointerId:1})
  }
  let consumed=0
  const wheel=()=>canvas.onwheel({deltaY:-150,preventDefault(){consumed++}})
  drag();wheel()
  assert.equal(fitting.pan,0)
  assert.equal(fitting.zoom,1)
  assert.equal(consumed,0)
  fitting.draft={}
  drag();wheel()
  assert(fitting.pan<0&&fitting.zoom>1)
  assert.equal(consumed,1)
  fitting.setView(false)
  assert.equal(fitting.zoom,1)
  assert.equal(fitting.pan,0)
})

test('a large setup wheel gesture stops at the face while the editor can inspect details',()=>{
  const fitting=survivorPreview(420,600)
  const wheel=()=>fitting.gl.domElement.onwheel({deltaY:-1800,preventDefault(){}})
  fitting.setView(true)
  const portrait=fitting.zoom
  fitting.setView(false)
  wheel()
  assert.equal(fitting.zoom,portrait)
  fitting.draft={}
  wheel()
  assert(fitting.zoom>portrait)
})
