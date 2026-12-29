/**
 * Pure CASH contract. The host publishes next and events together or discards
 * both. This stages a reservation view for HOLD and the paired journal for
 * ECONOMY. It never edits a caller's hold, save, title, or command.
 *
 * Input is a closed record. No field accepts null. IDs are opaque nonempty
 * strings. request is the one hold and transaction idempotency key. wallet
 * is the paying account ID. source is its owner and sink the counterparty
 * owner. Optional item identifies fungible stock moving from sink to source.
 * quantity is a u32 count of units, positive with item and zero without it.
 * amount is the total quote in whole credits, nonnegative i32. Zero with an
 * item is a non-monetary reward. state is reserve, commit, cancel or reverse.
 * A retry repeats the original phase, payload and expected revision.
 *
 * Context is supplied by the host. pair and seed identify the world. identity
 * is the target projection of the atlas resolveRole receipt (planKey, schema,
 * role, entity, slot). payer and target bind the authorised owners. reason is
 * an opaque nonempty transaction reason. access is a boolean and price the
 * current total quote in credits. expectedRevision is a u32. Optional phase
 * is commit (default) or inspect. An inspection performs all checks but
 * leaves the caller's snapshot untouched and emits no event. Cancellation
 * releases a pending request even if its quote or shop access has expired.
 * Reversal requires host access and compensates the original settled lines.
 *
 * State is a world-scoped snapshot with planKey, u32 revision, accounts,
 * pending and receipts arrays. Each owner has one account with id, owner,
 * posted and available credits (nonnegative i32), capacity in u32 units and
 * stock rows {item, quantity}. Stock is owned by its containing account.
 * Property and fleet title remain with their respective authorities. Pending
 * entries reserve outgoing credits and stock and incoming space and credit
 * headroom. Each outstanding hold also needs one remaining revision for its
 * commit or cancellation. Only terminal operations enter receipts. Journal
 * lines belong to their named wallets. Unrelated save fields pass through.
 */
const fields = ['request', 'wallet', 'source', 'sink', 'item', 'quantity', 'amount', 'state'];
const phases = ['reserve', 'commit', 'cancel', 'reverse'];
const own = (value, key) => Object.hasOwn(value, key);
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const id = value => typeof value === 'string' && value.length > 0;
const uint = value => Number.isInteger(value) && value >= 0 && value <= 4294967295;
const credits = value => uint(value) && value <= 2147483647;
const seedValid = value => id(value) && value.length <= 80 && value.trim() === value && !/[\r\n]/.test(value);
const count = (account, item) => account.stock.find(row => row.item === item)?.quantity ?? 0;
const used = account => account.stock.reduce((total, row) => total + row.quantity, 0);

function checkPayload(input, path, fail) {
  for (const key of fields.slice(0, -1)) {
    if (key !== 'item' && !own(input, key)) return fail('missing_field', path + key);
  }
  for (const key of ['request', 'wallet', 'source', 'sink', 'item']) {
    if (own(input, key) && !id(input[key])) return fail('invalid_id', path + key);
  }
  if (input.source === input.sink) return fail('same_owner', path + 'sink');
  if (!uint(input.quantity) || (input.quantity > 0) !== own(input, 'item'))
    return fail('invalid_quantity', path + 'quantity');
  if (!credits(input.amount) || (input.quantity === 0 && input.amount === 0))
    return fail('invalid_amount', path + 'amount');
  return null;
}

function checkWorld(state, context, fail) {
  if (!record(context)) return fail('invalid_context', 'context');
  if (own(context, 'phase') && context.phase !== 'inspect' && context.phase !== 'commit')
    return fail('invalid_phase', 'context.phase');
  if (own(context, 'authority') && context.authority !== 'host')
    return fail('guest', 'context.authority');
  const { pair, seed, identity } = context;
  if (!record(pair) || !id(pair.generator) || !id(pair.game) || !id(pair.atlas) || pair.atlas !== pair.pin)
    return fail('version_conflict', 'context.pair');
  if (!seedValid(seed)) return fail('invalid_seed', 'context.seed');
  const key = JSON.stringify([pair.generator, seed, 'world', 1]);
  if (!record(state) || state.planKey !== key) return fail('version_conflict', 'state.planKey');
  if (!record(identity) || identity.planKey !== key) return fail('version_conflict', 'context.identity.planKey');
  if (identity.schema !== 1) return fail('version_conflict', 'context.identity.schema');
  for (const name of ['role', 'entity']) {
    if (!id(identity[name])) return fail('invalid_id', 'context.identity.' + name);
  }
  if (!uint(identity.slot) || identity.slot > 65535) return fail('invalid_slot', 'context.identity.slot');
  for (const name of ['payer', 'target', 'reason']) {
    if (!id(context[name])) return fail('invalid_id', 'context.' + name);
  }
  if (!uint(context.expectedRevision)) return fail('invalid_revision', 'context.expectedRevision');
  if (typeof context.access !== 'boolean') return fail('invalid_access', 'context.access');
  if (!credits(context.price)) return fail('invalid_price', 'context.price');
  return null;
}

