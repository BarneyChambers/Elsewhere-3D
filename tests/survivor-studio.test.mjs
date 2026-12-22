import test from 'node:test'
import assert from 'node:assert/strict'
import {garments} from '../src/wardrobe/catalogue.js'
import {identity,starterDNA,starterLook,starterSelection,saveStarterLook} from '../src/wardrobe/identity.js'
import {startAgain} from '../src/load-control.js'
import {SurvivorDraft,studioIdentity} from '../src/wardrobe/studio-draft.js'
import {decodeDNA,generateDNA,fields,groups} from '../src/wardrobe/dna.js'
import {underwearField,breastField} from '../src/wardrobe/physique.js'
import {features,hairTones} from '../src/wardrobe/portrait.js'
import {hairPreview,studioHTML,traitRows} from '../src/wardrobe/studio-view.js'

const rigs={hiker:'Hiker','female-mechanic':'Mechanic',fisherman:'Fisherman'}
const start={dna:generateDNA(55),outfit:'female-mechanic'}
const draft=()=>new SurvivorDraft(start)

test('a remembered look is limited to a valid rig and an optional survivor code',()=>{
  assert.deepEqual(starterLook({...start,seed:'Other',inventory:[1],online:true},rigs),start)
  const visit={seed:'Halcyon',nonce:47,mode:'survival',visit:'metro-infested'}
  const stored={...start,mode:'explore',visit:'metro-bore',nonce:99,rememberLook:false}
  assert.deepEqual({...visit,...starterLook(stored,rigs)},{...visit,...start})
  assert.deepEqual(starterLook({outfit:'fisherman'},rigs),{outfit:'fisherman',dna:undefined})
  for(const data of [null,{},'other',{outfit:'__proto__'},{outfit:['hiker']},{outfit:'hiker',dna:'bad'},
    {outfit:'unknown',dna:start.dna}])assert.equal(starterLook(data,rigs),null)
})

test('Try again remembers only the look selected for the successful new run',()=>{
  const d=draft()
  d.layer(true)
  const app={...d.profile,rememberLook:true}
  const request={seed:'Halcyon',nonce:51,mode:'survival',visit:'metro-infested',...starterSelection(app)}
  const first=app.game={...request,ready:false}
  saveStarterLook(app,first,request,rigs,assert.fail)
  const {options}=startAgain(request)
  Object.assign(app,{outfit:'hiker',dna:undefined,rememberLook:false})
  const current=app.game={...options,ready:true,bag:{ammo:7}}
  assert.equal(current.visit,'metro-infested')
  assert.equal(current.dna[0],'B')
  first.ready=true
  saveStarterLook(app,first,request,rigs,assert.fail)
  for(const change of [{saved:{}},{benchmark:true},{nonce:52}])
    saveStarterLook(app,current,{...options,...change},rigs,assert.fail)
  saveStarterLook({...app,online:{}},current,options,rigs,assert.fail)
  const writes=[]
  saveStarterLook(app,current,options,rigs,look=>writes.push(look))
  assert.deepEqual(writes,[d.profile])
})

test('clearing a starter after retry leaves the active game and unrelated edits intact',()=>{
  for(const edited of [false,true]){
    const selection=edited?{...start,dna:generateDNA(91)}:start
    const app={...selection,storedLook:start,rememberLook:false}
    const request={nonce:7,...starterSelection(app)}
    const {options}=startAgain(request)
    const messages=[]
    const game=app.game={...options,ready:true,message:text=>messages.push(text)}
    saveStarterLook(app,game,options,rigs,()=>false)
    assert.match(messages[0],/saved look/)
    assert.deepEqual(starterLook(app,rigs),selection)
    const writes=[]
    saveStarterLook(app,game,options,rigs,look=>writes.push(look))
    assert.deepEqual(writes,[null])
    assert.deepEqual(starterLook(game,rigs),selection)
    assert.deepEqual(starterLook(app,rigs),edited?selection:{outfit:'hiker',dna:undefined})
    const next=starterSelection(app)
    assert.ok(!Object.hasOwn(next,'rememberLook'))
    saveStarterLook(app,game,{...next,nonce:7},rigs,assert.fail)
  }
})

test('creating a draft never edits the original rig, even after a preset and a rig change',()=>{
  const original={outfit:'hiker'}
  const d=new SurvivorDraft(original)
  assert.equal(d.code,starterDNA('hiker'))
  assert(!d.edited)
  assert(!d.canUndo)
  d.choose('fisherman')
  d.physique('Stocky')
  assert(d.edited)
  assert.equal(d.profile.outfit,'fisherman')
  assert.deepEqual(original,{outfit:'hiker'})
  d.undo()
  assert.equal(d.code,starterDNA('fisherman'))
  d.undo()
  assert(!d.edited)
  assert.equal(d.profile.outfit,'hiker')
})

