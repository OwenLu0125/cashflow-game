import { revenge as R } from '../game/engine'
import type { Course, Lesson } from './course'

function lesson(path: number[]): Lesson {
  // The first action just turns the page. The next five use real story choices.
  let state = R.initial()
  for (const index of path.slice(1)) state = R.choose(state, index)
  const scene = R.story(state)
  const action = (index: number, summary?: string) => {
    const choice = scene.choices[index]
    return { index, label: summary ?? choice.label + '  ·  ' + R.terms(choice) }
  }
  const cash: [string,string] = ['可用資金', R.money(state.cash)]
  const allies: [string,string] = ['盟友', state.allies+' 位']
  const profit: [string,string] = ['每月淨利', R.money(state.profit)]
  const stake: [string,string] = ['我的持股', state.stake+'%']
  switch (path.length) {
    case 0: return {
      title: '你只有一張取車單',
      text: '周少把車鑰匙扔給你。八年後，你要拿下周家四間公司，還得保住自己的過半股權。先試讀一幕，按「下一頁」翻頁。',
      facts: [cash, profit, stake], actions: ['下一頁 ›'],
    }
    case 1: return {
      title: '八百元，還是一個人情？',
      text: '周少塞給你小費。看選項旁的代價再選。按下就會進下一幕，正式遊戲會自動存檔。螢幕較小時先按「查看選項」。',
      facts: [cash, allies], actions: [action(0), action(1)],
    }
    case 2: return {
      title: '三百份早餐，明早六點交',
      text: (path[1] === 0 ? '八百元進了口袋。' : '泊車員阿凱留下了電話，你多了一位盟友。') +
        '阿哲接到大單，今晚找兩家早餐店幫忙。這筆錢只收一次，交到的朋友以後還能幫你出價。',
      facts: [cash, allies], actions: [action(1)],
    }
    case 3: return {
      title: '工地主任想長期訂餐',
      text: '早餐錢已入帳。現在談長約，選項的「月利」會改變每月淨利。要多跑幾趟，還是讓工頭幫你揪團？',
      facts: [cash, profit, allies], actions: [
        action(0, '全接  ·  '+R.terms(scene.choices[0])),
        action(1, '揪團  ·  '+R.terms(scene.choices[1])),
      ],
    }
    case 4: return {
      title: '經過一年，錢怎麼算？',
      text: '阿哲提議晚上加賣滷味。這一幕會經過一年，先加上新月利，再把更新後的每月淨利領 12 次。試試看。',
      facts: [cash, profit], actions: [action(1)],
    }
    case 5: return {
      title: '第一場收購戰',
      text: '一年的淨利到帳了。這次練兩種買法，自己出錢保住持股，或請金主出錢、讓他分走母公司股份。選一種簽約。',
      facts: [['全年賺進', R.money(R.history(state).at(-1)!.earned)], cash, stake],
      actions: [
        action(0, '現金收購  ·  '+R.money(scene.choices[0].effect.cash!)),
        action(2, '找金主  ·  讓出 '+scene.choices[2].effect.sell+'% 持股'),
      ],
    }
    default: return {
      title: '第一塊招牌到手了',
      text: (state.stake === 100 ? '付了收購款，母公司仍全是你的。' : '你保留了現金，金主拿走了母公司 12% 的股份。') +
        '正式遊戲有 21 次決定。想查哪家公司已經到手，或回看上一筆交易，按「收購紀錄」。',
      facts: [[R.names[0], '已收購'], cash, stake], actions: [],
    }
  }
}

export const revenge: Course = {
  id: 'revenge', name: '惡意收購', steps: 7, lesson,
  intro: '從第一筆小費開始，試著拿下第一間公司。',
  topics: [
    ['怎麼贏？', '八年、21 次決定。目標是收購周家四間公司，並讓自己在逆流集團的持股超過 50%。', '按「收購紀錄」看集團總覽。公司買得多，也要留意誰掌握母公司。'],
    ['這一幕要做什麼？', '用上一頁、下一頁讀完劇情，再看按鈕上的條件和收益。小螢幕按「查看選項」展開決策。', '翻頁不花時間。選定就會存檔並進入下一幕，上一個選擇的結果會出現在新場景。'],
    ['現金和月利差在哪？', '「可用資金」是現在能花的錢。單寫金額只收付一次。「月利」改變每月淨利，等經過一年才會累積入帳。', '本來月賺 2 萬，選了月利加 1 萬且經過一年，這次就領 3 萬 × 12，共 36 萬。'],
    ['為什麼按鈕是灰的？', '收購可能要求現金或盟友。灰色選項會寫還差多少。盟友夠多就能一起出價，合作後人數不會減少。', '比較其他買法，或先放過這家公司。後面還有機會補買一家。'],
    ['金主出錢划算嗎？', '用現金買，母公司持股維持不變。請金主出錢，你會讓出一部分逆流集團的股份。', '持股 60% 再讓出 12%，就只剩 48%。即使收購成功，你也會失去控制權。'],
    ['怎麼回顧或續玩？', '在「收購紀錄」的下拉選單挑一幕，就能看當時的選擇和收支。回顧不會更改決定。', '同一瀏覽器回封面按「繼續收購」。練習不會動到存檔，正式重新開始才會覆蓋進度。'],
  ],
}
