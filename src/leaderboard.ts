import type { Board, Lap, Recording, Standings } from './competition.ts'

const dialog = document.querySelector<HTMLDialogElement>('#rankings')!
const form = dialog.querySelector<HTMLFormElement>('form')!
const driver = form.querySelector('input')!
const rename = form.querySelector<HTMLButtonElement>('[type=submit]')!
const cancel = form.querySelector<HTMLButtonElement>('#cancel-name')!
const profile = dialog.querySelector<HTMLElement>('#driver-profile')!
const display = profile.querySelector('#driver-display')!
const edit = profile.querySelector<HTMLButtonElement>('#edit-name')!
const nameStatus = dialog.querySelector('#name-status')!
const help = dialog.querySelector<HTMLElement>('#rules-help')!
const info = help.querySelector('button')!
const rules = help.querySelector('p')!
const personal = dialog.querySelector<HTMLElement>('#personal')!
const status = dialog.querySelector<HTMLElement>('#board-status')!
const rows = dialog.querySelector('tbody')!
const banner = document.querySelector<HTMLElement>('#lap-banner')!
const options = dialog.querySelectorAll<HTMLButtonElement>('[data-board]')
const numbers = new Intl.NumberFormat('en-US')
let board: Board = 'drift'
let request: AbortController | undefined

export function lapTime(ms: number) {
  return Math.floor(ms / 60000) + ':' + (ms % 60000 / 1000).toFixed(3).padStart(6, '0')
}

async function load(next: Board) {
  request?.abort()
  const controller = request = new AbortController()
  board = next
  const drift = board === 'drift'
  dialog.dataset.board = board
  for (const button of options) button.setAttribute('aria-pressed', String(button.dataset.board === board))
  rules.textContent = drift
    ? 'Slide at 9° or more above 22 km/h. Each metre scores once. Speed and angle boost points. Link opposite slides within 2 seconds for up to 3×. Contact breaks the combo.'
    : 'Fastest full lap wins. Return to your start clockwise within 10 minutes. Keep driving for a flying start on your next lap. Resetting starts a fresh run.'
  rows.replaceChildren()
  personal.hidden = true
  status.hidden = false
  status.textContent = 'Loading standings…'
  try {
    const response = await fetch('/api/leaderboard?board=' + board, { signal: controller.signal, cache: 'no-store' })
    if (!response.ok) throw new Error()
    const { top, best }: Standings = await response.json()
    if (controller.signal.aborted) return
    if (best) {
      personal.hidden = false
      personal.textContent = 'Your best  ·  #' + best.rank + '  ' + best.name + '  ·  ' +
        (drift ? numbers.format(best.points) + ' pts' : lapTime(best.ms))
    }
    for (const entry of top) {
      const row = rows.insertRow()
      row.classList.toggle('mine', !!entry.mine)
      for (const text of [String(entry.rank), entry.name, numbers.format(entry.points), entry.distance + ' m', lapTime(entry.ms)])
        row.insertCell().textContent = text
    }
    status.hidden = !!top.length
    status.textContent = drift ? 'No scores yet. Finish a lap with drift points to take first place.'
      : 'No times yet. Finish a lap to set the first time.'
  } catch {
    if (!controller.signal.aborted) status.textContent = 'Standings unavailable. Select a leaderboard to retry.'
  }
}

help.onpointerenter = e => {
  if (e.pointerType === 'mouse') rules.hidden = false
}
help.onpointerleave = e => {
  if (e.pointerType === 'mouse' && !info.matches(':focus-visible')) rules.hidden = true
}
info.onfocus = () => {
  if (info.matches(':focus-visible')) rules.hidden = false
}
info.onclick = e => {
  rules.hidden = e.pointerType === 'touch' ? !rules.hidden : false
}
info.onblur = () => { rules.hidden = true }
for (const button of options) button.onclick = () => {
  rules.hidden = true
  load(button.dataset.board as Board)
}
dialog.querySelector<HTMLButtonElement>('#dismiss')!.onclick = () => dialog.close()

// Backdrop events target the dialog itself, just like clicks on its padding.
function onBackdrop(event: MouseEvent) {
  if (event.target !== dialog) return false
  const { left, right, top, bottom } = dialog.getBoundingClientRect()
  return event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom
}
let pressedOutside = false
dialog.onpointerdown = e => { pressedOutside = onBackdrop(e) }
dialog.onclick = e => {
  if (pressedOutside && onBackdrop(e)) dialog.close()
  pressedOutside = false
}

function generateName() {
  const pick = (items: string[]) => items[Math.floor(Math.random() * items.length)]
  const adjective = pick(['Swift', 'Dusty', 'Lucky', 'Quiet', 'Brave', 'Blue', 'Wild', 'Sunny', 'Bold', 'Icy', 'Calm', 'Rapid'])
  const animal = pick(['Fox', 'Tanuki', 'Crane', 'Hawk', 'Panda', 'Otter', 'Tiger', 'Wolf', 'Raven', 'Gecko', 'Lynx', 'Koi'])
  return adjective + animal + (100 + Math.floor(Math.random() * 900))
}

