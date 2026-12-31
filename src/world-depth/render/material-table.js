import {T} from '../../surfaces.js'

// One declaration per physical surface in a draw. Two finishes on that
// surface require separate batches, never a repurposed palette bit.
export const pageCapacity = 8
const surfaces = new Set(Object.values(T))

export function materialTable(bindings = []) {
  if (!Array.isArray(bindings)) throw new TypeError('Expected a material list')
  if (!bindings.length) return null
  const slots = new Map()
  for (const binding of bindings) {
    const {surface,role,occlusion,roughness,metal} = binding
    if (!surfaces.has(surface) || typeof role !== 'string' || !role.trim() ||
        ![occlusion,roughness,metal].every(v => Number.isFinite(v) && v>=0 && v<=1))
      throw new TypeError('Invalid material binding')
    const previous = slots.get(surface)
    if (previous) {
      if (previous.role !== role || previous.occlusion !== occlusion ||
          previous.roughness !== roughness || previous.metal !== metal)
        throw new RangeError('Conflicting finish on surface '+surface)
      continue
    }
    if (slots.size === pageCapacity) throw new RangeError('Material page full')
    slots.set(surface,{surface,role,occlusion,roughness,metal})
  }
  const rows = [...slots.values()].sort((a,b) => a.surface-b.surface)
  const values = new Float32Array(pageCapacity*4)
  // -1 cannot coincide with brick, the registered surface at zero.
  for (let i=0; i<pageCapacity; i++) values[i*4]=-1
  rows.forEach(({surface,occlusion,roughness,metal},i) =>
    values.set([surface,occlusion,roughness,metal],i*4))
  return {rows,values}
}

// Keep the override local to this sector's base and late detail. Do not
// clone the shared scene uniforms, which the renderer updates each frame.
export function sectorMaterial(view, signs, bindings) {
  const table = materialTable(bindings)
  if (!signs && !table) return view.mat
  const extra = {signs:signs ? {value:signs} : view.mat.uniforms.signs}
  if (table) extra.finishPage = {value:table.values}
  const material = view.material(extra)
  material.defines.STAIR_SHADE=1
  if (table) {
    material.defines.FINISH_COUNT=pageCapacity
    material.userData.finishes=table.rows
  }
  return material
}

// The existing flat matID is computed before any palette decoding. Resolve
// once per vertex, leaving the ordinary shader and all vertex offsets intact.
export const finishVertex = `
#ifdef FINISH_COUNT
 uniform vec4 finishPage[FINISH_COUNT];
 flat varying int finishSlot;
 void selectFinish(int id){
   finishSlot=-1;
   for(int i=0;i<FINISH_COUNT;i++){
     if(int(finishPage[i].x)==id){finishSlot=i;break;}
   }
 }
#endif`

export const finishFragment = `
#ifdef FINISH_COUNT
 uniform vec4 finishPage[FINISH_COUNT];
 flat varying int finishSlot;
 void applyFinish(inout float ao,inout float spec,inout float shine){
   if(finishSlot<0)return;
   vec3 optical=finishPage[finishSlot].yzw;
   float polish=1.-optical.y;
   ao*=optical.x;
   spec=mix(spec,polish*polish,.35);
   shine=mix(shine,mix(.04,1.,optical.z)*polish,.35);
 }
#endif`
