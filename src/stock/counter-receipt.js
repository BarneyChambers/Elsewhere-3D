// A dedicated room owns payment and persistence. This small record lives
// only on the active replica. Never replay an uncertain order on reconnect.
function finish(replica,problem){
  const receipt=replica.counterWait
  delete replica.counterWait
  return problem?{...receipt,problem}:receipt
}

export function interruptCounter(replica){
  if(replica?.counterWait)return finish(replica,'Trade unconfirmed. Check your backpack before ordering again.')
}

// Only read a frame after it has been applied. The action acknowledgement
// is independent of movement. Pack, stock and statistics can arrive in
// separate frames when the rest of the world fills the channel budget.
export function counterReceipt(replica,frame){
  const wait=replica?.counterWait
  if(!wait)return
  const {data,decisions}=frame
  wait.start??=data.seq
  if(!Number.isSafeInteger(frame.actionAck)||frame.actionAck<wait.seq){
    if(data.seq-wait.start>=128)return interruptCounter(replica)
    return
  }
  const ok=decisions?.find(([seq])=>seq===wait.seq)?.[1]
  if(ok===false)return finish(replica,'The host declined this trade. Check the updated counter.')
  if(ok===true)wait.accepted=true
  if(data.pack?.bag)wait.pack=Object.entries(wait.after).every(([id,n])=>(data.pack.bag[id]??0)===n)
  if(data.trades?.[wait.source])wait.stock=data.trades[wait.source].day===wait.day
  if(data.stats)wait.stats=data.stats.traded===wait.traded
  if(wait.accepted&&wait.pack&&wait.stock&&wait.stats)return finish(replica)
  // A full snapshot is due every 16 frames. Leave an inconclusive
  // response undecided after two cycles, including an overnight restock.
  wait.acknowledged??=data.seq
  if(data.seq-wait.acknowledged>=32)return interruptCounter(replica)
}
