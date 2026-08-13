// 用 Web Audio API 合成音效，无需素材文件，离线可用。可在设置中关闭。
let ctx: AudioContext | null = null
let enabled = true

function ac(): AudioContext {
  if (!ctx) ctx = new (window.AudioContext || (window as any).webkitAudioContext)()
  if (ctx.state === 'suspended') ctx.resume()
  return ctx
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = 'square', gain = 0.18) {
  const c = ac()
  const o = c.createOscillator()
  const g = c.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, c.currentTime + start)
  g.gain.setValueAtTime(0.0001, c.currentTime + start)
  g.gain.exponentialRampToValueAtTime(gain, c.currentTime + start + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur)
  o.connect(g); g.connect(c.destination)
  o.start(c.currentTime + start); o.stop(c.currentTime + start + dur + 0.02)
}

export const sfx = {
  setEnabled(v: boolean) { enabled = v; if (v) ac() },
  isEnabled() { return enabled },
  // 点击「咚」
  tap() { if (!enabled) return; tone(420, 0, 0.09, 'square', 0.16) },
  // 完成「叮铃铃」
  ding() {
    if (!enabled) return
    tone(880, 0, 0.12, 'triangle'); tone(1175, 0.1, 0.14, 'triangle'); tone(1568, 0.22, 0.18, 'triangle')
  },
  // 消息「啵啵啵」
  pop() { if (!enabled) return; tone(660, 0, 0.06, 'sine', 0.2); tone(880, 0.07, 0.06, 'sine', 0.2); tone(660, 0.14, 0.06, 'sine', 0.2) },
  // 成就通关号角
  horn() {
    if (!enabled) return
    tone(523, 0, 0.18, 'sawtooth', 0.14); tone(659, 0.16, 0.18, 'sawtooth', 0.14); tone(784, 0.32, 0.3, 'sawtooth', 0.16)
  },
  // 金币
  coin() { if (!enabled) return; tone(988, 0, 0.07, 'square'); tone(1319, 0.07, 0.14, 'square') },
  // 顶砖块
  bonk() { if (!enabled) return; tone(300, 0, 0.05, 'square', 0.2); tone(200, 0.05, 0.08, 'square', 0.15) }
}
