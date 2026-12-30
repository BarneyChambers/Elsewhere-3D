// A fresh process has only the second profile's retained files and a
// locally selected server profile. No client can request this comparison.
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {openWorldStore} from '../../../../tools/world-store.mjs'

const [directory,room,revision]=process.argv.slice(2)
const storage=name=>readFile(join(directory,'profile-two',name),'utf8')
const archive=await storage('copy')
const retained=await storage('records')
const store=openWorldStore(directory,1,true,undefined,()=>({profile:'second-profile',cargo:'bandage'}))
try{
  const result=await store.reconcileJournal(room,Number(revision),archive,retained)
  process.stdout.write(JSON.stringify(result))
}finally{store.close()}
