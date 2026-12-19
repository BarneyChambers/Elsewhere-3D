import {clamp,roll} from './geo.js'

export const leadSide=seed=>roll(seed,64)<.5?-1:1

// The pose is also the shot target. A fresh checkpoint has the remaining
// recovery time but no visual pose yet. Replicas already carry the lean.
export function driverLean(g,a){
  return a.role==='driver'?clamp(a.pitch||g.raids?.groups?.get(a.group)?.volley||0,0,.84):0
}

export function exitStance(lean){
  if(!(lean>0))return
  const t=1-clamp(lean/.84),rise=clamp((t-.22)/.59)
  const duck=1-rise*rise*(3-2*rise)
  if(!duck)return
  const brace=Math.sin(Math.PI*clamp(t/.56))**2
  return {duck,brace}
}

// Right/left relative to the driver. The lead hand comes forward to
// catch a fall. The other arm swings out for balance.
export function exitHand(side,lead,brace){
  return {side:side*(lead?.32:.4),y:lead?.94-.27*brace:1.09-.18*brace,
    forward:lead?.38+.14*brace:-.16+.15*brace}
}

// Centres measured on both lead-foot variants of the fitted hiker. Follow
// the recovering head over the forward boot, keeping the old standing head
// clear until the driver comes upright. The rig faces local positive Z.
export function exitHead(side,{duck,brace}){
  return {side:(.065+side*(.058-.087*brace))*duck,
    y:1.59-(.31+.076*brace)*duck**1.85,forward:.055+(.184+.079*brace)*duck}
}
