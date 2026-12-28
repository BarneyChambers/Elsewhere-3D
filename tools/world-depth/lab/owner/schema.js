import {captureRun} from '../contract.js'

// Version 1 is a JSON data boundary. Never coerce, trim, collapse seed strings,
// invoke getters, publish a run, or replace a previous sample here. The contract
// retains authority over grants, history, trace order, clocks and receipts.
const id=x=>typeof x==='string' && x.length>0
const count=x=>Number.isSafeInteger(x) && x>=0
const positive=x=>count(x) && x>0
const choice=(...allowed)=>value=>allowed.includes(value)
const commit=x=>typeof x==='string' && /^[0-9a-f]{40}$/.test(x)
const digest=x=>typeof x==='string' && /^[0-9a-f]{64}$/.test(x)
const record=x=>x!==null && typeof x==='object' && !Array.isArray(x)

const measurement={
  pair:{game:commit,atlas:commit,pin:commit,generator:digest},
  tier:choice('L','R'),
  settings:{
    profile:choice('clean','warm'),mode:choice('explore','survival','horde'),
    session:choice('offline','trusted-host'),cohort:choice('regression','holdout'),
    quality:choice('Performance','Balanced','High'),viewport:[positive],
    controls:[{action:id,binding:id}],window:{firstTick:count,endTick:positive},
    trace:[{seq:count,tick:count,action:id,edge:choice('press','release','tap')}],
    hardware:{cpu:id,gpu:id,renderer:id,driver:id,os:id,browser:id,firmware:id,
      ramBytes:positive,displayHz:positive}
  },
  route:id,seed:x=>id(x) && x.length<=80 && x.trim()===x && !/[\r\n]/.test(x),
  samples:[{
    firstTick:count,endTick:positive,firstFrame:count,frameCount:positive,frameUs:[positive],
    activeUs:positive,setupUs:count,loadingUs:count,memoryBytes:count,actions:[count],
    arrival:id,omissions:[id]
  }],
  result:choice('complete','failed','cancelled')
}

// A shared payload reference is legal. A cycle, sparse array, symbol or accessor
// is not a decoded JSON field. Walk descriptors before the owner reads any data.
function dataOnly(root,name) {
  const work=[{value:root,path:name}],active=new Set(),checked=new Set()
  while(work.length){
    const {value,path,leave}=work.pop()
    if(leave){
      active.delete(value)
      checked.add(value)
      continue
    }
    if(value===null || typeof value==='string' || typeof value==='boolean' || Number.isFinite(value))
      continue
    if(typeof value!=='object' || active.has(value))return path
    if(checked.has(value))continue
    const array=Array.isArray(value)
    if(Object.getPrototypeOf(value)!==(array?Array.prototype:Object.prototype))return path
    const keys=Reflect.ownKeys(value)
    if(array && keys.length!==value.length+1)return path
    active.add(value)
    work.push({value,leave:true})
    for(let i=keys.length-1;i>=0;i--){
      const key=keys[i]
      if(array && key==='length')continue
      if(typeof key!=='string' || (array && key!==String(i)))return path
      const prop=Object.getOwnPropertyDescriptor(value,key)
      if(!prop.enumerable || !Object.hasOwn(prop,'value'))return path+'.'+key
      work.push({value:prop.value,path:path+'.'+key})
    }
  }
  return null
}

const frameField=path=>/^input\.samples\.\d+\.(firstFrame|frameCount|frameUs)(?=\.|$)/.exec(path)?.[0]

function issue(value,schema,path) {
  if(typeof schema==='function')return schema(value)?null:['invalid_input',path]
  if(Array.isArray(schema)){
    if(!Array.isArray(value))return ['invalid_input',path]
    for(const [i,entry] of value.entries()){
      const error=issue(entry,schema[0],path+'.'+i)
      if(error)return error
    }
    return null
  }
  if(!record(value))return ['invalid_input',path]
  for(const [name,type] of Object.entries(schema)){
    const field=path+'.'+name
    if(!Object.hasOwn(value,name))return ['missing_field',field]
    const error=issue(value[name],type,field)
    if(error)return error
  }
  for(const name of Object.keys(value)){
    if(!Object.hasOwn(schema,name))return ['unknown_field',path+'.'+name]
  }
  return null
}

function refused(state,reason,field,receipt) {
  const prior=receipt?.failure
  const failure=Object.freeze({reason,field,commandId:prior?.commandId??null,
    version:prior?.version??null,bundle:prior?.bundle??null})
  return {ok:false,next:state,events:[],reason,
    receipt:Object.freeze({field,usable:false,failure,previous:receipt?.previous??null})}
}

export function schemaCaptureRun(state,input,context) {
  for(const [name,value] of [['state',state],['input',input],['context',context]]){
    const unsafe=dataOnly(value,name)
    if(unsafe){
      const counter=frameField(unsafe)
      return counter?refused(state,'missing_counter',counter):refused(state,'invalid_'+name,unsafe)
    }
  }
  const error=issue(input,measurement,'input')
  const result=captureRun(state,input,context)
  if(!error)return result

  // Keep the owner's validated previous receipt and redacted failure bundle.
  // Authority and history failures take precedence. Missing frame counters keep
  // their specific missing_counter code, including retries of a damaged run.
  const [reason,field]=error
  if(!result.ok){
    const at=result.receipt.field
    if(result.reason==='missing_counter' || (at!=='input' && !at.startsWith('input.') &&
       result.reason!=='payload_mismatch'))return result
    if(reason==='invalid_input' && result.reason!=='payload_mismatch')return result
    const counter=frameField(field)
    if(counter)return refused(state,'missing_counter',counter,result.receipt)
  }
  return refused(state,reason,field,result.ok?null:result.receipt)
}
