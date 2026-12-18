import { type Rules, type State } from './engine'

const income = (s: State) =>
  s.masters === 0 ? 0 : (s.spots * s.plays * s.rate * (s.share + (s.masters - 1) * 50)) / 100
export const music: Rules = {
  start: 460,
  pivot: 5,
  income,
  metrics: (s) => [
    ['已授權', s.spots + ' 店'],
    ['每店月播', s.plays + ' 次'],
    ['首曲分潤', s.share + '%'],
  ],
  formula: (s) =>
    '每首每月播 ' +
    s.spots +
    ' 店 × ' +
    s.plays +
    ' 次。每次 $' +
    s.rate +
    ' ×（首曲 ' +
    s.share +
    '%' +
    (s.masters > 1 ? ' + 第二首 50%' : '') +
    '）。本篇採虛構的店內播放合約。',
  scene(s, i) {
    const { spots: b, plays: n, masters: m } = s
    return [
      {
        title: '一台只剩八秒的錄音機',
        location: '頂樓加蓋',
        image: 1,
        text: '房租一萬二，帳戶四百六。你在超商上完大夜，翻到爸爸留下的舊錄音機。空白帶只剩八秒。窗外，末班車開走了。你按下紅鍵。',
        choices: [
          {
            label: '錄下列車進站的三個音',
            detail: '聽見輕快的開場',
            once: 0,
            change: { song: 1 },
            result: '你把進站聲彈成一段跳躍的旋律，取名叫《再一站》。',
          },
          {
            label: '哼一段爸爸以前的搖籃曲',
            detail: '聽見慢一點的旋律',
            once: 0,
            change: { song: 2 },
            result: '尾音有點啞。你決定留下來，取名叫《還醒著》。',
          },
        ],
      },
      {
        title: '有人願意付錢',
        location: '下班後的吧台',
        image: 0,
        text:
          '樓下咖啡店老闆聽完《' +
          (s.song === 1 ? '再一站' : '還醒著') +
          '》，把音量轉大。「我關門前放這首，客人會不會再點一杯？」他可以請你來彈，也可以付費播放錄音。',
        choices: [
          {
            label: '每週五來彈，先拿演出費',
            detail: '一次領 $2,400',
            once: 2400,
            change: { masters: 1, plays: 30 },
            result: '那晚客滿。下個星期，你還得再搬一次琴。',
          },
          {
            label: '給他錄音，每播一次收 $2',
            detail: '1 店每月播 30 次，試 1 個月',
            once: 0,
            change: { masters: 1, spots: 1, plays: 30 },
            time: 1,
            result: '你在超商補貨時，第一筆六十元版稅到了。',
          },
        ],
      },
      {
        title: '樓下開始有人跟著哼',
        location: '耳機裡的雜音',
        image: 0,
        text: '老闆把歌傳給了朋友。一邊是想要乾淨母帶的甜點店，一邊是要你現場彈兩晚的餐廳。白天還要補眠，你只能挑一邊。',
        choices: [
          {
            label: '租錄音室，做乾淨的版本',
            detail: '加 5 店，結算 2 個月',
            once: -400,
            change: { spots: b + 5 },
            time: 2,
            result: '五家甜點店都用同一個檔案。你只付了一次錄音費。',
          },
          {
            label: '背著琴跑兩晚',
            detail: '另領工錢，加 1 店，結算 2 個月',
            once: 1800,
            change: { spots: b + 1 },
            time: 2,
            result: '你背著琴淋了兩場雨，換來一個長期播放的客戶。',
          },
        ],
      },
      {
        title: '那首歌會自己去上班',
        location: '錄音桌',
        image: 1,
        text: '爸爸的錄音機壞了。你把八秒的檔案拖進新的資料夾，複製一次只花了不到一秒。這個月，你想讓誰多聽一次？',
        choices: [
          {
            label: '剪成開門和打烊兩個版本',
            detail: '每店月播加 30 次，跑 3 個月',
            once: -200,
            change: { plays: n + 30 },
            time: 3,
            result: '每天開門、打烊各一次。連你生日那天，音樂也照常響起。',
          },
          {
            label: '跑遍附近的唱片行',
            detail: '加 8 店，跑 3 個月',
            once: -400,
            change: { spots: b + 8 },
            time: 3,
            result: '第八間唱片行的店員跟你說，他在另一家店也聽過。',
          },
        ],
      },
      {
        title: '電梯上了二十七樓',
        location: '唱片公司',
        image: 2,
        text: '有人想把歌放進連鎖超商。製作人說：「你超商一小時的薪水，現在只要放幾次歌就有了。」她推過來一支筆，要你先談曝光。',
        choices: [
          {
            label: '拿試播費，先鋪 25 家店',
            detail: '另收 $3,000，跑 1 個月',
            once: 3000,
            change: { spots: b + 25 },
            time: 1,
            result: '試播費付掉了電費。正式合約，還有最後一頁。',
          },
          {
            label: '自己出錢，爭取 60 家店',
            detail: '加 60 店，跑 1 個月',
            once: -800,
            change: { spots: b + 60 },
            time: 1,
            result: '六十間店，同一個檔案。月結單第一次要滑好幾頁。',
          },
        ],
      },
      {
        title: '四萬八，還是以後？',
        location: '合約的最後一行',
        image: 2,
        text: '「這首歌的播放分潤，全買，四萬八。」剛好四個月房租。另一份是她負責發行抽兩成。你也可以自己收帳，只是她帶來的店會少十間。',
        choices: [
          {
            label: '收下四個月房租',
            detail: '這首歌永遠不再分潤',
            once: 48000,
            change: { share: 0 },
            result: '你簽名的手終於不抖了。以後這首歌響幾次，都有人替你收錢。',
          },
          {
            label: '請她發行，留下八成',
            detail: '保留所有通路',
            once: 0,
            change: { share: 80 },
            result: '製作人收走兩成。剩下的每一次播放，都還有你的份。',
          },
          {
            label: '自己發行，保留全部',
            detail: '少 10 店，保留 100%',
            once: 0,
            change: { spots: b - 10 },
            result: '你跑了十趟銀行，把每間店的匯款資料整理好。',
          },
        ],
      },
      {
        title: '叮咚，歡迎光臨',
        location: '以前上班的超商',
        image: 3,
        text: '你伸手拿牛奶，天花板突然響起那八秒。新來的店員邊補貨邊哼，連你彈錯的那個音都沒漏掉。總公司又加了四十家店。',
        choices: [
          {
            label: '站在冷藏櫃前聽完',
            detail: '加 40 店，過 2 個月',
            once: 0,
            change: { spots: b + 40 },
            time: 2,
            result: s.share
              ? '你付了牛奶錢。兩個月的版稅通知也到了。'
              : '你付了牛奶錢。那首歌就在頭頂，版稅卻是零。',
          },
          {
            label: '問店員要不要拍一支翻唱',
            detail: '付製作費，加 60 店，過 2 個月',
            once: -600,
            change: { spots: b + 60 },
            time: 2,
            result: '短片傳得比原曲更快。那個店員，現在也有人找他寫歌了。',
          },
        ],
      },
      {
        title: '第二首，輪到你出價',
        location: '同一張錄音桌',
        image: 0,
        text: '店員帶來一段自己寫的旋律，問你能不能出錄音費。你認得他攥著衣角的手。你現在有通路，終於也能坐在桌子的另一邊。',
        choices: [
          {
            label: '出資錄一首，跟他對半分',
            detail: '新歌每天一起播，自己分 50%',
            once: -2600,
            change: { masters: m + 1 },
            result: '錄音室裡第一次坐著兩個人。你把自己的合約攤開給他看。',
          },
          {
            label: '教他自己發行',
            detail: '他保留收益，你收教學費',
            once: 1500,
            result: '你收了一筆學費。他帶走了那張店家名單的副本。',
          },
        ],
      },
      {
        title: '十二月，整條街都是你的歌',
        location: '年度結算前',
        image: 3,
        text: '聖誕檔期要到了。一群人願意聽你現場彈一遍。還有一群人，你從來沒見過，卻在每個下班的晚上聽你的歌。',
        choices: [
          {
            label: '做節慶混音，增加播放',
            detail: '每店月播加 30 次，過 6 個月',
            once: -1500,
            change: { plays: n + 30 },
            time: 6,
            result: '六個月裡，你只做了一次混音。',
          },
          {
            label: '上台跑六場巡演',
            detail: '另領演出費，過 6 個月',
            once: 18000,
            time: 6,
            result: '六次謝幕，六筆演出費。台下有人帶著那台同款錄音機。',
          },
        ],
      },
      {
        title: '如果安靜一年',
        location: '台北的屋頂',
        image: 0,
        text: '爸問你：「如果從明天開始，一年都不寫歌呢？」你拿出剛收到的續約單，試著給他一個答案。',
        choices: [
          {
            label: '維持授權，讓錄音繼續唱',
            detail: '結算 12 個月',
            once: 0,
            time: 12,
            result: '沒有新歌的一年過去了。你把十二張對帳單交給爸爸。',
          },
          {
            label: '出錢把歌帶到另外 30 家店',
            detail: '加 30 店，結算 12 個月',
            once: -8000,
            change: { spots: b + 30 },
            time: 12,
            result: '你花了八千元，把同一段旋律送到了更遠的地方。',
          },
        ],
      },
    ][i]
  },
  end: (s) => ({
    title: income(s) >= 12000 ? '八秒鐘，租下一整年' : s.share === 0 ? '熟悉的陌生歌' : '第一張版稅單',
    image: 4,
    text:
      '舞台下幾千個人哼起《' +
      (s.song === 1 ? '再一站' : '還醒著') +
      '》。' +
      (s.share
        ? '以前要揹著琴去的地方，現在一段錄音自己就能抵達。'
        : '你仍是它的作者，只是那張四萬八的支票，買走了這首歌往後的每一次入帳。') +
      (s.masters > 1 ? '第二首歌的另一半，匯給了當年的店員。' : ''),
  }),
}