function getName() {
  try {
    const current = localStorage.getItem('fuji-name')
    if (current) return current
  } catch { /* Use a session name when storage is disabled. */ }
  const name = generateName()
  try { localStorage.setItem('fuji-name', name) } catch { /* Session only. */ }
  return name
}

let name = getName()
let pending = Promise.resolve()
const hint = nameStatus.textContent

class RejectedLap extends Error {}

async function write(method: 'PATCH' | 'POST', data: object) {
  const response = await fetch('/api/leaderboard', {
    method, headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data), signal: AbortSignal.timeout(15000)
  })
  const result = await response.json()
  if (method === 'POST' && response.status >= 400 && response.status < 500 && response.status !== 429)
    throw new RejectedLap(result.message)
  if (!response.ok) throw new Error(result.message || 'Leaderboard unavailable.')
  return result
}

function showName() {
  form.hidden = true
  profile.hidden = false
  display.textContent = name
  nameStatus.textContent = hint
  if (dialog.open) edit.focus()
}

edit.onclick = () => {
  profile.hidden = true
  form.hidden = false
  nameStatus.textContent = ''
  driver.value = name
  driver.focus()
  driver.select()
}
cancel.onclick = showName
dialog.oncancel = e => {
  if (!rules.hidden) {
    e.preventDefault()
    rules.hidden = true
    return
  }
  if (form.hidden) return
  e.preventDefault()
  if (!rename.disabled) showName()
}

form.onsubmit = e => {
  e.preventDefault()
  if (rename.disabled) return
  const next = driver.value.trim()
  if (next === name) return showName()
  if (!next) {
    nameStatus.textContent = 'Enter a driver name.'
    driver.focus()
    return
  }
  rename.disabled = cancel.disabled = driver.disabled = true
  nameStatus.textContent = ''
  rename.textContent = 'Saving…'
  pending = pending.then(async () => {
    try {
      await write('PATCH', { name: next })
      name = next
      try { localStorage.setItem('fuji-name', name) } catch { /* Session only. */ }
      showName()
      nameStatus.textContent = 'Name updated on both leaderboards.'
      if (dialog.open) load(board)
    } catch (error) {
      nameStatus.textContent = error instanceof Error ? error.message : 'Rename failed. Try again.'
    } finally {
      rename.textContent = 'Save'
      rename.disabled = cancel.disabled = driver.disabled = false
      if (!form.hidden && dialog.open) driver.focus()
    }
  })
}

document.querySelector<HTMLButtonElement>('#scores')!.onclick = () => {
  if (!rename.disabled) showName()
  load('drift')
  dialog.showModal()
}
dialog.onclose = () => {
  rules.hidden = true
  request?.abort()
}

// Network work stays outside the simulation. Each lap needs the previous
// crossing token, and a rename must follow any score already in flight.
type Session = { previous?: string, failed?: boolean, queue: Recording[] }
let session: Session = { queue: [] }
let hideBanner: number

export function resetLaps() {
  session = { queue: [] }
  clearTimeout(hideBanner)
  banner.hidden = true
}

export function reportLap(lap: Lap, round: number) {
  const { points, distance, ms } = lap.result
  const current = session
  const message = banner.querySelector('#lap-post')!
  banner.querySelector('#lap-label')!.textContent = 'Lap ' + round + ' complete'
  banner.querySelector('#lap-score')!.textContent = numbers.format(points) + ' pts'
  banner.querySelector('#lap-time')!.textContent = distance + ' m  ·  ' + lapTime(ms)
  message.textContent = 'Verifying…'
  banner.hidden = false
  clearTimeout(hideBanner)
  hideBanner = window.setTimeout(() => { banner.hidden = true }, 5200)

  pending = pending.then(async () => {
    try {
      if (current.failed) throw new RejectedLap()
      current.queue.push(lap.recording)
      while (current.queue.length) {
        const data = { name, recording: current.queue[0], previous: current.previous }
        const result = await write('POST', data).catch(async error => {
          if (error instanceof RejectedLap) throw error
          await new Promise(resolve => setTimeout(resolve, 1000))
          return write('POST', data)
        })
        current.previous = result.token
        current.queue.shift()
      }
      if (current === session) message.textContent = name
      if (dialog.open) load(board)
    } catch (error) {
      // Bound the in-memory backlog. Later laps depend on every earlier crossing.
      current.failed = error instanceof RejectedLap || current.queue.length >= 3
      if (current.failed) current.queue.length = 0
      if (current === session) message.textContent = current.failed ? 'Not posted · R to reset' : 'Queued for next lap'
    }
  })
}
