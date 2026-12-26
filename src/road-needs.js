import {coachPlan} from './coach/plan.js'
import {isBike} from './cycles/catalogue.js'
import {remainingLitres} from './petrol.js'
import {petrolCar,roadJob} from './road-recovery.js'

export function recoveryNeeds(g,v){
  const stored=!v.sealed&&g.cache['boot/'+v.id]
  const count=id=>(g.bag[id]||0)+(stored?.[id]||0)
  const electric=isBike(v)&&coachPlan(v).electric
  const petrol=petrolCar(v)&&remainingLitres(v)<1.5
  const battery=electric&&v.fuel<10
  const charge=battery&&!count('cell'),draw=petrol&&!count('fuel')&&!count('roadTin')
  const repair=v.hp>0?'':count('service')?'kit':g.bag.wrench?'wrench':'patch'
  const need=repair==='patch'?roadJob('patch').cost.scrap:repair==='wrench'?1:0
  const strip=count('scrap')<need+(draw?1:0)||repair==='patch'&&!count('wire')
  const take=draw&&!strip&&!g.bag.scrap
  const use=[{kit:'Repair kit',wrench:'Wrench + 1 scrap',patch:'Patch with 2 scrap + 1 wire'}[repair],
    petrol&&(count('fuel')?'Fuel can':'Add 1 L'),battery&&'Fit battery'].filter(Boolean)
  return {charge,draw,repair,strip,take,petrol,use}
}
