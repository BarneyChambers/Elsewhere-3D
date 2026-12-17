import {motorcycle} from './motorcycle.js'
import {wheels} from './wheels.js'
import {drive} from './drive.js'
import {bicycle} from './bicycle.js'
import {steering} from './steering.js'
import {rearGuard,luggage} from './luggage.js'

export function buildBike(m,p){
  wheels(m,p)
  steering(m,p)
  if(p.pedal)bicycle(m,p)
  else motorcycle(m,p)
  drive(m,p)
  rearGuard(m,p)
  luggage(m,p)
  return {solid:m.finish(),glass:m.finish(true)}
}