function checkAccounts(state, fail) {
  if (!uint(state.revision)) return fail('invalid_revision', 'state.revision');
  for (const key of ['accounts', 'pending', 'receipts']) {
    if (!Array.isArray(state[key])) return fail('invalid_state', 'state.' + key);
  }
  for (let i = 0; i < state.accounts.length; i++) {
    const account = state.accounts[i];
    const path = 'state.accounts[' + i + ']';
    if (!record(account)) return fail('invalid_account', path);
    for (const key of ['id', 'owner']) {
      if (!id(account[key])) return fail('invalid_id', path + '.' + key);
      if (state.accounts.findIndex(row => row[key] === account[key]) !== i)
        return fail('duplicate_account', path + '.' + key);
    }
    for (const key of ['posted', 'available']) {
      if (!credits(account[key])) return fail('invalid_balance', path + '.' + key);
    }
    if (!uint(account.capacity)) return fail('invalid_capacity', path + '.capacity');
    if (!Array.isArray(account.stock)) return fail('invalid_stock', path + '.stock');
    let total = 0;
    for (let j = 0; j < account.stock.length; j++) {
      const row = account.stock[j];
      const field = path + '.stock[' + j + ']';
      if (!record(row) || !id(row.item)) return fail('invalid_id', field + '.item');
      if (!uint(row.quantity) || !row.quantity) return fail('invalid_quantity', field + '.quantity');
      if (account.stock.findIndex(other => other.item === row.item) !== j)
        return fail('duplicate_item', field + '.item');
      total += row.quantity;
      if (total > account.capacity) return fail('storage_full', path + '.capacity');
    }
  }
  return null;
}

function difference(saved, input, context, fail) {
  for (const key of fields.slice(0, -1)) {
    if (saved[key] !== input[key]) return fail('request_conflict', 'input.' + key);
  }
  if (saved.reason !== context.reason) return fail('request_conflict', 'context.reason');
  for (const key of ['role', 'slot']) {
    if (saved[key] !== context.identity[key]) return fail('request_conflict', 'context.identity.' + key);
  }
  return null;
}

function linesFor(entry, recipient, reverse) {
  if (!entry.amount) return [];
  const debit = reverse ? entry.amount : -entry.amount;
  return [{ wallet: entry.wallet, amount: debit }, { wallet: recipient.id, amount: -debit }];
}

function checkHistory(state, fail) {
  // A reservation and each terminal action consume different revisions.
  // Restocks may leave gaps. Closing requests out of reservation order is
  // legal, as is sharing a reservation between its commit and compensation.
  const usedRevisions = new Set();
  let lastRevision = 0;
  let lastPending = -1;
  for (const list of ['receipts', 'pending']) {
    const rows = state[list];
    for (let i = 0; i < rows.length; i++) {
      const entry = rows[i];
      const path = 'state.' + list + '[' + i + ']';
      if (!record(entry)) return fail('invalid_record', path);
      const error = checkPayload(entry, path + '.', fail);
      if (error) return error;
      if (!id(entry.reason) || !id(entry.role) || !uint(entry.slot) || entry.slot > 65535)
        return fail('invalid_binding', path);
      if (!uint(entry.expectedRevision) || entry.expectedRevision >= state.revision)
        return fail('invalid_revision', path + '.expectedRevision');
      const payer = state.accounts.find(a => a.owner === entry.source);
      const recipient = state.accounts.find(a => a.owner === entry.sink);
      if (!payer || payer.id !== entry.wallet || !recipient) return fail('invalid_account', path + '.wallet');
      const previous = state.receipts.find(row => row.request === entry.request);
      if (list === 'pending') {
        if (previous || rows.findIndex(row => row.request === entry.request) !== i)
          return fail('duplicate_request', path + '.request');
        if (entry.state !== 'reserve') return fail('invalid_code', path + '.state');
        if (entry.expectedRevision <= lastPending || usedRevisions.has(entry.expectedRevision))
          return fail('invalid_revision', path + '.expectedRevision');
        lastPending = entry.expectedRevision;
        usedRevisions.add(lastPending);
        continue;
      }
      if (!['commit', 'cancel', 'reverse'].includes(entry.state)) return fail('invalid_code', path + '.state');
      if (!uint(entry.revision) || entry.revision !== entry.expectedRevision + 1 || entry.revision <= lastRevision ||
          !uint(entry.reservedAt) || entry.reservedAt >= entry.expectedRevision)
        return fail('invalid_revision', path + '.revision');
      if (usedRevisions.has(entry.expectedRevision)) return fail('invalid_revision', path + '.expectedRevision');
      usedRevisions.add(entry.expectedRevision);
      if (entry.state !== 'reverse') {
        if (usedRevisions.has(entry.reservedAt)) return fail('invalid_revision', path + '.reservedAt');
        usedRevisions.add(entry.reservedAt);
      }
      lastRevision = entry.revision;
      if (entry.state === 'reverse') {
        if (previous === entry || previous.state !== 'commit' || previous.reservedAt !== entry.reservedAt ||
            rows.findIndex(row => row.request === entry.request && row.state === 'reverse') !== i ||
            [...fields.slice(0, -1), 'reason', 'role', 'slot'].some(key => previous[key] !== entry[key]))
          return fail('invalid_reversal', path + '.request');
      } else if (previous !== entry) return fail('duplicate_request', path + '.request');
      const lines = entry.state === 'cancel' ? [] : linesFor(entry, recipient, entry.state === 'reverse');
      if (!Array.isArray(entry.lines) || entry.lines.length !== lines.length || lines.some((line, j) =>
        entry.lines[j]?.wallet !== line.wallet || entry.lines[j]?.amount !== line.amount))
        return fail('unbalanced_receipt', path + '.lines');
    }
  }
  return null;
}

