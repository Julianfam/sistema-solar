import './style.css'
import { runSelfCheck } from './kepler'
import { initialState } from './state'
import { mount } from './ui'
import { applyUrlFlag } from './pro'
import { createWorld } from './world'

const errors = runSelfCheck()
if (errors.length) console.error('self-check', errors)

applyUrlFlag()

const canvas = document.querySelector('#space') as HTMLCanvasElement
const state = initialState()
if (window.innerWidth < 900) {
  state.catalogOpen = false
  state.detailOpen = false
}

const world = createWorld(canvas, state)
const ui = mount(state, world)

let last = performance.now()
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000)
  last = now
  if (state.playing) state.jd += dt * state.daysPerSec
  const snap = world.update(dt)
  ui.sync(snap)
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)

window.addEventListener('resize', () => world.resize())
world.resize()
