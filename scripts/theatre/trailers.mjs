// Run score.py first and serve the app at localhost:5188. Each frame is
// deterministic so render speed never changes the timing of picture or music.
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { readFileSync, mkdirSync } from 'node:fs'
import { Buffer } from 'node:buffer'
import process from 'node:process'

const films = {
  dawn: {
    color: '#ffbf59',
    title: '今天不開店',
    place: '萬華   04:17',
    no: '01',
    hook: '媽的鬧鐘，響了二十年。',
    question: '明天，能不能讓她多睡一點？',
    opening: '我賣了九十份蛋餅。',
    amount: '$900',
    unit: '站了一早上的煎台',
    path: [0, 0],
    pick: 0,
    heading: '一台機器，兩家早餐店。',
    nodes: ['和麵', '壓餅', '出貨'],
    money: 400,
    result: '每一天的淨利',
    twist: '第一次，我們拉下了鐵門。',
    punch: '錢卻還在進來。',
    image: 4,
  },
  relay: {
    color: '#55eadc',
    title: '最後一公里',
    place: '信義   21:46',
    no: '02',
    hook: '同一條巷子，我跑了六趟。',
    question: '能不能有人，把這些單接在一起？',
    opening: '一晚跑到油表亮了。',
    amount: '$45',
    unit: '每送完一單',
    path: [0, 0, 1],
    pick: 0,
    heading: '三個人，同一張路線圖。',
    nodes: ['店家', '併單', '車隊'],
    money: 216,
    result: '每晚的排單費',
    twist: '他能讓車隊一夜跨區。',
    punch: '代價，是你四成的股份。',
    image: 2,
  },
  echo: {
    color: '#ff9fb7',
    title: '副歌八秒',
    place: '北投   17:32',
    no: '03',
    hook: '那八秒，是我寫的。',
    question: '為什麼每家超商都在放？',
    opening: '房租，明天到期。',
    amount: '$460',
    unit: '大夜班後的帳戶餘額',
    path: [0, 1, 0, 1, 1],
    pick: 1,
    heading: '同一段旋律，同時在 74 間店。',
    nodes: ['母帶', '授權', '播放'],
    money: 3552,
    result: '每月八成版稅',
    twist: '四萬八，買斷一首歌。',
    punch: '如果它紅了十年呢？',
    image: 4,
  },
}
function animator({ id, f, images, box }) {
  const canvas = document.createElement('canvas')
  const w = (canvas.width = 1280),
    h = (canvas.height = 720)
  const c = canvas.getContext('2d', { alpha: false })
  const cream = '#fffbef',
    ink = '#080e1b',
    accent = f.color
  const clamp = (x) => Math.min(1, Math.max(0, x))
  const ease = (x) => 1 - (1 - clamp(x)) ** 3
  function rect(x, y, w, h, color) {
    c.fillStyle = color
    c.fillRect(x, y, w, h)
  }
  function disc(x, y, r, color) {
    c.fillStyle = color
    c.beginPath()
    c.arc(x, y, r, 0, Math.PI * 2)
    c.fill()
  }
  function text(str, x, y, size, color = cream, align = 'center', serif = false) {
    c.font = 'bold ' + size + 'px "' + (serif ? 'Noto Serif CJK TC' : 'Noto Sans CJK TC') + '",sans-serif'
    c.textAlign = align
    c.fillStyle = color
    c.fillText(str, x, y)
  }
  function line(str, y, size, t, color = cream) {
    c.save()
    const u = ease(t * 2.2)
    c.globalAlpha = u
    c.shadowColor = '#0009'
    c.shadowBlur = 20
    text(str, 640, y + 42 * (1 - u), size, color, 'center', true)
    c.restore()
  }
  const imgs = images.map((src) => {
    const im = new Image()
    im.src = src
    return im
  })
  function scene(num) {
    const im = imgs[num ? 1 : 0],
      x = (num - 1) % 2,
      y = Math.floor((num - 1) / 2)
    if (!num) c.drawImage(im, 0, 0, w, h)
    else
      c.drawImage(
        im,
        ((x + 0.02) * im.width) / 2,
        ((y + 0.02) * im.height) / 2,
        im.width * 0.48,
        im.height * 0.48,
        0,
        0,
        w,
        h,
      )
  }
  function atmosphere(t) {
    for (let i = 0; i < 115; i++) {
      let x = (i * 275.647 + t * ((i % 6) + 2)) % 1300,
        y = (7200 + i * 39.8 + t * (id === 'relay' ? 606 : -17) * (1 + (i % 4) * 0.2)) % 720
      if (id === 'relay') for (let j = 0; j < 4; j++) rect(x - j, y + 4 * j, 1.7, 5, '#b4deff66')
      else rect(x, y, (i % 4) + 1, (i % 4) + 1, '#fff4ce92')
    }
  }
  function shade() {
    const dim = c.createLinearGradient(0, 0, 0, h)
    dim.addColorStop(0, '#02051965')
    dim.addColorStop(0.3, '#05041605')
    dim.addColorStop(1, '#040618f9')
    rect(0, 0, w, h, dim)
  }
  function badge(textValue) {
    rect(58, 48, 6, 25, accent)
    text(textValue, 78, 69, 20, cream, 'left')
  }
  function render(t) {
    c.globalAlpha = 1
    rect(0, 0, w, h, ink)
    if (t < 4) {
      scene(id === 'echo' ? 3 : 1)
      atmosphere(t)
      shade()
      badge('台北  ／  ' + f.place)
      line(f.hook, 538, 59, t)
      line(f.question, 625, 42, t - 1.42, accent)
    } else if (t < 8) {
      const u = t - 4
      scene(0)
      atmosphere(t)
      const g = c.createLinearGradient(0, 0, w, 0)
      g.addColorStop(0, '#080c19f8')
      g.addColorStop(0.76, '#080c1911')
      rect(0, 0, w, h, g)
      badge(f.place)
      text(f.opening, 74, 294, 44, cream, 'left', true)
      text(f.amount, 70, 426 + 44 * (1 - ease(u * 2)), 120, accent, 'left')
      text(f.unit, 80, 492, 30, cream, 'left')
      rect(78, 535, 410 * ease(u * 0.75), 4, accent)
    } else if (t < 13) {
      const before = t < 10.5
      c.drawImage(imgs[before ? 2 : 3], 0, 0, w, h)
      const u = t - 8
      if (before) {
        const { x, y, width, height } = box
        c.fillStyle = '#0207158c'
        c.beginPath()
        c.rect(0, 0, w, h)
        c.rect(x, y, width, height)
        c.save()
        c.globalAlpha = ease(u - 1.05)
        c.fill('evenodd')
        c.strokeStyle = accent
        c.lineWidth = 3
        c.strokeRect(x, y, width, height)
        c.restore()
        const px = x + width * 0.74 + 120 * (1 - ease(u / 2)),
          py = y + height * 0.6 - 250 * (1 - ease(u / 2))
        disc(px, py, 21 + Math.sin(u * 6) * 3, accent + '66')
        disc(px, py, 11, 'white')
      } else {
        c.save()
        c.globalAlpha = 1 - clamp((u - 2.5) * 1.5)
        c.strokeStyle = accent
        c.lineWidth = 6
        c.beginPath()
        c.arc(box.x + box.width * 0.74, box.y + box.height * 0.6, 10 + (u - 2.5) * 145, 0, 7)
        c.stroke()
        c.restore()
      }
    } else if (t < 19) {
      const u = t - 13
      scene(id === 'echo' ? 0 : 3)
      rect(0, 0, w, h, '#080c1acc')
      line(f.heading, 145, 53, u)
      for (let j = 0; j < 3; j++) {
        const x = 250 + j * 390,
          k = ease((u - j * 0.32 - 0.3) * 2)
        if (j < 2) {
          rect(x, 325, 390, 3, '#ffffff4a')
          for (let m = 0; m < 4; m++) disc(x + ((u * 0.46 + m * 0.25) % 1) * 390, 326, 6, accent)
        }
        disc(x, 326, 86 * k, accent)
        disc(x, 326, 82 * k, ink)
        if (k > 0.85) text(f.nodes[j], x, 338, 35)
      }
      const v = clamp((u - 1.4) / 2.5)
      text('$' + Math.round(f.money * ease(v)).toLocaleString('en-US'), 640, 564, 104, accent)
      text(f.result, 640, 630, 28)
    } else if (t < 25) {
      const u = t - 19
      scene(f.image)
      shade()
      line(f.twist, 533, 56, u)
      line(f.punch, 622, 60, u - 2, accent)
      rect(0, 0, w, h, 'rgba(5,7,17,' + clamp(u - 5) + ')')
    } else {
      const u = t - 25
      scene(0)
      atmosphere(t)
      shade()
      rect(0, 0, w, h, '#05091977')
      line('現 金 流 劇 場    ／    ' + f.no, 245, 26, u, accent)
      line(f.title, 408, 128, u - 0.25)
      rect(495, 457, 290 * ease(u - 0.52), 4, accent)
      line('十次選擇，換你決定。', 538, 34, u - 0.85, accent)
      text('owenlu0125.github.io/cashflow-game/' + id + '/', 640, 651, 24)
    }
    for (const cut of [4, 8, 10.5, 13, 19, 25]) {
      if (t >= cut && t - cut < 0.2) rect(0, 0, w, h, 'rgba(255,239,209,' + (0.5 - (t - cut) * 2.5) + ')')
    }
    rect(0, h - 5, (w * t) / 30, 5, accent)
    return canvas.toDataURL('image/jpeg', 0.94).split(',')[1]
  }
  return Promise.all(imgs.map((im) => im.decode())).then(() => {
    window.render = render
  })
}
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' })
mkdirSync('public/films', { recursive: true })
try {
  for (const [id, f] of Object.entries(films)) {
    if (process.argv[2] && process.argv[2] !== id) continue
    const p = await browser.newPage({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' })
    await p.goto('http://127.0.0.1:5188/' + id + '/')
    await p.locator('.launch .primary').click()
    const buttons = p.locator('.decisions button')
    for (const pick of f.path) await buttons.nth(pick).click()
    const images = ['cover', 'scenes'].map(
      (file) => 'data:image/png;base64,' + readFileSync(id + '/' + file + '.png', 'base64'),
    )
    const box = await buttons.nth(f.pick).boundingBox()
    for (const click of [false, true]) {
      if (click) await buttons.nth(f.pick).click()
      await p.waitForTimeout(350)
      images.push('data:image/png;base64,' + (await p.screenshot()).toString('base64'))
    }
    await p.goto('about:blank')
    await p.evaluate(animator, { id, f, images, box })
    const proc = spawn(
      'ffmpeg',
      [
        '-hide_banner',
        '-loglevel',
        'error',
        '-y',
        '-f',
        'image2pipe',
        '-framerate',
        '25',
        '-vcodec',
        'mjpeg',
        '-i',
        '-',
        '-i',
        '/tmp/cq-films/' + id + '.wav',
        '-c:v',
        'libx264',
        '-threads',
        '3',
        '-preset',
        'veryfast',
        '-crf',
        '18',
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-b:a',
        '160k',
        '-t',
        '30',
        '-movflags',
        '+faststart',
        'public/films/' + id + '.mp4',
      ],
      { stdio: ['pipe', 'ignore', 'inherit'] },
    )
    const done = once(proc, 'close')
    for (let i = 0; i < 750; i++) {
      const data = await p.evaluate((t) => window.render(t), i / 25)
      if (!proc.stdin.write(Buffer.from(data, 'base64'))) await once(proc.stdin, 'drain')
    }
    proc.stdin.end()
    if ((await done)[0]) throw Error('encoding failed')
    console.log(id, 'encoded')
    await p.close()
  }
} finally {
  await browser.close()
}
