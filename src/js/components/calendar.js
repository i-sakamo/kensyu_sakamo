/**
 * プロジェクト管理アプリ カレンダービューコンポーネント
 * 月表示・週表示・日表示のカレンダーでタスクを視覚的に管理する。
 * タスクバーのドラッグによる日程移動、フィルタリング、ビュー切り替えを提供する。
 * グローバルオブジェクト window.CalendarView として公開
 * Store, Utils, TaskView, App, Router が先に読み込まれている必要があります
 */
(function () {
  'use strict';

  // ============================================================
  // 定数・状態変数
  // ============================================================

  /** @type {string} 現在のカレンダー表示モード ('month'|'week'|'day') */
  var calView = 'month';

  /** @type {Date} 現在表示中の日付（月・週・日の基準日） */
  var calDate = new Date();

  /** @type {string} プロジェクトフィルタ（空文字で全プロジェクト） */
  var calFilterProject = '';

  /** @type {string} 担当者フィルタ（空文字で全担当者） */
  var calFilterAssignee = '';

  /** @type {number} 1セルあたりの最大表示タスク数 */
  var MAX_VISIBLE_TASKS = 3;

  /** @type {string[]} 曜日ラベル配列（日曜始まり） */
  var DAY_LABELS = ['日', '月', '火', '水', '木', '金', '土'];

  /** @type {Object.<string, string>} ステータスラベルマッピング */
  var STATUS_LABELS = {
    'not-started': '未着手',
    'in-progress': '着手中',
    done: '対応済み',
    'review-requested': 'レビュー依頼中',
    rejected: '差し戻し',
    completed: '完了'
  };

  /** @type {Object|null} ドラッグ中のタスク情報 */
  var dragInfo = null;

  // ============================================================
  // ヘルパー関数
  // ============================================================

  /**
   * 指定した年・月のカレンダーグリッド用日付文字列配列を返す。
   * 前月・翌月のパディング日を含み、日曜始まりの6週分（42日）を返す。
   * @param {number} year - 年
   * @param {number} month - 月（0-11）
   * @returns {string[]} 'YYYY-MM-DD' 形式の日付文字列配列
   */
  function getMonthDays(year, month) {
    var result = [];
    var firstDay = new Date(year, month, 1);
    var startOffset = firstDay.getDay(); // 日曜=0

    // 開始日を計算（前月のパディング）
    var start = new Date(year, month, 1 - startOffset);

    // 6週分 = 42日
    for (var i = 0; i < 42; i++) {
      var d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      result.push(Utils.dateToStr(d));
    }

    // 5週で十分な場合は35日に切り詰める
    var lastDayOfMonth = new Date(year, month + 1, 0).getDate();
    var endOfMonth = new Date(year, month, lastDayOfMonth);
    var lastRow = startOffset + lastDayOfMonth;
    if (lastRow <= 35) {
      result = result.slice(0, 35);
    }

    return result;
  }

  /**
   * 指定した日付を含む週の7日分の日付文字列配列を返す（日曜始まり）。
   * @param {Date} date - 基準日
   * @returns {string[]} 'YYYY-MM-DD' 形式の日付文字列配列（7要素）
   */
  function getWeekDays(date) {
    var result = [];
    var dayOfWeek = date.getDay();
    var sunday = new Date(date.getFullYear(), date.getMonth(), date.getDate() - dayOfWeek);

    for (var i = 0; i < 7; i++) {
      var d = new Date(sunday.getFullYear(), sunday.getMonth(), sunday.getDate() + i);
      result.push(Utils.dateToStr(d));
    }

    return result;
  }

  /**
   * 指定した日付範囲に含まれるタスクを取得する。
   * フィルタ条件（プロジェクト・担当者）を適用する。
   * @param {string} startDate - 'YYYY-MM-DD' 形式の開始日
   * @param {string} endDate - 'YYYY-MM-DD' 形式の終了日
   * @returns {Object[]} フィルタ済みのタスク配列
   */
  function getTasksForDateRange(startDate, endDate) {
    var projectId = Store.currentProjectId;
    if (!projectId) return [];
    var allTasks = Store.getTasks(projectId);

    var filtered = [];
    for (var i = 0; i < allTasks.length; i++) {
      var t = allTasks[i];

      // 日付が未設定のタスクはスキップ
      if (!t.startDate && !t.endDate) continue;

      // 担当者フィルタ
      if (calFilterAssignee && t.assignee !== calFilterAssignee) continue;

      // マイルストーンの場合はstartDateのみで判定
      if (t.isMilestone) {
        var msDate = t.startDate || t.endDate;
        if (msDate >= startDate && msDate <= endDate) {
          filtered.push(t);
        }
        continue;
      }

      // 日付範囲が重なるタスクを取得
      var tStart = t.startDate || t.endDate;
      var tEnd = t.endDate || t.startDate;
      if (tStart <= endDate && tEnd >= startDate) {
        filtered.push(t);
      }
    }

    return filtered;
  }

  /**
   * 現在のビュー・日付に応じた期間ラベル文字列を返す。
   * @returns {string} 表示用の期間ラベル（例: '2026年4月', '2026年4月20日〜26日', '2026年4月22日'）
   */
  function formatPeriodLabel() {
    var y = calDate.getFullYear();
    var m = calDate.getMonth() + 1;
    var d = calDate.getDate();

    if (calView === 'month') {
      return y + '年' + m + '月';
    } else if (calView === 'week') {
      var weekDays = getWeekDays(calDate);
      var startD = Utils.parseDate(weekDays[0]);
      var endD = Utils.parseDate(weekDays[6]);

      if (startD.getMonth() === endD.getMonth()) {
        return startD.getFullYear() + '年' + (startD.getMonth() + 1) + '月' +
          startD.getDate() + '日〜' + endD.getDate() + '日';
      } else {
        return startD.getFullYear() + '年' + (startD.getMonth() + 1) + '月' +
          startD.getDate() + '日〜' +
          endD.getFullYear() + '年' + (endD.getMonth() + 1) + '月' +
          endD.getDate() + '日';
      }
    } else {
      return y + '年' + m + '月' + d + '日';
    }
  }

  /**
   * タスクの表示色を取得する。
   * タスクにカラーが設定されていない場合はデフォルト色を返す。
   * @param {Object} task - タスクオブジェクト
   * @returns {string} CSS色文字列
   */
  function getTaskColor(task) {
    if (task.color) return task.color;

    // プロジェクトごとにデフォルト色を割り当て
    var colors = ['#3498db', '#27ae60', '#f39c12', '#9b59b6', '#e74c3c', '#16a085', '#d35400'];
    if (task.projectId) {
      var hash = 0;
      for (var i = 0; i < task.projectId.length; i++) {
        hash = ((hash << 5) - hash) + task.projectId.charCodeAt(i);
        hash |= 0;
      }
      return colors[Math.abs(hash) % colors.length];
    }
    return colors[0];
  }

  /**
   * 全プロジェクトの担当者一覧を重複なしで取得する。
   * @returns {string[]} 担当者名の配列
   */
  function getAllAssignees() {
    var projectId = Store.currentProjectId;
    var allTasks = projectId ? Store.getTasks(projectId) : [];
    var seen = {};
    var result = [];
    for (var i = 0; i < allTasks.length; i++) {
      var a = allTasks[i].assignee;
      if (a && !seen[a]) {
        seen[a] = true;
        result.push(a);
      }
    }
    result.sort();
    return result;
  }

  /**
   * 日付セルのCSSクラス文字列を生成する。
   * @param {string} dateStr - 'YYYY-MM-DD' 形式の日付文字列
   * @param {number} currentMonth - 現在表示中の月（0-11）
   * @returns {string} スペース区切りのCSSクラス文字列
   */
  function getDayCellClasses(dateStr, currentMonth) {
    var classes = ['cal-day-cell'];
    var d = Utils.parseDate(dateStr);
    var today = Utils.todayStr();

    if (d.getMonth() !== currentMonth) {
      classes.push('other-month');
    }
    if (dateStr === today) {
      classes.push('today');
    }
    if (Utils.isSat(dateStr) || Utils.isSun(dateStr)) {
      classes.push('weekend');
    }
    if (Utils.isHoliday(dateStr)) {
      classes.push('holiday');
    }

    return classes.join(' ');
  }

  // ============================================================
  // ナビゲーション
  // ============================================================

  /**
   * 前の期間へナビゲートする。
   * 月表示なら1か月前、週表示なら1週前、日表示なら1日前に移動する。
   */
  /**
   * 現在のビューに応じてカレンダーまたはマイカレンダーを再描画する
   */
  function rerender() {
    if (Router.getCurrentView() === 'mycalendar') {
      renderMyCalendar();
    } else {
      render();
    }
  }

  function navigatePrev() {
    if (calView === 'month') {
      calDate = new Date(calDate.getFullYear(), calDate.getMonth() - 1, 1);
    } else if (calView === 'week') {
      calDate = new Date(calDate.getFullYear(), calDate.getMonth(), calDate.getDate() - 7);
    } else {
      calDate = new Date(calDate.getFullYear(), calDate.getMonth(), calDate.getDate() - 1);
    }
    rerender();
  }

  /**
   * 次の期間へナビゲートする。
   */
  function navigateNext() {
    if (calView === 'month') {
      calDate = new Date(calDate.getFullYear(), calDate.getMonth() + 1, 1);
    } else if (calView === 'week') {
      calDate = new Date(calDate.getFullYear(), calDate.getMonth(), calDate.getDate() + 7);
    } else {
      calDate = new Date(calDate.getFullYear(), calDate.getMonth(), calDate.getDate() + 1);
    }
    rerender();
  }

  /**
   * 今日の日付にナビゲートする。
   */
  function goToday() {
    calDate = new Date();
    rerender();
  }

  /**
   * カレンダー表示モードを切り替える。
   * @param {string} view - 'month'|'week'|'day'
   */
  function setView(view) {
    calView = view;
    rerender();
  }

  /**
   * プロジェクトフィルタを適用して再描画する。
   */
  function applyProjectFilter() {
    var sel = document.getElementById('cal-filter-project');
    if (sel) {
      calFilterProject = sel.value;
    }
    render();
  }

  /**
   * 担当者フィルタを適用して再描画する。
   */
  function applyAssigneeFilter() {
    var sel = document.getElementById('cal-filter-assignee');
    if (sel) {
      calFilterAssignee = sel.value;
    }
    render();
  }

  /**
   * 指定した日付の日表示に切り替える。
   * @param {string} dateStr - 'YYYY-MM-DD' 形式の日付文字列
   */
  function goToDay(dateStr) {
    calDate = Utils.parseDate(dateStr);
    calView = 'day';
    rerender();
  }

  // ============================================================
  // ツールバー描画
  // ============================================================

  /**
   * ツールバーのHTMLを生成する。
   * ビュー切替ボタン、ナビゲーション、期間ラベル、フィルタを含む。
   * @returns {string} ツールバーHTML文字列
   */
  function renderToolbar() {
    var html = '<div class="cal-toolbar">';

    // ビュー切替ボタングループ
    html += '<div class="cal-view-group">';
    html += '<button class="cal-view-btn' + (calView === 'month' ? ' active' : '') + '" onclick="CalendarView.setView(\'month\')">月</button>';
    html += '<button class="cal-view-btn' + (calView === 'week' ? ' active' : '') + '" onclick="CalendarView.setView(\'week\')">週</button>';
    html += '<button class="cal-view-btn' + (calView === 'day' ? ' active' : '') + '" onclick="CalendarView.setView(\'day\')">日</button>';
    html += '</div>';

    // ナビゲーションボタングループ
    html += '<div class="cal-nav-group">';
    html += '<button class="btn btn-secondary" onclick="CalendarView.navigatePrev()">◀ 前</button>';
    html += '<button class="btn btn-secondary" onclick="CalendarView.goToday()">今日</button>';
    html += '<button class="btn btn-secondary" onclick="CalendarView.navigateNext()">次 ▶</button>';
    html += '</div>';

    // 期間ラベル
    html += '<div class="cal-period-label">' + Utils.escapeHtml(formatPeriodLabel()) + '</div>';

    // フィルタグループ
    html += '<div class="cal-filter-group">';

    // 担当者フィルタ
    html += '<select id="cal-filter-assignee" onchange="CalendarView.applyAssigneeFilter()">';
    html += '<option value="">すべて</option>';
    var assignees = getAllAssignees();
    for (var j = 0; j < assignees.length; j++) {
      var selectedA = (calFilterAssignee === assignees[j]) ? ' selected' : '';
      html += '<option value="' + Utils.escapeHtml(assignees[j]) + '"' + selectedA + '>' + Utils.escapeHtml(assignees[j]) + '</option>';
    }
    html += '</select>';

    html += '</div>';
    html += '</div>';
    return html;
  }

  // ============================================================
  // 月表示描画
  // ============================================================

  /**
   * 月表示のカレンダーグリッドHTMLを生成する。
   * 各週の行にタスクバーを絶対配置で重ねて描画する。
   * @returns {string} 月表示HTML文字列
   */
  function renderMonthView() {
    var year = calDate.getFullYear();
    var month = calDate.getMonth();
    var days = getMonthDays(year, month);
    var today = Utils.todayStr();
    var startDate = days[0];
    var endDate = days[days.length - 1];
    var tasks = getTasksForDateRange(startDate, endDate);

    var html = '<div class="cal-grid">';

    // 曜日ヘッダー行
    for (var h = 0; h < 7; h++) {
      var weekendClass = (h === 0 || h === 6) ? ' weekend' : '';
      html += '<div class="cal-header-cell' + weekendClass + '">' + DAY_LABELS[h] + '</div>';
    }

    // 週ごとに行を描画
    var weekCount = days.length / 7;
    for (var w = 0; w < weekCount; w++) {
      var weekStart = w * 7;
      var weekDays = days.slice(weekStart, weekStart + 7);
      var weekStartDate = weekDays[0];
      var weekEndDate = weekDays[6];

      // 週行のラッパー（タスクバー配置用）
      html += '<div class="cal-week-row" style="display:contents;">';

      // この週に含まれるタスクを収集
      var weekTasks = [];
      var weekMilestones = [];
      for (var ti = 0; ti < tasks.length; ti++) {
        var t = tasks[ti];
        if (t.isMilestone) {
          var msDate = t.startDate || t.endDate;
          if (msDate >= weekStartDate && msDate <= weekEndDate) {
            weekMilestones.push(t);
          }
          continue;
        }
        var tStart = t.startDate || t.endDate;
        var tEnd = t.endDate || t.startDate;
        if (tStart <= weekEndDate && tEnd >= weekStartDate) {
          weekTasks.push(t);
        }
      }

      // 各日セルを描画
      for (var d = 0; d < 7; d++) {
        var dateStr = weekDays[d];
        var cellClasses = getDayCellClasses(dateStr, month);
        var dayNum = Utils.parseDate(dateStr).getDate();

        html += '<div class="' + cellClasses + '" data-date="' + dateStr + '" onclick="CalendarView.goToDay(\'' + dateStr + '\')"';
        html += ' ondragover="event.preventDefault()" ondrop="CalendarView.handleDrop(event, \'' + dateStr + '\')">';
        html += '<div class="cal-day-number">' + dayNum + '</div>';

        // この日のタスクバー・マイルストーンを描画
        var dayTaskCount = 0;
        var dayExtraCount = 0;

        // マイルストーン
        for (var mi = 0; mi < weekMilestones.length; mi++) {
          var ms = weekMilestones[mi];
          var msD = ms.startDate || ms.endDate;
          if (msD === dateStr) {
            if (dayTaskCount < MAX_VISIBLE_TASKS) {
              html += '<span class="cal-milestone-dot" style="background:' + getTaskColor(ms) + ';" title="' + Utils.escapeHtml(ms.name) + '"></span>';
              html += '<span style="font-size:10px;vertical-align:middle;">' + Utils.escapeHtml(ms.name) + '</span><br>';
              dayTaskCount++;
            } else {
              dayExtraCount++;
            }
          }
        }

        // タスクバー（該当日が開始日のもの、またはその週の最初の日のもの）
        for (var ti2 = 0; ti2 < weekTasks.length; ti2++) {
          var task = weekTasks[ti2];
          var tS = task.startDate || task.endDate;
          var tE = task.endDate || task.startDate;

          // この日がタスクバー描画開始日かどうかを判定
          var barStartDate = (tS >= weekStartDate) ? tS : weekStartDate;
          if (barStartDate !== dateStr) continue;

          if (dayTaskCount < MAX_VISIBLE_TASKS) {
            // バーの幅を計算（日数分のセル幅）
            var barEndDate = (tE <= weekEndDate) ? tE : weekEndDate;
            var barStartIdx = d;
            var barEndIdx = 0;
            for (var bd = 0; bd < 7; bd++) {
              if (weekDays[bd] === barEndDate) {
                barEndIdx = bd;
                break;
              }
            }
            var spanDays = barEndIdx - barStartIdx + 1;
            var widthPercent = (spanDays / 7 * 100);

            // タスクバーを描画（position: relativeのセル内に配置）
            html += '<div class="cal-task-bar" draggable="true"';
            html += ' data-task-id="' + task.id + '"';
            html += ' ondragstart="CalendarView.handleDragStart(event, \'' + task.id + '\')"';
            html += ' style="background:' + getTaskColor(task) + ';';
            if (spanDays > 1) {
              html += ' width:calc(' + widthPercent + '% + ' + (spanDays - 1) + 'px); position:relative; z-index:2;';
            }
            html += '" title="' + Utils.escapeHtml(task.name) + '">';
            html += Utils.escapeHtml(task.name);
            html += '</div>';
            dayTaskCount++;
          } else {
            dayExtraCount++;
          }
        }

        // "+N more" インジケーター
        if (dayExtraCount > 0) {
          html += '<div class="cal-more-indicator" onclick="event.stopPropagation(); CalendarView.goToDay(\'' + dateStr + '\')">+' + dayExtraCount + ' more</div>';
        }

        html += '</div>'; // cal-day-cell
      }

      html += '</div>'; // cal-week-row
    }

    html += '</div>'; // cal-grid
    return html;
  }

  // ============================================================
  // 週表示描画
  // ============================================================

  /**
   * 週表示のカレンダーHTMLを生成する。
   * 上部に日付ヘッダー、終日セクションにタスクバーを描画する。
   * @returns {string} 週表示HTML文字列
   */
  function renderWeekView() {
    var weekDays = getWeekDays(calDate);
    var startDate = weekDays[0];
    var endDate = weekDays[6];
    var tasks = getTasksForDateRange(startDate, endDate);
    var today = Utils.todayStr();

    var html = '';

    // 日付ヘッダー
    html += '<div class="cal-week-header">';
    for (var h = 0; h < 7; h++) {
      var d = Utils.parseDate(weekDays[h]);
      var isToday = weekDays[h] === today;
      var isWeekend = (h === 0 || h === 6);
      var cls = 'cal-header-cell';
      if (isWeekend) cls += ' weekend';
      if (isToday) cls += ' today';
      html += '<div class="' + cls + '">';
      html += DAY_LABELS[h] + ' ' + (d.getMonth() + 1) + '/' + d.getDate();
      html += '</div>';
    }
    html += '</div>';

    // 終日セクション（タスクバー配置）
    html += '<div class="cal-week-allday">';

    // 背景セル
    for (var bg = 0; bg < 7; bg++) {
      var bgCls = 'cal-day-cell';
      if (bg === 0 || bg === 6) bgCls += ' weekend';
      if (Utils.isHoliday(weekDays[bg])) bgCls += ' holiday';
      if (weekDays[bg] === today) bgCls += ' today';
      html += '<div class="' + bgCls + '" data-date="' + weekDays[bg] + '"';
      html += ' ondragover="event.preventDefault()" ondrop="CalendarView.handleDrop(event, \'' + weekDays[bg] + '\')"';
      html += ' style="min-height:60px;">';

      // この日に含まれるマイルストーンを描画
      for (var mi = 0; mi < tasks.length; mi++) {
        var ms = tasks[mi];
        if (!ms.isMilestone) continue;
        var msDate = ms.startDate || ms.endDate;
        if (msDate === weekDays[bg]) {
          html += '<div style="display:flex;align-items:center;gap:4px;margin-bottom:2px;">';
          html += '<span class="cal-milestone-dot" style="background:' + getTaskColor(ms) + ';"></span>';
          html += '<span style="font-size:10px;">' + Utils.escapeHtml(ms.name) + '</span>';
          html += '</div>';
        }
      }

      // 通常タスクバー
      for (var ti = 0; ti < tasks.length; ti++) {
        var t = tasks[ti];
        if (t.isMilestone) continue;

        var tStart = t.startDate || t.endDate;
        var tEnd = t.endDate || t.startDate;
        if (!(tStart <= weekDays[bg] && tEnd >= weekDays[bg])) continue;

        // バーの開始日がこの日かこの週の最初の日のとき描画
        var barStartDate = (tStart >= startDate) ? tStart : startDate;
        if (barStartDate !== weekDays[bg]) continue;

        var barEndDate = (tEnd <= endDate) ? tEnd : endDate;
        var startIdx = bg;
        var endIdx = 0;
        for (var ei = 0; ei < 7; ei++) {
          if (weekDays[ei] === barEndDate) { endIdx = ei; break; }
        }
        var span = endIdx - startIdx + 1;

        html += '<div class="cal-week-task-bar" draggable="true"';
        html += ' data-task-id="' + t.id + '"';
        html += ' ondragstart="CalendarView.handleDragStart(event, \'' + t.id + '\')"';
        html += ' style="background:' + getTaskColor(t) + ';';
        if (span > 1) {
          html += ' width:calc(' + (span / 7 * 100) + '% + ' + (span - 1) + 'px); position:relative; z-index:2;';
        }
        html += '" title="' + Utils.escapeHtml(t.name) + '">';
        html += Utils.escapeHtml(t.name);
        html += '</div>';
      }

      html += '</div>';
    }

    html += '</div>';
    return html;
  }

  // ============================================================
  // 日表示描画
  // ============================================================

  /**
   * 日表示のカレンダーHTMLを生成する。
   * 選択した日に含まれるタスクをカード形式で一覧表示する。
   * @returns {string} 日表示HTML文字列
   */
  function renderDayView() {
    var dateStr = Utils.dateToStr(calDate);
    var tasks = getTasksForDateRange(dateStr, dateStr);

    var html = '<div class="cal-day-view">';

    // 日付タイトル
    var dayLabel = DAY_LABELS[calDate.getDay()];
    html += '<h3 style="margin-bottom:16px;">' + Utils.formatDateJP(calDate) + '（' + dayLabel + '）</h3>';

    // マイルストーン
    var milestones = [];
    var normalTasks = [];
    for (var i = 0; i < tasks.length; i++) {
      if (tasks[i].isMilestone) {
        milestones.push(tasks[i]);
      } else {
        normalTasks.push(tasks[i]);
      }
    }

    if (milestones.length > 0) {
      html += '<h4 style="margin-bottom:8px; font-size:var(--font-size-sm); color:var(--text-secondary);">マイルストーン</h4>';
      for (var mi = 0; mi < milestones.length; mi++) {
        var ms = milestones[mi];
        html += '<div class="cal-day-milestone">';
        html += '<span class="cal-milestone-dot" style="background:' + getTaskColor(ms) + ';"></span>';
        html += '<span>' + Utils.escapeHtml(ms.name) + '</span>';
        html += '</div>';
      }
    }

    // 通常タスク
    if (normalTasks.length > 0) {
      html += '<h4 style="margin-bottom:8px; font-size:var(--font-size-sm); color:var(--text-secondary);">タスク</h4>';
      for (var ti = 0; ti < normalTasks.length; ti++) {
        var t = normalTasks[ti];
        var color = getTaskColor(t);
        var statusLabel = STATUS_LABELS[t.workflowStatus] || t.workflowStatus || '未着手';

        html += '<div class="cal-day-task-card" style="border-left-color:' + color + ';">';

        // タスク名
        html += '<div style="font-weight:var(--font-weight-bold); margin-bottom:4px;">' + Utils.escapeHtml(t.name) + '</div>';

        // 期間
        if (t.startDate || t.endDate) {
          html += '<div style="font-size:var(--font-size-sm); color:var(--text-secondary); margin-bottom:4px;">';
          html += '📅 ';
          if (t.startDate && t.endDate) {
            html += t.startDate + ' 〜 ' + t.endDate;
          } else {
            html += t.startDate || t.endDate;
          }
          html += '</div>';
        }

        // 担当者
        if (t.assignee) {
          html += '<div style="font-size:var(--font-size-sm); color:var(--text-secondary); margin-bottom:4px;">';
          html += '👤 ' + Utils.escapeHtml(t.assignee);
          html += '</div>';
        }

        // 進捗
        html += '<div style="font-size:var(--font-size-sm); color:var(--text-secondary); margin-bottom:4px;">';
        html += '進捗: ' + (t.progress || 0) + '%';
        html += ' <span style="display:inline-block; width:60px; height:6px; background:var(--border-color-light); border-radius:3px; vertical-align:middle; overflow:hidden;">';
        html += '<span style="display:block; height:100%; width:' + (t.progress || 0) + '%; background:' + color + '; border-radius:3px;"></span>';
        html += '</span>';
        html += '</div>';

        // ステータスバッジ
        html += '<div>';
        var statusClass = t.workflowStatus ? 'status-' + t.workflowStatus : 'status-not-started';
        html += '<span style="display:inline-block; padding:2px 8px; border-radius:var(--radius-full); font-size:var(--font-size-xs);';
        html += ' background:var(--' + statusClass + '-bg, var(--bg-hover));';
        html += ' color:var(--' + statusClass + ', var(--text-secondary));">';
        html += Utils.escapeHtml(statusLabel);
        html += '</span>';
        html += '</div>';

        html += '</div>'; // cal-day-task-card
      }
    }

    if (milestones.length === 0 && normalTasks.length === 0) {
      html += '<div style="text-align:center; color:var(--text-muted); padding:32px;">この日にタスクはありません</div>';
    }

    html += '</div>'; // cal-day-view
    return html;
  }

  // ============================================================
  // ドラッグ＆ドロップ
  // ============================================================

  /**
   * タスクバーのドラッグ開始ハンドラ。
   * @param {DragEvent} event - ドラッグイベント
   * @param {string} taskId - ドラッグ対象のタスクID
   */
  function handleDragStart(event, taskId) {
    var task = Store.getTask(taskId);
    if (!task) return;

    dragInfo = {
      taskId: taskId,
      originalStartDate: task.startDate,
      originalEndDate: task.endDate
    };

    event.dataTransfer.setData('text/plain', taskId);
    event.dataTransfer.effectAllowed = 'move';
  }

  /**
   * タスクバーのドロップハンドラ。
   * ドロップ先の日付に応じてタスクの開始日・終了日をシフトする。
   * @param {DragEvent} event - ドロップイベント
   * @param {string} targetDate - ドロップ先の日付文字列 'YYYY-MM-DD'
   */
  function handleDrop(event, targetDate) {
    event.preventDefault();

    if (!dragInfo) return;

    var task = Store.getTask(dragInfo.taskId);
    if (!task) {
      dragInfo = null;
      return;
    }

    // 日付のオフセットを計算
    var origStart = dragInfo.originalStartDate || dragInfo.originalEndDate;
    if (!origStart) {
      dragInfo = null;
      return;
    }

    var dayOffset = Utils.diffDays(targetDate, origStart);

    // 開始日・終了日をシフト
    var newData = {};
    if (task.startDate) {
      newData.startDate = Utils.addDays(task.startDate, dayOffset);
    }
    if (task.endDate) {
      newData.endDate = Utils.addDays(task.endDate, dayOffset);
    }

    Store.updateTask(dragInfo.taskId, newData);
    dragInfo = null;
    render();
  }

  // ============================================================
  // メイン描画
  // ============================================================

  /**
   * カレンダービュー全体を描画する。
   * ツールバー、カレンダー本体（月・週・日）を #view-calendar に出力する。
   */
  function render() {
    var container = document.getElementById('view-calendar');
    if (!container) return;

    // プロジェクトが1つもない場合は空状態を表示
    var projects = Store.getProjects();
    if (projects.length === 0) {
      container.innerHTML = '<div style="text-align:center;padding:60px 20px;color:var(--text-muted);">' +
        '<div style="font-size:2rem;margin-bottom:12px;">🗓️</div>' +
        '<h3 style="margin:0 0 8px;font-size:1.1rem;color:var(--text-primary);">カレンダー</h3>' +
        '<p style="margin:0 0 20px;font-size:0.9rem;line-height:1.6;">タスクの期間をカレンダー上に表示します。月・週・日の切り替え、ドラッグでの日程変更が可能です。</p>' +
        '<div style="display:flex;gap:8px;justify-content:center;">' +
        '<button class="btn btn-secondary" onclick="Router.navigate(\'project\')">プロジェクト一覧へ</button>' +
        '<button class="btn btn-primary" onclick="Router.navigate(\'project\');setTimeout(function(){ProjectView.openCreateModal();},200);">＋ プロジェクトを作成</button>' +
        '</div>' +
        '</div>';
      return;
    }

    var html = '';

    // ツールバー
    html += renderToolbar();

    // カレンダー本体
    if (calView === 'month') {
      html += renderMonthView();
    } else if (calView === 'week') {
      html += renderWeekView();
    } else {
      html += renderDayView();
    }

    container.innerHTML = html;
  }

  // ============================================================
  // マイカレンダー（トップ画面用：自分の担当タスクを全プロジェクト横断表示）
  // ============================================================

  /** @type {boolean} マイカレンダーモードかどうか */
  var _isMyCalendarMode = false;

  /**
   * マイカレンダー用のタスク取得。
   * 全プロジェクトから自分の担当タスク（assignee === userName）を取得し、
   * 日付範囲でフィルタして返す。各タスクに _projectName を付与する。
   * @param {string} startDate - 開始日 ('YYYY-MM-DD')
   * @param {string} endDate - 終了日 ('YYYY-MM-DD')
   * @returns {Object[]} タスク配列
   */
  function getMyTasksForDateRange(startDate, endDate) {
    var userName = Store.getSettings().userName;
    if (!userName) return [];

    var allTasks = Store.getAllTasks();
    var filtered = [];

    for (var i = 0; i < allTasks.length; i++) {
      var t = allTasks[i];

      // 自分の担当タスクまたはレビュアーとしてのタスクのみ
      if (t.assignee !== userName && t.reviewerId !== userName) continue;

      // 日付未設定はスキップ
      if (!t.startDate && !t.endDate) continue;

      // プロジェクト名を付与
      var proj = Store.getProject(t.projectId);
      t._projectName = proj ? proj.name : '';

      // マイルストーン
      if (t.isMilestone) {
        var msDate = t.startDate || t.endDate;
        if (msDate >= startDate && msDate <= endDate) {
          filtered.push(t);
        }
        continue;
      }

      // 日付範囲フィルタ
      var tStart = t.startDate || t.endDate;
      var tEnd = t.endDate || t.startDate;
      if (tStart <= endDate && tEnd >= startDate) {
        filtered.push(t);
      }
    }

    return filtered;
  }

  /**
   * マイカレンダービューを描画する。
   * #view-mycalendar に出力する。
   */
  function renderMyCalendar() {
    var container = document.getElementById('view-mycalendar');
    if (!container) return;

    var userName = Store.getSettings().userName;
    if (!userName) {
      container.innerHTML =
        '<div style="text-align:center;padding:60px 20px;color:var(--text-muted);">' +
        '<div style="font-size:2rem;margin-bottom:12px;">🗓️</div>' +
        '<h3 style="margin:0 0 8px;font-size:1.1rem;color:var(--text-primary);">マイカレンダー</h3>' +
        '<p style="margin:0 0 20px;font-size:0.9rem;line-height:1.6;">自分の担当タスクをカレンダーに表示します。<br>設定でユーザー名を登録してください。</p>' +
        '<button class="btn btn-primary" onclick="document.getElementById(\'settingsModal\').classList.add(\'open\')">⚙️ 設定を開く</button>' +
        '</div>';
      return;
    }

    _isMyCalendarMode = true;

    var html = '';

    // ツールバー
    html += '<div class="cal-toolbar">';
    // ビュー切り替え
    html += '<div class="cal-view-group">';
    html += '<button class="cal-view-btn' + (calView === 'month' ? ' active' : '') + '" onclick="CalendarView.setView(\'month\')">月</button>';
    html += '<button class="cal-view-btn' + (calView === 'week' ? ' active' : '') + '" onclick="CalendarView.setView(\'week\')">週</button>';
    html += '<button class="cal-view-btn' + (calView === 'day' ? ' active' : '') + '" onclick="CalendarView.setView(\'day\')">日</button>';
    html += '</div>';
    // ナビゲーション
    html += '<div class="cal-nav-group">';
    html += '<button class="btn btn-secondary" onclick="CalendarView.navigatePrev()" style="font-size:var(--font-size-sm);">◀</button>';
    html += '<button class="btn btn-secondary" onclick="CalendarView.goToday()" style="font-size:var(--font-size-sm);">今日</button>';
    html += '<button class="btn btn-secondary" onclick="CalendarView.navigateNext()" style="font-size:var(--font-size-sm);">▶</button>';
    html += '</div>';
    html += '<div class="cal-period-label">' + Utils.escapeHtml(formatPeriodLabel()) + '</div>';
    html += '<div style="margin-left:auto;font-size:0.85rem;color:var(--text-muted);">👤 ' + Utils.escapeHtml(userName) + ' の担当タスク</div>';
    html += '</div>';

    // カレンダー本体
    if (calView === 'month') {
      html += renderMyMonthView();
    } else if (calView === 'week') {
      html += renderMyWeekView();
    } else {
      html += renderMyDayView();
    }

    container.innerHTML = html;
    _isMyCalendarMode = false;
  }

  /**
   * マイカレンダー月表示を描画する
   * @returns {string} HTML文字列
   */
  function renderMyMonthView() {
    var year = calDate.getFullYear();
    var month = calDate.getMonth();
    var days = getMonthDays(year, month);
    var today = Utils.todayStr();
    var startDate = days[0];
    var endDate = days[days.length - 1];
    var tasks = getMyTasksForDateRange(startDate, endDate);

    var html = '<div class="cal-grid">';

    // 曜日ヘッダー行
    for (var h = 0; h < 7; h++) {
      var weekendClass = (h === 0 || h === 6) ? ' weekend' : '';
      html += '<div class="cal-header-cell' + weekendClass + '">' + DAY_LABELS[h] + '</div>';
    }

    // 週ごとに行を描画
    var weekCount = days.length / 7;
    for (var w = 0; w < weekCount; w++) {
      var weekStart = w * 7;
      var weekDays = days.slice(weekStart, weekStart + 7);
      var weekStartDate = weekDays[0];
      var weekEndDate = weekDays[6];

      var weekTasks = [];
      var weekMilestones = [];
      for (var ti = 0; ti < tasks.length; ti++) {
        var t = tasks[ti];
        if (t.isMilestone) {
          var msDate = t.startDate || t.endDate;
          if (msDate >= weekStartDate && msDate <= weekEndDate) weekMilestones.push(t);
          continue;
        }
        var tStart = t.startDate || t.endDate;
        var tEnd = t.endDate || t.startDate;
        if (tStart <= weekEndDate && tEnd >= weekStartDate) weekTasks.push(t);
      }

      for (var d = 0; d < 7; d++) {
        var dateStr = weekDays[d];
        var cellClasses = getDayCellClasses(dateStr, month);
        var dayNum = Utils.parseDate(dateStr).getDate();

        html += '<div class="' + cellClasses + '" onclick="CalendarView.setView(\'day\');CalendarView.goToDay(\'' + dateStr + '\')">';
        html += '<div class="cal-day-number">' + dayNum + '</div>';

        var dayTaskCount = 0;
        var dayExtraCount = 0;

        // マイルストーン
        for (var mi = 0; mi < weekMilestones.length; mi++) {
          var ms = weekMilestones[mi];
          if ((ms.startDate || ms.endDate) === dateStr) {
            if (dayTaskCount < MAX_VISIBLE_TASKS) {
              html += '<span class="cal-milestone-dot" style="background:' + getTaskColor(ms) + ';"></span>';
              html += '<span style="font-size:9px;">' + Utils.escapeHtml((ms._projectName || '') + ':' + ms.name) + '</span><br>';
              dayTaskCount++;
            } else { dayExtraCount++; }
          }
        }

        // タスクバー
        for (var ti2 = 0; ti2 < weekTasks.length; ti2++) {
          var task = weekTasks[ti2];
          var tS = task.startDate || task.endDate;
          var tE = task.endDate || task.startDate;
          var barStartDate = (tS >= weekStartDate) ? tS : weekStartDate;
          if (barStartDate !== dateStr) continue;

          if (dayTaskCount < MAX_VISIBLE_TASKS) {
            var barEndDate = (tE <= weekEndDate) ? tE : weekEndDate;
            var barEndIdx = 0;
            for (var bd = 0; bd < 7; bd++) { if (weekDays[bd] === barEndDate) { barEndIdx = bd; break; } }
            var spanDays = barEndIdx - d + 1;
            var widthPercent = (spanDays / 7 * 100);

            html += '<div class="cal-task-bar" style="background:' + getTaskColor(task) + ';';
            if (spanDays > 1) { html += 'width:calc(' + widthPercent + '% + ' + (spanDays - 1) + 'px);position:relative;z-index:2;'; }
            html += '" title="' + Utils.escapeHtml(task._projectName + ' / ' + task.name) + '">';
            html += Utils.escapeHtml(task._projectName ? task._projectName + ':' : '') + Utils.escapeHtml(task.name);
            html += '</div>';
            dayTaskCount++;
          } else { dayExtraCount++; }
        }

        if (dayExtraCount > 0) {
          html += '<div class="cal-more-indicator">+' + dayExtraCount + '</div>';
        }

        html += '</div>';
      }
    }

    html += '</div>';
    return html;
  }

  /**
   * マイカレンダー週表示を描画する
   * @returns {string} HTML文字列
   */
  function renderMyWeekView() {
    var days = getWeekDays(calDate);
    var tasks = getMyTasksForDateRange(days[0], days[6]);

    var html = '<div class="cal-week-header">';
    for (var h = 0; h < 7; h++) {
      var dateObj = Utils.parseDate(days[h]);
      var weekendClass = (h === 0 || h === 6) ? ' weekend' : '';
      html += '<div class="cal-header-cell' + weekendClass + '">';
      html += DAY_LABELS[h] + ' ' + dateObj.getDate();
      html += '</div>';
    }
    html += '</div>';

    html += '<div class="cal-week-allday">';
    for (var d = 0; d < 7; d++) {
      html += '<div class="cal-day-cell" style="min-height:80px;padding:4px;">';
      for (var ti = 0; ti < tasks.length; ti++) {
        var t = tasks[ti];
        var tS = t.startDate || t.endDate;
        var tE = t.endDate || t.startDate;
        if (t.isMilestone) {
          if ((t.startDate || t.endDate) === days[d]) {
            html += '<span class="cal-milestone-dot" style="background:' + getTaskColor(t) + ';"></span>';
            html += '<span style="font-size:9px;">' + Utils.escapeHtml((t._projectName || '') + ':' + t.name) + '</span><br>';
          }
        } else if (tS <= days[d] && tE >= days[d]) {
          html += '<div class="cal-task-bar" style="background:' + getTaskColor(t) + ';" title="' + Utils.escapeHtml(t._projectName + ' / ' + t.name) + '">';
          html += Utils.escapeHtml(t._projectName ? t._projectName + ':' : '') + Utils.escapeHtml(t.name);
          html += '</div>';
        }
      }
      html += '</div>';
    }
    html += '</div>';
    return html;
  }

  /**
   * マイカレンダー日表示を描画する
   * @returns {string} HTML文字列
   */
  function renderMyDayView() {
    var dateStr = Utils.dateToStr(calDate);
    var tasks = getMyTasksForDateRange(dateStr, dateStr);

    var html = '<div class="cal-day-view">';

    if (tasks.length === 0) {
      html += '<div style="text-align:center;color:var(--text-muted);padding:32px;">この日に担当タスクはありません</div>';
    } else {
      for (var i = 0; i < tasks.length; i++) {
        var t = tasks[i];
        var color = getTaskColor(t);
        html += '<div class="cal-day-task-card" style="border-left-color:' + color + ';">';
        html += '<div style="font-size:0.78rem;color:var(--text-muted);margin-bottom:4px;">📁 ' + Utils.escapeHtml(t._projectName || '') + '</div>';
        html += '<div style="font-weight:600;margin-bottom:4px;">' + Utils.escapeHtml(t.name) + '</div>';
        html += '<div style="font-size:var(--font-size-sm);color:var(--text-secondary);">';
        if (t.isMilestone) {
          html += '◆ マイルストーン';
        } else {
          html += Utils.formatDateJP(t.startDate) + ' 〜 ' + Utils.formatDateJP(t.endDate);
        }
        html += '</div>';
        if (t.workflowStatus) {
          html += '<div style="font-size:var(--font-size-xs);margin-top:4px;"><span class="badge badge-secondary">' + Utils.escapeHtml(t.workflowStatus) + '</span></div>';
        }
        html += '</div>';
      }
    }

    html += '</div>';
    return html;
  }

  // ============================================================
  // ビュー切り替え・ナビゲーション（マイカレンダー対応）
  // ============================================================

  // ============================================================
  // 公開オブジェクト
  // ============================================================

  /** @namespace CalendarView */
  var CalendarView = {
    /** カレンダー全体を描画する */
    render: render,
    /** マイカレンダーを描画する */
    renderMyCalendar: renderMyCalendar,
    /** 表示モードを切り替える */
    setView: setView,
    /** 前の期間へナビゲートする */
    navigatePrev: navigatePrev,
    /** 次の期間へナビゲートする */
    navigateNext: navigateNext,
    /** 今日にナビゲートする */
    goToday: goToday,
    /** 指定した日の日表示に切り替える */
    goToDay: goToDay,
    /** プロジェクトフィルタを適用する */
    applyProjectFilter: applyProjectFilter,
    /** 担当者フィルタを適用する */
    applyAssigneeFilter: applyAssigneeFilter,
    /** ドラッグ開始ハンドラ */
    handleDragStart: handleDragStart,
    /** ドロップハンドラ */
    handleDrop: handleDrop
  };

  window.CalendarView = CalendarView;
})();
