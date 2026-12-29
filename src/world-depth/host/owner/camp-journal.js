import {validateGroup} from '../../../shared-state.js'
import {applyCommand} from '../contract.js'

// Only the trusted co-located room opens this database. Neither the network
// packet nor private button storage can name the database, a slot or a grant.
// Keep all seats and the entire command history in one conditional posting.
export function campJournal(db,settings,initial){
  const {seed,nonce,mode}=settings
  initial=structuredClone(initial)
  const {owner,epoch,world}=initial
  const slot=JSON.stringify([world,mode,nonce,owner,epoch])
  if(!db||mode!=='explore'||!seed||initial.mode!=='trusted-host')throw Error('Camp host unavailable')
  db.exec('CREATE TABLE IF NOT EXISTS camp_postings (slot TEXT PRIMARY KEY, revision INTEGER NOT NULL, record TEXT NOT NULL)')
  const get=db.prepare('SELECT revision,record FROM camp_postings WHERE slot=?')
  const post=db.prepare(`INSERT INTO camp_postings(slot,revision,record) VALUES (?,?,?)
    ON CONFLICT(slot) DO UPDATE SET revision=excluded.revision,record=excluded.record
    WHERE camp_postings.revision=? AND camp_postings.record=?`)
  function checked(record,revision){
    const {before,input,authority,progress,prior}=JSON.parse(record)
    const {personal,shared,host}=progress
    const result=applyCommand(before,input,authority)
    const r=result.receipt
    if(!result.ok||result.events.length!==1||r.cargo!=='wall'||r.count!==1||
       host.world!==world||host.owner!==owner||host.epoch!==epoch||host.mode!==initial.mode||
       host.worldRevision!==revision||before.worldRevision+1!==revision||
       JSON.stringify(result.next)!==JSON.stringify(host)||
       host.target.id!==initial.target.id||host.target.stock!==0||
       host.target.source!=='drop/camp-kit'||shared.cache?.[host.target.source]?.wall||
       !Number.isSafeInteger(prior)||prior<0||personal[input.actor]?.bag?.wall!==prior+1)
      throw Error('Invalid camp posting')
    validateGroup({seed,mode,nonce},personal,shared)
    return progress
  }
  return Object.freeze({
    read(opening=false){
      if(db.isTransaction)throw Error('Uncommitted camp posting')
      const row=get.get(slot)
      if(!row)return
      const progress=checked(row.record,row.revision)
      if(opening){
        // A saved receipt cannot confer old permissions on a replacement
        // roster. The trusted host must still supply the same admission.
        const {before}=JSON.parse(row.record),key=JSON.stringify(initial)
        if(key!==JSON.stringify(before)&&key!==JSON.stringify(progress.host))
          throw Error('Different camp admission')
      }
      return progress
    },
    commit(before,input,authority,progress,prior){
      // A savepoint inside another writer's transaction is not durable.
      if(db.isTransaction)return
      const old=get.get(slot)
      if(old){
        if(old.revision!==before.worldRevision||
           JSON.stringify(checked(old.record,old.revision).host)!==JSON.stringify(before))return
      }else if(JSON.stringify(before)!==JSON.stringify(initial))return
      // Serialise before the SQL statement. An interrupted write leaves either
      // the previous complete room or the new one, including its receipt/event.
      const record=JSON.stringify({before,input,authority,progress,prior})
      const revision=progress.host.worldRevision
      const persisted=checked(record,revision)
      if(post.run(slot,revision,record,before.worldRevision,old?.record??'').changes===1)
        return persisted.host.committed.at(-1)
    }
  })
}
