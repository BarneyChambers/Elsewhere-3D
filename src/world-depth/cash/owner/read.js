import { schemaPostLedger } from './schema.js'

// Read the authoritative CASH snapshot. Inspection runs the same resource,
// history and binding checks as publication, without acquiring another hold.
// Keep the original snapshot in next and only primitive values in record.
export function readPostLedger(state, input, context) {
  // An invalid caller phase must reach the contract unchanged. In particular,
  // replacing it with inspect would turn an invalid command into a valid read.
  const validContext = context !== null && typeof context === 'object' && !Array.isArray(context)
  const inspect = validContext && (!Object.hasOwn(context, 'phase') ||
    context.phase === 'commit' || context.phase === 'inspect')
  const result = schemaPostLedger(state, input, inspect ? { ...context, phase: 'inspect' } : context)
  if (!result.ok) return result

  const payer = state.accounts.find(account => account.id === input.wallet)
  const recipient = state.accounts.find(account => account.owner === input.sink)
  const hasItem = Object.hasOwn(input, 'item')
  const quantityOf = account => hasItem
    ? account.stock.find(row => row.item === input.item)?.quantity ?? 0
    : 0
  const sameRequest = entry => entry.request === input.request
  const record = {
    planKey: state.planKey,
    revision: state.revision,
    expectedRevision: context.expectedRevision,
    request: input.request,
    wallet: input.wallet,
    source: input.source,
    sink: input.sink,
    recipientWallet: recipient.id,
    ...(hasItem ? { item: input.item } : {}),
    quantity: input.quantity,
    amount: input.amount,
    state: input.state,
    reason: context.reason,
    role: context.identity.role,
    slot: context.identity.slot,
    access: context.access,
    price: context.price,
    posted: payer.posted,
    available: payer.available,
    recipientPosted: recipient.posted,
    recipientAvailable: recipient.available,
    sourceQuantity: quantityOf(payer),
    sinkQuantity: quantityOf(recipient),
    sourceSpace: payer.capacity - payer.stock.reduce((sum, row) => sum + row.quantity, 0),
    sinkSpace: recipient.capacity - recipient.stock.reduce((sum, row) => sum + row.quantity, 0),
    pending: state.pending.some(sameRequest),
    settled: state.receipts.some(entry => sameRequest(entry) && entry.state === 'commit'),
    reversed: state.receipts.some(entry => sameRequest(entry) && entry.state === 'reverse'),
    cancelled: state.receipts.some(entry => sameRequest(entry) && entry.state === 'cancel')
  }
  return { ...result, record: Object.freeze(record) }
}
