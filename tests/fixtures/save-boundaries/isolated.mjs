import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {observeStorage} from './web-store.mjs'
import {observeJournal,reopenJournal} from './journal/recovery.mjs'

// A new Node process owns this temporary sessionStorage. No browser or
// persistent user storage is involved in the quota exhaustion exercise.
const passed=[]
for(const row of JSON.parse(readFileSync(0,'utf8'))){
  assert.equal(sessionStorage.length,0)
  if(process.argv[2]==='reopen'){
    passed.push(await reopenJournal(row,sessionStorage))
    continue
  }
  const {seed,seven,eight,context}=row,profiles=[]
  await observeStorage(row,sessionStorage)
  assert.equal(sessionStorage.length,0)
  await observeJournal(row,sessionStorage,image=>profiles.push(image))
  passed.push({seed,seven,eight,context,profiles})
  assert.equal(sessionStorage.length,0)
}
process.stdout.write(JSON.stringify(passed))
