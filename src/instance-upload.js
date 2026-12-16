// The current draw can consume only its live prefix. Replace a pending
// range even if this mesh was hidden or a frame skipped before upload.
export function uploadInstances(attribute,count){
  attribute.clearUpdateRanges()
  if(!count)return
  attribute.addUpdateRange(0,count*attribute.itemSize)
  attribute.needsUpdate=true
}
