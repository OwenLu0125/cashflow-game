import type { ArchetypeId, Outcome } from './engine'

export const ARCHETYPES: Record<ArchetypeId, {
  name: string
  tagline: Record<Outcome, string | null>
  hint: string
  color: string
}> = {
  blank: {
    name: '月光族', color: '#8E86B5',
    tagline: { won: null, bankrupt: '整局沒買半張卡，薪水白白流走。', timeout: '撐到打烊，收據上還是空白。' },
    hint: '下局先買一張便宜的攤位卡，讓錢開始替你工作。',
  },
  leverage: {
    name: '借據纏身', color: '#FF4F7B',
    tagline: { won: '借錢衝很快，這次真的衝出去了！', bankrupt: '利息比你跑得快，下局先還錢。', timeout: '借了一路，時間先到站了。' },
    hint: '下局改當槓桿房東：用資產貸款買房，不碰信貸。',
  },
  compound: {
    name: '複利雪球', color: '#FFC24B',
    tagline: { won: '倍率疊好疊滿，雪球自己滾出門！', bankrupt: '倍率很漂亮，現金卻先見底。', timeout: '雪球滾了一半，打烊鈴先響。' },
    hint: '下局前期疊倍率，後期換一張大攤位卡收割。',
  },
  frugal: {
    name: '省錢達人', color: '#7FD1AE',
    tagline: { won: '每一元都省在刀口上，漂亮！', bankrupt: '省了一堆，卻沒讓錢替你工作。', timeout: '省很大，可惜收入沒跟上。' },
    hint: '下局節流只留一張，空格拿去買會賺錢的卡。',
  },
  landlord: {
    name: '槓桿房東', color: '#F2A541',
    tagline: { won: '用銀行的錢買房租，房東就是你！', bankrupt: '房租還沒收齊，利息先來敲門。', timeout: '房子都在，只差時間把它養大。' },
    hint: '下局試試複利雪球：先買指數基金和再投資計畫。',
  },
  business: {
    name: '夜市攤主', color: '#FF6B57',
    tagline: { won: '一攤接一攤，整條街都是你的！', bankrupt: '攤子才剛擺開，現金就先收攤。', timeout: '攤位擺滿了，可惜月亮先下山。' },
    hint: '下局試試槓桿房東，用低頭期房產衝刺。',
  },
  mixed: {
    name: '雜燴拼盤', color: '#C9C3E6',
    tagline: { won: '東買西買，居然也拼出一條路！', bankrupt: '什麼都買一點，哪樣都沒撐住。', timeout: '樣樣都有一點，就是少了主菜。' },
    hint: '下局挑一種卡買到底，湊出清楚的流派。',
  },
}
