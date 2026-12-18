import assert from 'node:assert/strict'
import test from 'node:test'
import {PerspectiveCamera,Scene,Vector3,Vector4} from 'three'
import {applyDisplay,displayDefaults,flashesAllowed,loadDisplay} from '../src/display-options.js'
import {settingsContent} from '../src/panels.js'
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
  for(const textScale of [100,125,150])for(const hudScale of [100,125,150]){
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
  const invalid=loadDisplay({textScale:'150',hudScale:0,highContrast:'true'})
  assert.deepEqual(invalid,displayDefaults)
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

test('the still survivor preview settles each selected pose once and dragging leaves time fixed',()=>{
  const deltas=[],speech=[],rig=new Fitting()
  Object.assign(rig,{rig:{root:{rotation:{}}},last:0,width:400,height:300,cam:new PerspectiveCamera(31,4/3,.06,16),
    gl:{render(){},domElement:{isConnected:true,parentElement:{clientWidth:400,clientHeight:300}}},
    bend:{lerp(){}},face:{animate(time,dt,{talking}){speech.push(talking)}},mixer:{update(dt){deltas.push(dt)}}})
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
