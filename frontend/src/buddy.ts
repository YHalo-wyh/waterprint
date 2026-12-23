import type { Report } from './report'

export const buddies = [
  {
    name: '枕月泡泡',
    trait: '夜游型',
    color: '#7560df',
    light: '#d3c5ff',
    line: '月亮值夜班，我来给它作伴。',
    rule: '夜里九点到清晨五点，水声最密。',
  },
  {
    name: '早芽露露',
    trait: '晨光型',
    color: '#009e8a',
    light: '#a6f5d8',
    line: '第一缕阳光，刚好够我伸个懒腰。',
    rule: '常在清晨五点到上午十点用水。',
  },
  {
    name: '滴答队长',
    trait: '准点型',
    color: '#176be2',
    light: '#9fdcff',
    line: '不用看表，我的生物钟自带水声。',
    rule: '大半记录都落在同一个钟点。',
  },
  {
    name: '闪电啵啵',
    trait: '轻快型',
    color: '#077ec9',
    light: '#80f1ff',
    line: '一首歌的工夫，满血出发！',
    rule: '有时长的记录平均不超过六分钟。',
  },
  {
    name: '云朵绵绵',
    trait: '松弛型',
    color: '#c56891',
    light: '#ffd1de',
    line: '把一天的褶皱，都交给热气熨平。',
    rule: '有时长的记录平均至少二十分钟。',
  },
  {
    name: '逐浪阿游',
    trait: '探索型',
    color: '#0079ab',
    light: '#90f5f1',
    line: '每一栋楼，都有一片新海域。',
    rule: '常在三个或更多不同地点用水。',
  },
  {
    name: '四季小满',
    trait: '常驻型',
    color: '#4483d7',
    light: '#c0e7ff',
    line: '从春雨到初雪，路过的日子都算数。',
    rule: '一年至少十个月都有用水记录。',
  },
  {
    name: '随风点点',
    trait: '随性型',
    color: '#5276c5',
    light: '#c4d6ff',
    line: '今天的风往哪儿吹，我就去哪儿冒泡。',
    rule: '时间分散，或记录还在慢慢积累。',
  },
] as const

export function waterBuddy(report: Report) {
  const total = report.totalUsageCount
  const hours = report.hourStats ?? []
  const sum = (filter: (h: number) => boolean) =>
    hours.reduce((n, h) => n + (filter(h.hour) ? h.count : 0), 0)
  const known = sum(() => true)
  const night = sum((h) => h >= 21 || h < 5)
  const dawn = sum((h) => h >= 5 && h < 10)
  const peak = Math.max(0, ...hours.map((h) => h.count))
  const timed = report.durationCount || 0
  const mean = timed ? report.totalDuration / timed : 0
  const locations = (report.locationStats || []).filter((p) => p.count >= 2).length
  const months = report.monthStats.filter((m) => m.count > 0).length
  const result = (index: number, reason: string) => ({ index, ...buddies[index], reason })
  if (known >= 4) {
    if (night / known >= 0.55)
      return result(0, '有时间的 ' + known + ' 笔记录里，' + night + ' 笔在晚上九点到清晨五点之间。')
    if (dawn / known >= 0.42)
      return result(1, '有时间的 ' + known + ' 笔记录里，' + dawn + ' 笔在清晨五点到上午十点之间。')
    if (peak / known >= 0.6)
      return result(2, known + ' 笔有时间的记录中，' + peak + ' 笔集中在 ' + report.favoriteTime + '。')
  }
  if (timed >= 4 && (mean <= 6 || mean >= 20))
    return result(mean <= 6 ? 3 : 4, timed + ' 笔有时长的记录，平均每次 ' + +mean.toFixed(1) + ' 分钟。')
  if (locations >= 3) return result(5, '有 ' + locations + ' 个地点，你都去过至少两次。')
  if (months >= 10) return result(6, '十二个月里，有 ' + months + ' 个月留下了你的水迹。')
  return result(7, '在 ' + report.activeDays + ' 天里留下 ' + total + ' 笔记录。下一滴会落在哪天？')
}

