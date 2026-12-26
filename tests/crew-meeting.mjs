import assert from 'node:assert/strict'
import {speak} from '../src/company.js'
import {meeting} from '../src/crew/meet-record.js'
import {crewMeet,previewMeeting,meetingReply} from '../src/crew/meet-order.js'
import {add,dist} from '../src/geo.js'
import {updatePartner} from '../src/partner.js'
import {beside,dawn,party} from './crew-party.mjs'

// Separate the two endpoints around a known address. These tests drive
// the companion alone. The generated journey also walks the player.
export function split(g=dawn(party()),p=[13,10],watch=true){
  beside(g,{p:add(p,[1,0],-13)})
  const a=g.partner
  if(!a.follow)assert(speak(g,'follow'))
  if(watch)assert(speak(g,'wait'))
  g.p=add(p,[1,0],12)
  return g
}
export function agree(g,mode='half'){
  const plan=previewMeeting(g,mode)
  assert(plan.request,plan.problem)
  assert(crewMeet(g,plan.request))
  return plan
}
export function steps(g,count=1,hz=60){
  const a=g.partner
  for(let i=0;i<count;i++){
    const p=a.p.slice(),y=a.y
    g.tick++
    g.time+=1/hz
    updatePartner(g,1/hz)
    assert(dist(p,a.p)<(meeting(a)?3:7.58)/hz,'Jumped from '+p+' to '+a.p)
    assert(Math.abs(y-a.y)<.46,'Floor change at '+p)
  }
}
export function arrive(g,hz=60){
  const a=g.partner,t=meeting(a)
  for(let i=0;i<hz*46&&t.phase==='walking';i++)steps(g,1,hz)
  assert.equal(t.phase,'ready')
  assert(dist(a.p,t.site.p)<.04)
  assert(Math.abs(a.y-t.site.y)<.2)
  return t.site
}
export function discuss(g,choice='walk'){
  const a=g.partner,t=meeting(a)
  g.p=add(t.site.p,[1,0],.93)
  g.y=t.site.y
  const reply=meetingReply(a,choice)
  assert(speak(g,reply))
  assert(!meeting(a))
  assert(!speak(g,reply))
  return a.passbook.meetings.history[0]
}
