// 奇诺比奥衣帽间 · 服装库与 AI 搭配推荐
//
// 推荐：本地「服装库 + 规则打分」(recommendOutfit) 挑出一套搭配。
// 生图：用 Pollinations（免费、免 Key、浏览器可直连、CORS 友好）按「人物画像 + 推荐搭配」
//       生成一张效果参考图。它属于文生图，不是把衣服精确贴到你照片上的虚拟试穿。
// 备选：豆包/即梦(火山方舟)生图质量更高，但需 API Key 且浏览器直连被 CORS 拦截，
//       必须配后端代理；后续若要切换，只需把 generateOutfitImage() 改为调用代理接口即可。

export type WeatherTag = '炎热' | '温暖' | '凉爽' | '寒冷' | '雨天' | '雪天'
export type BodyTag = '瘦' | '标准' | '微胖' | '健壮'
export type GenderTag = '女' | '男' | '通'
export type OccasionTag = '通勤' | '约会' | '运动' | '正式' | '居家' | '旅行'
export type StyleTag = '简约' | '复古' | '潮流' | '清新' | '甜美' | '通勤'
export type Cat = 'top' | 'bottom' | 'dress' | 'outer' | 'shoes' | 'acc'

export type Cloth = {
  id: string
  name: string
  cat: Cat
  emoji: string
  gender: GenderTag
  ageMin: number
  ageMax: number
  body: BodyTag[]
  weather: WeatherTag[]
  occasion: OccasionTag[]
  style: StyleTag[]
  color: string
  price: string
  platform: string
}

