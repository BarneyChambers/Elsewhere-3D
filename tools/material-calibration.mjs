// Deterministic orthographic reference for authors. This exercises tagged
// inputs before packing, without a GPU, environment lighting or tone mapping.
import {writeFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import {Color, Vector3} from 'three'
import sharp from 'sharp'
import {materialReader} from './material-reader.mjs'
import contract from '../production/art/materials/contract.json' with {type:'json'}
import neutral from '../evidence/C/C-MAT.01/neutral.json' with {type:'json'}

const target = new URL('../evidence/C/C-MAT.01/', import.meta.url)
const control = {base:[128,128,128], normal:[128,128,255], optical:[255,128,0,64]}
const {lightDegrees, squareMetresPerSide, sphereRadiusMetres} = contract.calibration
const ppm = 144
const width = 352, height = 176

export function calibration() {
  const reader = materialReader(neutral)
  const decoded = reader.decode(control)
  const [nx,ny,nz] = decoded.normal
  const albedo = new Color().fromArray(decoded.linear)
  const views = lightDegrees.map(angle => {
    const radians = angle * Math.PI / 180
    const light = new Vector3(Math.sin(radians),0,Math.cos(radians))
    const half = light.clone().add(new Vector3(0,0,1)).normalize()
    const pixels = Buffer.alloc(width*height*3, 33)
    // Dielectric Blinn highlight, with exponent derived from perceptual roughness.
    const power = 2 / decoded.roughness**4 - 2
    for (let y=0; y<height; y++) for (let x=0; x<width; x++) {
      const square = x < width/2
      const u = (x+.5 - (square ? width/4 : 3*width/4)) / ppm
      const v = (height/2 - y-.5) / ppm
      const n = new Vector3(0,0,1)
      if (square) {
        if (Math.max(Math.abs(u),Math.abs(v)) > squareMetresPerSide/2) continue
      } else {
        const z2 = sphereRadiusMetres**2 - u*u - v*v
        if (z2 < 0) continue
        n.set(u,v,Math.sqrt(z2)).normalize()
      }
      const t = new Vector3(n.z,0,-n.x).normalize()
      const b = new Vector3().crossVectors(n,t)
      n.multiplyScalar(nz).addScaledVector(t,nx).addScaledVector(b,ny)
      const diffuse = Math.max(0,n.dot(light))
      const specular = .04*(power+2)/8 * Math.max(0,n.dot(half))**power
      const rgb = albedo.clone().multiplyScalar(.12*decoded.occlusion+diffuse)
        .addScalar(specular*diffuse).convertLinearToSRGB()
      const offset = (y*width+x)*3
      rgb.toArray().forEach((channel,i) => { pixels[offset+i] = Math.round(255*Math.min(1,channel)) })
    }
    return {angle, pixels}
  })
  return {control,decoded,repeat:reader.repeat,ppm,width,height,views}
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const {views, ...report} = calibration()
  for (const {angle,pixels} of views) {
    const raw = {width, height, channels:3}
    const png = await sharp(pixels,{raw}).png().toBuffer()
    await writeFile(new URL('light-'+angle+'.png',target),png)
  }
  await writeFile(new URL('decoded.json',target),
    JSON.stringify({...report,lightDegrees},null,2)+'\n')
}
