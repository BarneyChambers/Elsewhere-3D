import {eventsApplyCommand} from './events.js'

// Schema 0 is accepted only for a complete command store. Its one optional
// field is the redundant worldRevision counter. Never infer missing grants,
// targets, ownership, receipt bodies or events from the incoming command.
const legacyFields = ['schema','world','mode','owner','epoch','grants','target','otherTargets','committed']

function field(record,key) {
  const descriptor = Object.getOwnPropertyDescriptor(record,key)
  return descriptor?.enumerable && Object.hasOwn(descriptor,'value') ? descriptor : null
}

function pinned(state,path) {
  return Object.freeze({
    ok:false,next:state,events:Object.freeze([]),reason:'unsupported_revision',
    receipt:Object.freeze({field:path,recovery:'pinned_build'})
  })
}

// Called only after the owner has validated the complete history and grants.
// A read or retry has no new journal row, but the imported store still needs
// a detached, immutable schema-1 checkpoint. Never freeze the original save.
function detached(value) {
  if (value === null || typeof value !== 'object') return value
  if (Array.isArray(value)) {
    const items = []
    for (let i = 0; i < value.length; i++) items.push(detached(value[i]))
    return Object.freeze(items)
  }
  return Object.freeze(Object.fromEntries(Object.entries(value).map(([key,item]) => [key,detached(item)])))
}

export function migrateApplyCommand(state, input, context) {
  if (state === null || typeof state !== 'object' || Array.isArray(state) ||
      Object.getPrototypeOf(state) !== Object.getPrototypeOf({})) return pinned(state,'state.schema')
  const schema = field(state,'schema')?.value
  if (schema === 1) return eventsApplyCommand(state,input,context)
  if (schema !== 0) return pinned(state,'state.schema')

  const hasRevision = Object.hasOwn(state,'worldRevision')
  const keys = hasRevision ? [...legacyFields,'worldRevision'] : legacyFields
  for (const key of keys) {
    if (!field(state,key)) return pinned(state,'state.' + key)
  }
  if (Reflect.ownKeys(state).length !== keys.length) return pinned(state,'state')
  if (!Array.isArray(state.committed)) return pinned(state,'state.committed')

  // Preserve an explicit counter even if inconsistent. The contract verifies
  // it against every saved row before admitting a command or replay.
  const projected = {...state,schema:1,worldRevision:hasRevision ? state.worldRevision : state.committed.length}
  const result = eventsApplyCommand(projected,input,context)
  if (!result.ok) return Object.freeze({...result,next:state})
  if (result.next !== projected) return result
  return Object.freeze({...result,next:detached(projected)})
}
