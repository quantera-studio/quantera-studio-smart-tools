/**
 * テスト用：「国民の祝日に関する法律」の規則から日本の祝日を独立に算出する。
 * 同梱の祝日データ（js/holidays-jp.js）が正しいかを照合するためだけに使います（サイトでは読み込みません）。
 *
 * 対象: 1970〜2099 年（春分・秋分の日は天文計算の近似式。正式には前年 2 月の官報で決定）
 */
'use strict';

function dim(y, m) { return [31, (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]; }
function dow(y, m, d) { return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); } // 0=日
function nthMonday(y, m, n) { const first = dow(y, m, 1); return 1 + ((8 - first) % 7) + (n - 1) * 7; }
function key(y, m, d) { return y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0'); }

function springEquinox(y) {
  if (y <= 1979) return Math.floor(20.8357 + 0.242194 * (y - 1980) - Math.trunc((y - 1983) / 4));
  return Math.floor(20.8431 + 0.242194 * (y - 1980) - Math.floor((y - 1980) / 4));
}
function autumnEquinox(y) {
  if (y <= 1979) return Math.floor(23.2588 + 0.242194 * (y - 1980) - Math.trunc((y - 1983) / 4));
  return Math.floor(23.2488 + 0.242194 * (y - 1980) - Math.floor((y - 1980) / 4));
}

/** 祝日（振替休日・国民の休日を除く）を返す: Map<'YYYY-MM-DD', name> */
function baseHolidays(y) {
  const h = new Map();
  const add = (m, d, name) => h.set(key(y, m, d), name);
  add(1, 1, '元日');
  add(1, y >= 2000 ? nthMonday(y, 1, 2) : 15, '成人の日');
  if (y >= 1967) add(2, 11, '建国記念の日');
  if (y >= 2020) add(2, 23, '天皇誕生日');
  add(3, springEquinox(y), '春分の日');
  if (y <= 1988) add(4, 29, '天皇誕生日');
  else if (y <= 2006) add(4, 29, 'みどりの日');
  else add(4, 29, '昭和の日');
  add(5, 3, '憲法記念日');
  if (y >= 2007) add(5, 4, 'みどりの日');
  add(5, 5, 'こどもの日');
  if (y === 2020) add(7, 23, '海の日');
  else if (y === 2021) add(7, 22, '海の日');
  else if (y >= 2003) add(7, nthMonday(y, 7, 3), '海の日');
  else if (y >= 1996) add(7, 20, '海の日');
  if (y === 2020) add(8, 10, '山の日');
  else if (y === 2021) add(8, 8, '山の日');
  else if (y >= 2016) add(8, 11, '山の日');
  add(9, y >= 2003 ? nthMonday(y, 9, 3) : 15, '敬老の日');
  add(9, autumnEquinox(y), '秋分の日');
  if (y === 2020) add(7, 24, 'スポーツの日');
  else if (y === 2021) add(7, 23, 'スポーツの日');
  else if (y >= 2020) add(10, nthMonday(y, 10, 2), 'スポーツの日');
  else if (y >= 2000) add(10, nthMonday(y, 10, 2), '体育の日');
  else add(10, 10, '体育の日');
  add(11, 3, '文化の日');
  add(11, 23, '勤労感謝の日');
  if (y >= 1989 && y <= 2018) add(12, 23, '天皇誕生日');
  // 皇室の慶弔等による特例
  const special = {
    1989: [[2, 24, '昭和天皇の大喪の礼']],
    1990: [[11, 12, '即位礼正殿の儀']],
    1993: [[6, 9, '皇太子徳仁親王の結婚の儀']],
    2019: [[5, 1, '天皇の即位の日'], [10, 22, '即位礼正殿の儀']]
  };
  (special[y] || []).forEach(([m, d, n]) => add(m, d, n));
  return h;
}

/** 振替休日・国民の休日を含めた、その年の休日一覧 */
function holidays(y) {
  const base = baseHolidays(y);
  const all = new Map(base);
  const next = (yy, m, d) => (d < dim(yy, m) ? [yy, m, d + 1] : m < 12 ? [yy, m + 1, 1] : [yy + 1, 1, 1]);
  const prev = (yy, m, d) => (d > 1 ? [yy, m, d - 1] : m > 1 ? [yy, m - 1, dim(yy, m - 1)] : [yy - 1, 12, 31]);
  const isBase = (yy, m, d) => (yy === y ? base : baseHolidays(yy)).has(key(yy, m, d));

  // 振替休日（1973-04-12 施行。2007 年以降は「日曜の祝日の後の最初の平日」）
  for (const k of [...base.keys()].sort()) {
    const [yy, m, d] = k.split('-').map(Number);
    if (dow(yy, m, d) !== 0 || k < '1973-04-12') continue;
    let [ny, nm, nd] = next(yy, m, d);
    if (y >= 2007) {
      while (isBase(ny, nm, nd)) [ny, nm, nd] = next(ny, nm, nd);
    } else if (isBase(ny, nm, nd)) continue;
    if (ny === y) all.set(key(ny, nm, nd), '振替休日');
  }
  // 国民の休日（1985-12-27 施行。祝日に挟まれた祝日でない日。2006 年以前は日曜・振替休日を除く）
  for (let m = 1; m <= 12; m++) {
    for (let d = 1; d <= dim(y, m); d++) {
      const k = key(y, m, d);
      if (k < '1985-12-27' || all.has(k)) continue;
      if (y <= 2006 && dow(y, m, d) === 0) continue;
      if (isBase(...prev(y, m, d)) && isBase(...next(y, m, d))) all.set(k, '国民の休日');
    }
  }
  return all;
}

module.exports = { holidays, springEquinox, autumnEquinox };
