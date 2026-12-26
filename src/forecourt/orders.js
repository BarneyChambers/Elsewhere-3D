import {items} from '../items.js'

// Every order also spends one of the site's finite bay repairs. The
// survival guide and the pump list the same materials and products.
export const orders={
  lash:{part:'scrap',cost:{cloth:1},take:{scrap:2,wire:1}},
  kit:{part:'service',cost:{scrap:1,tape:1},take:{service:1}},
  wheel:{part:'spare',cost:{wire:1},take:{spare:1}},
  jack:{part:'jack',cost:{scrap:1,wire:1},take:{jack:1}},
  cell:{part:'cell',cost:{parts:1,wire:1},take:{cell:1}}
}
export const amountText=bag=>Object.entries(bag).map(([id,n])=>items[id].name+(n>1?' × '+n:'')).join(' + ')