// Standalone artwork also renders to the downloadable poster without a network request.
const ornaments = [
  '<path d="M99 88Q123 13 200 69L225 102Q182 79 197 115Q151 95 99 88Z" fill="#5a4fc6"/><path d="M103 82Q143 74 200 107L194 122Q149 96 98 98Z" fill="#eeeaff"/><circle cx="227" cy="103" r="15" fill="#fff7d4"/><path d="M147 61q-4 25 23 17-7 19-25 10t2-27" fill="#ffe693"/>',
  '<path d="M151 95Q143 65 164 49" fill="none" stroke="#137952" stroke-width="7"/><path d="M153 71Q145 30 199 34Q198 74 153 71" fill="#53c44c"/><path d="M151 79Q109 89 104 50Q141 46 151 79" fill="#a2db53"/><path d="M197 119Q206 98 222 107T222 129Q234 143 220 149T203 141Q183 148 183 133T197 119" fill="#fff"/><circle cx="206" cy="129" r="10" fill="#ffca42"/>',
  '<path d="M92 93Q79 63 113 63L145 70Q192 38 201 82L193 107Z" fill="#f8fcff"/><path d="M99 89Q148 81 194 101Q179 126 99 101Z" fill="#174791"/><circle cx="149" cy="81" r="17" fill="#ffcd5d"/><circle cx="149" cy="81" r="12" fill="#fff"/><path d="M149 73v8l7 3" fill="none" stroke="#193762" stroke-width="3"/>',
  '<path d="M67 169Q94 71 162 81T234 160" fill="none" stroke="#1262bd" stroke-width="12"/><g fill="#ffbf35" stroke="#fff0a5" stroke-width="5"><rect x="48" y="142" width="34" height="64" rx="17"/><rect x="219" y="142" width="34" height="64" rx="17"/></g><path d="M159 37L119 86H148L134 122L189 62H159L173 37Z" fill="#ffdf55" stroke="white" stroke-width="4"/>',
  '<g fill="#fff8ff"><circle cx="104" cy="99" r="24"/><circle cx="139" cy="83" r="31"/><circle cx="184" cy="85" r="23"/><circle cx="197" cy="104" r="20"/><rect x="100" y="89" width="97" height="35" rx="16"/></g><path d="M113 108Q107 90 122 91Q140 96 146 112Q163 91 178 98L175 118Q159 126 145 115L118 122Z" fill="#fe8197"/><circle cx="145" cy="113" r="9" fill="#ed5e85"/>',
  '<path d="M77 143L93 99Q140 73 208 105L224 145" fill="#116bb3"/><g fill="#96ecff" stroke="white" stroke-width="8"><rect x="84" y="103" width="63" height="40" rx="18" transform="rotate(-6 110 123)"/><rect x="154" y="103" width="63" height="40" rx="18" transform="rotate(6 185 123)"/></g><path d="M96 131l26-20m50 20 26-20" stroke="white" stroke-width="6"/><path d="M225 179Q250 190 248 153L243 78" fill="none" stroke="#ff8744" stroke-width="13"/><rect x="230" y="69" width="25" height="15" rx="7" fill="#ffe058"/>',
  '<path d="M91 107Q103 50 154 52Q202 55 206 109Z" fill="#ffa550"/><path d="M144 55V39" stroke="#936936" stroke-width="8"/><path d="M142 47Q117 49 112 25Q144 22 142 47" fill="#43c37d"/><path d="M163 104Q189 84 225 103Q240 123 209 124Z" fill="#ffe08a"/><path d="M88 108Q127 84 199 106" fill="none" stroke="#ffdb78" stroke-width="13"/>',
  '<path d="M145 88V45" stroke="#3659ad" stroke-width="6"/><path d="M143 44Q62 14 77 50Q96 71 143 44" fill="#ff9c84"/><path d="M145 44Q216 1 216 38Q196 62 145 44" fill="#ffcd62"/><circle cx="145" cy="44" r="10" fill="#fff"/><path d="M116 93Q145 60 175 93" fill="#ffe486"/>',
]
export const portraits = buddies.map((b, i) => {
  const happy = i === 1 || i === 3 || i === 6
  const sleepy = i === 0 || i === 4
  const eye = sleepy
    ? '<path d="M-11 0q11 13 22 0" fill="none" stroke="#12355b" stroke-width="6"/>'
    : happy
      ? '<path d="M-10 3Q0-15 10 3" fill="none" stroke="#12355b" stroke-width="6"/>'
      : '<ellipse rx="9" ry="14" fill="#102f58"/><circle cx="-2" cy="-5" r="3.5" fill="white"/>'
  const art = `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="720" viewBox="0 0 300 300" stroke-linecap="round" stroke-linejoin="round">
  <defs><radialGradient id="a" cx=".4" cy=".38" r=".67"><stop stop-color="white"/><stop offset=".47" stop-color="${b.light}"/><stop offset=".84" stop-color="${b.color}"/><stop offset="1" stop-color="${b.light}"/></radialGradient><linearGradient id="f" x2=".3" y2="1"><stop stop-color="#ffffff"/><stop offset="1" stop-color="${b.light}"/></linearGradient></defs>
  <g fill="${b.color}" stroke="#fff" stroke-width="4"><ellipse cx="104" cy="253" rx="31" ry="17" transform="rotate(-15 104 253)"/><ellipse cx="196" cy="253" rx="31" ry="17" transform="rotate(15 196 253)"/></g>
  <path d="M151 55C167 79 240 118 241 181C242 241 194 257 150 257C101 257 55 237 59 177C62 121 128 82 151 55Z" fill="url(#a)" stroke="white" stroke-width="5"/>
  <g fill="url(#a)" stroke="${b.color}" stroke-width="2"><ellipse cx="62" cy="212" rx="28" ry="15" transform="rotate(-34 62 212)"/><ellipse cx="239" cy="199" rx="16" ry="30" transform="rotate(44 239 199)"/></g>
  <ellipse cx="150" cy="184" rx="72" ry="52" fill="url(#f)" opacity=".88"/>
  <g fill="#ff90a0" opacity=".74"><ellipse cx="102" cy="192" rx="13" ry="7"/><ellipse cx="198" cy="192" rx="13" ry="7"/></g>
  <g transform="translate(119 174)">${eye}</g><g transform="translate(181 174)">${eye}</g>
  ${happy ? '<path d="M137 188q13 5 26 0c-2 23-24 23-26 0Z" stroke="#183767" stroke-width="4" fill="#ff8894"/>' : '<path d="M139 190q11 12 22 0" stroke="#153962" stroke-width="5" fill="none"/>'}
  <path d="M79 152Q85 135 96 127" fill="none" stroke="white" opacity=".82" stroke-width="8"/><circle cx="73" cy="165" r="4" fill="#fff"/>
  ${ornaments[i]}
  </svg>`
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(art)
})