// Check every owner's reservations in exact string order. No partial hold is
// visible if a later owner cannot supply stock, credit headroom or storage.
function checkResources(accounts, pending, fail, staging) {
  const ordered = accounts.slice().sort((a, b) => a.owner < b.owner ? -1 : a.owner > b.owner ? 1 : 0);
  for (const account of ordered) {
    const incoming = pending.filter(row => row.sink === account.owner);
    const outgoing = pending.filter(row => row.source === account.owner);
    let available = account.posted;
    let space = account.capacity - used(account);
    let headroom = 2147483647 - account.posted;
    for (const row of outgoing) {
      available -= row.amount;
      space -= row.quantity;
      if (available < 0) return fail('insufficient_funds', staging ? 'input.amount' : 'state.pending');
      if (space < 0) return fail('storage_full', staging ? 'input.quantity' : 'state.pending');
    }
    if (account.available !== available) return fail('balance_conflict', 'state.accounts[' + accounts.indexOf(account) + '].available');
    for (const row of incoming) {
      headroom -= row.amount;
      if (headroom < 0) return fail('balance_overflow', staging ? 'input.amount' : 'state.pending');
      if (row.quantity) {
        let remaining = count(account, row.item);
        for (const hold of incoming) {
          if (hold.item === row.item) remaining -= hold.quantity;
          if (remaining < 0) return fail('insufficient_stock', staging ? 'input.quantity' : 'state.pending');
        }
      }
    }
  }
  return null;
}

function moveStock(stock, item, change) {
  if (!change) return stock;
  if (!stock.some(row => row.item === item)) return [...stock, { item, quantity: change }];
  return stock.map(row => row.item === item ? { ...row, quantity: row.quantity + change } : row)
    .filter(row => row.quantity !== 0);
}

function stageAccounts(state, input, payer, recipient, fail) {
  const { state: phase, amount, quantity, item } = input;
  const sign = phase === 'reverse' ? -1 : phase === 'commit' ? 1 : 0;
  const from = sign < 0 ? payer : recipient;
  const to = sign < 0 ? recipient : payer;
  if (sign && quantity) {
    if (count(from, item) < quantity) return fail('insufficient_stock', 'input.quantity');
    if (used(to) + quantity > to.capacity) return fail('storage_full', 'input.quantity');
  }
  const accounts = state.accounts.map(account => {
    if (account !== payer && account !== recipient) return account;
    const paying = account === payer;
    const delta = paying ? -sign * amount : sign * amount;
    const release = paying && (phase === 'commit' || phase === 'cancel') ? amount : 0;
    const hold = paying && phase === 'reserve' ? amount : 0;
    return {
      ...account, posted: account.posted + delta, available: account.available + delta + release - hold,
      stock: moveStock(account.stock, item, (paying ? sign : -sign) * quantity)
    };
  });
  for (const account of accounts) {
    if (account.posted < 0 || account.available < 0) return fail('insufficient_funds', 'input.amount');
    if (!credits(account.posted) || !credits(account.available)) return fail('balance_overflow', 'input.amount');
  }
  return { accounts };
}

// Do not freeze or expose the caller's mutable receipt after a JSON reopen.
function sealed(value) {
  const receipt = { ...value };
  if (value.lines) receipt.lines = Object.freeze(value.lines.map(line => Object.freeze({ ...line })));
  return Object.freeze(receipt);
}

