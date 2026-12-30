import {setResidency} from '../contract.js'

// Only own, enumerable data crosses the request boundary. Validate a single
// detached copy. The contract owns placement, accounting and handle lifetime.
const u32=n=>Number.isInteger(n)&&n>=0&&n<=4294967295
const i32=n=>Number.isInteger(n)&&n>=-2147483648&&n<=2147483647
const rank=n=>Number.isInteger(n)&&n>=0&&n<=255
const id=s=>typeof s==='string'&&s.length>0
const fields=[
  ['sector','invalid_sector',i32,2],
  ['bounds','invalid_bounds',Number.isFinite,4],
  ['lod','invalid_lod',rank],
  ['consumers','invalid_id',id,null],
  ['epoch','invalid_epoch',u32],
  ['bytes','invalid_bytes',u32]
]

export function schemaSetResidency(state,input,context){
  const fail=(reason,field)=>({ok:false,next:state,events:[],reason,receipt:{field}})
  if(!input||typeof input!=='object'||![Object.prototype,null].includes(Object.getPrototypeOf(input)))
    return fail('invalid_input','input')
  const entries=Object.getOwnPropertyDescriptors(input)
  for(const key of Reflect.ownKeys(entries)){
    if(!fields.some(([name])=>name===key))
      return fail('unknown_field',typeof key==='string'?'input.'+key:'input')
  }
  for(const [key] of fields)if(!Object.hasOwn(entries,key))return fail('missing_field','input.'+key)
  const copy={}
  for(const [key,reason,valid,size] of fields){
    const path='input.'+key,entry=entries[key]
    const malformed=key==='consumers'?'invalid_consumers':reason
    if(!entry.enumerable||!Object.hasOwn(entry,'value'))return fail(malformed,path)
    const value=entry.value
    if(size===undefined){
      if(!valid(value))return fail(reason,path)
      copy[key]=value
      continue
    }
    if(!Array.isArray(value)||Object.getPrototypeOf(value)!==Array.prototype||
       size!==null&&value.length!==size)return fail(malformed,path)
    const list=copy[key]=[]
    const members=key==='consumers'?new Set():null
    for(let i=0;i<value.length;i++){
      const field=Object.getOwnPropertyDescriptor(value,i)
      if(!field?.enumerable||!Object.hasOwn(field,'value')||!valid(field.value))
        return fail(reason,path+'['+i+']')
      if(members?.has(field.value))return fail('duplicate_consumer',path+'['+i+']')
      members?.add(field.value)
      list.push(field.value)
    }
    if(Reflect.ownKeys(value).length!==list.length+1)return fail(malformed,path)
    if(key==='bounds'&&(list[0]>list[2]||list[1]>list[3]))return fail(reason,path)
  }
  return setResidency(state,copy,context)
}
