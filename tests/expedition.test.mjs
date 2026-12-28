import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {closeExpedition,expeditionAction,expeditionPanel,rallyPoint,stepExpedition,teammate} from '../src/expedition.js'
import {readDescription} from '../src/expedition-link.js'
import {readLocation} from '../src/location.js'
import {panel} from '../src/panels.js'
import {View} from '../src/renderer.js'
import {Survivor} from '../src/survivor.js'
import {world} from './fixture.mjs'
import {changeBuild} from '../src/wardrobe/dna.js'
import {starterDNA} from '../src/wardrobe/identity.js'
import {generateAppearance,encodeAppearance} from '../Elsewhere/characters/appearance.js'
import {equipHuman} from '../src/human/persistence.js'
import {wornHuman} from '../src/human/wardrobe.js'
import {dress} from '../src/wardrobe/wardrobe.js'
import {wearOutfit,visibleWardrobe} from '../src/wardrobe/gameplay.js'

const sdp=['v=0','m=application 9 UDP/DTLS/SCTP webrtc-datachannel','a=candidate:1 udp',''].join('\r\n')
function peers(t){
  const sockets=[]
  class Peer{
    constructor(options){
      this.options=options;this.iceGatheringState='complete';sockets.push(this)
    }
    createDataChannel(label,options){
      assert.deepEqual(options,{negotiated:true,id:0,ordered:true})
      const data=[]
      return this.channel={readyState:'connecting',bufferedAmount:0,data,
        send:v=>data.push(v),close(){this.readyState='closed'}}
    }
    createOffer(){return {type:'offer',sdp}}
    createAnswer(){return {type:'answer',sdp}}
    setLocalDescription(desc){this.localDescription=desc}
    setRemoteDescription(desc){this.remoteDescription=desc}
    close(){this.closed=true}
  }
  const previous=globalThis.RTCPeerConnection
  globalThis.RTCPeerConnection=Peer
  const a=world(),b=world()
  b.p=[38,0]
  t.after(()=>{
    closeExpedition(a);closeExpedition(b)
    if(previous)globalThis.RTCPeerConnection=previous
    else delete globalThis.RTCPeerConnection
  })
  const act=(g,action,code='',server='')=>expeditionAction(g,action,()=>{},{
    getElementById:id=>({value:id==='teamServer'?server:code})
  })
  const output=g=>expeditionPanel(g).match(/id="teamOutput"[^>]*>([^<]+)/)?.[1].replaceAll('&quot;','"')
  function drain(){
    let pending=true
    while(pending){
      pending=false
      for(const [from,to] of [[0,1],[1,0]]){
        const {data}=sockets[from].channel
        while(data.length){
          sockets[to].channel.onmessage?.({data:data.shift()})
          pending=true
        }
      }
    }
  }
  async function connect(legacy=false,layers=true){
    function description(g){
      const code=JSON.parse(output(g))
      if(legacy)delete code.survivor
      if(!layers)delete code.humanLayers
      return JSON.stringify(code)
    }
    await act(a,'invite')
    await act(b,'join',description(a))
    await act(a,'accept',description(b))
    for(const {channel} of sockets){
      channel.readyState='open';channel.onopen()
    }
    drain()
  }
  return {a,b,act,output,sockets,drain,connect}
}

test('a private start location retains signed coordinates and the unmodified seed',()=>{
  const g={mode:'explore',seed:'جزر & 雲 + Ōne',p:[-482.10007431,1.7e-8]}
  const html=expeditionPanel(g)
  const input=html.match(/id="teamLocation"[^>]+/)[0]
  assert.match(input,/dir="ltr" translate="no"/)
  const fragment=input.match(/value="([^"]+)"/)[1].replaceAll('&amp;','&')
  assert.deepEqual(readLocation(fragment),{seed:g.seed,point:g.p})
})

