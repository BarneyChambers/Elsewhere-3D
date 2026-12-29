import test from 'node:test'
import {verifyStations} from './station-recovery.mjs'

test('generated stations protect live caches and replay the unpublished atlas and inspector answers',
  t=>verifyStations(t,['embedded','inspector']))
