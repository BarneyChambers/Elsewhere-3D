import test from 'node:test'
import assert from 'node:assert/strict'
import {random} from '../src/geo.js'
import {Horde,infected,MAX_INFECTED} from '../src/horde.js'
import {flat,world} from './fixture.mjs'

// Scan in cell order without using the spatial hash. Each actor sees the
// positions left by earlier moves, even when a move crosses a cell edge.
function direct(z,ordered){
  let x=0,y=0
  for(const v of ordered){
    if(v===z||Math.abs(z.i-v.i)>1||Math.abs(z.j-v.j)>1||v.vault||v.descent)continue
    if(z.floorY!==undefined&&v.floorY!==undefined&&Math.abs(z.floorY-v.floorY)>1.44)continue
    if((z.support||v.support)&&z.support!==v.support)continue
    const dx=z.p[0]-v.p[0],dy=z.p[1]-v.p[1],d2=dx*dx+dy*dy
    if(d2>=1.04||d2<.000001)continue
    const d=Math.sqrt(d2),weight=((1.02-d)**2*8.2+Math.max(0,.68-d)*16)/d
    x+=dx*weight;y+=dy*weight
  }
  return [x,y]
}

test('dense separation follows live positions and exact cell order across floors and distant aliases',()=>{
  const p=[1974187.313,-6197750.317],r=random(7713)
  const enemies=Array.from({length:MAX_INFECTED},(_,i)=>{
    const z=infected(String(i),[p[0]+r(-3,3),p[1]+r(-3,3)],91,true)
    if(i%4===0)z.floorY=i%8?0:3
    if(i%13===0)z.support='truck'
    if(i%19===0)z.vault={land:z.p}
    if(i%29===0)z.descent={land:z.p}
    if(i%31===0)z.hp=0
    if(i%43===0)z.ragdoll={}
    return z
  })
  const g={p,enemies},h=new Horde(g)
  for(let step=0;step<5;step++){
    const [x,y]=enemies[1].p
    enemies[2].p=[x+128*1.52,y]
    h.organize()
    // A distant pursuer in a colliding bucket is relocated mid-step.
    enemies[2].p=[x+.1,y]
    const ordered=enemies.filter(v=>v.hp>0&&!v.ragdoll).sort((a,b)=>a.i-b.i||a.j-b.j)
    for(const z of enemies)if(z.hp>0&&!z.ragdoll){
      assert.deepEqual(h.separation(z),direct(z,ordered))
      z.p=[z.p[0]+r(-.18,.18),z.p[1]+r(-.18,.18)]
    }
    g.p=[g.p[0]-.4,g.p[1]+.25]
  }
})

test('close and forced sight checks still honor closed doors and exact range boundaries',()=>{
  const g=world({mode:'horde'},flat(0,0,[{a:[-2,-2],b:[2,-2],y:0,h:3,r:.07,door:'gate'}]))
  g.clock=1260;g.crouch=true
  for(const [d,force,visible] of [[5.999,false,true],[6,false,false],[31.999,true,true],[32,true,false]]){
    const z=infected('watcher',[0,-d],34,force)
    z.yaw=0;g.enemies=[z];g.horde.organize()
    g.space.open.delete('gate')
    g.horde.sense(z,d,g)
    assert.equal(z.see,false)
    g.space.open.add('gate')
    g.horde.sense(z,d,g)
    assert.equal(z.see,visible)
  }
})