// 服装库（演示数据，可在此继续扩充；也可改为从后端/接口拉取）
export const CLOTHES: Cloth[] = [
  // —— 上装 top ——
  { id: 't1', name: '纯棉白T恤', cat: 'top', emoji: '👕', gender: '通', ageMin: 6, ageMax: 70, body: ['瘦', '标准', '微胖', '健壮'], weather: ['炎热', '温暖'], occasion: ['通勤', '运动', '居家', '旅行'], style: ['简约', '清新'], color: '#F5F5F5', price: '¥39', platform: '拼多多' },
  { id: 't2', name: '法式碎花雪纺衫', cat: 'top', emoji: '👚', gender: '女', ageMin: 16, ageMax: 45, body: ['瘦', '标准', '微胖'], weather: ['温暖', '凉爽'], occasion: ['约会', '通勤', '旅行'], style: ['甜美', '复古'], color: '#FBD000', price: '¥129', platform: '淘宝' },
  { id: 't3', name: '宽松卫衣', cat: 'top', emoji: '🧥', gender: '通', ageMin: 10, ageMax: 60, body: ['标准', '微胖', '健壮'], weather: ['凉爽', '寒冷'], occasion: ['通勤', '运动', '居家'], style: ['潮流', '简约'], color: '#049CD8', price: '¥99', platform: '淘宝' },
  { id: 't4', name: '修身针织衫', cat: 'top', emoji: '🧶', gender: '女', ageMin: 18, ageMax: 50, body: ['瘦', '标准'], weather: ['凉爽', '温暖'], occasion: ['通勤', '约会', '正式'], style: ['简约', '清新'], color: '#E52521', price: '¥119', platform: '淘宝' },
  { id: 't5', name: '商务衬衫', cat: 'top', emoji: '👔', gender: '男', ageMin: 18, ageMax: 65, body: ['瘦', '标准', '健壮'], weather: ['温暖', '凉爽', '寒冷'], occasion: ['通勤', '正式'], style: ['通勤', '简约'], color: '#FFFFFF', price: '¥89', platform: '京东' },
  { id: 't6', name: 'oversize 潮牌T恤', cat: 'top', emoji: '👕', gender: '通', ageMin: 12, ageMax: 35, body: ['瘦', '标准', '微胖', '健壮'], weather: ['炎热', '温暖'], occasion: ['运动', '旅行'], style: ['潮流'], color: '#222', price: '¥79', platform: '得物' },

  // —— 下装 bottom ——
  { id: 'b1', name: '高腰阔腿裤', cat: 'bottom', emoji: '👖', gender: '女', ageMin: 16, ageMax: 55, body: ['瘦', '标准', '微胖'], weather: ['温暖', '凉爽', '寒冷'], occasion: ['通勤', '约会', '正式'], style: ['通勤', '简约'], color: '#333', price: '¥109', platform: '淘宝' },
  { id: 'b2', name: '直筒牛仔裤', cat: 'bottom', emoji: '👖', gender: '通', ageMin: 10, ageMax: 65, body: ['瘦', '标准', '健壮'], weather: ['温暖', '凉爽', '寒冷'], occasion: ['通勤', '运动', '旅行'], style: ['简约', '潮流'], color: '#2b5fa8', price: '¥129', platform: '京东' },
  { id: 'b3', name: '运动短裤', cat: 'bottom', emoji: '🩳', gender: '通', ageMin: 6, ageMax: 55, body: ['瘦', '标准', '健壮'], weather: ['炎热', '温暖'], occasion: ['运动', '居家'], style: ['潮流', '简约'], color: '#43B047', price: '¥49', platform: '拼多多' },
  { id: 'b4', name: 'A字半身裙', cat: 'bottom', emoji: '👗', gender: '女', ageMin: 14, ageMax: 50, body: ['瘦', '标准', '微胖'], weather: ['温暖', '凉爽'], occasion: ['约会', '通勤', '旅行'], style: ['甜美', '清新'], color: '#E52521', price: '¥79', platform: '淘宝' },
  { id: 'b5', name: '西装直筒裤', cat: 'bottom', emoji: '👖', gender: '男', ageMin: 18, ageMax: 65, body: ['瘦', '标准', '健壮'], weather: ['温暖', '凉爽', '寒冷'], occasion: ['正式', '通勤'], style: ['通勤'], color: '#1a1a1a', price: '¥159', platform: '京东' },

  // —— 连衣裙 dress ——
  { id: 'd1', name: '法式碎花连衣裙', cat: 'dress', emoji: '👗', gender: '女', ageMin: 16, ageMax: 45, body: ['瘦', '标准', '微胖'], weather: ['温暖', '凉爽'], occasion: ['约会', '旅行'], style: ['甜美', '复古'], color: '#FBD000', price: '¥199', platform: '淘宝' },
  { id: 'd2', name: '小黑裙', cat: 'dress', emoji: '🖤', gender: '女', ageMin: 18, ageMax: 55, body: ['瘦', '标准'], weather: ['温暖', '凉爽', '寒冷'], occasion: ['正式', '约会'], style: ['简约', '复古'], color: '#111', price: '¥259', platform: '淘宝' },
  { id: 'd3', name: '茶歇裙', cat: 'dress', emoji: '👗', gender: '女', ageMin: 18, ageMax: 50, body: ['瘦', '标准', '微胖'], weather: ['温暖', '凉爽'], occasion: ['约会', '通勤'], style: ['清新', '复古'], color: '#049CD8', price: '¥169', platform: '淘宝' },

  // —— 外套 outer ——
  { id: 'o1', name: '奶油色针织开衫', cat: 'outer', emoji: '🧥', gender: '女', ageMin: 16, ageMax: 55, body: ['瘦', '标准', '微胖'], weather: ['凉爽', '寒冷'], occasion: ['通勤', '约会', '旅行'], style: ['清新', '简约'], color: '#FBD000', price: '¥129', platform: '拼多多' },
  { id: 'o2', name: '风衣', cat: 'outer', emoji: '🧥', gender: '通', ageMin: 18, ageMax: 60, body: ['瘦', '标准', '健壮'], weather: ['凉爽', '寒冷', '雨天'], occasion: ['通勤', '正式', '旅行'], style: ['通勤', '简约'], color: '#c8a06a', price: '¥299', platform: '淘宝' },
  { id: 'o3', name: '牛仔外套', cat: 'outer', emoji: '🧥', gender: '通', ageMin: 12, ageMax: 45, body: ['瘦', '标准', '微胖', '健壮'], weather: ['凉爽', '寒冷'], occasion: ['通勤', '运动', '旅行'], style: ['潮流', '复古'], color: '#2b5fa8', price: '¥159', platform: '得物' },
  { id: 'o4', name: '羽绒服', cat: 'outer', emoji: '🧥', gender: '通', ageMin: 6, ageMax: 70, body: ['瘦', '标准', '微胖', '健壮'], weather: ['寒冷', '雪天'], occasion: ['通勤', '运动', '居家', '旅行'], style: ['简约'], color: '#E52521', price: '¥399', platform: '京东' },
  { id: 'o5', name: '防水冲锋衣', cat: 'outer', emoji: '🧥', gender: '通', ageMin: 12, ageMax: 65, body: ['瘦', '标准', '微胖', '健壮'], weather: ['雨天', '雪天', '寒冷'], occasion: ['运动', '旅行'], style: ['潮流', '简约'], color: '#049CD8', price: '¥349', platform: '京东' },

  // —— 鞋履 shoes ——
  { id: 's1', name: '小白鞋 厚底', cat: 'shoes', emoji: '👟', gender: '通', ageMin: 6, ageMax: 65, body: ['瘦', '标准', '微胖', '健壮'], weather: ['炎热', '温暖', '凉爽'], occasion: ['通勤', '运动', '约会', '旅行'], style: ['简约', '潮流', '清新'], color: '#fff', price: '¥159', platform: '淘宝' },
  { id: 's2', name: '乐福鞋', cat: 'shoes', emoji: '👞', gender: '通', ageMin: 16, ageMax: 65, body: ['瘦', '标准'], weather: ['温暖', '凉爽', '寒冷'], occasion: ['通勤', '正式'], style: ['通勤', '复古'], color: '#5a3a1a', price: '¥199', platform: '京东' },
  { id: 's3', name: '运动跑鞋', cat: 'shoes', emoji: '👟', gender: '通', ageMin: 6, ageMax: 65, body: ['瘦', '标准', '健壮'], weather: ['炎热', '温暖', '凉爽', '寒冷'], occasion: ['运动', '通勤'], style: ['潮流'], color: '#E52521', price: '¥229', platform: '得物' },
  { id: 's4', name: '高跟凉鞋', cat: 'shoes', emoji: '👡', gender: '女', ageMin: 16, ageMax: 55, body: ['瘦', '标准'], weather: ['炎热', '温暖'], occasion: ['约会', '旅行'], style: ['甜美', '潮流'], color: '#FBD000', price: '¥139', platform: '淘宝' },
  { id: 's5', name: '雨靴', cat: 'shoes', emoji: '🥾', gender: '通', ageMin: 6, ageMax: 70, body: ['瘦', '标准', '微胖', '健壮'], weather: ['雨天', '雪天'], occasion: ['通勤', '运动', '旅行'], style: ['简约'], color: '#333', price: '¥89', platform: '拼多多' },

  // —— 配饰 acc ——
  { id: 'a1', name: '珍珠发夹', cat: 'acc', emoji: '💎', gender: '女', ageMin: 10, ageMax: 55, body: ['瘦', '标准', '微胖', '健壮'], weather: ['炎热', '温暖', '凉爽', '寒冷'], occasion: ['约会', '通勤', '正式'], style: ['甜美', '清新'], color: '#fff', price: '¥29', platform: '淘宝' },
  { id: 'a2', name: '草编托特包', cat: 'acc', emoji: '👜', gender: '女', ageMin: 14, ageMax: 60, body: ['瘦', '标准', '微胖', '健壮'], weather: ['温暖', '炎热'], occasion: ['旅行', '约会', '通勤'], style: ['清新', '复古'], color: '#c8a06a', price: '¥89', platform: '拼多多' },
  { id: 'a3', name: '棒球帽', cat: 'acc', emoji: '🧢', gender: '通', ageMin: 6, ageMax: 60, body: ['瘦', '标准', '微胖', '健壮'], weather: ['炎热', '温暖'], occasion: ['运动', '旅行', '居家'], style: ['潮流', '简约'], color: '#E52521', price: '¥39', platform: '拼多多' },
  { id: 'a4', name: '围巾', cat: 'acc', emoji: '🧣', gender: '通', ageMin: 6, ageMax: 70, body: ['瘦', '标准', '微胖', '健壮'], weather: ['寒冷', '雪天'], occasion: ['通勤', '旅行', '正式'], style: ['简约', '复古'], color: '#049CD8', price: '¥59', platform: '淘宝' },
]

