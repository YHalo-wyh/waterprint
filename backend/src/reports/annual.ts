export interface UsageRecord {
  date: string;
  duration: number;
  amount: number;
  location: string;
  device?: string;
  hour?: number;
  minute?: number;
  liters?: number;
  missingDuration?: boolean;
  missingAmount?: boolean;
}
export interface WaterVolume {
  price?: number;
  priceSource?: 'reference' | 'custom';
  priced?: number;
  measured: number;
  minutes: number;
  missing: number;
  flow: number;
  months: { measured: number; minutes: number; priced?: number; missing?: number }[];
}
export interface Report {
  id?: string;
  water?: WaterVolume;
  year: number;
  nickname: string;
  totalUsageCount: number;
  totalDuration: number;
  totalAmount: number;
  durationCount?: number;
  amountCount?: number;
  activeDays: number;
  favoriteLocation: string;
  favoriteTime: string;
  peakDay: { date: string; count: number; duration: number; amount: number };
  personality: { name: string; reason: string };
  source: string;
  monthStats: Array<{ month: number; count: number }>;
  hourStats?: Array<{ hour: number; count: number }>;
  locationStats?: Array<{ location: string; count: number }>;
  longest?: { date: string; duration: number; amount: number; location: string };
}

export const REPORT_YEAR = 2026;
export function maskedNickname(phone: string) {
  return /^1[3-9]\d{9}$/.test(phone) ? phone.slice(0, 3) + '****' + phone.slice(-4) : '校园用户';
}
export function accountNickname(name: string, phone: string) {
  return !name || name === '水迹同学' ? maskedNickname(phone) : publicNickname(name);
}
export function publicNickname(name?: string) {
  return name && !/1[3-9]\d{9}/.test(name.normalize('NFKC').replace(/[\s-]/g, '')) ? name : '水迹同学';
}
export const reportRecords = (rows: UsageRecord[]) =>
  rows.filter((r) => r.date.startsWith(REPORT_YEAR + '-'));
export const defaultFlow = 8;
const referenceMilliYuanPerLiter = 27;
export const referencePrice = referenceMilliYuanPerLiter / 1000;
export function fixedWaterPrice(school?: string | null) {
  const name = school?.normalize('NFKC').replace(/\s+/gu, '');
  return !!name && /^云南大学(?:[(【-]?(?:呈贡|东陆)校区[)】]?)?$/.test(name);
}

