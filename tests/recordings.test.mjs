import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {world} from './fixture.mjs'
import {items} from '../src/items.js'
import {standStock} from '../src/yard-stock.js'
import {TapePlayer} from '../src/tape-player.js'
import {deckPanel,tuneDeck} from '../src/tapes-panel.js'
import {
  recordings,recording,restoreDeck,tapeSource,carriedTapes,noteTapes,
  playTape,deckCommand,sideEnded,runTime,addRecording
} from '../src/recordings.js'

const file=path=>readFileSync(new URL('../assets/'+path,import.meta.url))
test('each sleeve has a distinct full-length stereo recording at the printed duration',()=>{
  const hashes=new Set()
  assert.equal(file('sleeves.webp').toString('ascii',8,12),'WEBP')
  assert.equal(recordings.length,9)
  let seconds=0
  for(const t of recordings){
    assert.equal(items[t.id].name,t.name)
    assert.equal(items[t.id].action,'Play')
    const bytes=file('audio/tapes/'+t.index+'.mp3')
    hashes.add(createHash('sha256').update(bytes).digest('hex'))
    // Skip the encoder ID3 tag, then inspect every frame. MPEG 1 layer III,
    // 96 kb/s, 32 kHz and 1152 samples/frame gives 432 bytes per frame.
    const offset=bytes.toString('ascii',0,3)==='ID3'?
      10+bytes.subarray(6,10).reduce((n,x)=>n*128+x,0):0
    const frames=(bytes.length-offset)/432
    assert(Number.isInteger(frames))
    for(let pos=offset;pos<bytes.length;pos+=432){
      assert.equal(bytes.readUIntBE(pos,3)&0xfffffe,0xfffb78)
      assert.notEqual(bytes[pos+3]>>6,3)
    }
    assert(Math.abs(frames*1152/32000-t.duration)<.15)
    seconds+=t.duration
  }
  assert.equal(hashes.size,recordings.length)
  assert(seconds>600)
  assert.equal(runTime(75.943),'1:15')
})

test('tape tables, station shelves and boots use repeatable local editions',()=>{
  const seen=new Set()
  const roll=f=>{
    const stash=[]
    addRecording(f,93,id=>stash.push(id))
    return stash[0]
  }
  let cars=0,shelves=0
  for(let i=0;i<600;i++){
    const f={id:'place'+i,stall:'records'}
    const bag=standStock(f,93)
    assert.deepEqual(bag,standStock(f,93))
    const tapes=Object.keys(bag).filter(recording)
    assert.equal(tapes.length,1)
    assert.equal(bag.cassette,undefined)
    seen.add(tapes[0])
    if(roll({...f,kind:'car'}))cars++
    if(roll({...f,fitting:'shelf',company:7}))shelves++
    assert.equal(roll({...f,kind:'cooker'}),undefined)
  }
  assert.equal(seen.size,9)
  assert(cars>90&&cars<200)
  assert(shelves>530)
})

function setup(){
  const g=world({testKit:false})
  g.mood=30
  g.give('reel2')
  g.cache['boot/test']={reel5:1,reel0:1}
  g.driving='test'
  noteTapes(g)
  return g
}
test('decks respect custody across stowing, car transfers, leaving a car and duplicate tapes',()=>{
  const g=setup()
  assert.deepEqual(carriedTapes(g).map(t=>t.id),['reel0','reel2','reel5'])
  assert.equal(g.deck.found,37)
  assert.equal(tapeSource(g,'toString'),null)
  assert.equal(tapeSource(g,'reel5'),'Boot')
  assert.equal(tapeSource(g,'reel2'),'Pack')
  assert(playTape(g,'reel2'))
  g.deck.at=19
  assert.equal(g.transfer({id:'boot/test',storage:true},'reel2',1,true),1)
  assert.equal(tapeSource(g,'reel2'),'Boot')
  assert(g.deck.playing)
  g.driving='other';noteTapes(g)
  assert(!g.deck.playing)
  assert(!playTape(g,'reel5'))
  assert(!deckCommand(g,'toggle'))
  assert.equal(g.deck.at,19)
  g.driving='test'
  assert(deckCommand(g,'toggle'))
  assert.equal(g.deck.at,19)
  g.give('reel2')
  g.driving=null;noteTapes(g)
  assert(g.deck.playing)
  g.cache.shed={}
  assert(g.transfer({id:'shed',storage:true},'reel2',1,true))
  assert(!g.deck.playing)
  assert.equal(g.deck.found,37)
})

test('manual play gives a timed mood lift, automatic changes and repeated skips cannot farm it',()=>{
  const g=setup()
  assert(deckCommand(g,'toggle'))
  assert.equal(g.deck.id,'reel0')
  assert.equal(g.mood,43)
  g.deck.at=16
  assert(deckCommand(g,'toggle'));assert(!g.deck.playing)
  assert(deckCommand(g,'toggle'));assert.equal(g.deck.at,16)
  assert(deckCommand(g,'next'));assert.equal(g.deck.id,'reel2')
  assert(deckCommand(g,'prev'));assert.equal(g.deck.at,0)
  assert(deckCommand(g,'prev'));assert.equal(g.deck.id,'reel5')
  sideEnded(g);assert(!g.deck.playing)
  g.clock+=145
  deckCommand(g,'repeat');sideEnded(g)
  assert.equal(g.deck.id,'reel0');assert(g.deck.playing)
  deckCommand(g,'repeat');sideEnded(g)
  assert.equal(g.deck.id,'reel0');assert(g.deck.playing)
  assert.equal(g.mood,43)
  assert(g.use('reel2'))
  assert.equal(g.mood,56)
  assert.equal(g.bag.reel2,1)
  g.give('cassette')
  assert(g.use('cassette'));assert(!g.deck.playing)
  assert.equal(g.mood,56)
})

