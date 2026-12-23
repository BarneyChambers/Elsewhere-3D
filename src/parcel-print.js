// Small consignment slips and loose sheets use the fine print between
// the emergency heading and footer of the shared paper stock.
const slip=[1,.463,0,.18],full=[]
export function parcelUV(tile){
  const lang=tile.district?.lang
  return lang==='ar'||lang==='ru'||lang==='zh'?slip:full
}