export type UserProfile = {
  gender: '女' | '男' | '其他'
  age: number
  body: BodyTag
  hair: string      // 发型（用于文案，不强制约束）
  occasion: OccasionTag
  style?: StyleTag
}

export type OutfitPick = {
  dress?: Cloth
  top?: Cloth
  bottom?: Cloth
  outer?: Cloth
  shoes?: Cloth
  acc?: Cloth
  tip: string
}

function score(c: Cloth, p: UserProfile, w: WeatherTag): number {
  let s = 1
  if (c.weather.includes(w)) s += 3
  if (c.gender === '通' || c.gender === p.gender) s += 2
  if (c.body.includes(p.body)) s += 2
  if (c.occasion.includes(p.occasion)) s += 2
  if (c.ageMin <= p.age && p.age <= c.ageMax) s += 1
  if (p.style && c.style.includes(p.style)) s += 1
  return s
}

function best(cat: Cat, p: UserProfile, w: WeatherTag, pool = CLOTHES): Cloth | undefined {
  const cands = pool.filter(c => c.cat === cat)
  if (!cands.length) return undefined
  return cands.slice().sort((a, b) => score(b, p, w) - score(a, p, w))[0]
}

// 核心：根据天气/年龄/性别/体型/场合/风格 挑出一套搭配
export function recommendOutfit(p: UserProfile, w: WeatherTag): OutfitPick {
  const pick: OutfitPick = { tip: '' }
  // 女生在约会/旅行/正式 且 温暖凉爽时，优先连衣裙（更省事也好看）
  const preferDress = p.gender === '女' && (p.occasion === '约会' || p.occasion === '旅行' || p.occasion === '正式') && w !== '寒冷' && w !== '雪天' && w !== '雨天'
  if (preferDress) {
    pick.dress = best('dress', p, w)
  }
  if (!pick.dress) {
    pick.top = best('top', p, w)
    pick.bottom = best('bottom', p, w)
  }
  // 冷/雨/雪 加外套
  if (w === '寒冷' || w === '雪天' || w === '雨天') {
    pick.outer = best('outer', p, w)
  }
  pick.shoes = best('shoes', p, w)
  pick.acc = best('acc', p, w)

  const parts: string[] = []
  if (pick.dress) parts.push(pick.dress.name)
  else { if (pick.top) parts.push(pick.top.name); if (pick.bottom) parts.push(pick.bottom.name) }
  if (pick.outer) parts.push(pick.outer.name)
  if (pick.shoes) parts.push(pick.shoes.name)
  if (pick.acc) parts.push(pick.acc.name)

  const wTxt: Record<WeatherTag, string> = { 炎热: '天气炎热，以透气清爽为主', 温暖: '天气温暖，轻薄 layered 即可', 凉爽: '天气转凉，注意保暖层次', 寒冷: '天气寒冷，记得叠穿保暖', 雨天: '有雨，选防水外套与雨靴', 雪天: '下雪天，羽绒/冲锋衣加围巾最稳' }
  pick.tip = `${wTxt[w]}。结合你的${p.gender === '其他' ? '中性' : p.gender}性、${p.age}岁、${bodyLabel(p.body)}体型与${p.occasion}场合，推荐：${parts.join(' + ')}。`
  return pick
}

