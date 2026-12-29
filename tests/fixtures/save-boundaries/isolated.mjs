import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {observeStorage} from './web-store.mjs'

// A new Node process owns this temporary sessionStorage. No browser or
// persistent user storage is involved in the quota exhaustion exercise.
const passed=[]
for(const row of JSON.parse(readFileSync(0,'utf8'))){
  assert.equal(sessionStorage.length,0)
  const result=await observeStorage(row,sessionStorage)
  passed.push(result.seed)
  assert.equal(sessionStorage.length,0)
}
process.stdout.write(JSON.stringify(passed))
