// Only decimal arithmetic, no executable expressions.
export function calculate(raw: string) {
  const s = raw.replace(/\s/g, '')
  if (s.length > 128 || !/[+*/-]/.test(s)) return null
  let i = 0
  function atom(): number {
    if (s[i] === '-') {
      i++
      return -atom()
    }
    if (s[i] === '(') {
      i++
      const x = sum()
      return s[i++] === ')' ? x : NaN
    }
    const digits = s.slice(i).match(/^(?:\d+\.?\d*|\.\d+)/)?.[0]
    if (!digits) return NaN
    i += digits.length
    return Number(digits)
  }
  function product() {
    let v = atom()
    while (s[i] === '*' || s[i] === '/') v = s[i++] === '*' ? v * atom() : v / atom()
    return v
  }
  function sum(): number {
    let v = product()
    while (s[i] === '+' || s[i] === '-') v = s[i++] === '+' ? v + product() : v - product()
    return v
  }
  const answer = sum()
  return i === s.length && Number.isFinite(answer) ? Math.round(answer * 100) / 100 : null
}
export function extractAmount(input: string) {
  const line = input
    .split('\n')
    .reverse()
    .find((l) => /\b(grand total|total|amount due|net payable|paid)\b/i.test(l))
  const match = (line || input).match(/(?:₹|rs\.?|inr)?\s*(\d[\d,]*(?:\.\d{1,2})?)/i)
  return match ? Number(match[1].replaceAll(',', '')) : null
}
