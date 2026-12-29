// The atlas exchange is immutable. Reuse the accepted reader for all identity,
// topology and refusal checks before projecting a reservation for consumers.
import { receiveCompileRegions } from './receive.js';

// Each row retains [x,z,parent,surface]. The first row is the destination,
// the final row is the return plot. The entrance runs toward that plot.
function returnPath(cells, route) {
  return route.map(index => [...cells[index]]);
}

function entranceRecord(access) {
  return {
    road: access.road,
    radius: access.radius,
    path: access.path.map(point => [...point]),
    surfaces: [...access.surfaces]
  };
}

// The entrance already ends at the return plot. Include that join once
// and keep the two map directions independent of the checked source.
function directions(receipt, cells, access) {
  const back = [
    ...receipt.route.map(index => cells[index].slice(0, 2)),
    ...access.path.slice(0, -1).reverse().map(point => [...point])
  ];
  let metres = 0;
  for (let i = 1; i < back.length; i++) {
    metres += Math.hypot(back[i][0] - back[i - 1][0], back[i][1] - back[i - 1][1]);
  }
  return {
    horizontalMetres: metres,
    approach: { label: 'To ' + receipt.destination.role, points: back.map(point => [...point]).reverse() },
    return: { label: access.road ? 'Back to the road' : 'Back to the entrance', points: back }
  };
}

function describe(receipt, guide) {
  const { destination, region, language, requiredExtension, width } = receipt;
  const { role, settlement, countyFunction, at, level, surface } = destination;
  const extension = requiredExtension.length
    ? 'Required extension: ' + requiredExtension.join(', ') + '.'
    : 'No terrain extension required.';
  return [
    region + ' (' + language + ').',
    role + ' at ' + settlement + ', ' + countyFunction + '.',
    'XYZ ' + at.join(', ') + ' m, level ' + level + ', ' + surface + '.',
    'Connected reservation. Return path width: ' + width + ' m.',
    'Mapped route ' + guide.horizontalMetres + ' m each way.',
    extension
  ].join(' ');
}

/**
 * Present a schema-1 compileRegions envelope and trusted host resolution.
 * The receipt is a serialisable view shared by atlas, worker, host and save
 * consumers. Its progressKey identifies the saved role without writing it.
 * Eligibility describes a connected reservation only. A terrain extension
 * remains a construction obligation. No traversal or completion is implied.
 */
export function presentCompileRegions(state, input, context) {
  const received = receiveCompileRegions(state, input, context);
  if (!received.ok) return received;
  const { receipt } = received;
  const { cells, access } = input.result.receipt;
  const guide = directions(receipt, cells, access);
  return {
    ...received,
    receipt: {
      ...receipt,
      units: 'm',
      axes: 'x,y,z',
      up: 'positive y',
      status: 'reserved',
      returnPath: returnPath(cells, receipt.route),
      entrance: entranceRecord(access),
      travelEligible: false,
      guide,
      text: describe(receipt, guide)
    }
  };
}