test('a journey resumes with its song, time, volume and collection, including old or damaged saves',()=>{
  const g=setup()
  g.driving=null
  const app={settings:{music:true}}
  assert(tuneDeck(g,{id:'deckLevel',valueAsNumber:31}))
  assert(tuneDeck(g,{id:'deckSeek',valueAsNumber:31.3}))
  assert(deckCommand(g,'toggle'));deckCommand(g,'repeat')
  const saved=JSON.parse(JSON.stringify(g.snapshot()))
  const next=world({saved})
  assert.deepEqual(next.deck,{id:'reel2',at:31.3,playing:true,found:37,volume:.31,repeat:'all'})
  assert.match(deckPanel(app,next),/0:31/)
  assert.match(deckPanel(app,next),/Coast Road · Not carried/)
  assert.match(deckPanel(app,next),/Pause Over the Divide/)
  delete saved.deck
  const old=world({saved})
  assert.equal(old.deck.found,4)
  assert.equal(old.deck.id,null)
  assert.deepEqual(restoreDeck({id:'__proto__',playing:true,at:Infinity,repeat:'x',volume:NaN}),restoreDeck())
  const bad=restoreDeck({id:'reel0',playing:'true',at:92000,found:-1,volume:-3})
  assert.equal(bad.playing,false)
  assert.equal(bad.found,511)
  assert(bad.at<recording('reel0').duration&&bad.volume>0)
})

function player(){
  const pending=[],sources=[]
  const ctx={
    currentTime:0,
    decodeAudioData(audio){
      return new Promise((resolve,reject)=>pending.push({audio,resolve,reject}))
    },
    createGain(){
      return {connect(){},disconnect(){},gain:{setTargetAtTime(v){this.value=v},cancelScheduledValues(){}}}
    },
    createBufferSource(){
      const source={
        connect:node=>node,disconnect(){},
        start(t,at){this.from=at},stop(){this.stopped=true;this.onended()}
      }
      sources.push(source)
      return source
    }
  }
  const settings={music:true}
  const assets={tapes:recordings.map(t=>btoa(t.id))}
  const deck=new TapePlayer({ctx,settings,assets,bus:{score:{}}})
  return {deck,ctx,settings,pending,sources}
}
test('rapid skips serialize decoding and never start stale audio or leak a menu voice',async()=>{
  const g=setup(),{deck,ctx,settings,pending,sources}=player()
  playTape(g,'reel0')
  deck.update(g,true)
  deckCommand(g,'next');deck.update(g,true)
  deckCommand(g,'next');deck.update(g,true)
  assert.equal(pending.length,1)
  pending[0].resolve({duration:66});await Promise.resolve()
  deck.update(g,true)
  assert.equal(pending.length,2)
  assert.equal(sources.length,0)
  assert.equal(new TextDecoder().decode(pending[1].audio),'reel5')
  pending[1].resolve({duration:58});await Promise.resolve()
  deck.update(g,true)
  assert.equal(sources.length,1)
  ctx.currentTime=8.8;deck.update(g,true)
  assert.equal(g.deck.at,8.8)
  settings.score=0;deck.update(g,true)
  assert(sources[0].stopped)
  ctx.currentTime=55;settings.score=.8;deck.update(g,true)
  assert.equal(sources[1].from,8.8)
  g.deck.at=44.6;deck.update(g,true)
  assert(sources[1].stopped);assert.equal(sources[2].from,44.6)
  deck.update(g,false);assert(sources[2].stopped)
  deck.update(g,true);ctx.currentTime=70;deck.update(g,true)
  assert(!g.deck.playing);assert.equal(g.deck.at,0)
  assert(sources[3].stopped);assert.equal(pending.length,2)
})

test('a stalled tape recovers on Play without accepting its late first buffer',async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const g=setup(),{deck,pending,sources}=player()
  playTape(g,'reel0')
  assert(deck.update(g,true))
  t.mock.timers.tick(12000)
  assert(!deck.update(g,true))
  assert(!g.deck.playing)
  assert.match(g.messages.at(-1).text,/Play to retry/)
  playTape(g,'reel0')
  assert(deck.update(g,true))
  assert.equal(pending.length,2)
  pending[0].resolve({duration:44})
  await Promise.resolve()
  assert(!deck.ready)
  assert(deck.loading)
  assert.equal(sources.length,0)
  pending[1].resolve({duration:66})
  await Promise.resolve()
  deck.update(g,true)
  assert.equal(sources[0].buffer.duration,66)
})

test('unsupported decodes stop cleanly and leave the score available',async()=>{
  const g=setup(),{deck,pending}=player()
  playTape(g,'reel0')
  deck.update(g,true)
  pending[0].reject(Error('codec'));await Promise.resolve()
  assert(!deck.update(g,true))
  assert(!g.deck.playing)
  assert.equal(pending.length,1)
  assert(playTape(g,'reel2'));assert(deck.update(g,true))
  assert.equal(pending.length,2)
  deck.mixer.disposed=true
  pending[1].resolve({duration:30});await Promise.resolve()
  assert(!deck.ready)
})