test('opening Team is offline, the start fragment works, and a mismatched world never creates a guest peer',async t=>{
  const {a,b,act,output,sockets}=peers(t)
  const html=expeditionPanel(a)
  assert.match(html,/Create invitation/)
  const fragment=html.match(/id="teamLocation"[^>]*value="([^"]+)/)[1].replaceAll('&amp;','&')
  assert.deepEqual(readLocation(fragment),{seed:a.seed,point:a.p})
  assert.equal(sockets.length,0)
  await act(a,'invite','','https://untrusted.invalid')
  assert.equal(sockets.length,0)
  await act(a,'invite')
  const invite=JSON.parse(output(a))
  assert.deepEqual(sockets[0].options,{iceServers:[]})
  for(const overwrite of [{seed:'different'},{generator:'another'},{type:'answer'},
    {sdp:sdp+'m=audio 9 UDP/TLS/RTP/SAVPF 111\r\n'},{sdp:'x'.repeat(66000)}]){
    await act(b,'join',JSON.stringify({...invite,...overwrite}))
    assert.equal(sockets.length,1)
  }
  assert.throws(()=>readDescription('null',a.seed),/complete/)
  await act(b,'join',output(a),'stun.example.org:3478')
  assert.deepEqual(sockets[1].options,{iceServers:[{urls:'stun:stun.example.org:3478'}]})
  const bad={...JSON.parse(output(b)),room:'f'.repeat(32)}
  await act(a,'accept',JSON.stringify(bad))
  assert.equal(sockets[0].remoteDescription,undefined)
  assert.match(expeditionPanel(a),/another invitation/)
  await act(a,'accept',output(b))
  assert.equal(sockets[0].remoteDescription.type,'answer')
})

test('a verified team exchanges positions, marks only by choice and visits a shared rally on foot',async t=>{
  const {a,b,act,connect,sockets,drain}=peers(t)
  await connect()
  assert.deepEqual(teammate(a).p,b.p)
  assert.deepEqual(teammate(b).p,a.p)
  assert.match(expeditionPanel(a),/Two survivors connected/)
  assert.doesNotMatch(expeditionPanel(a),/teamOutput/)
  const before=structuredClone(b.bag)
  await act(a,'ping');drain()
  assert.deepEqual(rallyPoint(b).p,a.p)
  assert(!b.marker)
  await act(b,'mark');assert.deepEqual(b.marker,a.p)
  assert.notEqual(b.marker,rallyPoint(b).p)
  b.p=[3,0];b.driving='car'
  stepExpedition(b,.12);drain()
  assert(!rallyPoint(a).done)
  b.driving=null;b.y=6
  stepExpedition(b,.12);drain()
  assert(!rallyPoint(a).done)
  b.crouch=true;b.y=0
  stepExpedition(b,.12);drain();stepExpedition(a,.12);drain()
  assert(rallyPoint(a).done&&rallyPoint(b).done)
  assert.equal(teammate(a).mode,'crouch')
  assert.deepEqual(b.bag,before)
  assert(!JSON.stringify(a.snapshot()).includes('webrtc-datachannel'))
  assert(!Object.hasOwn(a.snapshot(),'team'))
  await act(a,'follow')
  assert.deepEqual(a.marker,b.p)
  const channel=sockets[0].channel
  channel.bufferedAmount=65536
  stepExpedition(a,.11)
  assert.deepEqual(channel.data,[])
  await act(a,'leave')
  assert(sockets[0].closed)
  assert(!teammate(a)&&!rallyPoint(a))
  sockets[1].channel.onclose()
  assert(!teammate(b)&&sockets[1].closed)
})

test('Team negotiates custom clothing, sends changes once and refuses malformed attire',async t=>{
  const {a,b,connect,drain,sockets}=peers(t)
  assert(wearOutfit(a,dress(36,123)))
  await connect()
  assert.deepEqual(teammate(b).wardrobe,visibleWardrobe(a))
  assert(wearOutfit(a,dress(86,37,3)))
  stepExpedition(a,.11);drain()
  assert.deepEqual(teammate(b).wardrobe,visibleWardrobe(a))
  stepExpedition(a,.11)
  assert.deepEqual(sockets[0].channel.data.map(v=>JSON.parse(v)[0]),['position'])
  assert(wearOutfit(a,null))
  stepExpedition(a,.11);drain()
  assert.deepEqual(teammate(b).wardrobe,visibleWardrobe(a))
  sockets[1].channel.onmessage({data:JSON.stringify(['wardrobe','[12,0,-1,9999]',''])})
  assert(!teammate(b)&&sockets[1].closed)
})

test('Team sends the selected build with clothing, retains it on a snap and clears a restored look',async t=>{
  const {a,b,connect,sockets,drain}=peers(t)
  a.dna=changeBuild(starterDNA('hiker'),'Curvy')
  b.dna=changeBuild(starterDNA('hiker'),'Heavy')
  await connect()
  assert.equal(teammate(a).dna,b.dna)
  assert.equal(teammate(b).dna,a.dna)
  a.p=[80,22]
  stepExpedition(a,.11)
  assert.deepEqual(sockets[0].channel.data.map(v=>JSON.parse(v)[0]),['position'])
  drain()
  assert.equal(teammate(b).dna,a.dna)
  const look=teammate(b).wardrobe
  a.wardrobe=look
  a.dna=changeBuild(a.dna,'Athletic')
  stepExpedition(a,.11);drain()
  assert.equal(teammate(b).dna,a.dna)
  delete a.dna
  stepExpedition(a,.11);drain()
  assert.equal(teammate(b).dna,undefined)
  assert.deepEqual(teammate(b).wardrobe,look)
  sockets[1].channel.onmessage({data:JSON.stringify(['wardrobe','','invalid'])})
  assert(!teammate(b)&&sockets[1].closed)
})

