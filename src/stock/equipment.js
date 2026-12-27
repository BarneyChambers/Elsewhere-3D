import {hash,random} from '../geo.js'
import {homes} from './fixtures.js'
import {lists} from './supplies.js'
import {specialtyFor,specialties} from './specialties.js'

// An explicit list is a release decision. A new field item cannot quietly
// enter every workshop, including the one in a civilian flat.
export const implementsByUse=lists({
  household:'fw108 fw108 fw126 fw140 fw149 fw122',
  kitchen:'fw108 fw108 fw149',butcher:'fw108 fw109 fw109',
  dispensary:'fw115',salon:'fw114',packing:'fw113',
  repair:'fw124 fw125 fw126 fw126 fw127 fw128 fw129 fw130 fw140',
  auto:'fw128 fw129 fw130 fw140 fw141 fw141',cycles:'fw129 fw140 fw148',
  garden:'fw137 fw139 fw146',farm:'fw110 fw117 fw118 fw120 fw137 fw139 fw145',
  sport:'fw122 fw123 fw142 fw143',pub:'fw144 fw147',
  rescue:'fw116 fw116 fw150',patrol:'fw131 fw132 fw133 fw136',
  climbing:'fw121',hunting:'fw102 fw106 fw107 fw118 fw121',
  evidence:'fw103 fw104 fw105 fw134 fw135',
  field:'fw101 fw106 fw110 fw111 fw112 fw119 fw138'
})
export const issue=lists({
  sporting:'courier warden grouse fw005 fw008 fw011 fw014 fw015 fw018 fw019 fw020 fw021 fw022 fw023 fw024 fw025 fw026 fw027 fw076 fw081 fw084 fw085 fw086 fw087 fw093 fw190',
  police:'courier grouse fw001 fw003 fw004 fw006 fw009 fw010 fw012 fw013 fw016 fw028 fw035 fw036 fw039 fw040 fw086 fw087 fw088 fw092 fw189',
  response:'burst falcon fw002 fw007 fw017 fw028 fw029 fw030 fw031 fw032 fw033 fw034 fw035 fw036 fw037 fw038 fw039 fw040 fw041 fw046 fw048 fw064 fw088 fw089 fw090 fw091 fw092',
  service:'fw042 fw043 fw044 fw045 fw047 fw049 fw050 fw051 fw052 fw053 fw054 fw055 fw056 fw057 fw058 fw059 fw060 fw061 fw062 fw063 fw065 fw066 fw067 fw068 fw069 fw070 fw071',
  precision:'fw072 fw073 fw074 fw075 fw077 fw078 fw079 fw080 fw082 fw083',
  support:'fw094 fw095 fw096 fw097 fw098 fw099',
  ordnance:'fw151 fw152 fw153 fw154 fw155 fw156 fw157 fw158 fw159 fw160 fw167',
  demolition:'fw161 fw162 fw163 fw164 fw165 fw166 fw168 fw169 fw170 fw171 fw172 fw173 fw174 fw175',
  heavy:'comet fw176 fw177 fw178 fw179 fw181 fw182 fw183 fw184 fw185 fw188',
  deep:'fw186 fw187',bottom:'fw100 fw180'
})
export const serviceKits={
  bunker:{radio:1,trailcakes:2,book:1},power:{fuse:2,parts:3,wire:2},
  lab:{serum:1,tonic:2,kit:1},depot:{service:1,tape:2,gloves:1},
  drain:{boots:1,water:2,tonic:2},
  military:{grenade:3,lure:2,vest:1,water:5,stew:3,porridge:2,chocolate:2}
}

// A fallen infected can carry one everyday weapon in addition to their pockets.
export const infectedMelee=['fw105','fw108','fw113','fw126','fw130','fw140','fw141','fw124']
export const infectedMeleeChance=.10

// The primary home search is the trunk by the entrance, or a bag in a tight room.
// Use one roll per dwelling, independent of how many drawers it has.
export const homeEntry=f=>f.kind==='home'&&f.fitting==='shelf'&&Object.hasOwn(homes,f.place)&&
  !f.post&&!f.counter&&!f.storage&&!f.issue&&!f.metro&&!f.pickup

