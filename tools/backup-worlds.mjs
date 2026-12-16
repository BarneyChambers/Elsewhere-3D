import {backup,DatabaseSync} from 'node:sqlite'
import {mkdir,readdir,rename,unlink,chmod} from 'node:fs/promises'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'

// SQLite's online backup includes committed WAL pages. Copying just the
// live .sqlite file can silently omit the players' most recent saves.
export async function backupWorlds(source,target,date=new Date()){
  const name='worlds-'+date.toISOString().slice(0,10)+'.sqlite'
  const temp=join(target,'.worlds-'+process.pid+'.tmp')
  await mkdir(target,{recursive:true,mode:0o700})
  try{
    const live=new DatabaseSync(join(source,'worlds.sqlite'),{readOnly:true})
    try{
      await backup(live,temp)
    }finally{live.close()}
    await chmod(temp,0o600)
    const copy=new DatabaseSync(temp)
    try{
      copy.exec('PRAGMA journal_mode=DELETE')
      if(copy.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')throw Error('Snapshot integrity check failed.')
      copy.prepare('SELECT room,revision FROM worlds LIMIT 1').get()
    }finally{copy.close()}
    await rename(temp,join(target,name))
    const copies=(await readdir(target)).filter(file=>/^worlds-\d{4}-\d{2}-\d{2}\.sqlite$/.test(file)).sort()
    for(const file of copies.slice(0,-7))await unlink(join(target,file))
    return name
  }finally{
    await unlink(temp).catch(e=>{if(e.code!=='ENOENT')throw e})
  }
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const [source,target]=process.argv.slice(2)
  if(!source||!target)throw Error('Usage: node tools/backup-worlds.mjs <world directory> <backup directory>')
  console.log('Verified snapshot',await backupWorlds(source,target))
}
