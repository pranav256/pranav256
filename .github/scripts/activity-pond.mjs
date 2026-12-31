import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const dayMilliseconds = 86_400_000;
const colors = ['#302d50', '#665184', '#aa709e', '#eea08c', '#ffe2a0'];
const attributes = tag => Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map(match => [match[1], match[2]]));

export function parseCalendar(html) {
  const counts = new Map();
  for (const [, tag, text] of html.matchAll(/<tool-tip\b([^>]*)>([\s\S]*?)<\/tool-tip>/g)) {
    const count = text.replace(/<[^>]*>/g, '').trim().match(/^(No|[\d,]+) contributions? on /);
    if (count) counts.set(attributes(tag).for, count[1] === 'No' ? 0 : Number(count[1].replaceAll(',', '')));
  }
  const dates = new Set();
  const days = [];
  for (const [tag] of html.matchAll(/<td\b[^>]*data-date="[^"]+"[^>]*>/g)) {
    const attrs = attributes(tag);
    const date = attrs['data-date'];
    const level = Number(attrs['data-level']);
    const count = counts.get(attrs.id);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date || dates.has(date) || !/^[0-4]$/.test(attrs['data-level']) || !Number.isSafeInteger(count) || count < 0 || (count === 0) !== (level === 0)) {
      throw new Error('Invalid or incomplete public contribution calendar');
    }
    dates.add(date);
    days.push({ date, level, count });
  }
  days.sort((a, b) => a.date.localeCompare(b.date));
  if (!days.length || days.some((day, index) => index && Date.parse(day.date) - Date.parse(days[index - 1].date) !== dayMilliseconds)) {
    throw new Error('Missing contribution days');
  }
  return days;
}