test('the selector and editor use the same healthy starter until a trait is edited',()=>{
  const d=new SurvivorDraft({outfit:'hiker'})
  for(const outfit of Object.keys(rigs)){
    d.choose(outfit)
    const code=starterDNA(outfit),look=identity(code)
    assert.equal(d.code,code)
    assert.deepEqual(studioIdentity(d.code,-1,false).state,look.state)
    assert.deepEqual(d.values,look.traits)
    assert.equal(look.state.stage,-1)
    assert.equal(d.values[underwearField],0)
    d.trait(0,(d.values[0]+1)%64)
    assert.notEqual(d.code,code)
    d.reset([0])
    assert.equal(d.profile.dna,undefined)
    assert.equal(d.code,code)
  }
})

test('starter outfits and the first regular clothing style are separately selectable',()=>{
  for(const outfit of Object.keys(rigs)){
    const d=new SurvivorDraft({outfit})
    const initial=identity(d.code).state
    assert.match(traitRows(d,'Look'),/<option value="0" selected>Starter outfit<\/option>/)
    d.trait(37,1)
    const regular=identity(d.code).state
    assert.notDeepEqual(regular.items,initial.items)
    assert.match(traitRows(d,'Look'),/<option value="1" selected>/)
    d.trait(37,0)
    assert.deepEqual(identity(d.code).state,initial)
    assert(!d.edited)
    d.lock(37)
    d.random(33,'Civilian',groups.Look,1)
    assert.deepEqual(identity(d.code).state.items,initial.items)
  }
  const d=draft()
  d.trait(37,0)
  assert(!traitRows(d,'Look').includes('Starter outfit'))
})

test('switching a customised survivor to a different rig retains edits until Reset look',()=>{
  const d=draft()
  d.choose('fisherman')
  assert.equal(d.code,start.dna)
  d.resetLook()
  assert.equal(d.code,starterDNA('fisherman'))
  d.undo()
  assert.equal(d.code,start.dna)
  d.redo()
  assert.equal(d.code,starterDNA('fisherman'))
})

test('a continuous adjustment is one undo step and switching controls starts a new one',()=>{
  const d=draft()
  for(let n=10;n<=28;n++)d.trait(breastField,n)
  d.trait(28,4)
  d.end()
  d.trait(28,9)
  d.undo()
  assert.equal(d.values[28],4)
  d.undo()
  assert.equal(d.values[breastField],28)
  d.undo()
  assert.deepEqual(d.profile,start)
  d.redo()
  assert.equal(d.values[breastField],28)
  d.choose('hiker')
  assert(!d.canRedo)
  d.undo()
  assert.equal(d.profile.outfit,start.outfit)
})

test('a profile import and Undo restore both the survivor and rig, including extended codes',()=>{
  const d=draft()
  d.layer(true)
  const copy=d.profile
  assert.equal(d.values[underwearField],1)
  assert.equal(copy.dna[0],'B')
  d.trait(37,7)
  assert.equal(d.values[underwearField],0)
  d.undo()
  assert.deepEqual(d.profile,copy)
  d.layer(false)
  assert.deepEqual(d.profile,start)
  const rigs=['hiker','female-mechanic']
  assert(!d.import('bad',rigs))
  assert.deepEqual(d.profile,start)
  assert(d.import('hiker.'+copy.dna,rigs))
  assert.deepEqual(d.profile,{dna:copy.dna,outfit:'hiker'})
  d.undo()
  assert.deepEqual(d.profile,start)
  d.resetLook()
  assert.equal(d.profile.dna,undefined)
  assert.equal(d.code,starterDNA(start.outfit))
  d.undo()
  assert.deepEqual(d.profile,start)
})

test('locks protect the same trait across sections. Section reset uses the entry profile',()=>{
  const d=draft()
  d.trait(28,9)
  d.lock(28)
  d.layer(true)
  d.physique('Heavy')
  assert.equal(d.values[28],9)
  d.random(121,'Civilian',groups.Build,1)
  assert.equal(d.values[28],9)
  d.reset(groups.Build)
  assert.equal(d.values[28],9)
  assert.equal(d.values[underwearField],1)
  d.lock(28)
  d.reset([28])
  assert.equal(d.values[28],decodeDNA(start.dna).values[28])
  d.layer(false)
  assert.deepEqual(d.profile,start)
  d.lock(1)
  d.random(78,'Punk',groups.Hair,1)
  d.random(79,'Medic',groups.Look,1)
  assert.equal(d.values[1],decodeDNA(start.dna).values[1])
})

