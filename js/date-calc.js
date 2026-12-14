/**
 * SMART TOOLS - 日数計算のロジック（DOM に依存しない純粋関数）
 *
 * ブラウザでは window.SmartDateCalc として、Node.js では require() で利用できます。
 *
 * 【日付の扱い方】
 * 日付は「1970-01-01 を 0 とした通し日番号（整数）」に変換して計算します。
 * Date の時刻・タイムゾーン・夏時間を一切経由しないため、
 * 時差による 1 日のずれや、時刻による端数（23 時間の日など）は発生しません。
 * 変換はグレゴリオ暦の整数演算（Howard Hinnant の days_from_civil）で行い、
 * うるう年（4 で割り切れる年。ただし 100 で割り切れる年は 400 で割り切れる場合のみ）を正しく扱います。
 */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SmartDateCalc = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /** 入力できる日付の範囲（HTML の min / max と合わせる） */
  var MIN_ISO = '1000-01-01';
  var MAX_ISO = '9999-12-31';

  function isLeapYear(y) {
    return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  }

  function daysInMonth(y, m) {
    return [31, isLeapYear(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
  }

  /** 年月日 → 通し日番号（1970-01-01 = 0） */
  function toDayNumber(y, m, d) {
    y -= m <= 2 ? 1 : 0;
    var era = Math.floor(y / 400);
    var yoe = y - era * 400;
    var mp = (m + 9) % 12;
    var doy = Math.floor((153 * mp + 2) / 5) + d - 1;
    var doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
    return era * 146097 + doe - 719468;
  }

  /** 通し日番号 → {y, m, d} */
  function fromDayNumber(n) {
    n += 719468;
    var era = Math.floor(n / 146097);
    var doe = n - era * 146097;
    var yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
    var doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
    var mp = Math.floor((5 * doy + 2) / 153);
    var d = doy - Math.floor((153 * mp + 2) / 5) + 1;
    var m = mp < 10 ? mp + 3 : mp - 9;
    return { y: yoe + era * 400 + (m <= 2 ? 1 : 0), m: m, d: d };
  }

  /** 曜日（0 = 日曜 … 6 = 土曜）。1970-01-01 は木曜 */
  function weekday(n) {
    return (((n + 4) % 7) + 7) % 7;
  }

  function pad(n, len) {
    var s = String(n);
    while (s.length < len) s = '0' + s;
    return s;
  }

  function toISO(n) {
    var c = fromDayNumber(n);
    return pad(c.y, 4) + '-' + pad(c.m, 2) + '-' + pad(c.d, 2);
  }

  /**
   * "YYYY-MM-DD" を検証して通し日番号に変換
   * @returns {{ok: true, value: number} | {ok: false, error: 'empty'|'invalid'|'range'}}
   */
  function parseISODate(raw) {
    var s = raw == null ? '' : String(raw).trim();
    if (s === '') return { ok: false, error: 'empty' };
    var m = /^(\d{4,})-(\d{2})-(\d{2})$/.exec(s);
    if (!m) return { ok: false, error: 'invalid' };
    var y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
    if (mo < 1 || mo > 12 || d < 1 || d > daysInMonth(y, mo)) return { ok: false, error: 'invalid' };
    if (s < MIN_ISO || s.length > MAX_ISO.length || s > MAX_ISO) return { ok: false, error: 'range' };
    return { ok: true, value: toDayNumber(y, mo, d) };
  }

  /** 端末のローカル日付（年月日のみ）を通し日番号に。時刻は使わない */
  function todayFrom(date) {
    var now = date || new Date();
    return toDayNumber(now.getFullYear(), now.getMonth() + 1, now.getDate());
  }

  /**
   * A. 2 つの日付の間の日数
   *   days      : 終了日 − 開始日（開始日を含まない数え方。例: 1/1→1/2 は 1 日）
   *   inclusive : 開始日と終了日の両方を含む日数（days + 1）
   *   開始日が後の場合は入れ替えて計算し swapped = true を返す
   */
  function between(start, end) {
    var swapped = start > end;
    var a = swapped ? end : start;
    var b = swapped ? start : end;
    var days = b - a;
    return {
      start: a,
      end: b,
      swapped: swapped,
      days: days,
      inclusive: days + 1,
      weeks: Math.floor(days / 7),
      weekRemainder: days % 7
    };
  }

  /**
   * B / C. 今日と指定日の関係
   *   diff > 0 : 指定日は未来（あと diff 日）
   *   diff = 0 : 今日
   *   diff < 0 : 指定日は過去（-diff 日経過）
   */
  function relative(today, target) {
    var diff = target - today;
    return {
      diff: diff,
      abs: Math.abs(diff),
      status: diff > 0 ? 'future' : diff < 0 ? 'past' : 'today'
    };
  }

  /** 祝日データ（SmartHolidaysJP 形式）を検索しやすい形に変換 */
  function createHolidayCalendar(data) {
    var parsedFrom = parseISODate(data.from);
    var parsedTo = parseISODate(data.to);
    var list = [];
    Object.keys(data.years).forEach(function (year) {
      data.years[year].split(' ').forEach(function (item) {
        var md = item.split(':')[0];
        var idx = Number(item.split(':')[1]);
        list.push({
          day: toDayNumber(Number(year), Number(md.slice(0, 2)), Number(md.slice(2, 4))),
          name: data.names[idx]
        });
      });
    });
    list.sort(function (x, y) { return x.day - y.day; });
    return { from: parsedFrom.value, to: parsedTo.value, list: list, source: data.source };
  }

  /** 平日（月〜金）の数を [a, b] の範囲（両端を含む）で数える。O(1) */
  function countWeekdays(a, b) {
    var total = b - a + 1;
    var weeks = Math.floor(total / 7);
    var count = weeks * 5;
    for (var n = a + weeks * 7; n <= b; n++) {
      var w = weekday(n);
      if (w !== 0 && w !== 6) count++;
    }
    return count;
  }

  /**
   * D. 営業日数（開始日と終了日を含む。土日を除外、オプションで祝日も除外）
   * @param {number} start
   * @param {number} end
   * @param {object|null} calendar createHolidayCalendar の戻り値。null なら祝日は除外しない
   */
  function businessDays(start, end, calendar) {
    var swapped = start > end;
    var a = swapped ? end : start;
    var b = swapped ? start : end;
    var total = b - a + 1;
    var weekdays = countWeekdays(a, b);
    var holidays = [];
    var uncovered = null;

    if (calendar) {
      // 平日にあたる祝日のみ差し引く（土日の祝日は二重に数えない）
      for (var i = 0; i < calendar.list.length; i++) {
        var h = calendar.list[i];
        if (h.day > b) break;
        if (h.day >= a) {
          var w = weekday(h.day);
          if (w !== 0 && w !== 6) holidays.push(h);
        }
      }
      // 祝日データの収録範囲外の期間
      if (a < calendar.from || b > calendar.to) {
        uncovered = {
          before: a < calendar.from ? { from: a, to: Math.min(b, calendar.from - 1) } : null,
          after: b > calendar.to ? { from: Math.max(a, calendar.to + 1), to: b } : null
        };
      }
    }

    return {
      start: a,
      end: b,
      swapped: swapped,
      totalDays: total,
      weekendDays: total - weekdays,
      holidays: holidays,
      businessDays: weekdays - holidays.length,
      holidaysApplied: !!calendar,
      uncovered: uncovered
    };
  }

  return {
    MIN_ISO: MIN_ISO,
    MAX_ISO: MAX_ISO,
    isLeapYear: isLeapYear,
    daysInMonth: daysInMonth,
    toDayNumber: toDayNumber,
    fromDayNumber: fromDayNumber,
    weekday: weekday,
    toISO: toISO,
    parseISODate: parseISODate,
    todayFrom: todayFrom,
    between: between,
    relative: relative,
    createHolidayCalendar: createHolidayCalendar,
    countWeekdays: countWeekdays,
    businessDays: businessDays
  };
});
