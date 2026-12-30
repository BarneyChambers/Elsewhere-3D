import assert from 'node:assert/strict'
import {coastalCeiling} from '../../Elsewhere/src/geography.js'
import {requiredRoles} from '../../Elsewhere/src/world-depth/reg/contract.js'
import {dist} from '../../src/geo.js'
import {districtFoot} from '../../src/world-depth/id/client/district-walk.js'
import {districtDirections} from '../../src/world-depth/reg/client/directions.js'

// The mapped width covers the complete link. Sample every quarter metre
// with an enclosing capsule and check both edges against actual terrain.
export function circuit(world,g,r,book,go,grant){
  const {space}=g,{path}=r.access
  const width=r.width,half=width/2,legs=[],visits=[]
  const exits=new Map(book.reservations.map(row=>[row.destination.cell,row]))
  assert.equal(width,6)
  assert.ok(dist(g.p,path[0])<.33)
  function outward(a,b){
    const steps=Math.ceil(dist(a,b)*4)
    assert.ok(steps>0&&(a[0]===b[0]||a[1]===b[1]))
    let coast=Infinity,offset=0
    for(let i=0;i<=steps;i++){
      const p=a.map((x,k)=>x+(b[k]-x)*i/steps),[x,z]=p
      const ref=world.groundAt(x,z),y=space.ground(p,ref)
      assert.ok(space.get(p)&&Number.isFinite(y))
      assert.ok(!space.room(p,y)&&!space.publicFloor(p,y))
      assert.ok(!space.solid(p,y,Math.hypot(half,.125),1.74))
      offset=Math.max(offset,Math.abs(y-ref))
      for(const side of [-half,-half/2,0,half/2,half]){
        const q=[x+(a[0]===b[0]?side:0),z+(a[1]===b[1]?side:0)]
        assert.ok(space.get(q)&&!space.water(q,space.ground(q)))
        coast=Math.min(coast,coastalCeiling(world,...q))
      }
    }
    assert.ok(coast>=8&&offset<.23)
    legs.push({a,b,samples:steps+1,coast,offset})
    go(g,b)
  }
  function visit(i,back){
    const a=r.cells[i].slice(0,2)
    if(i!==r.returnCell){
      const row=exits.get(i),{role,at,level,siteId,countyFunction}=row.destination
      const foot=districtFoot(g)
      assert.ok(foot&&dist(g.p,a)<.33&&Math.abs(foot[1]-at[1])<.23)
      assert.deepEqual([at[0],at[2],level],[...a,0])
      assert.deepEqual(row.route,back)
      // Use this actor's real feet and the active permission. Neither
      // the survey nor a checked map direction can award a visit.
      const stops={planKey:book.planKey,rows:[]}
      const answer=districtDirections(world,{id:128+i,stops,foot,...grant},'host')
      assert.equal(answer?.here,role)
      assert.deepEqual(answer.guide.rows,[{role,countyFunction,width,reservationEligible:true,
        travelEligible:false,...row.returnHint}])
      visits.push({role,siteId,at,foot,countyFunction})
    }
    for(const [j,c] of r.cells.entries()){
      if(c[2]!==i)continue
      outward(a,c.slice(0,2))
      visit(j,[j,...back])
      go(g,a)
    }
  }
  for(let i=1;i<path.length;i++)outward(path[i-1],path[i])
  visit(r.returnCell,[r.returnCell])
  for(let i=path.length-1;i>0;i--)go(g,path[i-1])
  assert.equal(legs.length,requiredRoles.length+path.length-1)
  assert.deepEqual(visits.map(d=>d.role).sort(),[...requiredRoles].sort())
  assert.equal(new Set(visits.map(d=>d.countyFunction)).size,5)
  assert.equal(g.districtStops,undefined)
  return {width,visits,legs,returned:districtFoot(g)}
}
