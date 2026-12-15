import {clamp} from './geo.js'

// The mouse sets a virtual stick position. Holding a bank does not require
// continued motion, and the same displacement works at any frame rate.
function response(x){
  const n=(Math.abs(x)-.04)/.96
  return n<=0?0:Math.sign(x)*n*(.55+.45*n)
}

export class FlightYoke{
  constructor(){
    this.look=false
    this.power=.5
    this.center()
  }
  center(){this.x=this.y=0}
  get bank(){return response(this.x)}
  get pitch(){return response(this.y)}
  active(v,thrust){
    return v.airborne||!v.taxi&&(thrust||v.v>=6)
  }
  move(v,dx,dy,thrust,settings){
    if(!settings.flightMouse||this.look||!this.active(v,thrust))return false
    const scale=settings.sensitivity/145
    // Keep the runway centreline during rotation. Ground steering stays
    // on A/D, with no hidden roll command waiting for the wheels to lift.
    this.x=v.airborne?clamp(this.x+dx*scale,-1,1):0
    this.y=clamp(this.y-dy*scale*settings.flightMouse,-1,1)
    return true
  }
  trimPower(direction){
    this.power=clamp(Math.round(this.power*10+direction)/10)
  }
  override(v,i){
    if(i.a||i.d||!v.airborne)this.x=0
    if(i.rise||i.sink||!this.active(v,i.w))this.y=0
  }
}