const use={
  restaurant:'kitchen',bakery:'kitchen',butcher:'butcher',pub:'pub',salon:'salon',
  medical:'dispensary',laboratory:'dispensary',pavilion:'sport',farm:'farm',florist:'garden',
  auto:'auto',hardware:'repair',workshop:'repair'
}
export function implementUse(f){
  if(f.metro||f.issue||f.pickup)return
  const {place,fitting}=f
  if(homeEntry(f))return 'household'
  if(fitting==='dispatch')return 'packing'
  if(!['shelf','bench','rack','industrial'].includes(fitting))return
  const line=specialtyFor(f)
  if(line)return specialties[line].tools??undefined
  if(f.business==='bicycle'||f.company===2)return 'cycles'
  if(f.business==='fire_station')return 'rescue'
  if(Object.hasOwn(use,place))return use[place]
}

export const ammunition={police:[8,24],sporting:[6,18]}
export const issueChances={patrol:.76,evidence:.22,hunting:.64}
export const toolChance=f=>homeEntry(f)?.55:f.fitting==='bench'?.32:f.fitting==='shelf'?.18:.11

// Stocking streams have separate namespaces. Adding a tool cannot perturb
// the business's daily line, a note's destination or a survivor's forage.
export function equipmentStock(f,stock,seed){
  const r=random(hash(f.id+'/issue',seed))
  const tools=k=>stock(r.pick(implementsByUse[k]))
  const gun=(kind,low,high)=>{
    stock(r.pick(issue[kind]))
    stock('ammo',r.int(low,high))
  }
  if(f.metro){
    if(f.stock==='vaultArms'){
      gun(r.pick(['service','precision','support']),76,110)
      stock('vest');stock('grenade',r.int(2,4));stock('kit')
      stock(r.pick(issue.ordnance));tools('field')
    }else if(f.stock==='vaultRescue'){
      stock('ruck');stock('sword');stock('serum',2);stock('kit',2)
      stock('cell',r.int(2,4));stock('ammo',r.int(28,44))
    }else if(f.stock==='response'||f.stock==='civilDefence'){
      const civil=f.stock==='civilDefence'
      gun(civil?'service':'response',civil?44:24,civil?70:42)
      stock(r.pick(['vest','ruck','kit','serum']))
      if(civil){stock('kit');stock('serum')}
    }else if(f.stock==='metro'&&f.guard){
      stock('ammo',r.int(6,14))
      if(r()<.28)tools('patrol')
    }
    return
  }
  if(f.fitting==='shelf'&&f.issue==='police'){
    gun('police',...ammunition.police)
    if(r()<issueChances.patrol)tools(r()<issueChances.evidence?'evidence':'patrol')
  }else if(f.fitting==='shelf'&&f.issue==='sporting'){
    gun('sporting',...ammunition.sporting)
    if(r()<issueChances.hunting)tools('hunting')
  }else if(f.fitting==='shelf'&&f.issue==='rescue'){
    tools('rescue')
  }else{
    const kit=implementUse(f)
    if(kit&&r()<toolChance(f))tools(kit)
  }
}

// Underground heavy weapons require a labelled armoury on a known branch
// at the mapped depth. Surface command cases have their own manifest.
export function reserveStock({stock,depth,reserve,id,metro},seed){
  if(!metro||!Object.hasOwn(serviceKits,reserve)||![16,24,32,40].includes(depth))return {}
  const r=random(hash(id+'/manifest',seed))
  const military=reserve==='military'
  if(military&&stock==='aid')return {kit:3,bandage:4,water:3,serum:2,rescueRoll:2,[r.pick(['tonic','salve','tablets'])]:2}
  if(stock==='aid')return {kit:1,bandage:2,water:1,[r.pick(['tonic','salve','tablets'])]:1}
  if(stock==='supply')return {ammo:r.int(26,38)+(military?64:0),cell:2,...serviceKits[reserve]}
  const rank=depth/8-2
  if(stock==='relic'){
    const bag=military?{found_heavyPlate:1,found_heavyHelmet:1,found_webbing:1}:{}
    if(depth===40)bag.vaultSerum=military?3:2
    if(depth>=32)bag.vaultRation=rank+(military?2:0)
    return {...bag,ruck:1,book:rank+1,kit:rank+1,serum:rank+1,coins:r.int(6,12)+rank*14}
  }
  if(stock!=='arsenal')return {}
  const arms={}
  const put=key=>arms[r.pick(issue[key])]=1
  if(depth===40)put('bottom')
  if(depth>=32){
    put('deep')
    if(r()<.65)put('heavy')
  }
  put(r.pick(['response','service','precision','support']))
  put(depth>=24&&r()<.55?'demolition':'ordnance')
  const ammo=[72,120,192,270][rank]+r.int(0,22)
  if(military){
    put('precision')
    put('support')
    arms[r.pick(implementsByUse.field)]=1
  }
  return {...arms,ammo:ammo+(military?96:0),grenade:rank+2,vest:1,kit:1}
}
