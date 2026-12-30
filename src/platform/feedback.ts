import { clamp, MAX_SPEED } from '../game/physics.ts'

// A short resonance for each note/impact. A fast attack avoids hard digital clicks.
function tone(
  context: AudioContext,
  output: AudioNode,
  frequency: number,
  volume: number,
  duration: number,
  delay = 0,
  endFrequency = frequency,
) {
  const start = context.currentTime + delay
  const osc = context.createOscillator()
  const envelope = context.createGain()
  osc.frequency.setValueAtTime(frequency, start)
  osc.frequency.exponentialRampToValueAtTime(endFrequency, start + duration)
  envelope.gain.setValueAtTime(0, start)
  envelope.gain.linearRampToValueAtTime(volume, start + 0.002)
  envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration)
  osc.connect(envelope).connect(output)
  osc.start(start)
  osc.stop(start + duration + 0.005)
}

// A noise bed with fine, irregular bumps. The playback rate follows travel
// speed so the same surface sounds progressively smoother as the marble slows.
function rollingBed(context: AudioContext, output: AudioNode) {
  const source = context.createBufferSource()
  const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate)
  const data = buffer.getChannelData(0)
  let low = 0,
    high = 0
  for (let i = 0; i < data.length; i++) {
    const grain = (Math.random() - 0.5) * (Math.random() < 0.018 ? 3 : 1)
    const ripple = 1 + Math.sin((i * 2 * Math.PI * 22) / data.length) * 0.18
    high += (grain - high) * 0.14
    low += (high - low) * 0.02
    data[i] = (high - low) * ripple
  }
  source.buffer = buffer
  source.loop = true
  const filter = context.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.value = 950
  filter.Q.value = 1.2
  const gain = context.createGain()
  gain.gain.value = 0
  source.connect(filter).connect(gain).connect(output)
  source.start()
  return { gain, source }
}

export function impactPulse(strength: number) {
  return Math.round(6 + clamp(strength, 0, 1) ** 1.35 * 22)
}

export class Feedback {
  sound = true
  vibration = true
  readonly canVibrate = typeof navigator.vibrate === 'function'
  private audio?: { context: AudioContext; output: GainNode; roll: ReturnType<typeof rollingBed> }
  private previousSpeed = 0
  private lastImpact = -Infinity

  // Invoked only by a click, key press or pointer press.
  activate = () => {
    if (!this.sound || !window.AudioContext) return
    try {
      if (!this.audio) {
        const context = new AudioContext({ latencyHint: 'interactive' })
        const output = context.createGain()
        output.gain.value = 0.74
        output.connect(context.destination)
        this.audio = { context, output, roll: rollingBed(context, output) }
      }
      const { context, output } = this.audio
      if (context.state !== 'running') void context.resume().catch(() => {})
      output.gain.setTargetAtTime(0.74, context.currentTime, 0.01)
    } catch {
      // Audio may be unavailable in embedded or restricted web views.
    }
  }

  setSound(enabled: boolean) {
    if (!enabled) this.roll(0)
    this.sound = enabled
    if (enabled) {
      this.activate()
      this.click()
    } else if (this.audio) {
      const { context, output } = this.audio
      output.gain.setTargetAtTime(0, context.currentTime, 0.006)
    }
  }

  vibrate(duration: number | number[]) {
    if (!this.vibration || !this.canVibrate || document.hidden) return
    try {
      navigator.vibrate(duration)
    } catch {
      /* Optional on the web. */
    }
  }

  roll(speed: number) {
    if (!this.audio || !this.sound) return
    const amount = clamp(speed / MAX_SPEED, 0, 1)
    if (Math.abs(this.previousSpeed - amount) < 0.012 && (amount > 0 || this.previousSpeed === 0))
      return
    this.previousSpeed = amount
    const { context, roll } = this.audio
    roll.source.playbackRate.setTargetAtTime(0.52 + amount * 0.9, context.currentTime, 0.038)
    roll.gain.gain.setTargetAtTime(0.34 * amount ** 0.8, context.currentTime, 0.027)
  }

  impact(strength: number) {
    const now = performance.now()
    if (strength <= 0 || now - this.lastImpact < 85) return
    this.lastImpact = now
    this.vibrate(impactPulse(strength))
    if (!this.audio || !this.sound) return
    const { context, output } = this.audio
    // Layer the low wood resonance, the rail's overtones and a glassy attack.
    const pitch = 0.93 + Math.random() * 0.14
    const amp = 0.22 + 0.78 * strength
    tone(context, output, 253 * pitch, 0.29 * amp, 0.113, 0, 211 * pitch)
    tone(context, output, 584 * pitch, 0.19 * amp, 0.073, 0, 549 * pitch)
    tone(context, output, 1223 * pitch, 0.1 * amp, 0.048)
    tone(context, output, 2284 * pitch, 0.065 * amp, 0.021)
  }

  spring(strength: number) {
    this.lastImpact = performance.now()
    this.vibrate([Math.round(13 + 16 * strength), 24, 11])
    if (!this.audio || !this.sound) return
    const { context, output } = this.audio
    // A plucked steel spring and a short wooden attack.
    tone(context, output, 170 + 54 * strength, 0.25, 0.17, 0, 635)
    tone(context, output, 680, 0.09, 0.23, 0.075, 312)
    tone(context, output, 1320, 0.075, 0.05, 0, 760)
  }

  click() {
    if (!this.sound || !this.audio) return
    const { context, output } = this.audio
    tone(context, output, 528, 0.09, 0.08, 0, 354)
    tone(context, output, 1048, 0.046, 0.038)
  }

  collect(count: number) {
    if (!this.sound || !this.audio) return
    const { context, output } = this.audio
    const f = [784, 988, 1175][count - 1]
    tone(context, output, f, 0.15, 0.37)
    tone(context, output, f * 1.5, 0.09, 0.42, 0.068)
    tone(context, output, f * 2.01, 0.045, 0.21)
  }

  drop(won: boolean) {
    this.roll(0)
    if (!won) this.vibrate([26, 40, 54])
    if (!this.audio || !this.sound) return
    const { context, output } = this.audio
    tone(context, output, won ? 570 : 415, 0.24, 0.45, 0.025, 80)
    tone(context, output, 160, 0.31, 0.2, 0.29, 83)
    if (won) {
      const chord = [523.25, 659.25, 784, 1046.5]
      chord.forEach((freq, i) => {
        tone(context, output, freq, 0.16, 0.65, 0.28 + i * 0.092)
        tone(context, output, freq * 2, 0.038, 0.43, 0.28 + i * 0.092)
      })
    } else {
      tone(context, output, 294, 0.12, 0.5, 0.29, 247)
      tone(context, output, 196, 0.12, 0.53, 0.48, 147)
    }
  }
}
