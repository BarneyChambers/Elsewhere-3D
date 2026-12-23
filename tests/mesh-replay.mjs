import assert from 'node:assert/strict'
import {isDeepStrictEqual} from 'node:util'

// A near sector may contain millions of floats. Never give the assertion
// formatter either buffer, even when the whole mesh or a field is missing.
export function assertNearReplay(land,i,j,expected){
  const actual=land.generate(i,j,0,'explore','near')
  const path='Near sector ('+i+', '+j+')'
  if(!expected||!actual)assert.fail(path+' missing '+(!expected?'original':'replay'))
  if(isDeepStrictEqual(actual,expected))return
  for(const key of new Set([...Object.keys(expected),...Object.keys(actual)])){
    const field=path+'.'+key
    if(!Object.hasOwn(actual,key)||!Object.hasOwn(expected,key))assert.fail(field+' missing')
    const a=actual[key],e=expected[key]
    if(isDeepStrictEqual(a,e))continue
    if(ArrayBuffer.isView(a)&&ArrayBuffer.isView(e)){
      if(a.constructor!==e.constructor)assert.fail(field+' type differs')
      if(a.length!==e.length)assert.fail(field+'.length '+a.length+' expected '+e.length)
      for(let n=0;n<a.length;n++){
        if(!Object.is(a[n],e[n]))assert.fail(field+'['+n+'] '+a[n]+' expected '+e[n])
      }
    }
    assert.fail(field+' differs')
  }
  assert.fail(path+' object metadata differs')
}
