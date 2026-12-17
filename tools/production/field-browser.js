import {differences,fieldChecks} from './field-checks.js'

self.onmessage=({data:expected})=>{
  const total=Object.keys(expected.views).length
  let i=0
  const actual=fieldChecks(key=>self.postMessage({progress:++i+' / '+total+' · '+key}))
  const errors=differences(expected,actual)
  const n=Object.keys(actual.views).length,k=Object.keys(actual.floors).length
  const report=[n+' views · '+k+' floors · '+actual.neighbourhoods+' neighbourhoods',
    errors.length?errors.length+' differences':'All checks passed',...errors].join('\n')
  self.postMessage({report,ok:!errors.length})
}
