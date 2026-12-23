import type { Report } from './annual';

// The feed and poster must classify the same saved report, including older snapshots.
export function classifyBuddy(report: Report) {
  const hours = Array.isArray(report.hourStats) ? report.hourStats : [];
  const sum = (filter: (h: number) => boolean) =>
    hours.reduce((n, h) => n + (h && filter(h.hour) ? h.count : 0), 0);
  const known = sum(() => true);
  const result = (index: number, reason: string) => ({ index, reason });
  if (known >= 4) {
    const night = sum((h) => h >= 21 || h < 5);
    if (night / known >= 0.55)
      return result(0, '有时间的 ' + known + ' 笔记录里，' + night + ' 笔在晚上九点到清晨五点之间。');
    const dawn = sum((h) => h >= 5 && h < 10);
    if (dawn / known >= 0.42)
      return result(1, '有时间的 ' + known + ' 笔记录里，' + dawn + ' 笔在清晨五点到上午十点之间。');
    const peak = Math.max(0, ...hours.map((h) => h?.count ?? 0));
    if (peak / known >= 0.6)
      return result(2, known + ' 笔有时间的记录中，' + peak + ' 笔集中在 ' + report.favoriteTime + '。');
  }
  const timed = report.durationCount || 0;
  const mean = timed ? report.totalDuration / timed : 0;
  if (timed >= 4 && (mean <= 6 || mean >= 20))
    return result(mean <= 6 ? 3 : 4, timed + ' 笔有时长的记录，平均每次 ' + +mean.toFixed(1) + ' 分钟。');
  const locations = Array.isArray(report.locationStats)
    ? report.locationStats.filter((p) => p?.count >= 2).length
    : 0;
  if (locations >= 3) return result(5, '有 ' + locations + ' 个地点，你都去过至少两次。');
  const months = Array.isArray(report.monthStats) ? report.monthStats.filter((m) => m?.count > 0).length : 0;
  if (months >= 10) return result(6, '十二个月里，有 ' + months + ' 个月留下了你的水迹。');
  return result(7, '在 ' + report.activeDays + ' 天里留下 ' + report.totalUsageCount + ' 笔记录。下一滴会落在哪天？');
}
