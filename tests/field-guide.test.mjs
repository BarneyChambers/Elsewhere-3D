import assert from 'node:assert/strict'
import test from 'node:test'
import {fieldTrip,fieldGuide,mapLink} from '../tools/field-guide.mjs'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {postcards} from '../src/postcards.js'
import {formationCards} from '../tools/formation-guide.mjs'

test('the offline guide connects all 112 starts and every S1 and W1 stop to the atlas',()=>{
  const trip=fieldTrip(),html=fieldGuide(trip)
  const links=Array.from(html.matchAll(/href="([^"]+)"/g),m=>m[1].replaceAll('&amp;','&'))
  assert(html.includes(GENERATOR_ID.slice(0,12)))
  const text=html.split('<body>')[1].split('<!--')[0].replace(/<[^>]+>/g,' ')
  assert.doesNotMatch(text,/\b(?:undefined|NaN)\b/)
  assert.equal(html.match(/src="data:image\/webp;base64,/g).length,120)
  assert.equal(links.filter(href=>href.includes('?postcard=')).length,112)
  for(const s of formationCards()){
    assert(links.includes('Elsewhere%203D.html?capture=off&formation='+s.model))
    const link=links.find(l=>l.includes('tour=geomorphology&feature='+encodeURIComponent(s.id)))
    assert.ok(link,s.id)
    const params=new URLSearchParams(link.split('#')[1])
    assert.deepEqual([+params.get('x'),+params.get('y')],s.centre)
  }
  assert.equal(new Set(links.filter(href=>href.includes('?postcard='))).size,112)
  for(const href of links){
    if(href.startsWith('#'))assert(html.includes('id="'+href.slice(1)+'"'))
    else assert.match(href,/^Elsewhere(%203D)?\.html([?#]|$)/)
  }
  assert.deepEqual(Object.keys(trip.cards),postcards.filter(c=>c.shelf>=4).map(c=>c.id))
  for(const {id,site} of Object.values(trip.cards)){
    assert(links.includes('Elsewhere%203D.html?postcard='+id+'&capture=off'))
    assert(links.includes(mapLink(site)),site.name)
    const params=new URLSearchParams(mapLink(site).split('#')[1])
    assert.equal(params.get('seed'),'Halcyon')
    assert.equal(params.get('feature'),site.feature.id)
    assert.equal(params.get('tour'),site.tour)
    assert.equal(+params.get('z'),site.z)
    for(const [i,k] of ['x','y'].entries())assert(Math.abs(+params.get(k)-site.p[i])<.006)
  }
  assert.equal(trip.stops.length,5)
  assert.equal(trip.landings.length,4)
  for(const s of [...trip.stops,...trip.landings])assert(links.includes(mapLink(s)),s.name)
  assert.equal(trip.cards.abbey.site.tour,'heritage')
  assert.equal(trip.cards.hauty.site.tour,'heritage')
  for(const {id} of postcards.filter(c=>c.shelf===7)){
    assert.equal(trip.cards[id].site.tour,'landforms')
    assert.equal(trip.cards[id].site.feature.fall.type,id)
  }
  assert.equal(trip.cards.waterbus.site.feature.id,trip.landings[0].feature.id)
  for(const {id} of postcards.filter(c=>c.shelf===8)){
    assert.equal(trip.cards[id].site.tour,'landforms')
    assert.ok(trip.cards[id].site.feature.canyon)
  }
  const banks=postcards.filter(c=>c.shelf===11||c.shelf===12)
  assert.equal(banks.length,8)
  for(const {id} of banks){
    const {site}=trip.cards[id]
    assert.equal(site.tour,'landforms')
    assert.equal(site.feature.waterscape.code,id==='creeks'?'flats':id)
    assert(links.includes(mapLink(site)))
  }
  const utilities=postcards.filter(c=>c.shelf===9||c.shelf===10)
  assert.equal(utilities.length,10)
  for(const {id} of utilities){
    const {site}=trip.cards[id]
    assert.equal(site.tour,'infrastructure')
    assert.equal(site.feature.yard.code,id)
  }
  for(const k of ['arcade','delta','lagoon','conduit','tower','spring','harbour','university',
    'pool','catwalk','hall','pump','fields','drain','quarter','circuit','beacon','church','cell','lookout','store','loading','pit'])
    assert(links.includes(mapLink(trip.sites[k])),k)
})
