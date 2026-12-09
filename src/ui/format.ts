import { MINOR_PER_MAJOR } from './game/engine'

const numbers = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })
export const amount = (value: number) => numbers.format(Math.abs(value) / MINOR_PER_MAJOR)
export const money = (value: number) => `${value < 0 ? '−' : ''}$${amount(value)}`
export const directionArrow = (value: number) => value < 0 ? '▼' : value > 0 ? '▲' : ''
export const signed = (value: number) => value === 0 ? '0' : `${directionArrow(value)} ${value < 0 ? '−' : '+'}${amount(value)}`
export const percent = (bps: number) => `${numbers.format(bps / 100)}%`
export const meterPercent = (bps: number) => percent(Math.max(0, Math.min(10000, bps))).replaceAll(',', '')
export const multiplier = (value: number) => `×${(value / 1000).toString()}`
export const multiplierAdd = (value: number) => `+${(value / 1000).toString()}×`
