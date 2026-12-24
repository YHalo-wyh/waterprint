// These are illustrative settings, not measurements of the user's room or bath.
export const scenes = [
  {
    label: '宿舍',
    before: '铺满 20 平方米的空宿舍，水深约',
    after: '',
    unit: 20,
    detail: '每平方米铺 1 毫米深的水需要 1 升。用总升数除以 20，得到毫米数。',
  },
  {
    label: '桶装水',
    before: '一桶标准水 18.9 升，约有',
    after: '桶',
    unit: 18.9,
    detail: '一桶标准桶装水按 18.9 升计算。',
  },
  {
    label: '泡澡',
    before: '每次放 150 升水，约够泡',
    after: '次澡',
    unit: 150,
    detail: '假设浴缸每次放水 150 升，实际用量会随浴缸大小和水位变化。',
  },
]
export function analogy(liters: number, index: number) {
  const value = liters / scenes[index].unit
  const scaled = index !== 0 ? value : value >= 1000 ? value / 1000 : value >= 10 ? value / 10 : value
  const unit = index !== 0 ? scenes[index].after : value >= 1000 ? '米' : value >= 10 ? '厘米' : '毫米'
  const number =
    scaled > 0 && scaled < 0.01
      ? '不到 0.01'
      : scaled.toLocaleString('zh-CN', { maximumFractionDigits: scaled >= 100 ? 1 : 2 })
  return number + ' ' + unit
}

// Volumes are in litres. 1 cubic metre = 1,000 L, 1 cubic kilometre = 10^12 L.
export const comparisons = [
  {
    label: '泳池',
    name: '一座 25 米泳池容量',
    liters: 25 * 12 * 1.5 * 1000,
    detail: '假设校园泳池长 25 米、宽 12 米，平均水深 1.5 米，能装 45 万升水。',
  },
  {
    label: '三峡水库',
    name: '三峡水库总库容',
    liters: 393 * 1e8 * 1e3,
    detail: '三峡水库正常蓄水位为 175 米，对应库容为 393 亿立方米。',
    cite: '中国三峡集团',
    href: 'https://www.ctg.com.cn/sxjt/sxgc4/gcgk7/index.html',
  },
  {
    label: '太平洋',
    name: '太平洋水量',
    liters: 710_000_000 * 1e12,
    detail: '太平洋水体积取约 7.1 亿立方千米，不同海域边界的估算略有差别。',
    cite: 'Pacific Ocean',
    href: 'https://en.wikipedia.org/wiki/Pacific_Ocean',
  },
]
export function percentage(liters: number, reference: number) {
  const percent = (liters / reference) * 100
  if (percent === 0) return '0%'
  if (percent >= 0.01) return percent.toLocaleString('zh-CN', { maximumFractionDigits: 2 }) + '%'
  const [coefficient, power] = percent.toExponential(2).split('e')
  const exponent = Array.from(power, (c) => (c === '-' ? '⁻' : '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(c)])).join('')
  return coefficient + ' × 10' + exponent + '%'
}
