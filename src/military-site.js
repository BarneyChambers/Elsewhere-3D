import {militaryMaze} from './military-maze.js'
import {basis} from './geo.js'
import {militaryCover} from './military-cover.js'
import {militaryCase} from './military-cases.js'
import {boundary,cordon} from './military-boundary.js'
import {fieldHangar,commandVault,commandLift} from './military-stores.js'
import {militaryTower} from './military-towers.js'
import {fieldShelters,landingPad} from './military-shelters.js'
import {militaryConvoy} from './military-convoy.js'

// Cases are fitted to the actual furniture. A loadout already taken from
// one pad cannot return on a different level of detail or a second visit.
export function militarySite(tile,f){
  boundary(tile,f)
  if(tile.garrison?.f!==f)return
  const {camp}=tile.garrison,{key,code,kind}=camp
  cordon(tile,camp)
  militaryCover(tile,camp)
  for(const {type,p,u,index} of camp.lots){
    const y=tile.h(p),q=basis(p,u)
    function issue(slot,x,z){
      const id=slot==='command'?'hq':key+'/'+index+'/'+slot
      militaryCase(tile,f,id,slot,q(x,z),y,u)
    }
    switch(type){
      case 'bunker':
        commandVault(tile,p,y,u,code)
        commandLift(tile,f,p,y,u)
        militaryMaze(tile,f,p,y)
        issue('command',0,-7.33)
        issue('arms',-5.65,-6.34)
        issue('gear',5.65,-6.34)
        break
      case 'control':case 'signals':
        militaryTower(tile,p,y,u,code,type==='signals')
        issue(kind==='signals'?'arms':'gear',0,-4.6)
        break
      case 'hangar':
        fieldHangar(tile,p,y,u,code)
        issue('arms',-6.95,-1.7)
        issue('rations',6.95,-1.7)
        break
      case 'shelter':case 'triage':
        fieldShelters(tile,p,y,u,code,type==='triage')
        issue(kind==='barracks'&&index===1?'arms':type==='triage'&&index===3?'gear':'aid',-10,-7.5)
        if(kind==='signals')issue('gear',0,-7.5)
        issue('rations',10,-7.5)
        break
      case 'freight':case 'motor':
        militaryConvoy(tile,p,y,u,code,type==='freight')
        issue(kind==='transport'&&index===1?'aid':'arms',-9,type==='freight'?-7.91:-4)
        issue('gear',9,-4)
        break
      case 'landing':
        landingPad(tile,p,y,u,code)
        issue(kind==='aid'?'arms':'aid',-13.64,8.37)
        break
    }
  }
}
