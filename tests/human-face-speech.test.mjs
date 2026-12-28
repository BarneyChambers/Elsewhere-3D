import {test} from 'node:test'
import assert from 'node:assert/strict'
import {FacialPose,SpeechTrack,visemes} from '../src/human/face.js'

const cue=(start,end,viseme)=>({start,end,viseme})
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' vs '+b)
const snapshot=face=>({...face.weights,x:face.x,y:face.y,tongue:face.tongue})
const quiet={reducedMotion:true}

test('speech tracks blend adjacent cues and leave a hold on a short closure',()=>{
  const track=new SpeechTrack([cue(0,.4,'A'),cue(.4,.46,'M'),cue(.46,.7,'I'),cue(1,1.36,'L')])
  const shared={}
  assert.equal(track.sample(.02,shared),shared)
  assert.equal(shared.first,'A')
  assert.equal(shared.a,1)
  const sample=track.sample(.4)
  assert.equal(sample.first,'A')
  assert.equal(sample.second,'M')
  near(sample.a,.5)
  near(sample.b,.5)
  const face=new FacialPose()
  const pose=t=>face.sample(30,{...quiet,speechTrack:track,speechTime:t,mood:'Surprise',jaw:.84})
  near(pose(.4)['mouth-open'],.5*visemes.A['mouth-open'])
  assert.equal(pose(.43)['mouth-open'],0)
  near(pose(.43)['mouth-compression'],visemes.M['mouth-compression'])
  near(pose(.8)['mouth-open'],.49)
  pose(1.16)
  assert.equal(face.tongue,1)
  // The pose map is sparse and retains previously used channels at zero.
  const active=t=>Object.fromEntries(Object.entries(pose(t)).filter(([,v])=>v))
  const before=active(.43)
  pose(.64)
  assert.deepEqual(active(.43),before)
  assert.equal(face.tongue,0)
  for(const t of [-1,1.36,3,NaN])assert.equal(track.sample(t).a,0)
})

test('speech seeking and loop boundaries are continuous and independent across speakers',()=>{
  const cues=[cue(0,.2,'M'),cue(.2,.33,'S'),cue(.33,.55,'TH')]
  const track=new SpeechTrack(cues,{loop:true})
  cues[0].viseme='I'
  const a=new FacialPose(91),b=new FacialPose(22)
  const sample=(face,t)=>face.sample(t,{...quiet,speechTrack:track})
  near(sample(a,0)['mouth-compression'],visemes.M['mouth-compression']*.5)
  const w=sample(a,.27)
  const prior={...w}
  sample(b,.51)
  assert.deepEqual(w,prior)
  near(sample(b,.27+track.duration*5)['mouth-open'],prior['mouth-open'])
  for(let i=0;i<600;i++){
    const frame=track.sample(i/600)
    near(frame.a+frame.b,1)
  }
  const cut=new SpeechTrack(cues,{blend:0})
  assert.equal(cut.sample(.2).first,'S')
  assert.equal(cut.sample(.2).a,1)
  for(const invalid of [[],[cue(0,0,'I')],[cue(-1,0,'M')],[cue(0,2,'?')],
    [cue(0,1,'I'),cue(.5,2,'E')],[{...cue(1,2,'S'),strength:Infinity}]]){
    assert.throws(()=>new SpeechTrack(invalid))
  }
  assert.throws(()=>new SpeechTrack(cues,{duration:.2}))
})

test('a reduced-motion preview is stable while a live demonstration articulates each syllable',()=>{
  const face=new FacialPose(14)
  const sample=(t,reducedMotion)=>{
    face.sample(t,{viseme:'Sequence',reducedMotion})
    return snapshot(face)
  }
  const still=sample(.03,true)
  near(still['mouth-open'],visemes.E['mouth-open'])
  assert.deepEqual(sample(.39,true),still)
  const closure=sample(.05,false),opening=sample(1.62,false)
  near(closure['mouth-open'],0)
  near(opening['mouth-open'],visemes.A['mouth-open'])
})

test('tracking supports independent lids, brow and gaze, and lip contact wins over a jaw command',()=>{
  const face=new FacialPose(82)
  const tracking={eyeBlinkLeft:1,eyeBlinkRight:0,eyeLookInLeft:.7,eyeLookOutRight:.7,
    eyeLookUpLeft:.5,eyeLookUpRight:.5,browOuterUpRight:.72,noseSneerRight:.41,
    mouthSmileLeft:.6,mouthSmileRight:.4,jawOpen:.76}
  let w=face.sample(.5,{mood:'Surprise',tracking,blink:1})
  assert.equal(face.leftBlink,1)
  assert.equal(face.rightBlink,0)
  assert.equal(w['eye-left-opened-up'],0)
  assert.ok(w['eye-right-opened-up']>.5)
  near(w['eyebrows-right-extern-up'],.72)
  near(w['nose-right-elevation'],.41)
  near(w['mouth-corner-puller'],.5)
  near(face.x,.7)
  near(face.y,.5)
  w=face.sample(.5,{viseme:'L',tracking:{...tracking,mouthClose:1}})
  near(face.jaw,0)
  near(face.tongue,0)
  near(w['mouth-compression'],visemes.M['mouth-compression'])
})

test('conversation intent, exertion, pain and threat layer over a live face, then stop on death',()=>{
  const face=new FacialPose(119)
  const frame={state:{x:.2,y:1,z:-.4,w:.7},intent:{x:.6,y:.4,z:.7,w:.8},
    talking:true,alert:true,exertion:.74,pain:.63}
  const w=face.sample(.43,frame)
  near(w['eye-left-closure'],.2)
  assert.ok(w['eyebrows-left-extern-up']>w['eyebrows-right-extern-up'])
  for(const key of ['mouth-protusion','mouth-corner-puller','eyebrows-right-up',
    'nose-compression','eye-left-slit','neck-platysma'])assert.ok(w[key]>0,key)
  near(face.x,.35)
  near(face.y,-.196)
  const corpse={...frame,dead:true,infection:5,viseme:'Sequence',tracking:{eyeBlinkLeft:0}}
  face.sample(.43,corpse)
  assert.equal(face.leftBlink,1)
  assert.equal(face.x,0)
  const still=snapshot(face)
  face.sample(13.2,corpse)
  assert.deepEqual(snapshot(face),still)
})
