import {fitCampus} from './venues/campus-layout.js'
import {fitMachines} from './venues/machines.js'
import {workSpace} from './workplace-space.js'
import {medicalPlan} from './medical-plan.js'
import {lightGrid} from './office-plan.js'
import {publicPlan} from './public-plan.js'
import {foodPlan} from './food-plan.js'
import {shopPlan} from './shop-plan.js'
import {workshopPlan} from './workshop-plan.js'

const arrange={
  medical:medicalPlan,
  grocery:shopPlan,clothes:shopPlan,salon:shopPlan,florist:shopPlan,gift:shopPlan,
  coffee:foodPlan,restaurant:foodPlan,pub:foodPlan,butcher:foodPlan,bakery:foodPlan,
  auto:workshopPlan,electronics:workshopPlan,hardware:workshopPlan,farm:workshopPlan,laboratory:workshopPlan,
  school:publicPlan,office:publicPlan,bank:publicPlan,hotel:publicPlan,books:publicPlan,
  pavilion:publicPlan,transit:publicPlan,civic:publicPlan
}

export function workplacePlan(room,e,grid,plan){
  const s=workSpace(room,e,grid,plan)
  const counter=arrange[plan.kind](s)
  if(room.venue){
    fitMachines(s)
    fitCampus(s)
  }
  lightGrid(s,s.trade)
  return counter
}
