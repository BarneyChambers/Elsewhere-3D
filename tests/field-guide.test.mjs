import assert from 'node:assert/strict'
import test from 'node:test'
import {fieldTrip,fieldGuide,mapLink} from '../tools/field-guide.mjs'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {postcards} from '../src/postcards.js'

test('the offline guide connects each photographed start and every S1 stop to its actual map feature',()=>{
  const trip=fieldTrip(),html=fieldGuide(trip)
  const links=Array.from(html.matchAll(/href="([^"]+)"/g),m=>m[1].replaceAll('&amp;','&'))
  assert(html.includes(GENERATOR_ID.slice(0,12)))
  const text=html.split('<body>')[1].split('<!--')[0].replace(/<[^>]+>/g,' ')
  assert.doesNotMatch(text,/\b(?:undefined|NaN)\b/)
  assert.equal(html.match(/src="data:image\/webp;base64,/g).length,16)
  for(const href of links){
    if(href.startsWith('#'))assert(html.includes('id="'+href.slice(1)+'"'))
    else assert.match(href,/^Elsewhere(%203D)?\.html([?#]|$)/)
  }
  assert.deepEqual(Object.keys(trip.cards),postcards.filter(c=>c.shelf>=4).map(c=>c.id))
  for(const {id,site} of Object.values(trip.cards)){
    assert(links.includes('Elsewhere%203D.html?postcard='+id))
    assert(links.includes(mapLink(site)),site.name)
    const params=new URLSearchParams(mapLink(site).split('#')[1])
    assert.equal(params.get('seed'),'Halcyon')
    assert.equal(params.get('feature'),site.feature.id)
    assert.equal(params.get('tour'),site.tour)
    assert.equal(+params.get('z'),site.z)
    for(const [i,k] of ['x','y'].entries())assert(Math.abs(+params.get(k)-site.p[i])<.006)
  }
  assert.equal(trip.stops.length,5)
  for(const s of trip.stops)assert(links.includes(mapLink(s)),s.name)
  for(const k of ['arcade','delta','lagoon','conduit','tower','spring','harbour','university'])assert(links.includes(mapLink(trip.sites[k])),k)
})
