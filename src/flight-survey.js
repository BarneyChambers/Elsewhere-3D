import {Generator} from './files.js'
import {add,dist2} from './geo.js'
import {movedPlanes} from './aircraft.js'
import {panoramaOrigin,needsPanorama} from './panorama.js'

// A flight owns one background generator. A cold start may finish the survey
// before the previous scene has been cleared, so defer only the upload.
export class FlightSurvey {
  constructor(game,upload,worker=new Generator()){
    this.game=game
    this.upload=upload
    this.worker=worker
    this.last=null
  }
  request(quality,ready){
    const g=this.game
    if(this.busy||this.failed||this.closed||!needsPanorama(this.last,g.p))return
    const ahead=add(g.p,g.velocity,Math.min(.29,144/Math.max(g.speed,1)))
    const origin=panoramaOrigin(ahead)
    if(this.last&&dist2(this.last,origin)===0)return
    this.busy=true
    return this.run(g.space,origin,quality?2048:1024,ready)
  }
  async run(space,origin,res,ready){
    const g=this.game
    let data
    try{
      await (this.init??=this.worker.init())
      if(this.closed||g.space!==space)return
      data=await this.worker.ask('survey',{origin,seed:g.seed,res,moved:movedPlanes(g)})
      if(ready)await ready
      if(this.closed||g.space!==space||g.ready&&!g.flight&&!g.pilot?.airborne)return
      this.upload(data)
      data=null
      this.last=origin
    }catch(e){
      if(!this.closed){
        console.warn('Aerial detail unavailable',e.message)
        this.failed=true
        this.last=null
        this.close()
      }
    }finally{
      data?.sheet?.close()
      this.busy=false
    }
  }
  close(){
    if(this.closed)return
    this.closed=true
    this.worker.close()
  }
}