// Amounts have three decimal places. Round to the nearest mL before summing bills.
export function referenceMilliliters(amount: number) {
  const milliYuan = Math.round(amount * 1000);
  return Math.round((milliYuan * 1000) / referenceMilliYuanPerLiter);
}
export function validLocation(value?: string) {
  const name = value?.trim();
  return !!name && !/^(?:未标注地点|未标注|未知地点|未知|无|暂无|无数据|null|undefined|n\/a|-+)$/i.test(name);
}
export function hasPlaces(report: Pick<Report, 'locationStats'>) {
  return (
    new Set(
      report.locationStats
        ?.filter((p) => p.count > 0 && validLocation(p.location))
        .map((p) => p.location.trim().replace(/\s+/g, '')),
    ).size > 1
  );
}
export const two = (n: number) => String(n).padStart(2, '0');
export function record(
  date: string,
  minutes: number,
  amount: number,
  location?: string,
  hour?: number,
  liters?: number,
): UsageRecord | null {
  const input = String(date).trim();
  const stamp = /^\d{10}(\d{3})?$/.test(input);
  const instant = stamp || /Z$|[+-]\d\d:\d\d$/.test(input);
  const time = stamp ? new Date(Number(input) * (input.length === 10 ? 1000 : 1)) : new Date(input);
  const parts = input.match(
    /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T](\d{1,2}):([0-5]\d)(?::[0-5]\d(?:\.\d+)?)?)?$/,
  );
  if ((!instant && !parts) || !Number.isFinite(minutes) || !Number.isFinite(amount) || minutes < 0)
    return null;
  const local = new Date(time.getTime() + 8 * 3600000);
  if (instant && Number.isNaN(+local)) return null;
  const [year, month, day] = parts
    ? parts.slice(1, 4).map(Number)
    : [local.getUTCFullYear(), local.getUTCMonth() + 1, local.getUTCDate()];
  const dt = year + '-' + two(month) + '-' + two(day);
  const check = new Date(dt + 'T00:00:00Z');
  if (Number.isNaN(+check) || check.toISOString().slice(0, 10) !== dt) return null;
  const h = hour ?? (instant ? local.getUTCHours() : parts?.[4] !== undefined ? Number(parts[4]) : undefined);
  if (h != null && (!Number.isInteger(h) || h < 0 || h > 23)) return null;
  if (liters != null && (!Number.isFinite(liters) || liters < 0)) return null;
  return {
    date: dt,
    duration: minutes,
    amount,
    location: validLocation(location) ? location!.trim() : '',
    hour: h,
    minute:
      hour != null ? undefined : instant ? local.getUTCMinutes() : parts?.[5] ? Number(parts[5]) : undefined,
    liters,
  };
}
export function buildReport(rows: UsageRecord[], source: string, nickname: string, price?: number): Report {
  const records = reportRecords(rows);
  if (!records.length) throw new Error('没有找到 2026 年的有效用水记录。');
  const days = new Map<string, Report['peakDay']>();
  const places = new Map<string, number>();
  const monthStats = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, count: 0 }));
  const hourStats = Array.from({ length: 24 }, (_, hour) => ({ hour, count: 0 }));
  const water: WaterVolume = {
    measured: 0,
    minutes: 0,
    missing: 0,
    flow: defaultFlow,
    months: monthStats.map(() => ({ measured: 0, minutes: 0, missing: 0 })),
  };
  const byBill = source === 'qzxy' || source === 'demo';
  const custom = price != null && Number.isFinite(price) && price >= 0.000001;
  const rate = custom ? price : referencePrice;
  const monthlyMl = Array<number>(12).fill(0);
  let totalMl = 0;
  let totalDuration = 0,
    totalAmount = 0,
    longest = records[0],
    known = 0,
    late = 0;
  for (const row of records) {
    const { date, duration, amount, location, hour } = row;
    const day = days.get(date) ?? { date, count: 0, duration: 0, amount: 0 };
    day.count++;
    day.duration += duration;
    day.amount += amount;
    days.set(date, day);
    totalDuration += duration;
    totalAmount += amount;
    if (duration > longest.duration) longest = row;
    if (validLocation(location)) places.set(location, (places.get(location) || 0) + 1);
    const m = Number(date.slice(5, 7)) - 1;
    monthStats[m].count++;
    if (row.liters != null) {
      water.measured += row.liters;
      water.months[m].measured += row.liters;
    } else if (byBill && !row.missingAmount && Number.isFinite(amount) && amount >= 0) {
      const ml = rate === referencePrice ? referenceMilliliters(amount) : Math.round((amount * 1000) / rate);
      totalMl += ml;
      monthlyMl[m] += ml;
      water.price = rate;
      water.priceSource = custom ? 'custom' : 'reference';
      water.priced = totalMl / 1000;
      water.months[m].priced = monthlyMl[m] / 1000;
    } else if (!byBill && duration > 0) {
      water.minutes += duration;
      water.months[m].minutes += duration;
    } else {
      water.missing++;
      water.months[m].missing = (water.months[m].missing ?? 0) + 1;
    }
    if (hour != null) {
      hourStats[hour].count++;
      known++;
      if (hour >= 21 || hour < 5) late++;
    }
  }
  const locationStats = Array.from(places, ([location, count]) => ({ location, count })).sort(
    (a, b) => b.count - a.count,
  );
  const peakDay = [...days.values()].sort((a, b) => b.count - a.count || b.duration - a.duration)[0];
  const best = hourStats.reduce((a, b) => (b.count > a.count ? b : a));
  const pct = Math.round((100 * late) / Math.max(1, known));
  const favoriteTime = known ? two(best.hour) + ':00 至 ' + two((best.hour + 1) % 24) + ':00' : '未记录小时';
  const personality = !known
    ? { name: '雨落成环', reason: '你的 ' + days.size + ' 个用水日，汇成了这一圈圈水纹。' }
    : {
        name:
          pct >= 55
            ? '深夜潮汐'
            : best.hour < 5
              ? '月下微澜'
              : best.hour < 10
                ? '晨间露珠'
                : best.hour < 14
                  ? '晴昼细雨'
                  : best.hour < 18
                    ? '日光水花'
                    : best.hour < 21
                      ? '落日涟漪'
                      : '星夜微澜',
        reason:
          pct >= 55
            ? '有时间记录的用水中，' + pct + '% 在晚上九点到次日清晨五点之间。'
            : source === 'qzxy'
              ? '有 ' + best.count + ' 笔热水账单记在 ' + favoriteTime + '，是一天中最集中的时段。'
              : '你最常在 ' + favoriteTime + ' 用水。这个时段，水声响了 ' + best.count + ' 次。',
      };
  const showPlaces = hasPlaces({ locationStats });
  return {
    year: REPORT_YEAR,
    nickname: source === 'demo' ? '水滴同学' : publicNickname(nickname),
    totalUsageCount: records.length,
    totalDuration: +totalDuration.toFixed(6),
    totalAmount: +totalAmount.toFixed(3),
    activeDays: days.size,
    durationCount: records.filter((r) => !r.missingDuration).length,
    amountCount: records.filter((r) => !r.missingAmount).length,
    favoriteLocation: showPlaces ? locationStats[0].location : '',
    favoriteTime,
    peakDay,
    personality,
    source,
    monthStats,
    hourStats,
    water,
    locationStats: showPlaces ? locationStats : [],
    longest:
      longest.duration > 0
        ? {
            date: longest.date,
            duration: longest.duration,
            amount: longest.amount,
            location: showPlaces ? longest.location : '',
          }
        : undefined,
  };
}
