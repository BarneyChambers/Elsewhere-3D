import {test} from 'node:test'
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {AnimationMixer,OrthographicCamera,Texture,Vector3} from 'three'
import {encodeAppearance,decodeAppearance,modifiers,profileNames,styleOptions} from '../Elsewhere/characters/appearance.js'
import {rollCharacter} from '../src/human/creator.js'
import {thumbnailTiles,tileColumns,tileSize,profileSeed,tileIndex} from '../src/human/thumbnails.js'
import {createLibrary,HumanAvatar} from '../src/human/avatar.js'
import {motionReference} from '../tools/human/benchmark.mjs'
import {inspectorAssets} from '../tools/human/inspect.mjs'
import {diversity} from '../tools/human/inspect-review.mjs'
import {motionData,motionPlayer} from '../tools/human/inspect/motion.js'
import {frameCamera,meshStats} from '../tools/human/inspect/stage.js'
import {summary,tileAt} from '../tools/human/inspect/sheets.js'
import {thumbnailPlan} from '../tools/human/inspect/tiles.js'
import {
  kits,previewKit,sheetLabels,sheetPlan,facePages,facesPerPage,starter,preset,batchCodes,controls,setControl
} from '../tools/human/inspect/catalogue.js'

const person=starter('female-mechanic')
const hidden=modifiers.filter(m=>m.adult)
function publicLook(p){
  assert.ok(p.morphs.age>=18&&p.morphs.age<=90)
  for(const id of ['top','bottom','feet'])assert.notEqual(p.style[id],'none')
  assert.ok(!hidden.some(m=>Object.hasOwn(p.morphs,m.id)))
}

test('each public style and profile resolves to exactly one fully clothed, reproducible tile',()=>{
  const plan=thumbnailPlan()
  const groups={profile:profileNames,...styleOptions}
  const expected=Object.entries(groups).flatMap(([group,ids])=>ids.map(id=>({group,id})))
  assert.deepEqual(thumbnailTiles,expected)
  assert.equal(plan.length,63)
  assert.equal(tileColumns*tileSize,1024)
  assert.ok(plan.length<=tileColumns**2)
  assert.equal(tileIndex('profile','unknown'),-1)
  assert.equal(profileSeed('toString'),undefined)
  assert.equal(new Set(profileNames.map(profileSeed)).size,profileNames.length)
  const views=new Map()
  for(const [i,{group,id}] of expected.entries()){
    const {person,view,crossed}=plan[i]
    publicLook(person)
    assert.equal(tileIndex(group,id),i)
    if(group==='brows'||group==='lashes'){
      assert.equal(person.style.hair,'none')
      assert.equal(person.style.scars,0)
    }
    if(group==='beard')assert.ok(person.morphs.gender>.8)
    if(group==='profile')assert.equal(encodeAppearance(person),encodeAppearance(rollCharacter(profileSeed(id),id)))
    else if(!crossed)assert.equal(person.style[group],id)
    else assert.ok(['top','bottom','feet'].includes(group)&&id==='none')
    const rear=group==='hair'&&['long01','braid01','ponytail01'].includes(id)
    if(rear)assert.ok(view.framing==='Bust'&&view.angle>90&&view.angle<155)
    else if(group==='hair')assert.ok(view.framing==='Face'&&Math.abs(view.angle)<60)
    const framing=rear?'trailing hair':group
    if(views.has(framing))assert.deepEqual(view,views.get(framing))
    else views.set(framing,view)
  }
})

test('imports, linked edits and resets keep the public clothing and age limits',()=>{
  const incoming=structuredClone(person)
  for(const m of hidden)incoming.morphs[m.id]=m.max
  for(const id of ['top','bottom','feet']){
    incoming.style[id]='none'
    assert.ok(!controls.find(m=>m.id===id).choices.includes('none'))
  }
  assert.ok(!controls.some(m=>m.adult))
  const clean=preset(encodeAppearance(incoming))
  publicLook(clean)
  const paired=controls.find(m=>m.mirror)
  const edited=setControl(clean,paired,paired.max)
  assert.equal(edited.morphs[paired.mirror],paired.max)
  const split=setControl(edited,paired,paired.min,false)
  assert.equal(split.morphs[paired.mirror],paired.max)
  assert.notEqual(edited.morphs[paired.id],split.morphs[paired.id])
  assert.throws(()=>setControl(clean,controls.find(m=>m.id==='age'),17))
  assert.throws(()=>setControl(clean,hidden[0],1))
  assert.throws(()=>preset('H1broken'))
})

