// 智聆口语评测（新版）前端模块
// 负责：录音（16k 单声道 PCM）→ base64 → 调本地中转服务 /api/soe/assess → 拿评分 JSON
// 密钥在安全的中转服务端，前端永远不接触 SecretKey。
//
// 注意：浏览器无法用 MediaRecorder 直接产出 16k PCM，所以这里用 Web Audio API
// （AudioContext 采样率 16000 + ScriptProcessor）实时抓取 Int16 PCM。
// 该能力在桌面 / 安卓 Chrome 可用；微信等内置 webview 仍可能拿不到麦克风，此时走「我会了」兜底。

export type SoeResult = {
  code: number
  message?: string
  word: string        // 识别出的词
  reference: string   // 参考词（目标词）
  accuracy: number    // 发音准确度 0-100
  score: number       // 综合评分（可能为负）
  completion: number  // 完整度
  fluency: number     // 流利度
  passed: boolean     // 是否读对（识别出的词 == 目标词）
}

// 中转服务地址：默认同源（开发时由 Vite 代理 /api/soe → 本地 8787 服务）。
// 部署到独立后端时可用 .env 的 VITE_SOE_API 覆盖为线上 https 地址。
const API = (import.meta as any).env?.VITE_SOE_API || ''

let ctx: AudioContext | null = null
let stream: MediaStream | null = null
let processor: ScriptProcessorNode | null = null
let pcm: Int16Array[] = []
let recording = false

export function isSoeSupported(): boolean {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return false
  const AC = (window as any).AudioContext || (window as any).webkitAudioContext
  return !!AC
}

export async function startRecording(): Promise<void> {
  if (recording) return
  pcm = []
  stream = await navigator.mediaDevices.getUserMedia({
    audio: { sampleRate: 16000, channelCount: 1, echoCancellation: true, noiseSuppression: true },
  })
  const AC = (window as any).AudioContext || (window as any).webkitAudioContext
  let ac: AudioContext
  try {
    ac = new AC({ sampleRate: 16000 })   // 优先 16k；部分浏览器不支持会抛错
  } catch {
    ac = new AC()                          // 退回默认采样率（极少数情况）
  }
  await ac.resume()
  const source = ac.createMediaStreamSource(stream)
  processor = ac.createScriptProcessor(4096, 1, 1)
  processor.onaudioprocess = (e: AudioProcessingEvent) => {
    const input = e.inputBuffer.getChannelData(0)
    const n = input.length
    const buf = new Int16Array(n)
    for (let i = 0; i < n; i++) {
      const s = Math.max(-1, Math.min(1, input[i]))
      buf[i] = s < 0 ? s * 0x8000 : s * 0x7fff
    }
    pcm.push(buf)
  }
  source.connect(processor)
  processor.connect(ac.destination)
  ctx = ac
  recording = true
}

// 停止录音并返回 base64 PCM（小端 Int16）
export function stopRecording(): { base64: string } {
  recording = false
  try { processor?.disconnect(); processor = null } catch { /* ignore */ }
  try { ctx?.suspend() } catch { /* ignore */ }
  try { stream?.getTracks().forEach(t => t.stop()); stream = null } catch { /* ignore */ }

  let total = 0
  pcm.forEach(b => (total += b.length))
  const merged = new Int16Array(total)
  let off = 0
  pcm.forEach(b => { merged.set(b, off); off += b.length })
  pcm = []
  return { base64: int16ToBase64(merged) }
}

function int16ToBase64(a: Int16Array): string {
  const bytes = new Uint8Array(a.buffer, a.byteOffset, a.byteLength)
  let bin = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunk)) as any)
  }
  return btoa(bin)
}

export async function assess(refText: string, audioBase64: string, scoreCoeff = 1.5): Promise<SoeResult> {
  const resp = await fetch(API + '/api/soe/assess', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ audio: audioBase64, ref_text: refText, score_coeff: scoreCoeff }),
  })
  return (await resp.json()) as SoeResult
}

// 评测错误码 → 用户可读提示（与 speech.ts 的 recErrorHint 呼应）
export function soeErrorHint(code: number, message = ''): string {
  switch (code) {
    case 4004: return '口语评测资源包已耗尽，请在腾讯云开通后付费或购买资源包'
    case 4005: return '账户欠费，请充值后重试'
    case 4105: return '没有检测到人声，请靠近麦克风大声一点再试'
    case 4108: return '没有识别到有效语音，请再读一次'
    case 4007: return '音频格式不对，请重试'
    default:
      return message ? `评测出错（${code}）：${message}` : `评测出错（${code}），请重试`
  }
}
