import { type Rules, type State } from './engine'

const orders = (s: State) => Math.min(s.shops * 6, s.riders * s.batch * 3)
const income = (s: State) => Math.floor((orders(s) * s.fee * s.share) / 100)
export const delivery: Rules = {
  start: 85,
  pivot: 6,
  income,
  metrics: (s) => [
    ['店家', s.shops + ' 間'],
    ['車隊', s.riders + ' 人'],
    ['你的股權', s.share + '%'],
  ],
  formula: (s) =>
    '每店 6 單，每人 3 趟、每趟 ' +
    s.batch +
    ' 單。兩邊取少，今晚能送 ' +
    orders(s) +
    ' 單。每單扣完車資留 $' +
    s.fee +
    '，你拿 ' +
    s.share +
    '%（元以下捨去）。',
  scene(s, i) {
    const { shops: b, riders: r, batch: k } = s
    return [
      {
        title: '你又來了？',
        location: '松仁路的雨',
        image: 1,
        text: '警衛看著你滴水的雨衣，忍不住笑出來。這是今晚第六趟，同一棟辦公樓，同一間麵店。送一單四十五元，油表已經亮紅燈。',
        choices: [
          {
            label: '問警衛，大家幾點叫宵夜',
            detail: '跑完這單，認識 1 家店',
            once: 45,
            change: { shops: 1 },
            result: '警衛拉你進了群組。麵店老闆只問：「你能一次送六碗嗎？」',
          },
          {
            label: '把最後四趟跑完',
            detail: '先攢一筆油錢',
            once: 180,
            result: '四趟樓梯，四聲電梯鈴。你在收據背面畫出同一條線。',
          },
        ],
      },
      {
        title: '兩張椅子，一張地圖',
        location: '超商窗邊',
        image: 2,
        text: '阿凱的機車又泡水了。他把便當擺在你的泡麵旁，說他每晚有三趟空車回程。「你找得到順路的單，我就幫你帶。」',
        choices: [
          {
            label: '拉兩家店一起試送',
            detail: '店家 +2，阿凱入隊',
            once: -80,
            change: { riders: 1, shops: b + 2 },
            time: 1,
            result: '你沒騎車。阿凱回家路上多賺了車資，你收到第一筆排單費。',
          },
          {
            label: '請阿凱找另外兩個騎手',
            detail: '車隊 +3，店家 +1',
            once: -110,
            change: { riders: 3, shops: b + 1 },
            time: 1,
            result: '三台車等在巷口。訂單只有一間店那麼多。',
          },
        ],
      },
      {
        title: '地圖上少了哪一邊？',
        location: '手繪調度圖',
        image: 2,
        text: '每家店一晚給六單，每個人能跑三趟，每趟裝兩單。車多了會空等，店多了湯會涼。接下來三晚，你決定把力氣花在哪裡？',
        choices: [
          {
            label: '跑店家，談兩份長約',
            detail: '加 2 店，排 3 晚',
            once: -90,
            change: { shops: b + 2 },
            time: 3,
            result: '你把店貼上地圖，阿凱開始拿尺量距離。',
          },
          {
            label: '找兩個順路的夜班騎手',
            detail: '加 2 人，排 3 晚',
            once: -90,
            change: { riders: r + 2 },
            time: 3,
            result: '兩個夜班保全下班後願意接單，還教你走地下道。',
          },
        ],
      },
      {
        title: '九點整，六碗一起起鍋',
        location: '麵店後門',
        image: 0,
        text: '老闆有個主意，請同棟樓的客人湊整點下單。這樣就能裝大箱，只是第一批保溫箱要你出錢。另一邊，外送平台又在發雨天獎金。',
        choices: [
          {
            label: '買大箱，合併路線',
            detail: '每趟裝 4 單，試跑 5 晚',
            once: -240,
            change: { batch: 4 },
            time: 5,
            result: '同一條路，現在一次可以多載兩份晚餐。',
          },
          {
            label: '自己去跑獎金單',
            detail: '另領工錢，車隊照跑 5 晚',
            once: 600,
            time: 5,
            result: '你在雨裡搶獎金時，車隊的排單費也一筆筆匯進來。',
          },
        ],
      },
      {
        title: '整條街都在等你回訊息',
        location: '第一張班表',
        image: 3,
        text: '隔壁商圈想加入。群組裡的紅點比雨滴還密。阿凱說你一晚回三百次「收到」，不如自己弄個大家都看得見的排班表。',
        choices: [
          {
            label: '做共享班表，開新區',
            detail: '加 5 店、3 人，跑 4 晚',
            once: -500,
            change: { shops: b + 5, riders: r + 3 },
            time: 4,
            result: '第一張自己配對成功的訂單跳出來。那一刻你正在刷牙。',
          },
          {
            label: '先讓店家自己揪團',
            detail: '加 4 店，跑 4 晚',
            once: 0,
            change: { shops: b + 4 },
            time: 4,
            result: '四個店家都來了，尖峰時段的車位卻一搶而空。',
          },
          {
            label: '付介紹費，補足騎手',
            detail: '加 4 人，跑 4 晚',
            once: -300,
            change: { riders: r + 4 },
            time: 4,
            result: '車隊一下多了四個人。你得想辦法讓每個人都接到單。',
          },
        ],
      },
      {
        title: '十二塊的分法',
        location: '便利商店例會',
        image: 2,
        text: '阿凱把安全帽放在桌上。「這條線越來越值錢，兄弟們淋的雨可沒變少。」每單扣完車資還有十二元。你決定以後怎麼分？',
        choices: [
          {
            label: '每單多分騎手 $3',
            detail: '每單留 $9，再來 5 人',
            once: 0,
            change: { fee: 9, riders: r + 5 },
            result: '阿凱轉傳了新分法，一個晚上就有五個人來報名。',
          },
          {
            label: '維持原價，替店家攬客',
            detail: '每單留 $12，再來 3 店',
            once: -180,
            change: { shops: b + 3 },
            result: '你發了三百張傳單，換回三家店的長約。',
          },
        ],
      },
      {
        title: '雨衣換西裝的晚上',
        location: '第十八樓',
        image: 3,
        text: '投資人指著地圖上的空白區域：「我帶十家店、五台車進來。給我四成，以後每一單我都分。」阿凱在桌下踢了你一下。',
        choices: [
          {
            label: '簽約，今晚跨區',
            detail: '加 10 店、5 人，保留 60%',
            once: 0,
            change: { shops: b + 10, riders: r + 5, share: 60 },
            time: 7,
            result: '新區一口氣亮了起來。七晚後，你第一次在帳上看見別人的名字。',
          },
          {
            label: '婉拒，自己再跑一區',
            detail: '加 2 店、2 人，保留 100%',
            once: 0,
            change: { shops: b + 2, riders: r + 2 },
            time: 7,
            result: '你們自己敲門。七晚才多兩家店，所有排單費仍歸你。',
          },
        ],
      },
      {
        title: '橋斷了一條線',
        location: '颱風過後',
        image: 1,
        text: '橋面封閉，對岸四家店送不到。阿凱傳來一張老照片，照片裡的警衛正在地下街開門。你手上有一週的盈餘，夠不夠重新接起來？',
        choices: [
          {
            label: '租地下街轉運點',
            detail: '保住店家，每趟再多裝 1 單',
            once: -950,
            change: { batch: k + 1 },
            result: '大家在地下街交接，不用再多繞那五公里。',
          },
          {
            label: '暫時退出對岸',
            detail: '少 4 家店，保留現金',
            once: 0,
            change: { shops: Math.max(1, b - 4) },
            result: '地圖上少了一塊，你們在河的這邊繼續。',
          },
        ],
      },
      {
        title: '三個路口，同時開綠燈',
        location: '第二座橋',
        image: 3,
        text: '現在你有一筆錢，可以買大樓的固定配送權，也可以讓車隊帶徒弟。阿凱把地圖推過來：「你看，哪裡在塞？」',
        choices: [
          {
            label: '包下園區的晚餐單',
            detail: '加 12 店，結算 7 晚',
            once: -1400,
            change: { shops: b + 12 },
            time: 7,
            result: '新店家的單子把螢幕擠得滿滿的。',
          },
          {
            label: '出培訓費，擴充車隊',
            detail: '加 8 人，結算 7 晚',
            once: -1200,
            change: { riders: r + 8 },
            time: 7,
            result: '第一批新人已經會自己帶路了。',
          },
          {
            label: '跟鄰區互相調車',
            detail: '加 5 店、4 人，結算 7 晚',
            once: 0,
            change: { shops: b + 5, riders: r + 4 },
            time: 7,
            result: '你們交換了兩張手繪地圖。原來空車回程剛好可以送對方的單。',
          },
        ],
      },
      {
        title: '今晚，不接單',
        location: '松仁路口',
        image: 0,
        text: '那位警衛還在。他指著空空的後座：「今天沒生意喔？」手機上，一條又一條路線亮了起來。你忽然想起那六碗麵。',
        choices: [
          {
            label: '請大家吃宵夜',
            detail: '花 $600，收 30 晚分帳',
            once: -600,
            time: 30,
            result: '你坐在騎樓下吃了一碗還熱著的麵。',
          },
          {
            label: '把最後一區交給阿凱',
            detail: '加 3 店、2 人，每單再分他 $1，跑 30 晚',
            once: 0,
            change: { shops: b + 3, riders: r + 2, fee: s.fee - 1 },
            time: 30,
            result: '阿凱接過了班表。這次，是他叫你早點回家。',
          },
        ],
      },
    ][i]
  },
  end: (s) => ({
    title: income(s) >= 1000 ? '整座城市替你順路' : '巷子裡的小車隊',
    image: 4,
    text:
      '今晚你騎了零公里，' +
      s.riders +
      ' 個人一起送完 ' +
      orders(s) +
      ' 份晚餐。' +
      (s.share < 100 ? '地圖擴大了，匯給你的卻只有六成。' : '你留下了全部股權，也自己扛過每一場雨。') +
      '警衛終於存下你的名字，備註是「叫車找他」。',
  }),
}