test('the eight population sheets cover distinct people and reproduce every public identity from its recipe',()=>{
  const records=[]
  for(let page=0;page<facePages;page++){
    const sheet=sheetPlan('faces',{person,page})
    assert.equal(sheet.tiles.length,facesPerPage)
    const rows=batchCodes(sheet)
    assert.deepEqual(rows,batchCodes(sheetPlan('faces',{person,page})))
    for(const row of rows)publicLook(decodeAppearance(row.human))
    records.push(...rows)
  }
  const stats=diversity(records)
  assert.equal(stats.people,240)
  assert.equal(stats.distinctSeeds,240)
  assert.equal(stats.distinctMorphs,240)
  assert.equal(stats.distinctFaceSettings,240)
  assert.ok(stats.nearestFaceSettings[0].distance>0)
  const pair=diversity([records[0],records[0]])
  assert.equal(pair.distinctFaceSettings,1)
  assert.equal(pair.nearestFaceSettings[0].distance,0)
  assert.equal(Object.keys(stats.profiles).length,profileNames.length)
  assert.ok(stats.tone[1]-stats.tone[0]>.8)
  for(const p of sheetPlan('faces',{person,weights:{Medic:1},options:{minAge:37,maxAge:37}}).tiles){
    assert.equal(p.person.profile,'Medic')
    assert.equal(p.person.morphs.age,37)
  }
  assert.throws(()=>sheetPlan('faces',{person,page:-1}))
  assert.throws(()=>sheetPlan('faces',{person,page:facePages}))
  assert.throws(()=>sheetPlan('toString',{person}))
  assert.throws(()=>sheetPlan('faces',{person,weights:{Civilian:0}}))
})

test('headwear sheet checks all cuts with both fitted hats on the same head',()=>{
  const before=encodeAppearance(person)
  const {tiles}=sheetPlan('headwear',{person})
  const looks=tiles.map(({person:p})=>p.style.hair+'/'+p.style.hat).sort()
  const expected=styleOptions.hair.flatMap(h=>styleOptions.hat.filter(k=>k!=='none').map(k=>h+'/'+k)).sort()
  assert.deepEqual(looks,expected)
  for(const tile of tiles)assert.deepEqual(tile.person.morphs,person.morphs)
  assert.equal(encodeAppearance(person),before)
})

test('issued equipment previews match the visible items and stage while leaving H1 intact',()=>{
  const rows=batchCodes(sheetPlan('equipment',{person}))
  assert.equal(rows.length,12)
  assert.equal(kits.size,136)
  assert.equal(new Set(rows.map(r=>r.view.kit)).size,12)
  const base=encodeAppearance(person)
  for(const {view,human} of rows){
    const p=decodeAppearance(human)
    const w=previewKit(p,view.kit)
    assert.equal(w.seed,p.seed)
    assert.equal(kits.get(view.kit),w.preset)
    assert.equal(w.stage,p.state.infection)
    assert.ok(w.items.length>0)
    assert.deepEqual(w,previewKit(p,view.kit))
    assert.equal(encodeAppearance(p),human)
  }
  assert.equal(encodeAppearance(person),base)
  assert.equal(previewKit(person,'Own outfit'),undefined)
  assert.deepEqual(previewKit(person,'Heavy armour').items.map(g=>g.id),
    ['heavyPlate','tacticalHelmet','tacticalGloves','assaultPack'])
  assert.equal(previewKit(person,'Daypack').items[0].id,'daypack')
  assert.throws(()=>previewKit(person,'Unknown coat'))
})

test('eye study isolates iris colour and scale, pupil size, tracking and closure',()=>{
  const {columns,tiles}=sheetPlan('eyes',{person})
  assert.equal(columns,4)
  assert.equal(tiles.length,3*columns)
  for(const {person:p,view} of tiles){
    assert.equal(p.seed,person.seed)
    assert.deepEqual(p.morphs,person.morphs)
    assert.equal(view.framing,'Eye')
    assert.equal(view.angle,0)
    assert.equal(p.style.irisLeft,p.style.irisRight)
  }
  assert.equal(new Set(tiles.slice(0,4).map(t=>t.person.style.irisLeft)).size,4)
  assert.deepEqual(tiles.slice(4,8).map(t=>t.person.style.irisSize),[0,1,.5,.5])
  assert.deepEqual(tiles.slice(4,8).map(t=>t.person.style.pupilSize),[.5,.5,0,1])
  assert.deepEqual(tiles.slice(8).map(({view:v})=>[v.gazeX,v.blink]),[[-1,0],[1,0],[0,.5],[0,1]])
  assert.equal(new Set(tiles.slice(8).map(t=>encodeAppearance(t.person))).size,1)
})

test('age and frame comparisons retain the same identity and cross one code step at each seam',()=>{
  const {columns,tiles}=sheetPlan('ageing',{person})
  assert.equal(columns,6)
  assert.equal(tiles.length,2*columns)
  assert.deepEqual(tiles.slice(0,columns).map(({person:p})=>p.morphs.age),[18,39,58.99,59,72,90])
  const frames=tiles.slice(columns).map(({person:p})=>p.morphs.gender)
  assert.deepEqual(frames.map(v=>Math.round(v*3000)),[0,750,1499,1500,2250,3000])
  for(const [i,tile] of tiles.entries()){
    const {person:p}=tile
    assert.equal(p.seed,person.seed)
    assert.deepEqual(p.style,tiles[0].person.style)
    assert.deepEqual(tile.view,tiles[0].view)
    if(i<columns)assert.equal(p.morphs.gender,person.morphs.gender)
    else assert.equal(p.morphs.age,person.morphs.age)
  }
})

