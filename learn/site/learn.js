// The animations. Each `figure.play` has its code, a stage and a list of steps; the steps are in the HTML, so the
// page can be read without this file. `draw` puts a stage into the state after step `i`, whatever it was before.
{
const $ = id => document.getElementById(id)
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const NS = 'http://www.w3.org/2000/svg'
const el = (parent, tag, attrs = {}, text = '') => {
  const e = document.createElementNS(NS, tag)
  for (const k in attrs) e.setAttribute(k, attrs[k])
  e.textContent = text
  return parent.appendChild(e)
}
const show = (id, on) => { $(id).style.opacity = on === true ? 1 : on === false ? 0 : on }
const move = (e, x, y) => { e.style.transform = `translate(${x}px,${y}px)` }
const cell = (parent, n, r = 34) => {
  const g = el(parent, 'g')
  el(g, 'circle', { r, class: 'cell' })
  el(g, 'circle', { r: r / 2, class: 'dent' })
  el(g, 'text', { class: 'num', y: 5, 'text-anchor': 'middle' }, n)
  return g
}
/// Calls `f(true)` when `e` comes into view and `f(false)` when it leaves.
const watch = (e, share, f) => new IntersectionObserver(es => f(es.at(-1).isIntersecting), { threshold: share }).observe(e)

const player = (id, draw, pace = 2600) => {
  const fig = $(id), items = [...fig.querySelectorAll('.steps li')], lines = [...fig.querySelectorAll('.ln')]
  const bar = document.createElement('div')
  bar.className = 'controls'
  bar.innerHTML = '<button type="button" class="main"></button><button type="button">Back</button><button type="button">Next</button><p class="where"></p><p class="now" aria-live="polite"></p>'
  fig.querySelector('.steps').before(bar)
  const [play, back, next] = bar.querySelectorAll('button'), where = bar.querySelector('.where'), now = bar.querySelector('.now')
  let at = 0, timer = 0, touched = false
  const go = i => {
    at = i
    items.forEach((li, n) => { li.classList.toggle('on', n === i); n === i ? li.setAttribute('aria-current', 'step') : li.removeAttribute('aria-current') })
    lines.forEach(l => l.classList.toggle('on', l.dataset.at === items[i].dataset.at))
    back.disabled = i === 0
    next.disabled = i === items.length - 1
    where.textContent = `Step ${i + 1} of ${items.length}`
    now.innerHTML = items[i].innerHTML // our own HTML, shown on small screens in place of the list
    draw(i)
  }
  const stop = () => { clearInterval(timer); timer = 0; play.textContent = at === items.length - 1 ? 'Play again' : 'Play' }
  const start = () => {
    if (at === items.length - 1) go(0)
    timer = setInterval(() => { go(at + 1); if (at === items.length - 1) stop() }, pace)
    play.textContent = 'Pause'
  }
  const user = f => () => { touched = true; f() }
  play.onclick = user(() => timer ? stop() : start())
  back.onclick = user(() => { go(at - 1); stop() })
  next.onclick = user(() => { go(at + 1); stop() })
  items.forEach((li, n) => { li.onclick = user(() => { go(n); stop() }) })
  go(0)
  stop()
  // Plays once by itself when it is first seen, unless the reader wants no motion.
  watch(fig.querySelector('.stage'), .6, seen => {
    if (seen && !touched && !calm) { touched = true; start() } else if (!seen && timer) stop()
  })
  return { again: () => { go(0); stop(); if (!calm) start() } }
}

// Ownership
const cells = [1, 2, 3, 4].map((n, i) => { const g = cell($('own-cells'), n, 40); move(g, 386 + i % 2 * 100, 148 + (i >> 1) * 104); return g })
const tie = (id, kind) => { $(id).setAttribute('class', `tie ${kind}`); show(id, kind !== '') }
player('own', i => {
  const callee = ['', 'total', 'grow', 'finish', ''][i]
  show('own-callee', callee !== '')
  if (callee) $('own-fn').textContent = callee
  tie('own-ta', i < 3 ? 'own' : '')
  show('own-ta', i < 2 ? 1 : i === 2 ? .35 : 0)
  tie('own-tb', ['', 'read', 'write', 'own', ''][i])
  $('own-na').textContent = i === 2 ? 'lent' : 'owns'
  show('own-na', i < 3)
  $('own-nb').textContent = ['', 'reads', 'may write', 'owns', ''][i]
  $('own-sa').classList.toggle('empty', i > 2)
  $('own-la').textContent = i > 2 ? 'a (empty)' : 'a'
  cells.forEach((c, n) => { c.style.opacity = i === 4 || (n === 3 && i < 2) ? 0 : 1 })
}, 3200)

// Match: the arms are tried one after the other.
const ARMS = [['waiting', '.Waiting', 'no reading yet'], ['open', '.Known { milli, open: true }', '24500, vent open'], ['closed', '.Known { milli, .. }', '21000, vent closed'], ['blind', '.Blind', 'sensor lost']]
const arms = ARMS.map(([, text]) => {
  const li = document.createElement('li'), mark = document.createElement('span'), what = document.createElement('span')
  what.textContent = text
  li.append(mark, what)
  $('match-arms').append(li)
  return li
})
const matchLines = [...$('match').querySelectorAll('.ln')], picks = [...$('match').querySelectorAll('[data-v]')]
let matching = 0
picks.forEach(b => b.setAttribute('aria-pressed', 'false'))
const tryArm = (v, n) => {
  const hit = ARMS[n][0] === v
  arms[n].className = hit ? 'yes' : 'no'
  arms[n].firstChild.textContent = hit ? '✓' : '✗'
  matchLines.forEach(l => l.classList.toggle('on', l.dataset.at === ARMS[n][0]))
  if (hit) $('match-out').textContent = `“${ARMS[n][2]}”`
  else if (calm) tryArm(v, n + 1)
  else matching = setTimeout(tryArm, 650, v, n + 1)
}
const pick = b => {
  clearTimeout(matching)
  picks.forEach(p => p.setAttribute('aria-pressed', p === b))
  arms.forEach(a => { a.className = ''; a.firstChild.textContent = '' })
  $('match-out').textContent = 'Trying…'
  tryArm(b.dataset.v, 0)
}
picks.forEach(b => { b.onclick = () => pick(b) })
let picked = false
watch($('match-arms'), .6, seen => { if (seen && !picked) { picked = true; if ($('match-out').textContent.startsWith('Pick')) pick(picks[2]) } })

// Loop: turn number n adds a column of n cells.
const columns = [1, 2, 3, 4].map(n => {
  const g = el($('loop-cells'), 'g')
  for (let k = 0; k < n; k++) {
    el(g, 'circle', { cx: 130 + n * 88, cy: 234 - k * 54, r: 25, class: 'cell' })
    el(g, 'circle', { cx: 130 + n * 88, cy: 234 - k * 54, r: 12, class: 'dent' })
  }
  return g
})
player('loop', i => {
  const turns = Math.min(i, 5)
  $('loop-i').textContent = turns
  $('loop-acc').textContent = turns * (turns - 1) / 2
  columns.forEach((g, n) => { const on = turns > n + 1; g.style.opacity = on ? 1 : 0; move(g, 0, on ? 0 : -40) })
}, 1700)

// Failures: the cell is what is passed between the calls.
player('fail', i => {
  const depth = [1, 2, 1, 2, 2, 1, 0][i], y = [70, 190, 310][depth]
  show('fail-1', i < 6)
  show('fail-2', i === 1 || i === 3 || i === 4)
  show('fail-dot', i > 0 && i < 6)
  move($('fail-dot'), 390, y)
  $('fail-num').textContent = i < 3 ? '20000' : '900000'
  $('fail-dot').classList.toggle('hot', i > 3)
  $('fail-out').textContent = i === 6 ? 'refused 900000' : ''
}, 2300)

// Effects
player('clock', i => {
  show('clock-wire', i === 2 || i === 4 ? 1 : .3)
  $('clock-hand').style.transform = `rotate(${i > 2 ? 150 : 0}deg)`
  $('clock-now').textContent = i > 2 ? '5 s' : '0 s'
  $('clock-ans').textContent = ['', 'false', 'false', '', 'true'][i]
}, 2800)

// Defer
const drawDefer = i => {
  const bad = $('defer').classList.contains('isbad')
  $('defer-text').textContent = i > 1 && !bad ? 'hi' : ''
  $('defer-state').textContent = i === 3 ? 'closed' : 'open'
  $('defer-file').style.opacity = i === 3 ? .5 : 1
  show('defer-note', i > 0)
  move($('defer-note'), i === 3 ? -120 : 0, i === 3 ? 30 : 0)
  $('defer-end').textContent = i === 2 && bad ? 'IoError' : i === 3 ? (bad ? 'fails with IoError' : 'returns') : ''
}
const defer = player('defer', drawDefer)
const outcomes = [...$('defer').querySelectorAll('.chips button')]
outcomes.forEach(b => {
  b.onclick = () => {
    $('defer').classList.toggle('isbad', b.dataset.v === 'bad')
    outcomes.forEach(o => o.setAttribute('aria-pressed', o === b))
    defer.again()
  }
})

// Scope
player('scope', i => {
  move($('scope-now'), [100, 150, 200, 440, 510][i], 0)
  show('scope-box', i === 4 ? .35 : 1)
  show('scope-a', i > 0)
  show('scope-b', i > 1)
  show('scope-ja', i > 2)
  show('scope-jb', i > 2)
  $('scope-sum').textContent = i === 4 ? '9 + 16 = 25' : ''
}, 2300)

/// A simulation that runs only while it is seen. It starts by itself the first time, unless the reader wants no motion.
const runner = (stage, button, every, tick) => {
  let timer = 0, wanted = !calm
  const set = on => {
    clearInterval(timer)
    timer = on ? setInterval(tick, every) : 0
    button.textContent = on ? 'Pause' : 'Start'
  }
  button.onclick = () => { wanted = !timer; set(wanted) }
  watch(stage, .4, seen => set(seen && wanted))
}

// Channel. A cell is at the producer, in a place, or at the consumer.
{
  const X0 = 170, STEP = 44, slots = []
  let room = 4, queue = [], held = null, eaten = null, made = 0, pWork = 0, cWork = 0
  for (let k = 0; k < 8; k++) slots.push(el($('chan-slots'), 'circle', { cx: X0 + k * STEP, cy: 100, r: 20, class: 'slot' }))
  const x = k => X0 + (7 - k) * STEP // the oldest is nearest to the consumer
  const place = () => {
    slots.forEach((s, k) => { s.style.opacity = 7 - k < room ? 1 : .12 })
    queue.forEach((g, k) => move(g, x(k), 100))
    if (held) move(held, 67, 100)
    if (eaten) move(eaten, 573, 100)
  }
  const tick = () => {
    const p = +$('chan-ps').value, c = +$('chan-cs').value
    if (!held) {
      held = cell($('chan-items'), ++made % 100, 17)
      move(held, 67, 100)
      pWork = 0
    }
    pWork += p
    if (pWork >= 40 && queue.length < room) { queue.push(held); held = null }
    cWork += c
    if (cWork >= 40) {
      if (eaten) { const gone = eaten; eaten = null; gone.style.opacity = 0; setTimeout(() => gone.remove(), 500) }
      if (queue.length) { eaten = queue.shift(); cWork = 0 }
    }
    $('chan-p').textContent = held && pWork >= 40 ? 'waits' : 'sends'
    $('chan-c').textContent = eaten ? 'works' : 'waits'
    place()
  }
  $('chan-room').oninput = e => { room = +e.target.value; $('chan-room-o').textContent = room; place() }
  $('chan-p').textContent = $('chan-c').textContent = 'ready'
  place()
  runner($('chan'), $('chan-go'), 100, tick)
}

// The greenhouse: `Zone.handle` and `decide` of zone.blood, with a made-up climate around them.
{
  const KEEP = 160, PATIENCE = 25
  let milli = 21300, target = 22000, slack = 500, open = false, mode = 'watching', silent = 0, moves = 0, past = []
  const decide = (t, aim, before) => t >= aim + slack ? true : t <= aim - slack ? false : before
  const Y = t => 110 - (t - target) / 1000 * 62
  const chart = $('house-chart')
  const zone = el(chart, 'rect', { x: 0, width: 520, class: 'zone' })
  el(chart, 'path', { d: 'M0 110H520', class: 'aim' })
  const line = el(chart, 'polyline', { class: 'temp' })
  const top = el(chart, 'text', { x: 6, y: 20 }, ''), aim = el(chart, 'text', { x: 514, 'text-anchor': 'end', y: 102 }, '')
  const draw = () => {
    const known = mode === 'watching', half = slack / 1000 * 62
    zone.setAttribute('y', 110 - half)
    zone.setAttribute('height', half * 2)
    line.setAttribute('points', past.map((t, k) => `${k * 520 / (KEEP - 1)},${Math.max(4, Math.min(216, Y(t)))}`).join(' '))
    top.textContent = 'temperature'
    aim.textContent = `${target / 1000} °C`
    $('house-t').textContent = known ? `${(milli / 1000).toFixed(1)}°` : '?'
    $('house-air').style.fill = known ? `hsl(${Math.max(0, Math.min(200, 45 - (milli - target) / 30))} 85% 78%)` : '#c9c0bd'
    $('house-vent').style.transform = `rotate(${open ? -38 : 0}deg)`
    $('house-json').textContent = `{"mode":"${mode}","temperature":${known ? milli / 1000 : null},"target":${target / 1000},"vent":"${open ? 'open' : 'closed'}"}`
    $('house-n').textContent = moves
  }
  const vent = to => { if (to !== open) moves++; open = to }
  const tick = () => {
    milli = Math.round(milli + (open ? -45 : 45) + (Math.random() - .5) * 160)
    if ($('house-lost').checked) {
      if (++silent >= PATIENCE) { mode = 'blind'; vent(false) }
    } else {
      silent = 0
      mode = 'watching'
      vent(decide(milli, target, open))
      past.push(milli)
      if (past.length > KEEP) past.shift()
    }
    draw()
  }
  for (let k = 0; k < 90; k++) tick()
  moves = 0
  draw()
  $('house-target').oninput = e => { target = +e.target.value * 1000; $('house-target-o').textContent = `${target / 1000} °C`; if (mode === 'watching') vent(decide(milli, target, open)); draw() }
  $('house-slack').onchange = e => { slack = e.target.checked ? 500 : 0; moves = 0; draw() }
  runner($('house'), $('house-go'), 160, tick)
}

// The lesson that is on the screen is marked in the row of links.
const links = new Map([...document.querySelectorAll('.toc a')].map(a => [a.hash.slice(1), a]))
const spy = new IntersectionObserver(es => {
  for (const e of es) if (e.isIntersecting) {
    for (const a of links.values()) { a.classList.remove('here'); a.removeAttribute('aria-current') }
    const a = links.get(e.target.id), row = a.parentElement
    a.classList.add('here')
    a.setAttribute('aria-current', 'true')
    row.scrollLeft = a.offsetLeft - row.clientWidth / 3
  }
}, { rootMargin: '-20% 0px -75% 0px' })
for (const id of links.keys()) spy.observe($(id))
}
