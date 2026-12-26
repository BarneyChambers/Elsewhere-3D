import {lastRound} from './round-stories.js'
import {firstLight} from './first-light-story.js'
import {returnTicket} from './crew/ticket-story.js'
import {crewMeeting} from './crew/meet-story.js'

// Keep saved phase numbers and the replies sent by existing clients stable.
// Inventory references are registered item IDs. Copy stock into a survivor
// before modifying it, since these rows are shared by every run.
export const waveRules={
  defendRelay:{seconds:60,secondWaveAt:30,radius:41,count:22,population:'population'}
}

export const missionRules={
  lastRound,firstLight,returnTicket,crewMeeting,
  relay:{
    stages:{collect:0,ready:1,defend:2,answer:3,complete:4},
    parts:{fuse:{name:'Fuse',request:'a fuse'},cell:{name:'Battery',request:'a battery'}},
    radioRange:2000,fallback:'crate',weapon:'warden',ammunition:'ammo',rounds:28,
    encounter:'defendRelay',reward:{kit:2,water:2,serum:2,book:1}
  },
  lostPack:{
    modes:['explore','survival'],unlock:{mission:'relay',stage:'complete'},
    start:{bandage:1,beans:1},reward:{kit:1,water:2,serum:1,cloth:3},capacity:12,
    training:{skill:'forage',points:4}
  }
}

// The authored Prince Road letterbox accepts two small components. Only a
// proper roadside shipment can also carry the rifle, including old saves.
export const relayShipment=f=>!f.military&&!f.room&&!f.pickup&&!f.fitting&&!f.storage&&!f.metro&&!f.post&&
  ['crate','car','bag','clothes'].includes(f.kind)

export const lines={
  meet:'I left a pack at {home}. I’d go back for it if I had someone to watch the street. Can you spare some water?',
  down:'Please, I need a bandage. I can’t stand up.',
  guiding:'Keep going. We’re looking for {home}.',
  waiting:'I’ll be here if you want to look for the pack at {home}.',
  hurt:'I could use some help with this cut.'
}

export const replies={
  join:{label:'Give water and go together',blocked:'Requires spring water',icon:'drop',cost:'water'},
  aid:{label:'Give a bandage',blocked:'Requires a bandage',icon:'health',cost:'bandage',training:{skill:'care',points:2}},
  wait:{label:'Stay here',icon:'pin'},
  follow:{label:'Follow me',icon:'compass'},
  packs:{label:'Share supplies  ·  {weight} / {capacity} kg',icon:'pack'},
  share:{label:'Ask for {item}',blocked:'More supplies tomorrow',icon:'plus'}
}

export const relayParts=Object.keys(missionRules.relay.parts)
export const relayStages=missionRules.relay.stages
export function needsRelayPart(g,id){
  return g.mode==='survival'&&g.mission?.phase<relayStages.defend&&relayParts.includes(id)&&
    !g.bag[id]&&!g.mission.spares?.[id]
}
export const relayDefence=waveRules[missionRules.relay.encounter]