test('Team syncs a public human separately, sending only the new condition after an injury',async t=>{
  const {a,b,connect,sockets,drain}=peers(t)
  const person=generateAppearance(99,'Medic'),publicCode=encodeAppearance(person)
  person.morphs.firmness=.7
  equipHuman(a,encodeAppearance(person))
  await connect()
  assert.equal(teammate(b).human,publicCode)
  assert.notEqual(teammate(b).human,a.human)
  a.humanState.blood=1
  stepExpedition(a,.11)
  const updates=sockets[0].channel.data.map(value=>JSON.parse(value)).filter(row=>row[0]==='human')
  assert.equal(updates.length,1)
  assert.equal(updates[0].length,2)
  drain()
  assert.equal(teammate(b).humanState.blood,1)
  equipHuman(a,undefined)
  stepExpedition(a,.11);drain()
  assert.equal(teammate(b).human,undefined)
  sockets[1].channel.onmessage({data:JSON.stringify(['human',publicCode,'bad'])})
  assert.ok(!teammate(b)&&sockets[1].closed)
})

test('Team distinguishes actual equipment from the fallback wardrobe, including unequip',async t=>{
  const {a,b,connect,sockets,drain}=peers(t)
  equipHuman(a,encodeAppearance(generateAppearance(12)))
  a.equip={armour:'vest'}
  await connect()
  const projected=g=>wornHuman(g,visibleWardrobe(g))
  assert.deepEqual(teammate(b).wardrobe,visibleWardrobe(a))
  assert.deepEqual(projected(teammate(b)),projected(a))
  a.equip={}
  stepExpedition(a,.11);drain()
  assert.equal(projected(teammate(b)),undefined)
  sockets[1].channel.onmessage({data:JSON.stringify(['wardrobe','@-1[1,2,-1]',''])})
  assert(!teammate(b)&&sockets[1].closed)
})

test('an earlier Team human profile retains the original wardrobe format',async t=>{
  const {a,b,connect}=peers(t)
  equipHuman(a,encodeAppearance(generateAppearance(12)))
  a.equip={armour:'vest'}
  await connect(false,false)
  assert.equal(teammate(b).human,a.human)
  assert.deepEqual(teammate(b).wardrobe,visibleWardrobe(a))
  assert.equal(wornHuman(teammate(b),teammate(b).wardrobe),teammate(b).wardrobe)
})

test('a wardrobe-only peer still receives the old attire shape and sees the selected rig',async t=>{
  const {a,b,connect,sockets,drain}=peers(t)
  a.dna=changeBuild(starterDNA('hiker'),'Heavy')
  equipHuman(a,encodeAppearance(generateAppearance(12)))
  await connect(true)
  assert.equal(teammate(b).dna,undefined)
  assert.equal(teammate(b).human,undefined)
  assert.equal(teammate(b).outfit,'hiker')
  assert.deepEqual(teammate(b).wardrobe,visibleWardrobe(a))
  a.wardrobe=dress(11,34,-1)
  stepExpedition(a,.11)
  const packet=JSON.parse(sockets[0].channel.data[0])
  assert.equal(packet[0],'wardrobe')
  assert.equal(packet.length,2)
  drain()
  assert.deepEqual(teammate(b).wardrobe,visibleWardrobe(a))
})

