import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import sharp from 'sharp'
import {Color} from 'three'
import {materialReader} from '../tools/material-reader.mjs'
import {calibration} from '../tools/material-calibration.mjs'
import neutral from '../evidence/C/C-MAT.01/neutral.json' with {type:'json'}
import report from '../evidence/C/C-MAT.01/decoded.json' with {type:'json'}

test('only base colour uses an sRGB transfer and a byte survives a round trip', () => {
  const reader = materialReader({...neutral, roughness:[0,1]})
  for (let i=0; i<=255; i++) {
    const base = [i,255-i,Math.floor(i/2)]
    const sample = reader.decode({base,normal:[128,128,255],optical:[i,255-i,i,255-i]})
    const result = new Color().fromArray(sample.linear).convertLinearToSRGB().toArray()
    result.forEach((channel,j) => assert.ok(Math.abs(channel*255-base[j]) <= 1))
    assert.deepEqual([sample.occlusion,sample.roughness,sample.metal,sample.response],
      [i/255,(255-i)/255,i/255,(255-i)/255])
  }
  const rgb = structuredClone(neutral)
  rgb.maps.optical.channels.pop()
  const sample = materialReader(rgb).decode({...report.control,optical:[255,127,0]})
  assert.ok(!Object.hasOwn(sample,'response'))
  assert.ok(Math.abs(sample.linear[1]-.21586) < .00001)
})

test('refuse incorrect colour, scale, normal convention and untagged data before packing', () => {
  for (const change of [
    m => {delete m.maps.base.space},
    m => {m.maps.normal.handedness = '-Y'},
    m => {m.maps.optical.space = 'sRGB'},
    m => {m.maps.optical.transfer = 'sRGB'},
    m => {m.maps.optical.channels.reverse()},
    m => {m.texelsPerMetre[1] *= 1.02},
    m => {m.orientation = 'unknown'},
    m => {m.sourceHistory = []},
    m => {m.roughness = [.9,.2]},
    m => {delete m.useZones}
  ]) {
    const source = structuredClone(neutral)
    change(source)
    assert.throws(() => materialReader(source), /Invalid material field/)
  }
  const reader = materialReader(neutral)
  assert.throws(() => reader.decode({...report.control, normal:[128,128,128]}), /normal/)
  assert.throws(() => reader.decode({...report.control, optical:[255,55,0,64]}), /roughness/)
  assert.throws(() => reader.decode({...report.control, optical:[255,128,0]}), /optical/)
})

test('one metre reference square and neutral sphere agree under all three lights', async () => {
  const {views, decoded, repeat, width, height, ppm} = calibration()
  assert.deepEqual(views.map(v => v.angle), [-60,0,60])
  assert.deepEqual(repeat,[1,1])
  assert.ok(Math.acos(decoded.normal[2])*180/Math.PI < 1)
  assert.ok(Math.abs(decoded.roughness - .5) <= 1/255)
  for (const key of Object.keys(decoded)) {
    const actual = [decoded[key]].flat()
    const expected = [report.decoded[key]].flat()
    actual.forEach((n,i) => assert.ok(Math.abs(n-expected[i]) < 1e-7))
  }
  for (const {angle,pixels} of views) {
    const url = new URL('../evidence/C/C-MAT.01/light-'+angle+'.png',import.meta.url)
    const saved = await sharp(await readFile(url)).raw().toBuffer()
    assert.equal(saved.length, pixels.length)
    assert.ok(saved.every((value,i) => Math.abs(value-pixels[i]) <= 1))
    const row = x => pixels[(height/2*width+x)*3]
    const side = Array.from({length:width/2},(_,x) => row(x)).filter(v => v !== 33).length
    assert.ok(Math.abs(side/ppm-1) <= .01)
    const centre = 3*width/4
    const contrast = row(centre+36)-row(centre-37)
    // The two 128 tangent components encode a small positive tilt.
    if (angle === 0) assert.ok(Math.abs(contrast) <= 1)
    else assert.ok(Math.sign(angle)*contrast > 100)
  }
})
