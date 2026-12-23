import {arabianNotice} from './arabian-thresholds.js'
import {printedSheet} from './chinese-notices.js'
import {russianNotice} from './russian-notices.js'
import {posterSpace} from './shopfronts.js'

function chineseNotice(tile,q,u,flip,x,y){
  printedSheet(tile,{q,u,flip},x,.093,y,.395,.55)
}

// A surveyed address takes precedence over the nearest street. Venues
// with their own noticeboard and homes with fitted signs call those first.
export function municipalNotice(tile,lang=tile.district?.lang,hall){
  if(lang==='ar')return arabianNotice(hall)
  if(lang==='zh')return chineseNotice
  if(lang==='ru')return russianNotice
}

// Wait for the actual ground-floor cuts before posting the sheet. Try
// either side of the entrance first, then the widest solid masonry pier.
export function postNotice(tile,print,q,u,flip,y,mid,dw,wall,posts=[]){
  const {holes,len}=wall
  function mount(x){
    print(tile,q,u,flip,x,y+.844)
    // This list belongs to the rendered wall. Later decorative panels
    // see the occupied pier without introducing a physical wall opening.
    posts.push([x-.246,x+.246])
  }
  for(const reach of [.61,.485])for(const s of [-1,1]){
    const x=mid+s*(dw*.5+reach)
    if(x<.465||x>len-.465)continue
    if(posts.some(([a,b])=>a<x+.246&&b>x-.246))continue
    if(holes.some(h=>Math.abs(h.x-x)<h.w*.5+(h.door?.471:.434)))continue
    return mount(x)
  }
  const spot=posterSpace(holes,len,posts)
  if(spot)mount(spot.centre)
}
