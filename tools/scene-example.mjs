import {PerspectiveCamera} from 'three'
import {createWorld} from '../Elsewhere/src/world.js'
import {captureScene} from '../src/scene-report.js'
import {Space} from '../src/space.js'
import {Land} from '../src/tiles.js'

// A synthetic street inspection fixture. It is rebuilt against the current
// generator rather than silently assigning a new identity to an old scene.
export function exampleScene(){
  const seed='Unit',nonce=713,clock=1328.188,mode='survival'
  const world=createWorld(seed,{cacheScale:.42})
  const space=new Space(clock)
  space.add(new Land(world).generate(0,0,0,mode,'full'))
  const p=space.safeSpot([0,0],.4,true,10)||[0,0],y=space.ground(p)
  const visitor=space.safeSpot([6,-5],.4,true,8)||[6,-5]
  const actor={id:'sample/lookout',p:visitor,yaw:-1.2,floorY:space.ground(visitor),
    hp:80,speed:1.7,alert:9,attack:0,see:false,memory:[1,-4],search:[-2,-3],searchUntil:26}
  const g={ready:true,seed,nonce,clock,mode,p,y,yaw:.2,camYaw:.2,pitch:.18,
    time:21.42,enemies:[actor],space}
  const cam=new PerspectiveCamera(64,16/9,.065,8200)
  cam.position.set(p[0]-.6,y+1.98,p[1]+3.3)
  cam.rotation.set(-g.pitch,-g.camYaw,0,'YXZ')
  return captureScene(g,{cam,origin:[0,0]})
}
