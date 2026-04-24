/**
 * プロジェクト管理アプリ ユーティリティライブラリ
 * グローバルオブジェクト window.Utils として公開
 */
(function () {
  'use strict';

  // ============================================================
  // 祝日データ (2024-2027)
  // ============================================================

  /**
   * 日本の祝日一覧 (2024〜2027年)
   * キー: 'YYYY-MM-DD', 値: 祝日名
   * @type {Object.<string, string>}
   */
  var HOLIDAYS = {
    // ---------- 2024 ----------
    '2024-01-01': '元日',
    '2024-01-08': '成人の日',
    '2024-02-11': '建国記念の日',
    '2024-02-12': '振替休日',
    '2024-02-23': '天皇誕生日',
    '2024-03-20': '春分の日',
    '2024-04-29': '昭和の日',
    '2024-05-03': '憲法記念日',
    '2024-05-04': 'みどりの日',
    '2024-05-05': 'こどもの日',
    '2024-05-06': '振替休日',
    '2024-07-15': '海の日',
    '2024-08-11': '山の日',
    '2024-08-12': '振替休日',
    '2024-09-16': '敬老の日',
    '2024-09-22': '秋分の日',
    '2024-09-23': '振替休日',
    '2024-10-14': 'スポーツの日',
    '2024-11-03': '文化の日',
    '2024-11-04': '振替休日',
    '2024-11-23': '勤労感謝の日',

    // ---------- 2025 ----------
    '2025-01-01': '元日',
    '2025-01-13': '成人の日',
    '2025-02-11': '建国記念の日',
    '2025-02-23': '天皇誕生日',
    '2025-02-24': '振替休日',
    '2025-03-20': '春分の日',
    '2025-04-29': '昭和の日',
    '2025-05-03': '憲法記念日',
    '2025-05-04': 'みどりの日',
    '2025-05-05': 'こどもの日',
    '2025-05-06': '振替休日',
    '2025-07-21': '海の日',
    '2025-08-11': '山の日',
    '2025-09-15': '敬老の日',
    '2025-09-23': '秋分の日',
    '2025-10-13': 'スポーツの日',
    '2025-11-03': '文化の日',
    '2025-11-23': '勤労感謝の日',
    '2025-11-24': '振替休日',

    // ---------- 2026 ----------
    '2026-01-01': '元日',
    '2026-01-12': '成人の日',
    '2026-02-11': '建国記念の日',
    '2026-02-23': '天皇誕生日',
    '2026-03-20': '春分の日',
    '2026-04-29': '昭和の日',
    '2026-05-03': '憲法記念日',
    '2026-05-04': 'みどりの日',
    '2026-05-05': 'こどもの日',
    '2026-05-06': '振替休日',
    '2026-07-20': '海の日',
    '2026-08-11': '山の日',
    '2026-09-21': '敬老の日',
    '2026-09-23': '秋分の日',
    '2026-10-12': 'スポーツの日',
    '2026-11-03': '文化の日',
    '2026-11-23': '勤労感謝の日',

    // ---------- 2027 ----------
    '2027-01-01': '元日',
    '2027-01-11': '成人の日',
    '2027-02-11': '建国記念の日',
    '2027-02-23': '天皇誕生日',
    '2027-03-21': '春分の日',
    '2027-03-22': '振替休日',
    '2027-04-29': '昭和の日',
    '2027-05-03': '憲法記念日',
    '2027-05-04': 'みどりの日',
    '2027-05-05': 'こどもの日',
    '2027-07-19': '海の日',
    '2027-08-11': '山の日',
    '2027-09-20': '敬老の日',
    '2027-09-23': '秋分の日',
    '2027-10-11': 'スポーツの日',
    '2027-11-03': '文化の日',
    '2027-11-23': '勤労感謝の日'
  };

  // ============================================================
  // ID生成
  // ============================================================

  /**
   * ユニークIDを生成する
   * タイムスタンプ (base36) とランダム文字列を組み合わせて生成
   * @returns {string} ユニークID文字列
   */
  function generateId() {
    return Date.now().toString(36) + Math.random().toString(36).substring(2, 9);
  }

  // ============================================================
  // 日付ユーティリティ
  // ============================================================

  /**
   * 日付をスラッシュ区切りでフォーマットする
   * @param {Date} d - 日付オブジェクト
   * @returns {string} 'YYYY/M/D' 形式の文字列 (例: '2024/1/15')
   */
  function formatDate(d) {
    return d.getFullYear() + '/' + (d.getMonth() + 1) + '/' + d.getDate();
  }

  /**
   * 日付を日本語形式でフォーマットする
   * @param {Date} d - 日付オブジェクト
   * @returns {string} 'YYYY年M月D日' 形式の文字列 (例: '2024年1月15日')
   */
  function formatDateJP(d) {
    if (!d) return '--';
    // 文字列('YYYY-MM-DD')の場合は Date に変換
    if (typeof d === 'string') {
      d = parseDate(d);
    }
    return d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日';
  }

  /**
   * 'YYYY-MM-DD' 形式の文字列を Date オブジェクトに変換する
   * @param {string} str - 'YYYY-MM-DD' 形式の日付文字列
   * @returns {Date} パースされた Date オブジェクト
   */
  function parseDate(str) {
    var parts = str.split('-');
    return new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
  }

  /**
   * Date オブジェクトを 'YYYY-MM-DD' 形式の文字列に変換する
   * @param {Date} date - 日付オブジェクト
   * @returns {string} 'YYYY-MM-DD' 形式の文字列
   */
  function dateToStr(date) {
    var y = date.getFullYear();
    var m = ('0' + (date.getMonth() + 1)).slice(-2);
    var d = ('0' + date.getDate()).slice(-2);
    return y + '-' + m + '-' + d;
  }

  /**
   * 2つの日付文字列の差分を日数で返す
   * @param {string} a - 'YYYY-MM-DD' 形式の日付文字列
   * @param {string} b - 'YYYY-MM-DD' 形式の日付文字列
   * @returns {number} 日数差 (整数、a - b)
   */
  function diffDays(a, b) {
    var dateA = parseDate(a);
    var dateB = parseDate(b);
    var diffMs = dateA.getTime() - dateB.getTime();
    return Math.round(diffMs / (1000 * 60 * 60 * 24));
  }

  /**
   * 日付文字列に指定日数を加算する
   * @param {string} str - 'YYYY-MM-DD' 形式の日付文字列
   * @param {number} n - 加算する日数 (負数で減算)
   * @returns {string} 加算後の 'YYYY-MM-DD' 形式の日付文字列
   */
  function addDays(str, n) {
    var d = parseDate(str);
    d.setDate(d.getDate() + n);
    return dateToStr(d);
  }

  /**
   * 今日の日付を 'YYYY-MM-DD' 形式で返す
   * @returns {string} 今日の日付文字列
   */
  function todayStr() {
    return dateToStr(new Date());
  }

  /**
   * 日付範囲をフォーマットする
   * @param {string} start - 'YYYY-MM-DD' 形式の開始日
   * @param {string} end - 'YYYY-MM-DD' 形式の終了日
   * @returns {string} 'YYYY/M/D 〜 YYYY/M/D' 形式の文字列
   */
  function formatDateRange(start, end) {
    return formatDate(parseDate(start)) + ' \u301C ' + formatDate(parseDate(end));
  }

  /**
   * ISO 8601 形式の日時文字列をフォーマットする
   * @param {string} isoStr - ISO 8601 形式の日時文字列
   * @returns {string} 'YYYY/M/D H:MM' 形式の文字列 (例: '2024/1/15 14:30')
   */
  function formatDateTime(isoStr) {
    var d = new Date(isoStr);
    var hours = d.getHours();
    var minutes = ('0' + d.getMinutes()).slice(-2);
    return formatDate(d) + ' ' + hours + ':' + minutes;
  }

  // ============================================================
  // 祝日・営業日ユーティリティ
  // ============================================================

  /**
   * 指定日が祝日かどうかを判定する
   * @param {string} str - 'YYYY-MM-DD' 形式の日付文字列
   * @returns {boolean} 祝日であれば true
   */
  function isHoliday(str) {
    return HOLIDAYS.hasOwnProperty(str);
  }

  /**
   * 指定日が土曜日かどうかを判定する
   * @param {string} str - 'YYYY-MM-DD' 形式の日付文字列
   * @returns {boolean} 土曜日であれば true
   */
  function isSat(str) {
    return parseDate(str).getDay() === 6;
  }

  /**
   * 指定日が日曜日かどうかを判定する
   * @param {string} str - 'YYYY-MM-DD' 形式の日付文字列
   * @returns {boolean} 日曜日であれば true
   */
  function isSun(str) {
    return parseDate(str).getDay() === 0;
  }

  /**
   * 指定日が営業日 (平日かつ祝日でない) かどうかを判定する
   * @param {string} str - 'YYYY-MM-DD' 形式の日付文字列
   * @returns {boolean} 営業日であれば true
   */
  function isWorkday(str) {
    return !isSat(str) && !isSun(str) && !isHoliday(str);
  }

  /**
   * 2つの日付間の営業日数を返す (開始日を含み、終了日を含まない)
   * @param {string} start - 'YYYY-MM-DD' 形式の開始日
   * @param {string} end - 'YYYY-MM-DD' 形式の終了日
   * @returns {number} 営業日数
   */
  function workdaysBetween(start, end) {
    var count = 0;
    var current = start;
    while (current < end) {
      if (isWorkday(current)) {
        count++;
      }
      current = addDays(current, 1);
    }
    return count;
  }

  // ============================================================
  // オブジェクト差分
  // ============================================================

  /**
   * 2つのオブジェクト間の差分を検出する
   * @param {Object} before - 変更前のオブジェクト
   * @param {Object} after - 変更後のオブジェクト
   * @param {Array.<{key: string, label: string}>} fields - 比較対象フィールドの配列
   * @returns {Array.<{label: string, old: *, new: *}>|null} 差分の配列。差分がなければ null
   */
  function diffObject(before, after, fields) {
    var changes = [];
    for (var i = 0; i < fields.length; i++) {
      var key = fields[i].key;
      var label = fields[i].label;
      var oldVal = before[key];
      var newVal = after[key];
      if (oldVal !== newVal) {
        changes.push({
          label: label,
          old: oldVal,
          new: newVal
        });
      }
    }
    return changes.length > 0 ? changes : null;
  }

  // ============================================================
  // デバウンス
  // ============================================================

  /**
   * 関数をデバウンスする
   * 指定したミリ秒間呼び出しがなければ関数を実行する
   * @param {Function} fn - デバウンス対象の関数
   * @param {number} delay - 遅延ミリ秒
   * @returns {Function} デバウンスされた関数
   */
  function debounce(fn, delay) {
    var timer = null;
    return function () {
      var context = this;
      var args = arguments;
      if (timer !== null) {
        clearTimeout(timer);
      }
      timer = setTimeout(function () {
        timer = null;
        fn.apply(context, args);
      }, delay);
    };
  }

  // ============================================================
  // クランプ
  // ============================================================

  /**
   * 値を最小値と最大値の範囲内に制限する
   * @param {number} val - 対象の値
   * @param {number} min - 最小値
   * @param {number} max - 最大値
   * @returns {number} 範囲内に制限された値
   */
  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  // ============================================================
  // HTMLエスケープ
  // ============================================================

  /**
   * HTML特殊文字をエスケープする
   * @param {string} str - エスケープ対象の文字列
   * @returns {string} エスケープ済みの安全な文字列
   */
  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // ============================================================
  // Markdownレンダラー
  // ============================================================

  /**
   * Markdown テキストを HTML に変換する
   * 対応構文: 見出し (#〜###), 太字 (**), 斜体 (*), コードブロック (```),
   * インラインコード (`), リスト (- および 1.), 引用 (>), 水平線 (---), リンク [text](url)
   * @param {string} md - Markdown テキスト
   * @returns {string} 変換後の HTML 文字列
   */
  function renderMarkdown(md) {
    if (!md) return '';

    var lines = md.split('\n');
    var html = [];
    var inCodeBlock = false;
    var inList = false;
    var listType = '';
    var inBlockquote = false;

    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];

      // コードブロックの開始・終了
      if (line.trimStart().indexOf('```') === 0) {
        if (inCodeBlock) {
          html.push('</code></pre>');
          inCodeBlock = false;
        } else {
          closeOpenBlocks();
          inCodeBlock = true;
          html.push('<pre><code>');
        }
        continue;
      }

      // コードブロック内はそのまま出力
      if (inCodeBlock) {
        html.push(escapeHtml(line));
        continue;
      }

      // 空行
      if (line.trim() === '') {
        closeOpenBlocks();
        continue;
      }

      // 水平線
      if (/^-{3,}\s*$/.test(line.trim())) {
        closeOpenBlocks();
        html.push('<hr>');
        continue;
      }

      // 見出し
      var headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
      if (headingMatch) {
        closeOpenBlocks();
        var level = headingMatch[1].length;
        html.push('<h' + level + '>' + renderInline(escapeHtml(headingMatch[2])) + '</h' + level + '>');
        continue;
      }

      // 引用
      if (line.indexOf('>') === 0) {
        var quoteContent = line.replace(/^>\s?/, '');
        if (!inBlockquote) {
          closeOpenBlocks();
          inBlockquote = true;
          html.push('<blockquote>');
        }
        html.push('<p>' + renderInline(escapeHtml(quoteContent)) + '</p>');
        continue;
      }

      // 順序なしリスト
      var ulMatch = line.match(/^[-]\s+(.+)$/);
      if (ulMatch) {
        if (inList && listType !== 'ul') {
          closeOpenBlocks();
        }
        if (!inList || listType !== 'ul') {
          closeOpenBlocks();
          inList = true;
          listType = 'ul';
          html.push('<ul>');
        }
        html.push('<li>' + renderInline(escapeHtml(ulMatch[1])) + '</li>');
        continue;
      }

      // 順序付きリスト
      var olMatch = line.match(/^\d+\.\s+(.+)$/);
      if (olMatch) {
        if (inList && listType !== 'ol') {
          closeOpenBlocks();
        }
        if (!inList || listType !== 'ol') {
          closeOpenBlocks();
          inList = true;
          listType = 'ol';
          html.push('<ol>');
        }
        html.push('<li>' + renderInline(escapeHtml(olMatch[1])) + '</li>');
        continue;
      }

      // 通常の段落
      closeOpenBlocks();
      html.push('<p>' + renderInline(escapeHtml(line)) + '</p>');
    }

    // 最終ブロックを閉じる
    if (inCodeBlock) {
      html.push('</code></pre>');
    }
    closeOpenBlocks();

    return html.join('\n');

    /**
     * 開いているブロック要素を閉じるヘルパー関数
     */
    function closeOpenBlocks() {
      if (inList) {
        html.push(listType === 'ul' ? '</ul>' : '</ol>');
        inList = false;
        listType = '';
      }
      if (inBlockquote) {
        html.push('</blockquote>');
        inBlockquote = false;
      }
    }

    /**
     * インライン要素 (太字・斜体・コード・リンク) を変換するヘルパー関数
     * @param {string} text - エスケープ済みテキスト
     * @returns {string} インライン変換後のHTML
     */
    function renderInline(text) {
      // インラインコード
      text = text.replace(/`([^`]+)`/g, '<code>$1</code>');
      // 太字 (** で囲まれたテキスト)
      text = text.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
      // 斜体 (* で囲まれたテキスト)
      text = text.replace(/\*([^*]+)\*/g, '<em>$1</em>');
      // リンク
      text = text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
      return text;
    }
  }

  // ============================================================
  // グローバルに公開
  // ============================================================

  window.Utils = {
    // ID生成
    generateId: generateId,

    // 日付ユーティリティ
    formatDate: formatDate,
    formatDateJP: formatDateJP,
    parseDate: parseDate,
    dateToStr: dateToStr,
    diffDays: diffDays,
    addDays: addDays,
    todayStr: todayStr,
    formatDateRange: formatDateRange,
    formatDateTime: formatDateTime,

    // 祝日・営業日ユーティリティ
    HOLIDAYS: HOLIDAYS,
    isHoliday: isHoliday,
    isSat: isSat,
    isSun: isSun,
    isWorkday: isWorkday,
    workdaysBetween: workdaysBetween,

    // オブジェクト差分
    diffObject: diffObject,

    // デバウンス
    debounce: debounce,

    // クランプ
    clamp: clamp,

    // HTMLエスケープ
    escapeHtml: escapeHtml,

    // Markdownレンダラー
    renderMarkdown: renderMarkdown
  };
})();
