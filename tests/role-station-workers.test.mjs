import test from 'node:test'
import {verifyStations} from './station-recovery.mjs'

test('generated stations protect live caches and replay the unpublished game worker and room answers',
  t=>verifyStations(t,['worker','host']))