export function postLedger(state, input, context) {
  const fail = (reason, field) => ({ ok: false, next: state, events: [], reason, receipt: { field } });
  const read = receipt => ({ ok: true, next: state, events: [], reason: null, receipt: sealed(receipt) });
  if (!record(input)) return fail('invalid_input', 'input');
  for (const key of Object.keys(input)) {
    if (!fields.includes(key)) return fail('unknown_field', 'input.' + key);
  }
  const invalid = checkPayload(input, 'input.', fail);
  if (invalid) return invalid;
  if (!own(input, 'state')) return fail('missing_field', 'input.state');
  if (!phases.includes(input.state)) return fail('invalid_code', 'input.state');
  const worldError = checkWorld(state, context, fail);
  if (worldError) return worldError;
  if (context.payer !== input.source) return fail('payer_conflict', 'input.source');
  if (context.target !== input.sink) return fail('target_conflict', 'input.sink');
  if (context.identity.entity !== input.sink) return fail('binding_conflict', 'context.identity.entity');
  const stateError = checkAccounts(state, fail) || checkHistory(state, fail) ||
    checkResources(state.accounts, state.pending, fail, false);
  if (stateError) return stateError;
  const payer = state.accounts.find(a => a.id === input.wallet);
  if (!payer || payer.owner !== input.source) return fail('wallet_conflict', 'input.wallet');
  const recipient = state.accounts.find(a => a.owner === input.sink);
  if (!recipient) return fail('unknown_owner', 'input.sink');
  const { request, state: phase } = input;
  const hold = state.pending.find(row => row.request === request);
  const stored = state.receipts.find(row => row.request === request);
  const original = hold ?? stored;
  if (original) {
    const conflict = difference(original, input, context, fail);
    if (conflict) return conflict;
    const prior = phase === 'reserve' ? hold : state.receipts.find(row => row.request === request && row.state === phase);
    if (prior) {
      if (prior.expectedRevision !== context.expectedRevision) return fail('request_conflict', 'context.expectedRevision');
      return read(phase === 'reserve' ? { request, state: phase, revision: prior.expectedRevision + 1 } : prior);
    }
    if (stored && phase === 'reserve' && stored.reservedAt === context.expectedRevision) {
      return read({ request, state: phase, revision: stored.reservedAt + 1 });
    }
    if (stored && (phase !== 'reverse' || stored.state !== 'commit')) return fail('request_closed', 'input.state');
  }
  if (context.expectedRevision !== state.revision) return fail('revision_conflict', 'context.expectedRevision');
  if (state.revision === 4294967295) return fail('revision_overflow', 'state.revision');
  if (phase === 'reverse' && !stored) return fail('missing_commit', 'input.request');
  if ((phase === 'commit' || phase === 'cancel') && !hold) return fail('missing_hold', 'input.request');
  // A new hold consumes a revision and promises another. A closing operation
  // consumes its own promised revision. Reversal may only use spare capacity.
  // Retries above are pure reads, including at the final u32 revision.
  const remainingHolds = state.pending.length + (phase === 'reserve' ? 1 : hold ? -1 : 0);
  if (4294967295 - state.revision - 1 < remainingHolds)
    return fail('revision_overflow', 'state.revision');
  if (phase !== 'cancel' && !context.access) return fail('access_denied', 'context.access');
  if ((phase === 'reserve' || phase === 'commit') && context.price !== input.amount)
    return fail('price_conflict', 'input.amount');
  const revision = state.revision + 1;
  const entry = {
    request, wallet: input.wallet, source: input.source, sink: input.sink,
    ...(own(input, 'item') ? { item: input.item } : {}), quantity: input.quantity, amount: input.amount,
    state: phase, reason: context.reason, role: context.identity.role, slot: context.identity.slot,
    expectedRevision: context.expectedRevision
  };
  const pending = phase === 'reserve' ? [...state.pending, entry] : state.pending.filter(row => row.request !== request);
  const staged = stageAccounts(state, input, payer, recipient, fail);
  if (staged.ok === false) return staged;
  const capacityError = checkResources(staged.accounts, pending, fail, true);
  if (capacityError) return capacityError;
  const receipt = sealed(phase === 'reserve' ? { request, state: phase, revision } : {
    ...entry, revision, reservedAt: hold ? hold.expectedRevision : stored.reservedAt,
    lines: phase === 'cancel' ? [] : linesFor(entry, recipient, phase === 'reverse')
  });
  if (context.phase === 'inspect') return read(receipt);
  const receipts = phase === 'reserve' ? state.receipts : [...state.receipts, receipt];
  const next = { ...state, revision, accounts: staged.accounts, pending, receipts };
  const events = [{ type: 'ledger.' + phase, request, revision }];
  return { ok: true, next, events, reason: null, receipt };
}
