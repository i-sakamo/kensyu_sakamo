/**
 * プロジェクト管理アプリ ガントチャートビューコンポーネント
 * ガントチャートの描画・操作を管理する最も複雑なビュー。
 * WBSペインとタイムラインペインの同期スクロール、バーのドラッグ＆リサイズ、
 * 依存関係矢印の描画、クリティカルパス表示などを提供する。
 * グローバルオブジェクト window.GanttView として公開
 * Store, Utils, TaskView, App, Router が先に読み込まれている必要があります
 */
(function () {
  'use strict';

  // ============================================================
  // 定数・状態変数
  // ============================================================

  /** @type {string} 現在のスケール ('day'|'week'|'month'|'quarter') */
  var ganttScale = 'day';

  /** @type {Object.<string, number>} スケールごとの1日あたりピクセル数 */
  var DAY_PX = { day: 40, week: 16, month: 5, quarter: 1.8 };

  /** @type {boolean} 編集ロック状態 */
  var isLocked = false;

  /** @type {Object.<string, boolean>} 列表示設定 */
  var colVisibility = {
    startDate: true,
    endDate: true,
    progress: true,
    assignee: true,
    priority: true,
    workdays: true,
    status: true
  };

  /** @type {number} WBSペインの幅（ピクセル） */
  var wbsWidth = 750;

  /** @type {boolean} クリティカルパス表示フラグ */
  var showCriticalPath = false;

  /** @type {string|null} 選択中のタスクID */
  var selectedTaskId = null;

  /** @type {HTMLElement|null} ツールチップ要素 */
  var tooltipEl = null;

  /** @type {string} 優先度ラベルマッピング */
  var PRIORITY_LABELS = { high: '高', medium: '中', low: '低' };

  /** @type {Object.<string, string>} ステータスラベルマッピング */
  var STATUS_LABELS = {
    'not-started': '未着手',
    'in-progress': '着手中',
    done: '対応済み',
    'review-requested': 'レビュー依頼中',
    rejected: '差し戻し',
    completed: '完了'
  };

  // ============================================================
  // ツールバー描画
  // ============================================================

  /**
   * ツールバーのHTMLを生成する
   * @returns {string} ツールバーHTML文字列
   */
  function renderToolbar() {
    var html = '<div class="gantt-toolbar">';

    // スケールボタングループ
    html += '<div class="gantt-scale-group">';
    html += '<button class="gantt-scale-btn' + (ganttScale === 'day' ? ' active' : '') + '" onclick="GanttView.setScale(\'day\')">日</button>';
    html += '<button class="gantt-scale-btn' + (ganttScale === 'week' ? ' active' : '') + '" onclick="GanttView.setScale(\'week\')">週</button>';
    html += '<button class="gantt-scale-btn' + (ganttScale === 'month' ? ' active' : '') + '" onclick="GanttView.setScale(\'month\')">月</button>';
    html += '<button class="gantt-scale-btn' + (ganttScale === 'quarter' ? ' active' : '') + '" onclick="GanttView.setScale(\'quarter\')">四半期</button>';
    html += '</div>';

    // 今日ボタン
    html += '<button class="btn btn-secondary" onclick="GanttView.scrollToToday()">📅 今日</button>';

    // タスク追加ボタン
    html += '<button class="btn btn-primary" onclick="TaskView.openAddModal()">＋ タスク追加</button>';

    // 展開・折りたたみ
    html += '<button class="btn btn-secondary" onclick="GanttView.expandAll()">全展開</button>';
    html += '<button class="btn btn-secondary" onclick="GanttView.collapseAll()">全折りたたみ</button>';

    // 列設定ボタン
    html += '<button class="btn btn-secondary" onclick="GanttView.openColPicker()">⚙️ 列</button>';

    // ロックトグル
    html += '<button class="btn btn-secondary gantt-lock-btn' + (isLocked ? ' locked' : '') + '" onclick="GanttView.toggleLock()">';
    html += isLocked ? '🔒 ロック中' : '🔓 ロック';
    html += '</button>';

    // クリティカルパストグル
    html += '<button class="btn' + (showCriticalPath ? ' btn-danger' : ' btn-secondary') + '" onclick="GanttView.toggleCriticalPath()">';
    html += 'クリティカルパス';
    html += '</button>';

    // ズームボタン
    html += '<button class="btn btn-secondary" onclick="GanttView.zoomIn()">＋</button>';
    html += '<button class="btn btn-secondary" onclick="GanttView.zoomOut()">−</button>';

    html += '</div>';
    return html;
  }

  // ============================================================
  // WBSペイン描画
  // ============================================================

  /**
   * WBSヘッダー行のHTMLを生成する
   * @returns {string} WBSヘッダーHTML文字列
   */
  function renderWbsHeader() {
    var html = '<div class="gantt-wbs-header" style="position:sticky;top:0;z-index:2;">';
    html += '<div class="gantt-wbs-col gantt-wbs-col-name">タスク名</div>';
    if (colVisibility.startDate) html += '<div class="gantt-wbs-col gantt-wbs-col-start">開始日</div>';
    if (colVisibility.endDate) html += '<div class="gantt-wbs-col gantt-wbs-col-end">終了日</div>';
    if (colVisibility.progress) html += '<div class="gantt-wbs-col gantt-wbs-col-progress">進捗</div>';
    if (colVisibility.assignee) html += '<div class="gantt-wbs-col gantt-wbs-col-assignee">担当</div>';
    if (colVisibility.priority) html += '<div class="gantt-wbs-col gantt-wbs-col-priority">優先度</div>';
    if (colVisibility.workdays) html += '<div class="gantt-wbs-col gantt-wbs-col-workdays">稼働日</div>';
    if (colVisibility.status) html += '<div class="gantt-wbs-col gantt-wbs-col-status">ステータス</div>';
    html += '</div>';
    return html;
  }

  /**
   * WBSデータ行のHTMLを生成する
   * @param {Array.<{task: Object, depth: number}>} visibles - 表示タスク配列
   * @returns {string} WBSボディHTML文字列
   */
  function renderWbsBody(visibles) {
    var html = '<div class="gantt-wbs-body" id="gantt-wbs-body">';
    html += renderWbsHeader();

    for (var i = 0; i < visibles.length; i++) {
      var item = visibles[i];
      var task = item.task;
      var depth = item.depth;
      var hasChild = TaskView.hasChildren(task.id);
      var isSelected = (task.id === selectedTaskId) ? ' selected' : '';

      html += '<div class="gantt-wbs-row' + isSelected + '" data-task-id="' + task.id + '" style="min-height:var(--gantt-row-height);" onclick="App.openTaskSidePanel(\'' + task.id + '\')" ondblclick="TaskView.openEditModal(\'' + task.id + '\')">';

      // タスク名列
      html += '<div class="gantt-wbs-col gantt-wbs-col-name" style="display:flex;align-items:center;">';
      // ドラッグハンドル
      if (!isLocked) {
        html += '<span class="gantt-drag-handle" style="cursor:grab;margin-right:4px;color:var(--text-muted);">⠿</span>';
      }
      // インデント
      html += '<span style="display:inline-block;width:' + (depth * 16) + 'px;flex-shrink:0;"></span>';
      // 折りたたみボタン
      if (hasChild) {
        html += '<button class="gantt-collapse-btn" data-task-id="' + task.id + '">' + (task.collapsed ? '▶' : '▼') + '</button>';
      } else {
        html += '<span style="display:inline-block;width:20px;flex-shrink:0;"></span>';
      }
      html += '<span class="gantt-task-name" title="' + Utils.escapeHtml(task.name) + '">' + Utils.escapeHtml(task.name) + '</span>';
      html += '</div>';

      // 開始日列
      if (colVisibility.startDate) {
        html += '<div class="gantt-wbs-col gantt-wbs-col-start">' + (task.startDate || '') + '</div>';
      }
      // 終了日列
      if (colVisibility.endDate) {
        html += '<div class="gantt-wbs-col gantt-wbs-col-end">' + (task.endDate || '') + '</div>';
      }
      // 進捗列
      if (colVisibility.progress) {
        var progress = task.progress || 0;
        html += '<div class="gantt-wbs-col gantt-wbs-col-progress">';
        html += progress + '%';
        html += '</div>';
      }
      // 担当者列
      if (colVisibility.assignee) {
        html += '<div class="gantt-wbs-col gantt-wbs-col-assignee">' + Utils.escapeHtml(task.assignee || '') + '</div>';
      }
      // 優先度列
      if (colVisibility.priority) {
        var prioClass = task.priority || 'medium';
        var prioLabel = PRIORITY_LABELS[prioClass] || '中';
        html += '<div class="gantt-wbs-col gantt-wbs-col-priority">';
        html += '<span class="gantt-priority-badge ' + prioClass + '">' + prioLabel + '</span>';
        html += '</div>';
      }
      // 稼働日列
      if (colVisibility.workdays) {
        var workdays = 0;
        if (task.startDate && task.endDate) {
          workdays = Utils.workdaysBetween(task.startDate, task.endDate);
        }
        html += '<div class="gantt-wbs-col gantt-wbs-col-workdays">' + workdays + '日</div>';
      }
      // ステータス列
      if (colVisibility.status) {
        var statusLabel = STATUS_LABELS[task.workflowStatus] || task.workflowStatus || '';
        html += '<div class="gantt-wbs-col gantt-wbs-col-status">';
        html += '<span class="gantt-status-badge">' + statusLabel + '</span>';
        html += '</div>';
      }

      html += '</div>';
    }

    html += '</div>';
    return html;
  }

  // ============================================================
  // タイムラインペイン描画
  // ============================================================

  /**
   * タイムラインヘッダーのHTMLを生成する
   * @param {Object} project - プロジェクトオブジェクト
   * @param {number} dayPx - 1日あたりのピクセル数
   * @param {number} totalDays - プロジェクトの全日数
   * @returns {string} タイムラインヘッダーHTML文字列
   */
  function renderTimelineHeader(project, dayPx, totalDays) {
    var totalWidth = totalDays * dayPx;
    var html = '<div class="gantt-chart-header" id="gantt-chart-header">';
    html += '<div class="gantt-header-inner" style="min-width:' + totalWidth + 'px;flex-direction:column;">';

    var startDate = Utils.parseDate(project.startDate);

    if (ganttScale === 'day') {
      // 年-月行
      html += '<div class="gantt-header-row" style="border-bottom:1px solid var(--border-color-light);">';
      html += renderMonthHeaderCells(project, dayPx, totalDays);
      html += '</div>';
      // 日数行
      html += '<div class="gantt-header-row">';
      for (var d = 0; d < totalDays; d++) {
        var dateStr = Utils.addDays(project.startDate, d);
        var dateObj = Utils.parseDate(dateStr);
        var dayNum = dateObj.getDate();
        var cellClass = 'gantt-day-cell';
        if (Utils.isSat(dateStr) || Utils.isSun(dateStr)) cellClass += ' weekend';
        if (Utils.isHoliday(dateStr)) cellClass += ' holiday';
        if (dateStr === Utils.todayStr()) cellClass += ' today';
        html += '<div class="' + cellClass + '" style="width:' + dayPx + 'px;line-height:28px;">' + dayNum + '</div>';
      }
      html += '</div>';

    } else if (ganttScale === 'week') {
      // 年-月行
      html += '<div class="gantt-header-row" style="border-bottom:1px solid var(--border-color-light);">';
      html += renderMonthHeaderCells(project, dayPx, totalDays);
      html += '</div>';
      // 週番号行
      html += '<div class="gantt-header-row">';
      var weekStart = 0;
      while (weekStart < totalDays) {
        var weekDateStr = Utils.addDays(project.startDate, weekStart);
        var weekDateObj = Utils.parseDate(weekDateStr);
        var dayOfWeek = weekDateObj.getDay();
        var daysInWeek = 7 - dayOfWeek;
        if (weekStart + daysInWeek > totalDays) daysInWeek = totalDays - weekStart;
        var weekWidth = daysInWeek * dayPx;
        // ISO週番号を簡易計算
        var weekNum = getWeekNumber(weekDateObj);
        html += '<div class="gantt-day-cell" style="width:' + weekWidth + 'px;line-height:28px;">W' + weekNum + '</div>';
        weekStart += daysInWeek;
      }
      html += '</div>';

    } else if (ganttScale === 'month') {
      // 年行
      html += '<div class="gantt-header-row" style="border-bottom:1px solid var(--border-color-light);">';
      html += renderYearHeaderCells(project, dayPx, totalDays);
      html += '</div>';
      // 月名行
      html += '<div class="gantt-header-row">';
      html += renderMonthNameCells(project, dayPx, totalDays);
      html += '</div>';

    } else if (ganttScale === 'quarter') {
      // 年行
      html += '<div class="gantt-header-row" style="border-bottom:1px solid var(--border-color-light);">';
      html += renderYearHeaderCells(project, dayPx, totalDays);
      html += '</div>';
      // 四半期行
      html += '<div class="gantt-header-row">';
      html += renderQuarterCells(project, dayPx, totalDays);
      html += '</div>';
    }

    html += '</div>';
    html += '</div>';
    return html;
  }

  /**
   * 月ヘッダーセルを生成するヘルパー
   * @param {Object} project - プロジェクトオブジェクト
   * @param {number} dayPx - 1日あたりのピクセル数
   * @param {number} totalDays - 全日数
   * @returns {string} HTML文字列
   */
  function renderMonthHeaderCells(project, dayPx, totalDays) {
    var html = '';
    var d = 0;
    while (d < totalDays) {
      var dateStr = Utils.addDays(project.startDate, d);
      var dateObj = Utils.parseDate(dateStr);
      var year = dateObj.getFullYear();
      var month = dateObj.getMonth();
      // この月に属する残り日数を数える
      var daysInMonth = 0;
      for (var k = d; k < totalDays; k++) {
        var checkDate = Utils.parseDate(Utils.addDays(project.startDate, k));
        if (checkDate.getFullYear() === year && checkDate.getMonth() === month) {
          daysInMonth++;
        } else {
          break;
        }
      }
      var monthWidth = daysInMonth * dayPx;
      html += '<div class="gantt-month-cell" style="width:' + monthWidth + 'px;">' + year + '/' + (month + 1) + '</div>';
      d += daysInMonth;
    }
    return html;
  }

  /**
   * 年ヘッダーセルを生成するヘルパー
   * @param {Object} project - プロジェクトオブジェクト
   * @param {number} dayPx - 1日あたりのピクセル数
   * @param {number} totalDays - 全日数
   * @returns {string} HTML文字列
   */
  function renderYearHeaderCells(project, dayPx, totalDays) {
    var html = '';
    var d = 0;
    while (d < totalDays) {
      var dateStr = Utils.addDays(project.startDate, d);
      var dateObj = Utils.parseDate(dateStr);
      var year = dateObj.getFullYear();
      var daysInYear = 0;
      for (var k = d; k < totalDays; k++) {
        var checkDate = Utils.parseDate(Utils.addDays(project.startDate, k));
        if (checkDate.getFullYear() === year) {
          daysInYear++;
        } else {
          break;
        }
      }
      var yearWidth = daysInYear * dayPx;
      html += '<div class="gantt-month-cell" style="width:' + yearWidth + 'px;">' + year + '年</div>';
      d += daysInYear;
    }
    return html;
  }

  /**
   * 月名セルを生成するヘルパー
   * @param {Object} project - プロジェクトオブジェクト
   * @param {number} dayPx - 1日あたりのピクセル数
   * @param {number} totalDays - 全日数
   * @returns {string} HTML文字列
   */
  function renderMonthNameCells(project, dayPx, totalDays) {
    var MONTH_NAMES = ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'];
    var html = '';
    var d = 0;
    while (d < totalDays) {
      var dateStr = Utils.addDays(project.startDate, d);
      var dateObj = Utils.parseDate(dateStr);
      var year = dateObj.getFullYear();
      var month = dateObj.getMonth();
      var daysInMonth = 0;
      for (var k = d; k < totalDays; k++) {
        var checkDate = Utils.parseDate(Utils.addDays(project.startDate, k));
        if (checkDate.getFullYear() === year && checkDate.getMonth() === month) {
          daysInMonth++;
        } else {
          break;
        }
      }
      var monthWidth = daysInMonth * dayPx;
      html += '<div class="gantt-day-cell" style="width:' + monthWidth + 'px;line-height:28px;">' + MONTH_NAMES[month] + '</div>';
      d += daysInMonth;
    }
    return html;
  }

  /**
   * 四半期セルを生成するヘルパー
   * @param {Object} project - プロジェクトオブジェクト
   * @param {number} dayPx - 1日あたりのピクセル数
   * @param {number} totalDays - 全日数
   * @returns {string} HTML文字列
   */
  function renderQuarterCells(project, dayPx, totalDays) {
    var html = '';
    var d = 0;
    while (d < totalDays) {
      var dateStr = Utils.addDays(project.startDate, d);
      var dateObj = Utils.parseDate(dateStr);
      var year = dateObj.getFullYear();
      var quarter = Math.floor(dateObj.getMonth() / 3);
      var daysInQuarter = 0;
      for (var k = d; k < totalDays; k++) {
        var checkDate = Utils.parseDate(Utils.addDays(project.startDate, k));
        if (checkDate.getFullYear() === year && Math.floor(checkDate.getMonth() / 3) === quarter) {
          daysInQuarter++;
        } else {
          break;
        }
      }
      var qWidth = daysInQuarter * dayPx;
      html += '<div class="gantt-day-cell" style="width:' + qWidth + 'px;line-height:28px;">Q' + (quarter + 1) + '</div>';
      d += daysInQuarter;
    }
    return html;
  }

  /**
   * ISO週番号を簡易的に取得する
   * @param {Date} date - 日付オブジェクト
   * @returns {number} 週番号
   */
  function getWeekNumber(date) {
    var d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    var dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    var yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    return Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
  }

  /**
   * タイムラインボディ（バー・マイルストーン・背景）のHTMLを生成する
   * @param {Object} project - プロジェクトオブジェクト
   * @param {number} dayPx - 1日あたりのピクセル数
   * @param {number} totalDays - プロジェクトの全日数
   * @param {Array.<{task: Object, depth: number}>} visibles - 表示タスク配列
   * @returns {string} タイムラインボディHTML文字列
   */
  function renderTimelineBody(project, dayPx, totalDays, visibles) {
    var totalWidth = totalDays * dayPx;
    var totalHeight = visibles.length * 40; // gantt-row-height = 40px
    var rowHeight = 40;
    var barHeight = 24;
    var barTop = (rowHeight - barHeight) / 2;

    var html = '<div class="gantt-chart-body" id="gantt-chart-body">';
    html += '<div class="gantt-chart-canvas" style="min-width:' + totalWidth + 'px;min-height:' + totalHeight + 'px;position:relative;">';

    // 列背景（週末・祝日）
    for (var d = 0; d < totalDays; d++) {
      var dateStr = Utils.addDays(project.startDate, d);
      var colClass = '';
      if (Utils.isSat(dateStr) || Utils.isSun(dateStr)) colClass = 'weekend';
      if (Utils.isHoliday(dateStr)) colClass = 'holiday';
      if (colClass) {
        html += '<div class="gantt-col-bg ' + colClass + '" style="left:' + (d * dayPx) + 'px;width:' + dayPx + 'px;height:' + totalHeight + 'px;"></div>';
      }
    }

    // 行背景
    for (var r = 0; r < visibles.length; r++) {
      html += '<div class="gantt-row-bg" style="top:' + (r * rowHeight) + 'px;"></div>';
    }

    // 今日線
    var todayStr = Utils.todayStr();
    var todayOffset = Utils.diffDays(todayStr, project.startDate);
    if (todayOffset >= 0 && todayOffset <= totalDays) {
      html += '<div class="gantt-today-line" style="left:' + (todayOffset * dayPx) + 'px;height:' + totalHeight + 'px;"></div>';
    }

    // クリティカルパスIDリスト
    var criticalIds = [];
    if (showCriticalPath) {
      criticalIds = TaskView.getCriticalPath(Store.currentProjectId);
    }

    // バー・マイルストーン描画
    for (var i = 0; i < visibles.length; i++) {
      var task = visibles[i].task;
      if (!task.startDate || !task.endDate) continue;

      var startOffset = Utils.diffDays(task.startDate, project.startDate);
      var duration = Utils.diffDays(task.endDate, task.startDate);
      if (duration < 0) duration = 0;

      var isCritical = false;
      for (var ci = 0; ci < criticalIds.length; ci++) {
        if (criticalIds[ci] === task.id) { isCritical = true; break; }
      }

      // マイルストーン判定
      if (task.milestone) {
        var milestoneLeft = startOffset * dayPx;
        var milestoneTop = i * rowHeight + (rowHeight / 2) - 8;
        var milestoneColor = task.color || 'var(--color-warning)';
        html += '<div class="gantt-milestone" data-task-id="' + task.id + '" style="left:' + milestoneLeft + 'px;top:' + milestoneTop + 'px;background:' + milestoneColor + ';"></div>';
        continue;
      }

      var barLeft = startOffset * dayPx;
      var barWidth = Math.max((duration + 1) * dayPx, dayPx); // +1で終了日を含む（1日タスク=セル1つ分）
      var barTopPos = i * rowHeight + barTop;
      var barColor = task.color || 'var(--color-primary)';
      var progress = task.progress || 0;
      var critClass = isCritical ? ' critical-path' : '';

      html += '<div class="gantt-bar-wrap" data-task-id="' + task.id + '" style="left:' + barLeft + 'px;top:' + barTopPos + 'px;width:' + barWidth + 'px;" onclick="App.openTaskSidePanel(\'' + task.id + '\')" ondblclick="TaskView.openEditModal(\'' + task.id + '\')">';
      html += '<div class="gantt-bar' + critClass + '" style="background:' + barColor + ';">';
      html += '<div class="gantt-bar-progress" style="width:' + progress + '%;background:rgba(255,255,255,0.3);"></div>';
      html += '<div class="gantt-bar-label"></div>';
      html += '</div>';
      // リサイズハンドル
      if (!isLocked) {
        html += '<div class="gantt-bar-handle gantt-bar-handle-left" data-task-id="' + task.id + '" data-side="left"></div>';
        html += '<div class="gantt-bar-handle gantt-bar-handle-right" data-task-id="' + task.id + '" data-side="right"></div>';
      }
      html += '</div>';
    }

    html += '</div>';
    html += '</div>';
    return html;
  }

  // ============================================================
  // 依存関係矢印描画
  // ============================================================

  /**
   * 依存関係のSVG矢印オーバーレイを生成する
   * @param {Object} project - プロジェクトオブジェクト
   * @param {number} dayPx - 1日あたりのピクセル数
   * @param {Array.<{task: Object, depth: number}>} visibles - 表示タスク配列
   * @returns {string} SVG HTML文字列
   */
  function renderDependencyArrows(project, dayPx, visibles) {
    var totalWidth = visibles.length > 0 ? 10000 : 0; // SVG幅は十分大きく取る
    var totalHeight = visibles.length * 40;
    var rowHeight = 40;
    var barHeight = 24;

    // タスクIDからvisiblesのインデックスへのマップを構築
    var indexMap = {};
    for (var i = 0; i < visibles.length; i++) {
      indexMap[visibles[i].task.id] = i;
    }

    var paths = '';

    for (var j = 0; j < visibles.length; j++) {
      var task = visibles[j].task;
      var deps = task.dependencies;
      if (!Array.isArray(deps) || deps.length === 0) continue;

      for (var k = 0; k < deps.length; k++) {
        var predId = deps[k];
        if (indexMap[predId] === undefined) continue;

        var predTask = visibles[indexMap[predId]].task;
        if (!predTask.startDate || !predTask.endDate || !task.startDate) continue;

        // 前タスクの右端
        var predEndOffset = Utils.diffDays(predTask.endDate, project.startDate);
        var predX = predEndOffset * dayPx;
        var predY = indexMap[predId] * rowHeight + rowHeight / 2;

        // 後タスクの左端
        var succStartOffset = Utils.diffDays(task.startDate, project.startDate);
        var succX = succStartOffset * dayPx;
        var succY = j * rowHeight + rowHeight / 2;

        // 3次ベジェ曲線で接続
        var midX = (predX + succX) / 2;
        var cp1x = predX + Math.abs(succX - predX) * 0.3;
        var cp2x = succX - Math.abs(succX - predX) * 0.3;

        paths += '<path class="gantt-dep-arrow" d="M' + predX + ',' + predY + ' C' + cp1x + ',' + predY + ' ' + cp2x + ',' + succY + ' ' + succX + ',' + succY + '" marker-end="url(#arrowhead)"/>';
      }
    }

    if (!paths) return '';

    var svg = '<svg class="gantt-dep-svg" width="' + totalWidth + '" height="' + totalHeight + '">';
    svg += '<defs>';
    svg += '<marker id="arrowhead" class="gantt-arrow-marker" markerWidth="8" markerHeight="6" refX="8" refY="3" orient="auto">';
    svg += '<polygon points="0 0, 8 3, 0 6"/>';
    svg += '</marker>';
    svg += '</defs>';
    svg += paths;
    svg += '</svg>';

    return svg;
  }

  // ============================================================
  // バードラッグ（移動）
  // ============================================================

  /**
   * ガントバーのドラッグ移動を設定する
   * @param {HTMLElement} barEl - バーのDOM要素
   * @param {Object} task - タスクオブジェクト
   * @param {Object} project - プロジェクトオブジェクト
   * @param {number} dayPx - 1日あたりのピクセル数
   */
  function setupBarDrag(barEl, task, project, dayPx) {
    if (isLocked) return;

    var isDragging = false;
    var startX = 0;
    var origLeft = 0;
    var duration = Utils.diffDays(task.endDate, task.startDate);

    barEl.addEventListener('mousedown', function (e) {
      // ハンドルクリックは無視
      if (e.target.classList.contains('gantt-bar-handle')) return;
      e.preventDefault();
      isDragging = true;
      startX = e.clientX;
      origLeft = parseInt(barEl.style.left, 10) || 0;
      barEl.classList.add('dragging');

      /**
       * マウス移動ハンドラ
       * @param {MouseEvent} e2 - マウスイベント
       */
      function onMouseMove(e2) {
        if (!isDragging) return;
        var dx = e2.clientX - startX;
        barEl.style.left = (origLeft + dx) + 'px';
      }

      /**
       * マウスアップハンドラ
       * @param {MouseEvent} e2 - マウスイベント
       */
      function onMouseUp(e2) {
        if (!isDragging) return;
        isDragging = false;
        barEl.classList.remove('dragging');
        document.removeEventListener('mousemove', onMouseMove);
        document.removeEventListener('mouseup', onMouseUp);

        var dx = e2.clientX - startX;
        var dayShift = Math.round(dx / dayPx);
        if (dayShift === 0) return;

        var newStart = Utils.addDays(task.startDate, dayShift);
        var newEnd = Utils.addDays(task.endDate, dayShift);
        Store.updateTask(task.id, { startDate: newStart, endDate: newEnd });
        TaskView.recalcParentDates(task.id);
        render();
      }

      document.addEventListener('mousemove', onMouseMove);
      document.addEventListener('mouseup', onMouseUp);
    });
  }

  // ============================================================
  // バーリサイズ
  // ============================================================

  /**
   * ガントバーのリサイズハンドルを設定する
   * @param {HTMLElement} handleEl - リサイズハンドルDOM要素
   * @param {Object} task - タスクオブジェクト
   * @param {string} side - リサイズ方向 ('left'|'right')
   * @param {Object} project - プロジェクトオブジェクト
   * @param {number} dayPx - 1日あたりのピクセル数
   */
  function setupBarResize(handleEl, task, side, project, dayPx) {
    if (isLocked) return;

    handleEl.addEventListener('mousedown', function (e) {
      e.preventDefault();
      e.stopPropagation();
      var startX = e.clientX;
      var barWrap = handleEl.parentElement;
      var origLeft = parseInt(barWrap.style.left, 10) || 0;
      var origWidth = parseInt(barWrap.style.width, 10) || 0;

      /**
       * マウス移動ハンドラ
       * @param {MouseEvent} e2 - マウスイベント
       */
      function onMouseMove(e2) {
        var dx = e2.clientX - startX;
        if (side === 'left') {
          var newLeft = origLeft + dx;
          var newWidth = origWidth - dx;
          if (newWidth < 4) return;
          barWrap.style.left = newLeft + 'px';
          barWrap.style.width = newWidth + 'px';
        } else {
          var newWidth2 = origWidth + dx;
          if (newWidth2 < 4) return;
          barWrap.style.width = newWidth2 + 'px';
        }
      }

      /**
       * マウスアップハンドラ
       * @param {MouseEvent} e2 - マウスイベント
       */
      function onMouseUp(e2) {
        document.removeEventListener('mousemove', onMouseMove);
        document.removeEventListener('mouseup', onMouseUp);

        var dx = e2.clientX - startX;
        var dayShift = Math.round(dx / dayPx);
        if (dayShift === 0) return;

        if (side === 'left') {
          var newStart = Utils.addDays(task.startDate, dayShift);
          if (newStart >= task.endDate) return;
          Store.updateTask(task.id, { startDate: newStart });
        } else {
          var newEnd = Utils.addDays(task.endDate, dayShift);
          if (newEnd <= task.startDate) return;
          Store.updateTask(task.id, { endDate: newEnd });
        }
        TaskView.recalcParentDates(task.id);
        render();
      }

      document.addEventListener('mousemove', onMouseMove);
      document.addEventListener('mouseup', onMouseUp);
    });
  }

  // ============================================================
  // WBS行ドラッグ＆ドロップ（並べ替え）
  // ============================================================

  /**
   * WBS行のドラッグ＆ドロップによる並べ替えを設定する
   * @param {Array.<{task: Object, depth: number}>} visibles - 表示タスク配列
   */
  function setupWbsDnd(visibles) {
    if (isLocked) return;

    var wbsBody = document.getElementById('gantt-wbs-body');
    if (!wbsBody) return;

    var handles = wbsBody.querySelectorAll('.gantt-drag-handle');
    for (var i = 0; i < handles.length; i++) {
      (function (handle) {
        handle.addEventListener('mousedown', function (e) {
          e.preventDefault();
          var row = handle.closest('.gantt-wbs-row');
          if (!row) return;
          var dragTaskId = row.getAttribute('data-task-id');
          var startY = e.clientY;
          var rows = wbsBody.querySelectorAll('.gantt-wbs-row');

          /**
           * マウス移動ハンドラ
           * @param {MouseEvent} e2 - マウスイベント
           */
          function onMouseMove(e2) {
            // ドラッグオーバー行のハイライト
            for (var j = 0; j < rows.length; j++) {
              rows[j].classList.remove('drag-over');
            }
            var target = document.elementFromPoint(e2.clientX, e2.clientY);
            if (target) {
              var targetRow = target.closest('.gantt-wbs-row');
              if (targetRow && targetRow !== row) {
                targetRow.classList.add('drag-over');
              }
            }
          }

          /**
           * マウスアップハンドラ
           * @param {MouseEvent} e2 - マウスイベント
           */
          function onMouseUp(e2) {
            document.removeEventListener('mousemove', onMouseMove);
            document.removeEventListener('mouseup', onMouseUp);
            for (var j = 0; j < rows.length; j++) {
              rows[j].classList.remove('drag-over');
            }

            var target = document.elementFromPoint(e2.clientX, e2.clientY);
            if (!target) return;
            var targetRow = target.closest('.gantt-wbs-row');
            if (!targetRow || targetRow === row) return;

            var targetTaskId = targetRow.getAttribute('data-task-id');
            if (!targetTaskId || targetTaskId === dragTaskId) return;

            // order値を入れ替え
            var dragTask = Store.getTask(dragTaskId);
            var targetTask = Store.getTask(targetTaskId);
            if (!dragTask || !targetTask) return;

            var dragOrder = dragTask.order || 0;
            var targetOrder = targetTask.order || 0;
            Store.updateTask(dragTaskId, { order: targetOrder });
            Store.updateTask(targetTaskId, { order: dragOrder });
            render();
          }

          document.addEventListener('mousemove', onMouseMove);
          document.addEventListener('mouseup', onMouseUp);
        });
      })(handles[i]);
    }
  }

  // ============================================================
  // スクロール同期
  // ============================================================

  /**
   * WBSボディとタイムラインボディの垂直スクロールを同期する
   */
  function setupScrollSync() {
    var wbsBody = document.getElementById('gantt-wbs-body');
    var chartBody = document.getElementById('gantt-chart-body');
    var chartHeader = document.getElementById('gantt-chart-header');
    if (!wbsBody || !chartBody) return;

    var syncing = false;

    wbsBody.addEventListener('scroll', function () {
      if (syncing) return;
      syncing = true;
      chartBody.scrollTop = wbsBody.scrollTop;
      syncing = false;
    });

    chartBody.addEventListener('scroll', function () {
      if (syncing) return;
      syncing = true;
      wbsBody.scrollTop = chartBody.scrollTop;
      // 水平スクロールでヘッダーも同期
      if (chartHeader) {
        chartHeader.scrollLeft = chartBody.scrollLeft;
      }
      syncing = false;
    });
  }

  // ============================================================
  // ディバイダーリサイズ
  // ============================================================

  /**
   * WBSペイン幅をディバイダーのドラッグで変更する
   */
  function setupDividerResize() {
    var divider = document.getElementById('gantt-divider');
    if (!divider) return;

    divider.addEventListener('mousedown', function (e) {
      e.preventDefault();
      var startX = e.clientX;
      var origWidth = wbsWidth;

      /**
       * マウス移動ハンドラ
       * @param {MouseEvent} e2 - マウスイベント
       */
      function onMouseMove(e2) {
        var dx = e2.clientX - startX;
        var newWidth = origWidth + dx;
        if (newWidth < 200) newWidth = 200;
        if (newWidth > 800) newWidth = 800;
        var wbsArea = document.getElementById('gantt-wbs-area');
        if (wbsArea) {
          wbsArea.style.width = newWidth + 'px';
        }
      }

      /**
       * マウスアップハンドラ
       * @param {MouseEvent} e2 - マウスイベント
       */
      function onMouseUp(e2) {
        document.removeEventListener('mousemove', onMouseMove);
        document.removeEventListener('mouseup', onMouseUp);
        var dx = e2.clientX - startX;
        wbsWidth = origWidth + dx;
        if (wbsWidth < 200) wbsWidth = 200;
        if (wbsWidth > 1200) wbsWidth = 1200;
      }

      document.addEventListener('mousemove', onMouseMove);
      document.addEventListener('mouseup', onMouseUp);
    });
  }

  // ============================================================
  // ツールチップ
  // ============================================================

  /**
   * タスクのツールチップを表示する
   * @param {Object} task - タスクオブジェクト
   * @param {MouseEvent} event - マウスイベント
   */
  function showTooltip(task, event) {
    hideTooltip();
    var workdays = 0;
    if (task.startDate && task.endDate) {
      workdays = Utils.workdaysBetween(task.startDate, task.endDate);
    }
    var html = '<dl style="margin:0;">';
    html += '<dt>タスク名:</dt><dd>' + Utils.escapeHtml(task.name) + '</dd><br>';
    html += '<dt>期間:</dt><dd>' + (task.startDate || '未設定') + ' ～ ' + (task.endDate || '未設定') + '</dd><br>';
    html += '<dt>担当:</dt><dd>' + Utils.escapeHtml(task.assignee || '未設定') + '</dd><br>';
    html += '<dt>進捗:</dt><dd>' + (task.progress || 0) + '%</dd><br>';
    html += '<dt>稼働日:</dt><dd>' + workdays + '日</dd>';
    html += '</dl>';

    tooltipEl = document.createElement('div');
    tooltipEl.className = 'gantt-tooltip';
    tooltipEl.innerHTML = html;
    tooltipEl.style.left = (event.clientX + 12) + 'px';
    tooltipEl.style.top = (event.clientY + 12) + 'px';
    document.body.appendChild(tooltipEl);
  }

  /**
   * ツールチップを非表示にする
   */
  function hideTooltip() {
    if (tooltipEl && tooltipEl.parentNode) {
      tooltipEl.parentNode.removeChild(tooltipEl);
    }
    tooltipEl = null;
  }

  // ============================================================
  // イベントバインド
  // ============================================================

  /**
   * ガントチャート内のイベントリスナーを設定する
   * @param {Object} project - プロジェクトオブジェクト
   * @param {number} dayPx - 1日あたりのピクセル数
   * @param {Array.<{task: Object, depth: number}>} visibles - 表示タスク配列
   */
  function bindEvents(project, dayPx, visibles) {
    var container = document.getElementById('view-gantt');
    if (!container) return;

    // 折りたたみボタン
    var collapseButtons = container.querySelectorAll('.gantt-collapse-btn');
    for (var i = 0; i < collapseButtons.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function (e) {
          e.stopPropagation();
          var taskId = btn.getAttribute('data-task-id');
          var task = Store.getTask(taskId);
          if (task) {
            Store.updateTask(taskId, { collapsed: !task.collapsed });
            render();
          }
        });
      })(collapseButtons[i]);
    }

    // WBS行クリック・ダブルクリック
    var wbsRows = container.querySelectorAll('.gantt-wbs-row');
    for (var j = 0; j < wbsRows.length; j++) {
      (function (row) {
        row.addEventListener('click', function () {
          var taskId = row.getAttribute('data-task-id');
          selectedTaskId = taskId;
          // 選択状態を更新
          var allRows = container.querySelectorAll('.gantt-wbs-row');
          for (var r = 0; r < allRows.length; r++) {
            allRows[r].classList.remove('selected');
          }
          row.classList.add('selected');
          // サイドパネルを開く
          App.openTaskSidePanel(taskId);
        });
        row.addEventListener('dblclick', function () {
          var taskId = row.getAttribute('data-task-id');
          TaskView.openEditModal(taskId);
        });
      })(wbsRows[j]);
    }

    // バーのドラッグ・リサイズ・ホバー
    var barWraps = container.querySelectorAll('.gantt-bar-wrap');
    for (var k = 0; k < barWraps.length; k++) {
      (function (barWrap) {
        var taskId = barWrap.getAttribute('data-task-id');
        var task = Store.getTask(taskId);
        if (!task) return;

        // ドラッグ移動
        setupBarDrag(barWrap, task, project, dayPx);

        // リサイズハンドル
        var handles = barWrap.querySelectorAll('.gantt-bar-handle');
        for (var h = 0; h < handles.length; h++) {
          var side = handles[h].getAttribute('data-side');
          setupBarResize(handles[h], task, side, project, dayPx);
        }

        // ホバーツールチップ
        barWrap.addEventListener('mouseenter', function (e) {
          showTooltip(task, e);
        });
        barWrap.addEventListener('mousemove', function (e) {
          if (tooltipEl) {
            tooltipEl.style.left = (e.clientX + 12) + 'px';
            tooltipEl.style.top = (e.clientY + 12) + 'px';
          }
        });
        barWrap.addEventListener('mouseleave', function () {
          hideTooltip();
        });

        // バークリックでサイドパネルを開く
        barWrap.addEventListener('click', function () {
          App.openTaskSidePanel(taskId);
        });

        // バーダブルクリックで編集
        barWrap.addEventListener('dblclick', function () {
          TaskView.openEditModal(taskId);
        });
      })(barWraps[k]);
    }

    // マイルストーンのホバー
    var milestones = container.querySelectorAll('.gantt-milestone');
    for (var m = 0; m < milestones.length; m++) {
      (function (ms) {
        var taskId = ms.getAttribute('data-task-id');
        var task = Store.getTask(taskId);
        if (!task) return;

        ms.addEventListener('mouseenter', function (e) {
          showTooltip(task, e);
        });
        ms.addEventListener('mousemove', function (e) {
          if (tooltipEl) {
            tooltipEl.style.left = (e.clientX + 12) + 'px';
            tooltipEl.style.top = (e.clientY + 12) + 'px';
          }
        });
        ms.addEventListener('mouseleave', function () {
          hideTooltip();
        });
      })(milestones[m]);
    }

    // WBS DnD
    setupWbsDnd(visibles);

    // スクロール同期
    setupScrollSync();

    // ディバイダーリサイズ
    setupDividerResize();
  }

  // ============================================================
  // メイン描画
  // ============================================================

  /**
   * ガントチャートビュー全体を描画する。
   * ツールバー、WBSペイン、ディバイダー、タイムラインペインを生成し、
   * 各種イベントリスナーを設定する。
   */
  function render() {
    var container = document.getElementById('view-gantt');
    if (!container) return;

    var projectId = Store.currentProjectId;
    if (!projectId) {
      container.innerHTML =
        '<div style="text-align:center;color:var(--text-muted);margin-top:60px;">' +
        '<p style="font-size:1.1rem;margin-bottom:16px;">プロジェクトを選択してください</p>' +
        '<p style="font-size:0.9rem;margin-bottom:20px;">ガントチャートを表示するには、プロジェクトを選択または作成してください。</p>' +
        '<button class="btn btn-primary" onclick="Router.navigate(\'project\')" style="margin-right:8px;">プロジェクト一覧へ</button>' +
        '<button class="btn btn-success" onclick="Router.navigate(\'project\');setTimeout(function(){ProjectView.openCreateModal();},200);">＋ プロジェクトを作成</button>' +
        '</div>';
      return;
    }

    var project = Store.getProject(projectId);
    if (!project || !project.startDate || !project.endDate) {
      container.innerHTML = '<div style="text-align:center;color:var(--text-muted);margin-top:60px;">プロジェクトの日程が設定されていません。</div>';
      return;
    }

    var dayPx = DAY_PX[ganttScale];
    var projectDays = Utils.diffDays(project.endDate, project.startDate);
    var daysFromTodayToEnd = Utils.diffDays(project.endDate, Utils.todayStr());
    var totalDays = Math.max(projectDays + 30, projectDays, Utils.diffDays(Utils.addDays(Utils.todayStr(), 90), project.startDate));
    if (totalDays <= 0) totalDays = 1;

    var visibles = TaskView.getVisibleTasks(projectId);

    var html = '';

    // ツールバー
    html += renderToolbar();

    // ガント本体
    html += '<div class="gantt-outer">';

    // WBSペイン
    html += '<div class="gantt-wbs-area" id="gantt-wbs-area" style="width:' + wbsWidth + 'px;">';
    html += renderWbsBody(visibles);
    html += '</div>';

    // ディバイダー
    html += '<div class="gantt-divider" id="gantt-divider"></div>';

    // タイムラインペイン
    html += '<div class="gantt-chart-area">';
    html += renderTimelineHeader(project, dayPx, totalDays);
    html += renderTimelineBody(project, dayPx, totalDays, visibles);
    html += '</div>';

    html += '</div>'; // gantt-outer

    container.innerHTML = html;

    // 依存関係矢印をSVGで追加
    var canvas = container.querySelector('.gantt-chart-canvas');
    if (canvas) {
      var arrowsSvg = renderDependencyArrows(project, dayPx, visibles);
      if (arrowsSvg) {
        canvas.insertAdjacentHTML('beforeend', arrowsSvg);
      }
    }

    // イベントバインド
    bindEvents(project, dayPx, visibles);
  }

  // ============================================================
  // 公開 API
  // ============================================================

  /**
   * ガントチャートのスケールを変更する
   * @param {string} scale - 'day'|'week'|'month'|'quarter'
   */
  function setScale(scale) {
    if (DAY_PX[scale] !== undefined) {
      // スクロール位置に対応する日数を計算して保持する
      var scrollDays = 0;
      var chartBody = document.getElementById('gantt-chart-body');
      if (chartBody) {
        var oldDayPx = DAY_PX[ganttScale];
        scrollDays = chartBody.scrollLeft / oldDayPx;
      }

      ganttScale = scale;
      render();

      // 新しいスケールで同じ日付位置にスクロールを復元する
      var newChartBody = document.getElementById('gantt-chart-body');
      if (newChartBody && scrollDays > 0) {
        var newDayPx = DAY_PX[scale];
        newChartBody.scrollLeft = scrollDays * newDayPx;
      }
    }
  }

  /**
   * 編集ロックを切り替える
   */
  function toggleLock() {
    isLocked = !isLocked;
    render();
  }

  /**
   * タイムラインを今日の位置にスクロールする
   */
  function scrollToToday() {
    var chartBody = document.getElementById('gantt-chart-body');
    if (!chartBody) return;

    var projectId = Store.currentProjectId;
    if (!projectId) return;
    var project = Store.getProject(projectId);
    if (!project || !project.startDate) return;

    var dayPx = DAY_PX[ganttScale];
    var todayOffset = Utils.diffDays(Utils.todayStr(), project.startDate);
    var scrollPos = todayOffset * dayPx - chartBody.clientWidth / 2;
    if (scrollPos < 0) scrollPos = 0;
    chartBody.scrollLeft = scrollPos;
  }

  /**
   * 全タスクを展開する
   */
  function expandAll() {
    var projectId = Store.currentProjectId;
    if (!projectId) return;
    var tasks = Store.getTasks(projectId);
    for (var i = 0; i < tasks.length; i++) {
      if (tasks[i].collapsed) {
        Store.updateTask(tasks[i].id, { collapsed: false });
      }
    }
    render();
  }

  /**
   * 全タスクを折りたたむ
   */
  function collapseAll() {
    var projectId = Store.currentProjectId;
    if (!projectId) return;
    var tasks = Store.getTasks(projectId);
    for (var i = 0; i < tasks.length; i++) {
      if (TaskView.hasChildren(tasks[i].id) && !tasks[i].collapsed) {
        Store.updateTask(tasks[i].id, { collapsed: true });
      }
    }
    render();
  }

  /**
   * 列表示設定モーダルを開く
   */
  function openColPicker() {
    var modal = document.getElementById('colModal');
    if (!modal) {
      // モーダルが存在しない場合は動的に作成
      var modalHtml = '<div id="colModal" class="modal-overlay" style="display:flex;">';
      modalHtml += '<div class="modal" style="min-width:300px;">';
      modalHtml += '<div class="modal-header"><h3>列の表示設定</h3></div>';
      modalHtml += '<div class="modal-body">';
      modalHtml += '<ul class="col-picker-list">';

      var cols = [
        { key: 'startDate', label: '開始日' },
        { key: 'endDate', label: '終了日' },
        { key: 'progress', label: '進捗' },
        { key: 'assignee', label: '担当' },
        { key: 'priority', label: '優先度' },
        { key: 'workdays', label: '稼働日' },
        { key: 'status', label: 'ステータス' }
      ];

      for (var i = 0; i < cols.length; i++) {
        var checked = colVisibility[cols[i].key] ? ' checked' : '';
        modalHtml += '<li><label><input type="checkbox" data-col="' + cols[i].key + '"' + checked + '> ' + cols[i].label + '</label></li>';
      }

      modalHtml += '</ul>';
      modalHtml += '</div>';
      modalHtml += '<div class="modal-footer">';
      modalHtml += '<button class="btn btn-primary" onclick="GanttView.applyColVis()">適用</button>';
      modalHtml += '<button class="btn btn-secondary" onclick="document.getElementById(\'colModal\').style.display=\'none\'">キャンセル</button>';
      modalHtml += '</div>';
      modalHtml += '</div>';
      modalHtml += '</div>';

      document.body.insertAdjacentHTML('beforeend', modalHtml);
    } else {
      // チェックボックスの状態を更新
      var checkboxes = modal.querySelectorAll('input[data-col]');
      for (var j = 0; j < checkboxes.length; j++) {
        var colKey = checkboxes[j].getAttribute('data-col');
        checkboxes[j].checked = colVisibility[colKey];
      }
      modal.style.display = 'flex';
    }
  }

  /**
   * 列表示設定を適用する
   */
  function applyColVis() {
    var modal = document.getElementById('colModal');
    if (!modal) return;

    var checkboxes = modal.querySelectorAll('input[data-col]');
    for (var i = 0; i < checkboxes.length; i++) {
      var colKey = checkboxes[i].getAttribute('data-col');
      colVisibility[colKey] = checkboxes[i].checked;
    }

    modal.style.display = 'none';
    render();
  }

  /**
   * クリティカルパス表示を切り替える
   */
  function toggleCriticalPath() {
    showCriticalPath = !showCriticalPath;
    render();
  }

  /**
   * ズームインする（DAY_PX値を1.25倍に拡大）
   */
  function zoomIn() {
    for (var key in DAY_PX) {
      if (DAY_PX.hasOwnProperty(key)) {
        DAY_PX[key] = DAY_PX[key] * 1.25;
      }
    }
    render();
  }

  /**
   * ズームアウトする（DAY_PX値を0.8倍に縮小）
   */
  function zoomOut() {
    for (var key in DAY_PX) {
      if (DAY_PX.hasOwnProperty(key)) {
        DAY_PX[key] = Math.max(DAY_PX[key] * 0.8, 0.5);
      }
    }
    render();
  }

  // ============================================================
  // 公開オブジェクト
  // ============================================================

  /** @namespace GanttView */
  var GanttView = {
    /** ガントチャート全体を描画する */
    render: render,
    /** スケールを変更する */
    setScale: setScale,
    /** 編集ロックを切り替える */
    toggleLock: toggleLock,
    /** 今日の位置にスクロールする */
    scrollToToday: scrollToToday,
    /** 全タスクを展開する */
    expandAll: expandAll,
    /** 全タスクを折りたたむ */
    collapseAll: collapseAll,
    /** 列表示設定モーダルを開く */
    openColPicker: openColPicker,
    /** 列表示設定を適用する */
    applyColVis: applyColVis,
    /** クリティカルパス表示を切り替える */
    toggleCriticalPath: toggleCriticalPath,
    /** ズームインする */
    zoomIn: zoomIn,
    /** ズームアウトする */
    zoomOut: zoomOut
  };

  window.GanttView = GanttView;
})();