test('variant sheets preserve the source, pose choice and hit targets',()=>{
  const before=structuredClone(person)
  for(const key of Object.keys(sheetLabels)){
    const plan=sheetPlan(key,{person})
    assert.ok(plan.tiles.length>0)
    assert.equal(tileAt(plan,30,93),plan.tiles[0])
    assert.equal(tileAt(plan,20+plan.width,93),undefined)
    assert.equal(tileAt(plan,10,33),undefined)
    assert.equal(tileAt(plan,30,93+plan.height+58),plan.tiles[plan.columns])
    for(const {person} of plan.tiles)publicLook(person)
  }
  assert.deepEqual(sheetPlan('infection',{person}).tiles.map(t=>t.person.state.infection),[-1,0,1,2,3,4,5])
  assert.deepEqual(sheetPlan('details',{person}).tiles.map(t=>t.view.lod),[0,1,2,3,0,1,2,3,0,1,2,3])
  const portraits=sheetPlan('faces',{person,page:6}),structure=sheetPlan('structure',{person,page:6})
  for(const [i,{person:p}] of structure.tiles.entries()){
    assert.deepEqual(p.morphs,portraits.tiles[i].person.morphs)
    assert.equal(p.style.hair,'none')
    assert.equal(p.style.hat,'none')
    assert.equal(p.style.beard,'none')
  }
  assert.deepEqual(person,before)
  const stats=summary([{fitMs:7,changed:true},{fitMs:400,changed:false},{fitMs:2,changed:true}])
  assert.deepEqual(stats.fitMs,{n:2,median:2,p95:7,max:7})
})

test('packed reference preserves every bind inverse and the GLB animation sampler across clip switches',async()=>{
  const reference=await motionReference()
  const data=JSON.parse(JSON.stringify(motionData(reference)))
  assert.deepEqual(Object.keys(data),['bones','clips'])
  const player=motionPlayer(data)
  const mixer=new AnimationMixer(reference.scene)
  try{
    assert.equal(player.clips.size,reference.animations.length)
    for(const name of ['walk','Pistol_Aim_Neutral','Death01','Sprint_Loop','walk']){
      const clip=reference.animations.find(c=>c.name===name)
      mixer.stopAllAction()
      mixer.clipAction(clip).reset().play()
      mixer.setTime(.37*clip.duration)
      assert.equal(player.sample(name,.37),true)
      for(const [i,b] of player.skeleton.bones.entries()){
        const original=reference.skeleton.bones[i]
        assert.equal(original.name,b.name)
        assert.ok(original.position.distanceTo(b.position)<1e-6)
        for(let j=0;j<4;j++)assert.ok(Math.abs(original.quaternion.toArray()[j]-b.quaternion.toArray()[j])<1e-6)
        assert.ok(player.skeleton.boneInverses[i].equals(reference.skeleton.boneInverses[i]))
      }
    }
    assert.equal(player.sample('Neutral',0),false)
  }finally{
    mixer.stopAllAction()
    mixer.uncacheRoot(reference.scene)
    reference.scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose()})
    reference.skeleton.dispose()
    player.dispose()
  }
})

test('offline banks can fit and frame posed, extreme and reduced detail avatars',async()=>{
  const {bank,manifest}=await inspectorAssets()
  assert.deepEqual(Object.keys(bank).sort(),['core','motion','outfit','rig'])
  for(const {id,bytes} of manifest)assert.equal(bytes,Buffer.from(bank[id],'base64').length)
  const unpack=id=>gunzipSync(Buffer.from(bank[id],'base64'))
  const lib=await createLibrary(unpack,()=>new Texture())
  assert.equal(lib.core.adult,false)
  const player=motionPlayer(JSON.parse(unpack('motion')))
  const camera=new OrthographicCamera(-1,1,1,-1,.01,24)
  let avatar
  try{
    for(const id of ['motion','extremes','details','moods']){
      const {tiles,width,height}=sheetPlan(id,{person})
      for(const tile of tiles){
        const {view}=tile
        if(avatar?.lod!==view.lod){
          avatar?.dispose()
          avatar=new HumanAvatar(lib,player.skeleton,view.lod)
        }
        const active=player.sample(view.clip,view.phase)
        assert.equal(active,view.clip!=='Neutral')
        avatar.fit(tile.person)
        avatar.update(.5,{...view,neutral:!active})
        avatar.root.updateMatrixWorld(true)
        const size=frameCamera(camera,avatar,view,width/height)
        assert.ok(Number.isFinite(size)&&size>0)
        const stats=meshStats(avatar)
        assert.ok(stats.bytes>0&&stats.masked>0&&stats.batches.some(b=>b.name==='cloth'))
        const points=view.framing==='Body'?avatar.pose.nodes.map(j=>j.bone.getWorldPosition(new Vector3())):
          [avatar.focus(new Vector3())]
        for(const point of points){
          point.project(camera)
          assert.ok(Math.max(Math.abs(point.x),Math.abs(point.y))<1,id+' '+tile.title+' out of frame')
        }
      }
    }
  }finally{avatar?.dispose();player.dispose();lib.dispose()}
})
