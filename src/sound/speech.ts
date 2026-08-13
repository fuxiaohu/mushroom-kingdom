// 语音合成 + 语音识别（Web Speech API）
// 朗读用 SpeechSynthesis，跟读测评用 SpeechRecognition。

let warmed = false
export function warmUpSpeech() {
  if (warmed) return
  warmed = true
  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      // 触发 voices 列表加载（部分浏览器异步）
      loadVoices()
    }
  } catch { /* ignore */ }
}

// 能力探测：部分手机内置浏览器（微信/华为 webview）没有可用的语音引擎
export function isTTSAvailable(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window
}
export function isRecognitionSupported(): boolean {
  if (typeof window === 'undefined') return false
  return !!(window as any).SpeechRecognition || !!(window as any).webkitSpeechRecognition
}

// 缓存 voices（移动端常异步加载）
let voicesCache: SpeechSynthesisVoice[] = []
function loadVoices() {
  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      voicesCache = window.speechSynthesis.getVoices() || []
    }
  } catch { /* ignore */ }
}
if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  loadVoices()
  try { window.speechSynthesis.onvoiceschanged = loadVoices } catch { /* ignore */ }
}

// 朗读英文单词/句子。返回是否真正发出了朗读请求。
export function speak(text: string, lang = 'en-US'): boolean {
  try {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false
    const synth = window.speechSynthesis
    if (synth.speaking) synth.cancel() // 避免叠读（iOS 同 tick 才会丢，按钮点击分属不同 tick，安全）
    synth.resume()  // 部分安卓浏览器合成器会卡在 paused 状态
    const u = new SpeechSynthesisUtterance(text)
    u.lang = lang
    u.rate = 0.9
    u.pitch = 1
    const voices = synth.getVoices() || []
    const en = voices.find(v => v.lang && v.lang.toLowerCase().startsWith('en'))
      || voicesCache.find(v => v.lang && v.lang.toLowerCase().startsWith('en'))
    if (en) u.voice = en
    synth.speak(u)
    return true
  } catch { return false }
}

export type Recognizer = {
  start: () => void
  stop: () => void
  abort: () => void
  supported: boolean
}

// 语音识别错误码（透传 Web Speech API，另加自定义的 start-failed / timeout）
export type RecErrorCode =
  | 'not-allowed'        // 麦克风权限被拒
  | 'network'            // 识别服务连不上（Electron/内置 webview 常见：API 存在但云端服务不通）
  | 'no-speech'          // 没听到声音
  | 'audio-capture'      // 找不到麦克风设备
  | 'service-not-allowed'// 浏览器禁用识别服务
  | 'language-not-supported'
  | 'aborted'            // 主动取消（UI 一般忽略）
  | 'timeout'            // 看门狗超时：start 后识别服务一直没响应
  | 'start-failed'       // start() 抛异常（实例状态异常等）
  | string

// 创建语音识别器（跟读测评）。不支持时返回 null。
//
// 设计原则：绝不静默。识别器的每条结束路径都会回调：
//   - 有最终结果      → onResult(text, true)
//   - 结束但无结果    → onEnd(false)
//   - 出错            → onError(code)（aborted 主动取消除外）
//   - 成功完成        → onResult(text, true) 随后 onEnd(true)
// UI 层据此保证任何情况下用户都能看到明确反馈。
export function createRecognizer(opts: {
  lang?: string
  onResult: (text: string, isFinal: boolean) => void
  onError?: (code: RecErrorCode) => void
  onEnd?: (hadResult: boolean) => void
  onStart?: () => void
}): Recognizer | null {
  const SR = typeof window !== 'undefined'
    ? ((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition)
    : null
  if (!SR) return null

  const rec = new SR()
  rec.lang = opts.lang || 'en-US'
  rec.interimResults = true
  rec.continuous = false
  rec.maxAlternatives = 1

  // 显式状态机：idle → starting → active →（onend 后回 idle）
  let state: 'idle' | 'starting' | 'active' = 'idle'
  let lastText = ''
  let finalized = false
  let selfAborted = false      // 是否我们自己调用了 abort（对应 error=aborted 静默处理）
  let startWatchdog: ReturnType<typeof setTimeout> | null = null
  let silenceWatchdog: ReturnType<typeof setTimeout> | null = null

  const clearTimers = () => {
    if (startWatchdog) { clearTimeout(startWatchdog); startWatchdog = null }
    if (silenceWatchdog) { clearTimeout(silenceWatchdog); silenceWatchdog = null }
  }
  const fireError = (code: RecErrorCode) => { clearTimers(); state = 'idle'; opts.onError?.(code) }

  rec.onstart = () => {
    if (state !== 'starting') return
    state = 'active'
    if (startWatchdog) { clearTimeout(startWatchdog); startWatchdog = null }
    // 静音看门狗：onstart 后 12s 没有任何识别结果 → 主动 stop，走 onend 的空结果路径
    silenceWatchdog = setTimeout(() => { try { rec.stop() } catch { /* ignore */ } }, 12000)
    opts.onStart?.()
  }

  rec.onresult = (e: any) => {
    // 取从 resultIndex 起所有段的合并文本（比只取 results[0] 更稳）
    let text = ''
    let anyFinal = false
    for (let i = e.resultIndex ?? 0; i < e.results.length; i++) {
      const r = e.results[i]
      if (!r || !r[0]) continue
      text += r[0].transcript
      if (r.isFinal) anyFinal = true
    }
    if (!text) return
    lastText = text
    if (anyFinal) {
      finalized = true
      clearTimers()
      opts.onResult(text, true)
    } else {
      opts.onResult(text, false)
    }
  }

  rec.onerror = (e: any) => {
    const code: string = e?.error || 'unknown'
    if (code === 'aborted' && selfAborted) return // 主动取消，交给 onEnd 收尾
    fireError(code)
  }

  rec.onend = () => {
    clearTimers()
    state = 'idle'
    // Android Chrome 等：结果还没带 isFinal 就 onend → 用缓存文本强制判定一次
    if (!finalized && lastText.trim()) {
      finalized = true
      opts.onResult(lastText, true)
      opts.onEnd?.(true)
      return
    }
    opts.onEnd?.(finalized)
  }

  return {
    start: () => {
      if (state !== 'idle') return // 防重入：上一次的回调链没走完不允许再 start
      state = 'starting'
      lastText = ''
      finalized = false
      selfAborted = false
      try {
        rec.start()
      } catch {
        fireError('start-failed')
        return
      }
      // 启动看门狗：6s 内 onstart 都没触发（识别服务挂起/设备被占）→ 判超时
      startWatchdog = setTimeout(() => {
        if (state === 'starting') {
          selfAborted = true
          try { rec.abort() } catch { /* ignore */ }
          fireError('timeout')
        }
      }, 6000)
    },
    stop: () => {
      if (state === 'idle') return
      try { rec.stop() } catch { /* ignore */ }
      // stop 后浏览器会触发 onend（或先 onresult(isFinal) 再 onend），状态在 onend 统一回收
    },
    abort: () => {
      selfAborted = true
      clearTimers()
      state = 'idle'
      try { rec.abort() } catch { /* ignore */ }
    },
    supported: true,
  }
}

// 归一化：小写、去标点空格，便于对比
export function normalizeWord(s: string): string {
  return (s || '').toLowerCase().replace(/[^a-z]/g, '')
}

// 判断跟读是否通过：识别文本包含目标词（或反过来）
export function isMatch(spoken: string, target: string): boolean {
  const a = normalizeWord(spoken)
  const b = normalizeWord(target)
  if (!a || !b) return false
  return a.includes(b) || b.includes(a)
}
