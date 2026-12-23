// These fields are local to one connection, input history or transfer.
// Null placeholders in earlier saves have no live reference to restore.
const transient=('passenger passengerOrigin board rideBoard motionHistory serverReplica peer peers ridePeer '+
  'helmSeat helmOrigin helmView parcelReaders seatId simulation otherSimulation shots sendWardrobe').split(' ')

export function freeOfSessionState(row){
  return transient.every(k=>row[k]==null)
}