export function bodyLabel(b: BodyTag): string {
  return { 瘦: '偏瘦', 标准: '标准', 微胖: '微胖', 健壮: '健壮' }[b]
}

function bodyLabelEn(b: BodyTag): string {
  return { 瘦: 'slim', 标准: 'average', 微胖: 'plus-size', 健壮: 'athletic' }[b]
}

// 拼接给生图模型的英文提示词（文生图，描述人物 + 推荐搭配）
export function buildOutfitPrompt(p: UserProfile, pick: OutfitPick): string {
  const genderTxt = p.gender === '女' ? 'a woman' : p.gender === '男' ? 'a man' : 'a person'
  const items = [pick.dress?.name, pick.top?.name, pick.bottom?.name, pick.outer?.name, pick.shoes?.name, pick.acc?.name].filter(Boolean)
  const occasionEn: Record<OccasionTag, string> = { 通勤: 'casual commuting', 约会: 'dating', 运动: 'sporty', 正式: 'formal', 居家: 'home', 旅行: 'travel' }
  const styleEn: Record<StyleTag, string> = { 简约: 'minimalist', 复古: 'vintage', 潮流: 'trendy', 清新: 'fresh', 甜美: 'sweet', 通勤: 'office' }
  return `${genderTxt}, ${p.age} years old, ${bodyLabelEn(p.body)} body, ${p.hair} hairstyle, full-body fashion photo, wearing ${items.join(', ')}, ${occasionEn[p.occasion] || ''} ${styleEn[p.style || '简约'] || ''} style, realistic, studio lighting, high quality`
}

// 用 Pollinations 免费生成一张效果参考图；返回 dataURL，跨域读不到则返回直链字符串
export async function generateOutfitImage(p: UserProfile, pick: OutfitPick): Promise<string | null> {
  const prompt = buildOutfitPrompt(p, pick)
  const seed = Math.floor(Math.random() * 1000000)
  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=512&height=640&nologo=true&model=flux&seed=${seed}`
  try {
    const r = await fetch(url)
    if (!r.ok) return null
    const blob = await r.blob()
    return await new Promise<string>((res, rej) => {
      const fr = new FileReader()
      fr.onload = () => res(fr.result as string)
      fr.onerror = () => rej(new Error('read'))
      fr.readAsDataURL(blob)
    })
  } catch {
    return url // 跨域读取失败则用直链，<img> 仍可显示
  }
}

// 把天气代码（WMO）映射为我们的标签
export function wmoToTag(code: number, temp: number): WeatherTag {
  if (code === 0 || code === 1) return temp >= 30 ? '炎热' : temp >= 22 ? '温暖' : '凉爽'
  if (code === 2 || code === 3) return temp >= 28 ? '炎热' : temp >= 20 ? '温暖' : '凉爽'
  if (code >= 45 && code <= 48) return '雪天'
  if (code >= 71 && code <= 77) return '雪天'
  if (code >= 85 && code <= 86) return '雪天'
  if (code >= 95) return '雨天'
  if (code >= 51 && code <= 67) return '雨天'
  if (code >= 80 && code <= 82) return '雨天'
  if (code >= 61 && code <= 67) return '雨天'
  return temp <= 8 ? '寒冷' : temp <= 16 ? '凉爽' : temp >= 30 ? '炎热' : '温暖'
}
