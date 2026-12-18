import { money, type Rules, type State } from './engine'

const served = (s: State) => Math.min(s.presses * 2, s.clients)
const income = (s: State) => served(s) * s.price - s.rent
export const breakfast: Rules = {
  start: 320,
  pivot: 6,
  income,
  metrics: (s) => [
    ['壓餅機', s.presses + ' 台'],
    ['供貨', served(s) + ' / ' + s.clients + ' 店'],
    ['每店淨利', money(s.price)],
  ],
  formula: (s) =>
    '一台壓餅機供兩家。每天實供 ' +
    served(s) +
    ' 家 × ' +
    money(s.price) +
    '（已扣食材與人事）− 場租 ' +
    money(s.rent) +
    '。未排入的店在候補。',
  scene(s, i) {
    const { presses: p, clients: c } = s
    const add = Math.min(p * 2 - c, 2)
    return [
      {
        title: '又是四點十七分',
        location: '家裡的鬧鐘',
        image: 1,
        text: '鬧鐘響了三次。媽的右手貼著藥布，連牙膏都擠不動，卻還在找圍裙。「你去上早班，今天我可以。」抽屜裡，只剩三百二十塊。',
        choices: [
          {
            label: '替她站一早上的煎台',
            detail: '留下今天的利潤',
            once: 900,
            result: '煎了九十份。收攤時，你才發現她從來沒空吃早餐。',
          },
          {
            label: '只做熟客的預訂單',
            detail: '提早陪她去復健',
            once: 540,
            change: { clients: 1 },
            result: '復健室隔壁的店長問，你們家的餅皮能不能單賣？第一家店願意等。',
          },
        ],
      },
      {
        title: '一張皮，兩個人搶',
        location: '早餐攤',
        image: 0,
        text: '隔壁阿姨拿著你家的餅皮，往自家煎台一攤。客人照樣排隊。「你每天給我一疊，我自己煎。你們不用再站在這裡。」',
        choices: [
          {
            label: '試做一週的批發樣品',
            detail: '多接 2 家店',
            once: -200,
            change: { clients: c + 2 },
            result: '兩家店簽了名。第一張訂單壓在冰箱的磁鐵下面。',
          },
          {
            label: '先收一家店的試吃會工錢',
            detail: '多接 1 家店',
            once: 300,
            change: { clients: c + 1 },
            result: '一場試吃會換來第一份長約，錢還得等開始交貨。',
          },
        ],
      },
      {
        title: '它壓得比你還圓',
        location: '二手設備行',
        image: 2,
        text: '鐵架上有台二手壓餅機。老闆把一團麵塞進去，一眨眼就是一張餅皮。社區廚房願意代工，一台每天最多供兩家，工錢從貨款裡扣。',
        choices: [
          {
            label: '把二手機搬回來',
            detail: '買 1 台，沒有日租',
            once: -650,
            change: { presses: 1 },
            time: 1,
            result: '按下開關，第一筆沒站煎台的錢入帳了。',
          },
          {
            label: '先租機器和場地',
            detail: '1 台，每天扣 $80',
            once: 0,
            change: { presses: 1, rent: 80 },
            time: 1,
            result: '現金留在手上了。機器每天轉，租金也每天扣。',
          },
        ],
      },
      {
        title: '鐵門沒開，手機卻響了',
        location: '第一次週結',
        image: 2,
        text: '星期天，你睡到早餐店都打烊。手機跳出代工廚房的對帳單。媽盯著那行數字，先問了一句：「他們是不是匯錯人？」',
        choices: [
          {
            label: '把這週的錢留下',
            detail: '照常供貨 6 天',
            once: 0,
            time: 6,
            result: '六張送貨單，六次入帳。連你睡過頭的那天也算。',
          },
          {
            label: '改用耐凍麵粉',
            detail: '每店每天多賺 $40，跑 6 天',
            once: -400,
            time: 6,
            change: { price: 240 },
            result: '退貨少了。省下的四十塊，往後每一家店都有。',
          },
        ],
      },
      {
        title: '冰箱上的磁鐵不夠了',
        location: '巷口試吃會',
        image: 0,
        text: '附近有人照抄你家的包裝。阿姨說：「你要送得出來，我明天就幫你介紹客人。」你看了看訂單，又看了看已經發燙的機器。',
        choices: [
          {
            label: '再買兩台機器',
            detail: '產能多 4 家，結算 3 天',
            once: -1400,
            time: 3,
            change: { presses: p + 2 },
            result: '新機器到貨了。還沒有訂單的那幾台，安靜得讓人心慌。',
          },
          {
            label: '先去敲三家店的門',
            detail: '多接 3 家，結算 3 天',
            once: 0,
            time: 3,
            change: { clients: c + 3 },
            result: '簽回三張單。排不到機器的那幾家，只能先等。',
          },
        ],
      },
      {
        title: add > 0 ? '空機器不會吐錢' : '訂單排到下週',
        location: '配貨桌',
        image: 3,
        text:
          add > 0
            ? '廚房把空著的機器蓋上白布。你突然明白，買得再多，也得有人願意吃。市場裡有幾間小店在等你開價。'
            : '阿姨等不及了，傳來一張別家廠商的名片。你得想辦法讓訂單和機器一起長大。',
        choices: [
          {
            label: '簽下市場的四家店',
            detail: '加 4 店，結算 5 天',
            once: -400,
            time: 5,
            change: { clients: c + 4 },
            result: '市場裡四家早餐店的蛋餅，現在都用同一張皮。',
          },
          {
            label: '買兩台翻修機',
            detail: '加 2 台，結算 5 天',
            once: -1100,
            time: 5,
            change: { presses: p + 2 },
            result: '一批麵下去，過去得揉一整天的量，午休前就交完了。',
          },
          {
            label: '慢慢做，添一台再簽兩家',
            detail: '加 1 台、2 店，結算 5 天',
            once: -850,
            time: 5,
            change: { presses: p + 1, clients: c + 2 },
            result: '這次你把新機器的到貨日，填成新店的第一個交貨日。',
          },
        ],
      },
      {
        title: '那張配方，有人要買',
        location: '合作社辦公室',
        image: 3,
        text: '連鎖超市開了一張四千元的支票，想買斷冷凍版配方。也可以讓他們按供貨店數固定分潤。反正廠房和通路都是他們的，原本的早餐店生意照做。',
        choices: [
          {
            label: '拿配方簽約金',
            detail: '一次收清，之後不再分',
            once: 4000,
            result: '支票兌現。超市未來賣出多少包，都不會再匯款。',
          },
          {
            label: '保留冷凍版分潤',
            detail: '每家供貨店每天另分 $60',
            once: 0,
            change: { price: s.price + 60 },
            result: '超市按你的供貨店數計算授權費，每天一起匯進來。',
          },
        ],
      },
      {
        title: '把一週的利潤花掉',
        location: '第二間代工廚房',
        image: 3,
        text: '新廚房門口排了兩輛貨車。媽把存摺還給你。「要不要再做大一點，你決定。記得，這些錢裡有我好幾年的起床氣。」',
        choices: [
          {
            label: '用盈餘開第二條線',
            detail: '加 2 台、4 店，跑 10 天',
            once: -2100,
            time: 10,
            change: { presses: p + 2, clients: c + 4 },
            result: '第一條線賺的錢，買下了第二條線。',
          },
          {
            label: '讓廚房先出設備',
            detail: '加 2 台、4 店，日租加 $260，跑 10 天',
            once: 0,
            time: 10,
            change: { presses: p + 2, clients: c + 4, rent: s.rent + 260 },
            result: '沒有動用存款。每天的帳上多了一筆固定租金。',
          },
          {
            label: '維持原來的規模',
            detail: '照常出貨 10 天',
            once: 0,
            time: 10,
            result: '你第一次留下一筆夠應急的錢。',
          },
        ],
      },
      {
        title: '電話那頭是小葳',
        location: '凌晨五點',
        image: 2,
        text: '負責壓皮的小葳手腕也貼著藥布。她說自己一個人顧不過來。你看見二十年前的媽，站在同一個位置。',
        choices: [
          {
            label: '補一個輪班的人',
            detail: '每店少賺 $30，保住訂單',
            once: 0,
            change: { price: s.price - 30 },
            result: '你們排好輪班表。下個星期，小葳也有自己的週末。',
          },
          {
            label: '減量，讓她準時下班',
            detail: '把 2 家店轉給同業',
            once: 0,
            change: { clients: Math.max(1, c - 2) },
            result: '你親自打了兩通道歉電話。小葳收工時，天還亮著。',
          },
        ],
      },
      {
        title: '明天，鬧鐘要響嗎？',
        location: '母親節前夕',
        image: 1,
        text: '你翻出一張褪色的車票。媽說過想去看太平洋，說了二十年。明天的餅皮已經排程，你第一次有得選。',
        choices: [
          {
            label: '買兩張車票，關掉鬧鐘',
            detail: '放假 14 天，照常收貨款',
            once: -800,
            change: { vacation: true },
            time: 14,
            result: '海浪聲蓋過了第一聲入帳通知。',
          },
          {
            label: '接一筆團膳，自己站煎台',
            detail: '再忙 14 天，另領工錢',
            once: 12600,
            time: 14,
            result: '你賺了一筆工錢。那張車票，又放回了抽屜。',
          },
        ],
      },
    ][i]
  },
  end: (s) => ({
    title: s.vacation ? '今天，換海叫你起床' : income(s) >= 1200 ? '下週，真的可以休息' : '鐵門後的新收入',
    image: s.vacation ? 4 : 0,
    text:
      '從前鐵門一拉下，收入就歸零。現在 ' +
      s.presses +
      ' 台機器替 ' +
      served(s) +
      ' 間店供貨。媽拿著存摺算了半天，最後問的卻是：「所以，下個星期日呢？」',
  }),
}
