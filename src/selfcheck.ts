import { BODIES } from './bodies'
import { ORBITS } from './data/orbits'
import { STANDISH, runSelfCheck } from './kepler'

const errors = runSelfCheck()
for (const b of BODIES) {
  if (b.standish && !STANDISH[b.id]) errors.push(`standish missing ${b.id}`)
  if (b.orbitId && !(b.orbitId in ORBITS)) errors.push(`orbit missing ${b.id} ${b.orbitId}`)
  if (b.parent && !BODIES.some((p) => p.id === b.parent)) errors.push(`parent missing ${b.id}`)
  if (b.moon?.mutual && (b.massKg == null || !BODIES.find((p) => p.id === b.parent)?.massKg)) {
    errors.push(`mutual mass ${b.id}`)
  }
}
const ids = new Set<string>()
for (const b of BODIES) {
  if (ids.has(b.id)) errors.push(`dup ${b.id}`)
  ids.add(b.id)
}
if (!ids.has('sun') || !ids.has('neptune') || !ids.has('sedna') || !ids.has('oumuamua')) {
  errors.push('required body missing')
}
if (errors.length) {
  console.error(errors.join('\n'))
  throw new Error(`selfcheck failed (${errors.length})`)
}
console.log(`ok ${BODIES.length} bodies`)