export function renderPond(days, compact = false) {
  const total = days.reduce((sum, day) => sum + day.count, 0);
  const start = Date.parse(days[0].date);
  const firstSunday = start - new Date(start).getUTCDay() * dayMilliseconds;
  const last = days.at(-1).date;
  const width = compact ? 360 : 720;
  const height = compact ? 350 : 280;
  const weeks = Math.floor((Date.parse(last) - firstSunday) / dayMilliseconds / 7) + 1;
  const columns = compact ? Math.ceil(weeks / 2) : weeks;
  const position = date => {
    const week = Math.floor((Date.parse(date) - firstSunday) / dayMilliseconds / 7);
    const panel = Math.floor(week / columns);
    return { x: (compact ? 32 : 38) + week % columns * (compact ? 11 : 12), y: (compact ? 82 : 86) + panel * 114 + new Date(date).getUTCDay() * 12, panel };
  };
  const month = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' });
  const period = new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
  const labels = new Map();
  for (const [index, day] of days.entries()) {
    const point = position(day.date);
    if (index === 0 || day.date.endsWith('-01') || point.x === (compact ? 32 : 38) && new Date(day.date).getUTCDay() === 0) {
      labels.set(`${point.panel}-${point.x}`, `<text x="${point.x}" y="${(compact ? 72 : 76) + point.panel * 114}">${month.format(new Date(day.date))}</text>`);
    }
  }
  const tiles = days.map(day => {
    const point = position(day.date);
    return `<rect class="day" x="${point.x}" y="${point.y}" width="8" height="8" fill="${colors[day.level]}" data-date="${day.date}" data-count="${day.count}"><title>${day.date}, ${day.count} contribution${day.count === 1 ? '' : 's'}</title></rect>`;
  }).join('');
  const busiest = [...days].filter(day => day.count > 0).sort((a, b) => b.count - a.count || b.date.localeCompare(a.date)).slice(0, 3);
  const ripples = busiest.map((day, index) => {
    const point = position(day.date);
    return `<g class="activity-ripple" data-date="${day.date}" transform="translate(${point.x + 4} ${point.y + 4})"><title>${day.date}, ${day.count} contributions</title><path class="ripple-wave" style="animation-delay:-${index * 4}s" d="M-8-2h2v-2H6v2h2v4H6v2H-6V2h-2Z"/></g>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width * 2}" height="${height * 2}" viewBox="0 0 ${width} ${height}" data-layout="${compact ? 'compact' : 'wide'}" role="img" aria-labelledby="title desc" shape-rendering="crispEdges">
  <title id="title">${total.toLocaleString('en-US')} GitHub contributions, ${days[0].date} to ${last}</title>
  <desc id="desc">An orange cat fishes beside a pixel-art pond. Each tile is one day of GitHub activity. Brighter tiles mean more contributions. Ripples mark the busiest days. The fish are decorative. ${compact ? 'The calendar continues in the second panel. ' : ''}Updated through ${last}. Motion stops when reduced motion is preferred.</desc>
  <style>
    text { font-family:Consolas,Menlo,monospace; shape-rendering:auto }
    .ripple-wave { fill:none; stroke:#ffe2a0; stroke-width:.7; opacity:.16 }
    @media (prefers-reduced-motion:no-preference) {
      .east { animation:east 30s linear infinite; animation-delay:-10s }
      .west { animation:west 38s linear infinite; animation-delay:-24s }
      .small { animation:east 46s linear infinite; animation-delay:-33s }
      .tail { animation:tail 1.4s steps(2) infinite; transform-origin:11px 0 }
      .rings { animation:rings 5s ease-in-out infinite }
      .ripple-wave { animation:activity-wave 14s ease-out infinite }
      @keyframes activity-wave { 0%,65% { opacity:0; transform:scale(.4) } 72% { opacity:.5 } 100% { opacity:0; transform:scale(2.8) } }
      @keyframes east { from { transform:translateX(-90px) } to { transform:translateX(${width + 90}px) } }
      @keyframes west { from { transform:translateX(${width + 90}px) } to { transform:translateX(-90px) } }
      @keyframes tail { 50% { transform:rotate(9deg) } }
      @keyframes rings { 50% { opacity:.2 } }
    }
  </style>
  <defs>
    <linearGradient id="water" x2="0" y2="1"><stop stop-color="#1b1839"/><stop offset=".18" stop-color="#50305c"/><stop offset=".24" stop-color="#342546"/><stop offset=".5" stop-color="#24203f"/><stop offset="1" stop-color="#12162f"/></linearGradient>
    <linearGradient id="horizon"><stop stop-color="#59416f" stop-opacity="0"/><stop offset=".55" stop-color="#f8aa8d" stop-opacity=".55"/><stop offset="1" stop-color="#59416f" stop-opacity="0"/></linearGradient>
    <g id="fish">
      <g class="tail"><path fill="#ffe7bb" d="M11 0 0-8v6l5 2-5 2v6Z"/><path fill="currentColor" d="M0-8v4l7 4-7 4v4l11-8Z"/></g>
      <path fill="#aaa0cb" d="M19-4 23-10h5l-2 6M19 4l4 6h5l-2-6"/>
      <path fill="#ffe7c2" d="M10-2h5v-2h5v-3h12v2h5v2h3v6h-3v2h-5v2H20V4h-5V2h-5Z"/>
      <path fill="currentColor" d="M18-4h6v3h-3v5h-5V0h2ZM29-6h4v2h3v3h-7ZM27 1h6v4h-6Z"/>
      <path fill="#22203e" d="M35-2h2v2h-2ZM35 2h2v2h-2Z"/>
      <path fill="#fff5d9" d="M23-5h5v1h-5Z"/>
    </g>
    <g id="lily"><path fill="#34746d" d="M-10-2h3v-4H3v2h5v3h3v6H6v3H-6V5h-4Z"/><path fill="#69b79a" d="M-7-3h9v1h-9ZM-9 0h8v1h-8Z"/><path fill="#182a3c" d="M1 1h11v2H3v3H1Z"/></g>
    <g id="cat">
      <path fill="#171330" d="M0 0h4v2h3v3h9V2h3V0h4v7h2v13h-3v5h4v5h-5v10H-5V27h2v-6h-2V8h3V2h2Z"/>
      <path fill="#ff9549" d="M1 3h2v2h3v2h11V5h2V3h2v6h2v10h-3v3H0v-3h-3V9h2V6h2ZM0 24h18v13H-3v-9h3Z"/>
      <path fill="#cb5138" d="M2 6h2v3H2zM18 6h2v3h-2zM8 7h2v4H8zM13 7h2v3h-2zM-3 13h5v2h-5zM-3 17h4v2h-4zM0 26h6v3H0zM-3 32h6v2h-6z"/>
      <path fill="#ffebbb" d="M7 18h3v-2h8v2h4v2h-3v2H8ZM12 25h5v12H9v-9h3ZM17 26h7v3h-7zM0 36h6v2H0Z"/>
      <path fill="#1a1531" d="M13 17h3v2h-3zM6 15h4v1H6zM18 15h4v1h-4zM7 12h3v4H7zM18 12h3v4h-3z"/>
      <path fill="#32c6bb" d="M0 22h20v3H0zM0 24h-7v3h-6v3h8v-2h5z"/>
      <path fill="#161330" d="M-4 31h-11v-6h-10v9h3v4h18Z"/><path fill="#ff9549" d="M-3 33h-14v-6h-6v6h3v3h17Z"/><path fill="#fff2bf" d="M-23 27h6v4h-6z"/>
    </g>
  </defs>
  <rect width="${width}" height="${height}" fill="url(#water)"/>
  <g transform="translate(${width - 71} 26)"><path fill="#d48c97" d="M8-16h16v4h6v5h4V7h-4v5h-6v4H8v-4H2V7h-4V-7h4v-5h6Z"/><path fill="#ffd4a1" d="M8-16h11v4h6v5h4V7h-4v5h-6v4H8v-4H2V7h-4V-7h4v-5h6Z"/></g>
  <g transform="scale(${width / 720} 1)"><path fill="#2c2449" d="M0 63h35v-9h26v-6h20v8h30v7h37v-5h24v-7h30v6h26v7h45v-9h23v-6h16v7h25v7h37v-4h22v-9h18v5h28v9h34v-6h20v-7h17v7h24v6h38v-8h17v-8h17v8h28v8h39v-4h20v-8h18v8h26v5h32v-9h23v-7h16v8h29v15H0Z"/><path fill="url(#horizon)" d="M0 64h720v2H0Z"/></g>
  <text x="24" y="29" fill="#fff0ce" font-size="${compact ? 19 : 22}" font-weight="bold">${total.toLocaleString('en-US')} contributions</text>
  <text x="24" y="47" fill="#d0bed9" font-size="10">${period.format(new Date(start))} / ${period.format(new Date(last))}</text>
  <g fill="#bdafd1" font-size="9">${[...labels.values()].join('')}${Array.from({ length: compact ? 2 : 1 }, (_, panel) => [1, 3, 5].map((day, index) => `<text x="15" y="${(compact ? 82 : 86) + panel * 114 + day * 12 + 7}">${['M', 'W', 'F'][index]}</text>`).join('')).join('')}</g>
  <g id="calendar">${tiles}</g>
  ${ripples}
  <g transform="translate(0 ${height - 95})" fill="#cfa2c2" opacity=".23"><path d="M64 0h27v1H64ZM140 20h30v1h-30ZM248 3h25v1h-25ZM300 42h28v1h-28ZM108 61h23v1h-23Z"/></g>
  <g transform="translate(0 ${height - (compact ? 47 : 70)})"><g class="east" transform="translate(${width * .34})"><use href="#fish" color="#ff955f" transform="scale(1.25)"/></g></g>
  <g transform="translate(0 ${height - (compact ? 35 : 46)})"><g class="west" transform="translate(${width * .73})"><use href="#fish" color="#8acbbb" transform="scale(-1 1)"/></g></g>
  <g transform="translate(0 ${height - (compact ? 57 : 83)})"><g class="small" transform="translate(${width * .78})"><use href="#fish" color="#c2a4e6" transform="scale(.75)"/></g></g>
  <use href="#lily" transform="translate(${width - 33} ${height - 64})"/><use href="#lily" transform="translate(${width - 49} ${height - 49}) scale(.65)"/>
  <path fill="#13162e" d="M0 ${height - 28}h${compact ? 88 : 130}v6h-12v22H0Z"/>
  <path fill="#9c6079" d="M0 ${height - 28}h${compact ? 88 : 130}v3H0Z"/>
  <g transform="translate(${compact ? 29 : 43} ${height - (compact ? 70 : 82)}) scale(${compact ? 1.05 : 1.4})"><use href="#cat"/><path d="M21 29 35 12 48 4 59 2 68 6 75 14" fill="none" stroke="#17142f" stroke-width="2"/><path d="M75 13v20" fill="none" stroke="#e4bf9b"/><path fill="#f5756c" d="M73 31h4v4h-4Z"/><path class="rings" fill="#ffe3ba" opacity=".55" d="M69 37h12v1H69Z"/></g>
  <path fill="#292744" d="M${width} ${height - 65}h-10v9h-8v13h-12v16h-10v27h40Z"/>
  <path fill="#80a5a0" d="M${width - 14} ${height - 38}v-25h2v12h4v-17h2v30Z"/>
  <path fill="#eaa284" d="M${width - 15} ${height - 66}h4v5h-4ZM${width - 9} ${height - 70}h4v5h-4Z"/>
  <rect y="${height - 23}" width="${width}" height="23" fill="#14152c"/>
  <text x="16" y="${height - 8}" fill="#c8bbd7" font-size="${compact ? 8 : 10}">Each tile is a day</text>
  <text x="${width - 148}" y="${height - 8}" fill="#c8bbd7" font-size="10">Less</text>
  ${colors.map((color, index) => `<rect x="${width - 114 + index * 12}" y="${height - 16}" width="8" height="8" fill="${color}"/>`).join('')}
  <text x="${width - 16}" y="${height - 8}" text-anchor="end" fill="#c8bbd7" font-size="10">More</text>
</svg>
`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const login = process.argv[2] || 'pranav256';
    if (!/^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/.test(login)) throw new Error('Invalid GitHub username');
    const response = await fetch(`https://github.com/users/${login}/contributions`, {
      headers: { 'User-Agent': 'activity-pond', Accept: 'text/html' },
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) throw new Error(`Public contribution calendar returned HTTP ${response.status}`);
    // shortcut: this public-page parser must be updated if GitHub changes its calendar markup.
    const days = parseCalendar(await response.text());
    if (days.length < 350 || days.length > 378) throw new Error('Expected a complete year of contribution days');
    const output = new URL('../../koi/activity.svg', import.meta.url);
    await mkdir(new URL('../../koi/', import.meta.url), { recursive: true });
    await writeFile(output, renderPond(days), 'utf8');
    await writeFile(new URL('../../koi/activity-compact.svg', import.meta.url), renderPond(days, true), 'utf8');
    console.log(`Saved ${days.length} days through ${days.at(-1).date} to both activity pond layouts`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
