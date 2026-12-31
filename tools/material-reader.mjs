import {isDeepStrictEqual} from 'node:util'
import {Color, SRGBColorSpace, Vector3} from 'three'
import contract from '../production/art/materials/contract.json' with {type:'json'}

function requireField(condition, field) {
  if (!condition) throw new TypeError('Invalid material field ' + field)
}

const pair = (a, check) => Array.isArray(a) && a.length === 2 && check(a[0]) && check(a[1])
const positive = n => Number.isFinite(n) && n > 0

// Compile JSON authoring metadata before accepting any pixels for this family.
// Only base colour goes through Three's colour transform. The other maps are data.
export function materialReader(source) {
  requireField(source?.version === contract.version, 'version')
  requireField(source.encoding === contract.encoding, 'encoding')
  const {base, normal, optical} = contract.maps
  const {optionalAlpha, ...rgb} = optical
  const rgba = {...rgb, channels:[...rgb.channels, optionalAlpha]}
  requireField(isDeepStrictEqual(source.maps?.base, base), 'maps.base')
  requireField(isDeepStrictEqual(source.maps.normal, normal), 'maps.normal')
  const mask = isDeepStrictEqual(source.maps.optical, rgba)
  requireField(mask || isDeepStrictEqual(source.maps.optical, rgb), 'maps.optical')
  requireField(Object.keys(source.maps).length === 3, 'maps')
  const fields = ['version','encoding','maps','orientation', ...Object.keys(contract.pairFields), ...contract.requiredLists]
  requireField(Object.keys(source).every(key => fields.includes(key)), 'metadata')
  for (const field of contract.requiredLists) {
    const list = source[field]
    requireField(Array.isArray(list) && list.length > 0 &&
      Array.from(list).every(s => typeof s === 'string' && s.trim()), field)
  }
  requireField(contract.orientations.includes(source.orientation), 'orientation')
  requireField(pair(source.size, n => Number.isSafeInteger(n) && n > 0), 'size')
  requireField(pair(source.repeatMetres, positive), 'repeatMetres')
  requireField(pair(source.texelsPerMetre, positive), 'texelsPerMetre')
  const repeat = source.size.map((n,i) => n / source.texelsPerMetre[i])
  requireField(repeat.every((m,i) => Math.abs(m / source.repeatMetres[i] - 1) <=
    contract.calibration.maxScaleError + Number.EPSILON), 'texelsPerMetre')
  requireField(pair(source.roughness, n => Number.isFinite(n) && n >= 0 && n <= 1)
    && source.roughness[0] <= source.roughness[1], 'roughness')
  const [lo, hi] = source.roughness
  return {
    repeat,
    decode({base, normal, optical}) {
      const bytes = (value, count) => Array.isArray(value) && value.length === count &&
        Array.from(value).every(n => Number.isInteger(n) && n >= 0 && n <= 255)
      requireField(bytes(base, 3), 'base')
      requireField(bytes(normal, 3), 'normal')
      requireField(bytes(optical, mask ? 4 : 3), 'optical')
      const colour = new Color().setRGB(...base.map(n => n/255), SRGBColorSpace)
      const tangent = new Vector3(...normal.map(n => 2*n/255 - 1))
      requireField(Math.abs(tangent.length() - 1) <= Math.sqrt(3)/255, 'normal')
      const [occlusion, roughness, metal, response] = optical.map(n => n/255)
      // A specified value of 0.5 falls halfway between two stored bytes.
      requireField(roughness >= lo - .5/255 && roughness <= hi + .5/255, 'roughness')
      return {linear:colour.toArray(), normal:tangent.normalize().toArray(), occlusion,
        roughness, metal, ...(mask ? {response} : {})}
    }
  }
}