test('studio exposes labelled navigation, accessible colour choices and matching numeric controls',()=>{
  const d=draft()
  const html=studioHTML(start,rigs)
  assert.match(html,/role="tablist"/)
  assert.match(html,/data-edit="cancel"/)
  assert.match(html,/data-edit="done"/)
  assert.match(html,/aria-label="Reset look"/)
  assert.match(html,/aria-label="Zoom out"/)
  assert.match(html,/aria-label="Zoom in"/)
  assert.match(html,/drag up or down to pan/i)
  assert.match(html,/Drag ↕ to pan/)
  const rows=traitRows(d,'Build')
  for(const i of groups.Build){
    assert(rows.includes('aria-label="'+fields[i]+'"'))
    assert(rows.includes('aria-label="'+fields[i]+' value"'))
  }
  const look=traitRows(d,'Look')
  assert.match(look,/aria-label="Age"[^>]*min="18" max="81"/)
  assert.equal((look.match(/role="radiogroup"/g)||[]).length,3)
  assert.equal((look.match(/aria-checked="true"/g)||[]).length,3)
  assert(!traitRows(d,'Hair').includes('Facial hair'))
})

test('close-up inspection clears hats and glasses without changing clothing or the saved profile',()=>{
  const slots=new Set(['headwear','helmet','eyewear','faceCovering','respirator'])
  for(const seed of [19,55,103]){
    const dna=generateDNA(seed),original=identity(dna,3)
    const clear=studioIdentity(dna,3,true)
    assert.equal(clear.hasHeadgear,original.state.items.some(g=>slots.has(garments[g.id].slot)))
    if(seed===19)assert(clear.hasHeadgear)
    assert.deepEqual(clear.traits,original.traits)
    assert.deepEqual(clear.state.items,original.state.items.filter(g=>!slots.has(garments[g.id].slot)))
    assert.deepEqual(studioIdentity(dna,3,false).state,original.state)
  }
})

test('the age preview follows the rendered hair shade without recolouring a selected swatch',()=>{
  const d=draft()
  for(const [i,base] of hairTones.entries()){
    d.trait(1,i*8)
    for(let age=0;age<64;age++){
      d.trait(0,age)
      const {state,traits}=identity(d.code),{hair}=features(state,true,traits)
      const preview=hairPreview(traits)
      assert(preview.includes('--tone:#'+hair.toString(16)))
      assert(preview.includes((hair===base?'No greying':'Greying')+' at '+(18+age)))
    }
  }
  d.trait(1,15)
  const code=d.code
  for(const section of ['Look','Hair']){
    const rows=traitRows(d,section)
    assert.match(rows,/Base hair colour<\/span><span>Black/)
    assert.match(rows,/aria-label="Base hair colour" aria-describedby="hairShade"/)
    assert.match(rows,/aria-label="Black"[^>]+aria-checked="true"[^>]+--tone:#221d1b/)
    assert.match(rows,/id="hairShade"[^<]*><span[^>]+>Greying at 81/)
    assert.equal(d.code,code)
  }
})

test('named facial hair styles preserve every saved value and only a beard offers length',()=>{
  for(const outfit of ['hiker','fisherman']){
    const d=new SurvivorDraft({outfit,dna:starterDNA(outfit)})
    for(let value=0;value<64;value++){
      d.trait(23,value)
      const {state,traits}=identity(d.profile.dna)
      const f=features(state,false,traits)
      const html=traitRows(d,'Hair')
      const name=value<11?'Beard':value<26?'Stubble':'Clean shaven'
      const options=html.match(/<div class="facialStyles"[^>]*>(.*?)<\/div>/s)[1]
      const radios=[...options.matchAll(/value="(\d+)"\s+role="radio" tabindex="(-?\d+)" aria-checked="(true|false)">([^<]+)/g)]
      assert.deepEqual(radios.map(r=>r[4]),['Clean shaven','Stubble','Beard'])
      assert.deepEqual(radios.filter(r=>r[3]==='true').map(r=>r.slice(1)),[[String(value),'0','true',name]])
      assert.equal(radios.filter(r=>r[2]==='-1').length,2)
      assert.equal(html.includes('Beard length'),f.beard)
      assert.equal(f.beard,name==='Beard')
      assert.equal(f.stubble,name!=='Clean shaven')
      assert.equal(d.read().values[23],value)
    }
  }
})