test('J → Team is available in both open-world modes and never opens a connection on its own',t=>{
  const {a,sockets}=peers(t)
  const element={querySelectorAll:()=>[]}
  globalThis.document={getElementById:()=>element}
  t.after(()=>{delete globalThis.document})
  for(const mode of ['survival','explore']){
    a.mode=mode
    panel({panelId:'journal',group:'Team',game:a})
    assert.match(element.innerHTML,/data-do="group:Team"/)
    assert.match(element.innerHTML,/data-do="expedition:invite"/)
    assert.match(element.innerHTML,/data-do="expedition:join"/)
  }
  a.mode='horde'
  panel({panelId:'journal',group:'Team',game:a})
  assert.doesNotMatch(element.innerHTML,/data-do="group:Team"|data-do="expedition:/)
  assert.equal(sockets.length,0)
})

test('expiry, network failure and cancellation each release the peer with no automatic rejoin',async t=>{
  const {a,b,sockets,act}=peers(t)
  let pulse
  t.mock.method(globalThis,'setInterval',fn=>{pulse=fn;return 0})
  let now=Date.now()
  t.mock.method(Date,'now',()=>now)
  await act(a,'invite')
  now+=301000;pulse()
  assert(sockets[0].closed)
  assert.match(expeditionPanel(a),/expired/)
  await act(a,'invite')
  sockets[1].connectionState='failed'
  sockets[1].onconnectionstatechange()
  assert.match(expeditionPanel(a),/failed/)
  assert(sockets[1].closed)
  const creating=act(b,'invite')
  closeExpedition(b)
  await creating
  assert(sockets[2].closed)
  assert.equal(sockets.length,3)
  assert.doesNotMatch(expeditionPanel(b),/teamOutput/)
})

test('the nearby teammate uses a real animated rig, never writes footsteps and releases on disconnect',async t=>{
  const {a,b,connect,drain}=peers(t)
  b.dna=changeBuild(starterDNA('hiker'),'Powerful')
  await connect()
  globalThis.self=globalThis
  globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}})
  t.after(()=>{delete globalThis.self;delete globalThis.createImageBitmap})
  const bytes=new Uint8Array(readFileSync('assets/characters/hiker.glb'))
  const {scene,animations}=await new GLTFLoader().parseAsync(bytes.buffer,'')
  const mesh=scene.getObjectByProperty('isSkinnedMesh',true)
  const actor=new Survivor({material:()=>({defines:{}})},'hiker',{root:scene,mesh,animations})
  const view={teamRig:actor}
  const start=a.tracks.length
  let frames=0
  const pose=(rig,state,y)=>{
    rig.root.position.set(state.p[0],y,state.p[1])
    rig.pose(state,frames/60,1/60)
    rig.root.updateMatrixWorld(true)
    frames++
  }
  for(let i=0;i<40;i++){
    b.speed=2;b.p[1]-=2/60
    stepExpedition(b,1/60);drain();stepExpedition(a,1/60);drain()
    View.prototype.drawTeammate.call(view,a,pose)
  }
  assert.equal(frames,40)
  assert.equal(actor.identity.code,b.dna)
  for(const bone of mesh.skeleton.bones)assert(bone.matrixWorld.elements.every(Number.isFinite))
  assert.equal(a.tracks.length,start)
  let disposed=false
  actor.dispose=()=>{disposed=true}
  closeExpedition(a)
  View.prototype.drawTeammate.call(view,a,pose)
  assert(disposed)
})

test('simultaneous rally points converge and a dead survivor disconnects without a retry',async t=>{
  const {a,b,connect,act,drain,sockets}=peers(t)
  await connect()
  await act(a,'ping');await act(b,'ping');drain()
  assert.deepEqual(rallyPoint(a).p,a.p)
  assert.deepEqual(rallyPoint(b).p,a.p)
  await act(b,'ping');drain()
  assert.deepEqual(rallyPoint(a).p,b.p)
  a.dead=true;stepExpedition(a,.01)
  assert(sockets[0].closed)
  await act(a,'invite')
  assert.equal(sockets.length,2)
})

test('a forged handshake cannot start position sharing',async t=>{
  const {a,act,sockets}=peers(t)
  await act(a,'invite')
  const {channel}=sockets[0]
  channel.readyState='open';channel.onopen()
  channel.onmessage({data:'["position",5,0,0,0,1,"walk","hiker",0]'})
  assert(sockets[0].closed)
  assert.equal(channel.data.length,1)
  assert(!teammate(a))
})
for(const [title,data] of [
  ['an unknown action','["changeInventory",100]'],
  ['an invalid world coordinate','["position",1e32,0,0,0,2,"walk","hiker",0]'],
  ['a malformed position','["position",0,null,0,0,2,"walk","hiker",0]'],
  ['an unrecognised model','["position",0,0,0,0,2,"walk","unknown",0]'],
  ['oversized input','x'.repeat(1200)]
])test(title+' closes the link without mutating local resources',async t=>{
  const {a,connect,sockets}=peers(t)
  await connect()
  const before=structuredClone(a.bag)
  sockets[0].channel.onmessage({data})
  assert(!teammate(a)&&sockets[0].closed)
  assert.deepEqual(a.bag,before)
  assert.equal(a.marker,null)
})
