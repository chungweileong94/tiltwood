import { LEVELS, SET_SIZE, TRAILS } from './game/levels.ts'
import type { Fall } from './game/physics.ts'
import type { Profile } from './game/profile.ts'

export function clock(seconds: number) {
  return [Math.floor(seconds / 60), Math.floor(seconds % 60)]
    .map((value) => String(value).padStart(2, '0'))
    .join(':')
}

function icon(name: string, className = '') {
  return `<svg aria-hidden="true" class="${className}"><use href="#i-${name}"></use></svg>`
}

function stars(count: number) {
  return `<div class="stars" aria-label="${count} of 3 stars">${[1, 2, 3]
    .map((i) => icon('star', i <= count ? 'lit' : ''))
    .join('')}</div>`
}

function closeButton() {
  return `<button class="round close" aria-label="Close" data-action="close">${icon('close')}</button>`
}

function button(action: string, label: string, image: string, primary = false) {
  return `<button data-action="${action}" class="${primary ? 'primary' : ''}">${icon(image)}${label}</button>`
}

export function levelsPanel(profile: Profile, page: number) {
  const offset = page * SET_SIZE
  const cleared = profile.stages.filter((stage) => stage.best !== null).length
  const earned = profile.stages.reduce((total, stage) => total + stage.stars, 0)
  const cards = profile.stages
    .slice(offset, offset + SET_SIZE)
    .map(({ stars: count, best }, i) => {
      const level = offset + i + 1
      const description = best !== null ? `, ${count} stars, best time ${clock(best)}` : ''
      return `<button class="level-card" data-level="${level}" aria-label="Level ${level}${description}"
      aria-current="${level === profile.level ? 'true' : 'false'}">
      <strong>${level}</strong>${stars(count)}
      ${best !== null ? `<small>${clock(best)}</small>` : ''}
    </button>`
    })
    .join('')
  const options = TRAILS.map(
    ({ name }, i) =>
      `<option value="${i}" ${i === page ? 'selected' : ''}>${i * SET_SIZE + 1}–${(i + 1) * SET_SIZE} · ${name}</option>`,
  ).join('')
  return `${closeButton()}<h2 id="panel-title">Choose a level</h2>
    <div class="trail-nav">
      <button aria-label="Previous trail" data-action="prev-trail" class="round">${icon('next')}</button>
      <label class="trail">
        <span aria-live="polite">${TRAILS[page].name} ${icon('next')}</span>
        <small>Levels ${offset + 1}–${offset + SET_SIZE}</small>
        <select id="trail" aria-label="Choose a trail">${options}</select>
      </label>
      <button aria-label="Next trail" data-action="next-trail" class="round">${icon('next')}</button>
    </div>
    <div class="level-grid">${cards}</div>
    <div class="progress">
      <span>${cleared} / ${LEVELS.length} cleared</span>
      <span>${icon('star')} ${earned} / ${LEVELS.length * 3}</span>
    </div>`
}

export function guidePanel() {
  return `${closeButton()}<h2 id="panel-title">How to play</h2>
    <p class="note">Tilt or drag to the flag. Try for all three stars.</p>
    <ul class="field-guide">
      <li><i class="red-hole" aria-hidden="true"></i><div><b>Red holes</b> end your run.</div></li>
      <li><i class="spring" aria-hidden="true"><svg viewBox="0 0 32 10"><path d="M1 5h4l3-3 4 6 4-6 4 6 4-6 3 3h4"/></svg></i><div><b>Blue springs</b> bounce you back on hard hits.</div></li>
      <li><i class="door" aria-hidden="true">${icon('timer')}</i><div><b>Trapdoors</b> open when the clock runs out. Cross on a full white ring.</div></li>
      <li><i class="ice" aria-hidden="true">${icon('ice')}</i><div><b>Ice</b> makes you slide. Brake early.</div></li>
    </ul>
    ${button('settings', 'Back to settings', 'settings', true)}`
}

const toggle = (label: string, id: string, checked: boolean, disabled = false) =>
  `<label class="setting" for="${id}"><span>${label}
      ${disabled ? '<small>Unavailable in this browser</small>' : ''}</span>
      <input id="${id}" type="checkbox" role="switch" ${checked && !disabled ? 'checked' : ''} ${disabled ? 'disabled' : ''}/></label>`

export function settingsPanel(profile: Profile, canVibrate: boolean, tilting: boolean) {
  return `${closeButton()}<h2 id="panel-title">Settings</h2>
    <div class="settings-list">
      ${toggle('Sound effects', 'sound-setting', profile.sound)}
      ${toggle('Vibration', 'vibration-setting', profile.vibration, !canVibrate)}
      ${toggle('Tilt controls', 'tilt-setting', tilting)}
      <label class="setting slider" for="sensitivity"><span>Tilt sensitivity</span>
        <input id="sensitivity" type="range" min="0.5" max="2" step="0.1" value="${profile.sensitivity}">
        <output id="sensitivity-value" for="sensitivity">${profile.sensitivity.toFixed(1)}×</output>
      </label>
    </div>
    <button class="guide-link" data-action="guide">How to play ${icon('next')}</button>
    ${button('close', 'Back to game', 'next', true)}`
}

export function pausePanel(level: number) {
  return `<p class="eyebrow">Level ${level}</p><h2 id="panel-title">Paused</h2>
    ${button('close', 'Resume', 'next', true)}
    <div class="secondary">${button('levels', 'Levels', 'levels')}${button('restart', 'Restart', 'restart')}</div>`
}

export function resultPanel(profile: Profile, fall: Fall, elapsed: number, collected: number) {
  const { level, stages } = profile
  const score = stages[level - 1]
  const end = level === LEVELS.length
  if (!fall.won) {
    return `<div class="pit-icon ${fall.timed ? 'timed' : ''}" aria-hidden="true"><span></span></div>
      <p class="eyebrow">Level ${level}</p><h2 id="panel-title">${fall.timed ? 'Trapdoor!' : 'Into the trap!'}</h2>
      <p class="note">${fall.timed ? 'Wait for the purple lid to close. Cross before the white ring runs out.' : 'Watch out for the red holes.'}</p>
      ${button('restart', 'Try again', 'restart', true)}
      <button class="plain" data-action="levels">Choose a level</button>`
  }
  return `<p class="eyebrow">Level ${level}</p><h2 id="panel-title">${end ? 'Final level clear!' : 'Level clear!'}</h2>
    <div class="reward">${stars(collected)}</div>
    <div class="times"><div>Time<strong>${clock(elapsed)}</strong></div>
      <div>Best<strong>${clock(score.best ?? elapsed)}</strong></div></div>
    ${end ? button('shuffle', 'New maze', 'shuffle', true) : button('next', 'Next level', 'next', true)}
    <div class="secondary">${button('levels', 'Levels', 'levels')}${button('restart', 'Replay', 'restart')}</div>`
}
