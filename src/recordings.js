import {clamp,hash,pad2} from './geo.js'

// Index matches the painted sleeve and rendered audio file. Adding a new
// tape must never renumber the keys in old inventories and boot manifests.
const catalogue=[
  ['Coast Road','Tivoli Dash','Electric keys and sax',66.471,'Sunset Run · Vol. 2','A pencilled line runs the length of the coast on the folded map.'],
  ['Last Call at the Lido','The Vera Grey Quartet','Late jazz',72.398,'Blue Hour Club','The pianist came back after closing to play one last set.'],
  ['Over the Divide','Northline Orchestra','Adventure score',61.182,'Northline Pictures','A passenger wrote the names of six mountain passes on the label.'],
  ['Midnight Freight','The Gatehouse Boys','Railway blues',60.744,'Platform Sessions','A conductor’s punch has gone clean through one corner of the sleeve.'],
  ['Under Sail','Solana Trio','Bossa nova',71.571,'Harbour Lights','A chart of the shoals is tucked inside the box, brittle with salt.'],
  ['The Orchard Thief','Briar and Thorn','Woodland waltz',58.922,'Fireside Folk','Someone has drawn muddy paw prints through the liner notes.'],
  ['Lantern Street','Marlow Brass','Brass funk',74.776,'After the Rain','Down at the corner, a horn player started up and the street began to dance.'],
  ['Lost in the Canopy','Parakeet Social','Marimba and flute',69.207,'Faraway Films','Stamped on the spine in red ink. Return to the projection booth.'],
  ['Keeper’s Watch','Iona Vale','Piano nocturne',66.529,'Night Signals','Wind rattled the windows of the lighthouse as the piano played upstairs.']
]
export const recordings=catalogue.map(([name,artist,style,duration,label,note],index)=>({
  id:'reel'+index,index,name,artist,style,duration,label,note,number:pad2(index+1)
}))
const byId=new Map(recordings.map(t=>[t.id,t]))
export const recording=id=>byId.get(id)
export const runTime=t=>Math.floor(t/60)+':'+pad2(Math.floor(t%60))
export function registerTapes(item){
  for(const t of recordings)item(t.id,t.name,'Finds',.062,'sound',{action:'Play',value:6,
    note:t.artist+' · '+runTime(t.duration)+'\n'+t.note+' Play on foot or from the car boot.'})
}

export function edition(f,seed){
  const n=hash(f.id+'/sleeve',seed)
  return recordings[n%recordings.length].id
}
export function recordingOdds(f){
  const counter=f.fitting==='shelf'||f.fitting==='dispatch'
  return f.kind==='car'?(f.operator===7?.98:.242):
    f.company===7&&counter?.955:
    ['radio','lateShow','electronics'].includes(f.place)?(counter?.803:.193):
    f.place==='painter'?.105:f.kind==='bag'?.066:0
}

export function addRecording(f,seed,stock,odds=recordingOdds(f)){
  const chance=hash(f.id+'/tape case',seed)/4294967296
  if(chance<odds)stock(edition(f,seed))
}

const all=(1<<recordings.length)-1
export function restoreDeck(saved){
  const tape=recording(saved?.id)
  const at=saved?.at
  return {
    id:tape?.id||null,playing:!!tape&&saved.playing===true,
    at:tape&&Number.isFinite(at)?clamp(at,0,tape.duration-.01):0,
    repeat:['all','one','off'].includes(saved?.repeat)?saved.repeat:'off',
    found:Number.isInteger(saved?.found)?saved.found&all:0,
    volume:Number.isFinite(saved?.volume)?clamp(saved.volume,.05,1):.74
  }
}
export function tapeSource(g,id){
  if(!recording(id))return null
  if(g.bag?.[id]>0)return 'Pack'
  if(g.driving&&g.cache?.['boot/'+g.driving]?.[id]>0)return 'Boot'
  return null
}
export function musicMuted(settings){
  return settings.mute||!settings.music||settings.volume===0||settings.score===0
}
export function carriedTapes(g){
  return recordings.filter(t=>tapeSource(g,t.id))
}
export function noteTapes(g){
  if(!g.deck)return
  for(const t of carriedTapes(g))g.deck.found|=1<<t.index
  if(g.deck.playing&&!tapeSource(g,g.deck.id))g.deck.playing=false
}
export function playTape(g,id,manual=true){
  const d=g.deck,t=recording(id)
  if(!t||!d||!tapeSource(g,id))return false
  if(d.id!==id||!manual)d.at=0
  d.id=id;d.playing=true;d.found|=1<<t.index
  if(manual){
    g.sound('mixtape')
    const fresh=!(g.lastPlayed>g.clock-120)
    if(fresh){g.mood=Math.min(100,g.mood+13);g.lastPlayed=g.clock}
    g.message(t.name+'  ·  '+t.artist+(fresh?'  ·  + mood':''))
  }
  return true
}
export function deckCommand(g,cmd){
  const d=g.deck
  if(!d||g.dead)return false
  noteTapes(g)
  const list=carriedTapes(g),i=list.findIndex(t=>t.id===d.id)
  if(cmd==='repeat'){
    d.repeat=({off:'all',all:'one',one:'off'})[d.repeat]
    return true
  }
  if(cmd==='toggle'&&d.playing){
    d.playing=false;g.sound('stow');g.message('Tape paused')
    return true
  }
  if(!list.length){
    g.message('Look for tapes in car boots, at tape tables or in Night Owl Radio')
    return false
  }
  if(recording(cmd))return cmd===d.id&&d.playing?deckCommand(g,'toggle'):playTape(g,cmd)
  if(cmd==='toggle')return playTape(g,list[Math.max(0,i)].id)
  if(cmd==='again'){d.at=0;return playTape(g,list[Math.max(0,i)].id)}
  if(cmd!=='prev'&&cmd!=='next')return false
  const step=cmd==='prev'?-1:1
  const next=list[((i<0?(step<0?0:-1):i)+step+list.length)%list.length]
  d.at=0
  return playTape(g,next.id)
}
export function sideEnded(g){
  const d=g.deck,list=carriedTapes(g),i=list.findIndex(t=>t.id===d.id)
  d.at=0;d.playing=false
  if(i<0)return
  if(d.repeat==='one'){d.playing=true;return}
  const next=list[i+1]||(d.repeat==='all'?list[0]:null)
  if(next)playTape(g,next.id,false)
}
