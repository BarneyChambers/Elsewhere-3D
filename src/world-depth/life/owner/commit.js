import { eligibleChooseRoutine } from './eligible.js'

// The eligible owner resolves the command against one snapshot. Its contract
// already constructs the journey, reservation, receipt and event together.
// Keep inspection, refusal and historical replay on the original snapshot.
export function commitChooseRoutine(state, input, context) {
  const proposal = eligibleChooseRoutine(state, input, context)
  if (!proposal.ok || proposal.next === state) return proposal

  // A new command owns a separate working graph. A later closure, tier
  // budget change or memory update must not alter the rollback snapshot.
  // The contract has already detached the new receipt from both projections.
  const next = proposal.next
  const previous = state.history.length
  const history = next.history.map((row, index) => {
    if (index === previous) return row
    const saved = {
      ...row,
      input: { ...row.input, shift: { ...row.input.shift }, route: [...row.input.route] },
      receipt: copyReceipt(row.receipt)
    }
    // Schema 1 also admits receipts saved before journey facts were recorded.
    if (Object.hasOwn(row, 'journey')) {
      saved.journey = {
        ...row.journey,
        edges: row.journey.edges.map(segment => [...segment]),
        place: { ...row.journey.place }
      }
    }
    return saved
  })
  const committed = {
    ...next,
    residents: next.residents.map(person => ({ ...person, memory: [...person.memory] })),
    places: next.places.map(place => ({ ...place })),
    edges: next.edges.map(edge => ({ ...edge })),
    budget: { ...next.budget },
    routines: next.routines.map(copyReceipt),
    history
  }
  return { ...proposal, next: committed }
}

function copyReceipt(receipt) {
  return {
    ...receipt,
    memory: [...receipt.memory],
    shift: { ...receipt.shift },
    route: [...receipt.route]
  }
}
