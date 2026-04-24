/**
 * プロジェクト管理アプリ ダッシュボードビューコンポーネント
 * プロジェクト横断の概要表示を提供する。
 * 進捗一覧、担当タスク、期限アラート、タイムライン、負荷状況の5セクションで構成。
 * グローバルオブジェクト window.DashboardView として公開
 * Store, Utils, App, Router が先に読み込まれている必要があります
 */
(function () {
  'use strict';

  // ============================================================
  // 定数
  // ============================================================

  /** @type {Object.<string, string>} プロジェクトステータスの表示ラベルマップ */
  var STATUS_LABELS = {
    planning: '計画中',
    active: '進行中',
    completed: '完了',
    'on-hold': '保留'
  };

  /** @type {Object.<string, string>} プロジェクトステータスに対応するバッジCSSクラス */
  var STATUS_BADGE_CLASSES = {
    planning: 'btn-secondary',
    active: 'btn-primary',
    completed: 'btn-success',
    'on-hold': 'btn-warning'
  };

  /** @type {Object.<string, string>} プロジェクトステータスに対応するカードのボーダー色CSSクラス */
  var STATUS_CARD_CLASSES = {
    planning: 'status-planning',
    active: 'status-active',
    completed: 'status-completed',
    'on-hold': 'status-on-hold'
  };

  /** @type {Object.<string, string>} タイムラインバーの配色マップ */
  var TIMELINE_COLORS = [
    'var(--color-primary)',
    'var(--color-success)',
    'var(--color-warning)',
    'var(--color-info)',
    'var(--color-danger)'
  ];

  /** @type {number} 期限間近と判定する日数閾値 */
  var DUE_SOON_DAYS = 3;

  /** @type {number} 負荷警告の稼働日閾値 */
  var WORKLOAD_WARNING_THRESHOLD = 40;

  // ============================================================
  // 進捗計算
  // ============================================================

  /**
   * プロジェクトの進捗率を計算する。
   * ルートレベルタスク（parentId が null）の進捗値の平均を返す。
   * タスクが存在しない場合は 0 を返す。
   * @param {string} projectId - プロジェクトID
   * @returns {number} 進捗率（0〜100）
   */
  function calcProjectProgress(projectId) {
    var tasks = Store.getTasks(projectId);
    var rootTasks = [];

    for (var i = 0; i < tasks.length; i++) {
      if (tasks[i].parentId === null) {
        rootTasks.push(tasks[i]);
      }
    }

    if (rootTasks.length === 0) return 0;

    var total = 0;
    for (var j = 0; j < rootTasks.length; j++) {
      total += (rootTasks[j].progress || 0);
    }

    return total / rootTasks.length;
  }

  // ============================================================
  // セクション1: 全プロジェクト進捗一覧
  // ============================================================

  /**
   * 全プロジェクト進捗一覧セクションのHTMLを生成する。
   * 各プロジェクトをカード形式で表示し、名前・期間・ステータス・進捗バーを含む。
   * カードクリックでプロジェクト管理画面へ遷移しそのプロジェクトを選択する。
   * @param {Array} projects - プロジェクト配列
   * @returns {string} セクションのHTML文字列
   */
  function renderProjectOverview(projects) {
    var esc = Utils.escapeHtml;
    var html = '';

    html += '<div class="db-section">';
    html += '<div class="db-section-title">全プロジェクト進捗一覧</div>';
    html += '<div class="db-grid">';

    for (var i = 0; i < projects.length; i++) {
      var p = projects[i];
      var statusLabel = STATUS_LABELS[p.status] || p.status;
      var badgeClass = STATUS_BADGE_CLASSES[p.status] || 'btn-secondary';
      var cardClass = STATUS_CARD_CLASSES[p.status] || '';
      var progress = Math.round(calcProjectProgress(p.id));
      var dateRange = '';
      if (p.startDate && p.endDate) {
        dateRange = Utils.formatDateRange(p.startDate, p.endDate);
      }

      html += '<div class="db-project-card ' + cardClass + '" onclick="DashboardView.navigateToProject(\'' + esc(p.id) + '\')">';
      html += '<div class="db-project-name">' + esc(p.name) + '</div>';
      html += '<div class="db-project-meta">';
      if (dateRange) {
        html += esc(dateRange);
      }
      html += '</div>';
      html += '<div style="margin-bottom:8px;">';
      html += '<span class="btn ' + badgeClass + '" style="font-size:var(--font-size-xs);padding:2px 10px;cursor:default;">' + esc(statusLabel) + '</span>';
      html += '</div>';
      html += '<div class="db-progress-wrap">';
      html += '<div class="db-progress-bar"><div class="db-progress-fill" style="width:' + progress + '%;background:var(--color-success);"></div></div>';
      html += '<div class="db-progress-text">' + progress + '%</div>';
      html += '</div>';
      html += '</div>';
    }

    html += '</div>';
    html += '</div>';
    return html;
  }

  // ============================================================
  // セクション2: 自分の担当タスク一覧
  // ============================================================

  /**
   * 自分の担当タスク一覧セクションのHTMLを生成する。
   * 設定のユーザー名でフィルタリングし、期限昇順でソートしたテーブルを表示する。
   * ユーザー名が未設定の場合はヒントメッセージを表示する。
   * 行クリックで対象プロジェクトのガントチャートへ遷移する。
   * @param {Array} projects - プロジェクト配列
   * @returns {string} セクションのHTML文字列
   */
  function renderMyTasks(projects) {
    var esc = Utils.escapeHtml;
    var settings = Store.getSettings();
    var userName = settings.userName || '';

    var html = '';
    html += '<div class="db-section">';
    html += '<div class="db-section-title">自分の担当タスク一覧</div>';

    if (!userName) {
      html += '<div style="color:var(--text-muted);font-size:var(--font-size-sm);padding:12px 0;">設定でユーザー名を登録してください</div>';
      html += '</div>';
      return html;
    }

    // 全プロジェクトからユーザーに割り当てられたタスクを収集
    var myTasks = [];
    for (var i = 0; i < projects.length; i++) {
      var tasks = Store.getTasks(projects[i].id);
      for (var j = 0; j < tasks.length; j++) {
        if (tasks[j].assignee === userName) {
          myTasks.push({
            task: tasks[j],
            projectName: projects[i].name,
            projectId: projects[i].id
          });
        }
      }
    }

    // 期限昇順でソート
    myTasks.sort(function (a, b) {
      var aEnd = a.task.endDate || '9999-12-31';
      var bEnd = b.task.endDate || '9999-12-31';
      if (aEnd < bEnd) return -1;
      if (aEnd > bEnd) return 1;
      return 0;
    });

    if (myTasks.length === 0) {
      html += '<div style="color:var(--text-muted);font-size:var(--font-size-sm);padding:12px 0;">担当タスクはありません</div>';
      html += '</div>';
      return html;
    }

    html += '<table class="db-table">';
    html += '<thead><tr>';
    html += '<th>プロジェクト名</th>';
    html += '<th>タスク名</th>';
    html += '<th>ステータス</th>';
    html += '<th>期限</th>';
    html += '<th>進捗率</th>';
    html += '</tr></thead>';
    html += '<tbody>';

    /** @type {Object.<string, string>} ワークフローステータスの表示ラベルマップ */
    var WF_LABELS = {
      'not-started': '未着手',
      'in-progress': '着手中',
      done: '対応済み',
      'review-requested': 'レビュー依頼中',
      rejected: '差し戻し',
      completed: '完了'
    };

    for (var k = 0; k < myTasks.length; k++) {
      var item = myTasks[k];
      var t = item.task;
      var wfLabel = WF_LABELS[t.workflowStatus] || t.workflowStatus || '';

      html += '<tr onclick="DashboardView.navigateToGantt(\'' + esc(item.projectId) + '\')">';
      html += '<td>' + esc(item.projectName) + '</td>';
      html += '<td>' + esc(t.name) + '</td>';
      html += '<td><span class="btn btn-secondary" style="font-size:var(--font-size-xs);padding:2px 8px;cursor:default;">' + esc(wfLabel) + '</span></td>';
      html += '<td>' + esc(t.endDate || '') + '</td>';
      html += '<td>' + (t.progress || 0) + '%</td>';
      html += '</tr>';
    }

    html += '</tbody></table>';
    html += '</div>';
    return html;
  }

  // ============================================================
  // セクション3: 期限切れ・期限間近のタスク
  // ============================================================

  /**
   * 期限切れ・期限間近タスク一覧セクションのHTMLを生成する。
   * 完了タスクを除外し、期限超過タスクを赤カード、期限間近タスクを黄カードで表示する。
   * 期限超過を先にし、その後期限昇順でソートする。
   * @param {Array} projects - プロジェクト配列
   * @returns {string} セクションのHTML文字列
   */
  function renderAlerts(projects) {
    var esc = Utils.escapeHtml;
    var today = Utils.todayStr();
    var soonDate = Utils.addDays(today, DUE_SOON_DAYS);

    // 全プロジェクトからアラート対象タスクを収集
    var alerts = [];
    for (var i = 0; i < projects.length; i++) {
      var tasks = Store.getTasks(projects[i].id);
      for (var j = 0; j < tasks.length; j++) {
        var t = tasks[j];
        // 完了タスクは除外
        if (t.workflowStatus === '完了' || t.workflowStatus === 'completed') continue;
        if (!t.endDate) continue;

        var isOverdue = t.endDate < today;
        var isDueSoon = !isOverdue && t.endDate <= soonDate;

        if (isOverdue || isDueSoon) {
          alerts.push({
            task: t,
            projectName: projects[i].name,
            isOverdue: isOverdue
          });
        }
      }
    }

    // ソート: 期限超過を先に、その後期限昇順
    alerts.sort(function (a, b) {
      if (a.isOverdue && !b.isOverdue) return -1;
      if (!a.isOverdue && b.isOverdue) return 1;
      var aEnd = a.task.endDate || '';
      var bEnd = b.task.endDate || '';
      if (aEnd < bEnd) return -1;
      if (aEnd > bEnd) return 1;
      return 0;
    });

    var html = '';
    html += '<div class="db-section">';
    html += '<div class="db-section-title">期限切れ・期限間近のタスク</div>';

    if (alerts.length === 0) {
      html += '<div style="color:var(--text-muted);font-size:var(--font-size-sm);padding:12px 0;">該当するタスクはありません</div>';
      html += '</div>';
      return html;
    }

    for (var k = 0; k < alerts.length; k++) {
      var alert = alerts[k];
      var at = alert.task;
      var cardClass = alert.isOverdue ? 'overdue' : 'due-soon';
      var badgeText = alert.isOverdue ? '期限超過' : '期限間近';

      html += '<div class="db-alert-card ' + cardClass + '">';
      html += '<span class="db-alert-badge ' + cardClass + '">' + badgeText + '</span>';
      html += '<div style="flex:1;min-width:0;">';
      html += '<div style="font-weight:var(--font-weight-bold);font-size:var(--font-size-sm);color:var(--text-primary);">' + esc(at.name) + '</div>';
      html += '<div style="font-size:var(--font-size-xs);color:var(--text-secondary);">';
      html += esc(alert.projectName) + ' | 期限: ' + esc(at.endDate || '') + ' | 担当: ' + esc(at.assignee || '未設定');
      html += '</div>';
      html += '</div>';
      html += '</div>';
    }

    html += '</div>';
    return html;
  }

  // ============================================================
  // セクション4: プロジェクト横断タイムライン — 日付軸
  // ============================================================

  /**
   * タイムラインの日付軸（月ラベル・今日マーカー）のHTMLを生成する。
   * 全体の日付範囲から月の区切りを算出し、バーエリアと同じ座標系で配置する。
   * 複数年にまたがる場合は年ラベルも表示する。
   * @param {string} globalStart - 全体の開始日 (YYYY-MM-DD)
   * @param {string} globalEnd   - 全体の終了日 (YYYY-MM-DD)
   * @param {number} totalDays   - 全体の日数
   * @param {number} todayOffset - 開始日から今日までの日数オフセット
   * @returns {string} 日付軸行のHTML文字列
   */
  function renderTimelineDateAxis(globalStart, globalEnd, totalDays, todayOffset) {
    var html = '';

    // 月の先頭日を列挙する
    var startParts = globalStart.split('-');
    var endParts = globalEnd.split('-');
    var startYear = parseInt(startParts[0], 10);
    var startMonth = parseInt(startParts[1], 10);
    var endYear = parseInt(endParts[0], 10);
    var endMonth = parseInt(endParts[1], 10);

    // 複数年にまたがるか判定
    var isMultiYear = (startYear !== endYear);

    // 月ラベルの配列を構築 [{label, percent}]
    var markers = [];
    var y = startYear;
    var m = startMonth;
    while (y < endYear || (y === endYear && m <= endMonth)) {
      var monthStr = (m < 10 ? '0' : '') + m;
      var dateStr = y + '-' + monthStr + '-01';
      var offset = Utils.diffDays(dateStr, globalStart);
      if (offset < 0) offset = 0;
      var pct = (offset / totalDays) * 100;
      if (pct <= 100) {
        var label = m + '月';
        if (isMultiYear && m === 1) {
          label = y + '年 ' + label;
        }
        // 範囲の最初の月でも年を表示（複数年の場合）
        if (isMultiYear && markers.length === 0 && m !== 1) {
          label = y + '年 ' + label;
        }
        markers.push({ label: label, percent: pct });
      }
      m++;
      if (m > 12) { m = 1; y++; }
    }

    // 日付軸行を描画 - 月ラベル行
    var axisHeight = totalDays <= 365 ? 44 : 28;
    html += '<div class="db-timeline-row" style="border-bottom:1px solid var(--border-color);margin-bottom:4px;">';
    html += '<div class="db-timeline-label" style="font-size:var(--font-size-xs);color:var(--text-secondary);">日付</div>';
    html += '<div class="db-timeline-bar-area" style="position:relative;height:' + axisHeight + 'px;">';

    for (var i = 0; i < markers.length; i++) {
      html += '<div style="position:absolute;left:' + markers[i].percent + '%;top:0;transform:translateX(-50%);font-size:10px;font-weight:bold;color:var(--text-secondary);white-space:nowrap;">';
      html += Utils.escapeHtml(markers[i].label);
      html += '</div>';
      // 月区切りの縦ティック線
      html += '<div style="position:absolute;left:' + markers[i].percent + '%;top:16px;width:1px;height:8px;background:var(--border-color);"></div>';
    }

    // 日マーカーを追加（totalDays <= 365 の場合のみ）
    if (totalDays <= 365) {
      var dayInterval = 1;
      if (totalDays > 60) {
        // 60日超の場合は毎週月曜のみ表示
        dayInterval = 7;
      }

      var startD = new Date(globalStart);
      for (var d = 0; d <= totalDays; d++) {
        var cur = new Date(startD.getTime() + d * 86400000);
        var show = false;
        if (dayInterval === 7) {
          // 月曜日（getDay() === 1）のみ表示
          if (cur.getDay() === 1) show = true;
        } else {
          show = true;
        }
        if (show) {
          var dayPct = (d / totalDays) * 100;
          var dayLabel = (cur.getMonth() + 1) + '/' + cur.getDate();
          // 月の1日は月ラベルと重複するので省く
          if (cur.getDate() !== 1) {
            html += '<div style="position:absolute;left:' + dayPct + '%;top:22px;transform:translateX(-50%);font-size:9px;color:var(--text-secondary);white-space:nowrap;opacity:0.7;">';
            html += dayLabel;
            html += '</div>';
            // 日の縦ティック
            html += '<div style="position:absolute;left:' + dayPct + '%;top:34px;width:1px;height:6px;background:var(--border-color);opacity:0.5;"></div>';
          }
        }
      }
    }

    // 今日マーカー
    if (todayOffset >= 0 && todayOffset <= totalDays) {
      var todayPct = (todayOffset / totalDays) * 100;
      html += '<div style="position:absolute;left:' + todayPct + '%;top:0;width:2px;height:100%;background:var(--color-danger);opacity:0.5;z-index:0;"></div>';
      html += '<div style="position:absolute;left:' + todayPct + '%;bottom:0;transform:translateX(-50%);font-size:9px;color:var(--color-danger);font-weight:bold;white-space:nowrap;background:var(--bg-card);padding:0 2px;z-index:1;">今日</div>';
    }

    html += '</div>';
    html += '</div>';
    return html;
  }

  // ============================================================
  // セクション4: プロジェクト横断タイムライン
  // ============================================================

  /**
   * プロジェクト横断タイムラインセクションのHTMLを生成する。
   * 各プロジェクトの期間を水平バーチャートで表示し、
   * マイルストーンをドットで、今日線を赤い縦線で描画する。
   * スケールはすべてのプロジェクトの日付範囲に自動フィットする。
   * @param {Array} projects - プロジェクト配列
   * @returns {string} セクションのHTML文字列
   */
  function renderTimeline(projects) {
    var esc = Utils.escapeHtml;

    // 有効な日付を持つプロジェクトをフィルタ
    var validProjects = [];
    for (var i = 0; i < projects.length; i++) {
      if (projects[i].startDate && projects[i].endDate) {
        validProjects.push(projects[i]);
      }
    }

    var html = '';
    html += '<div class="db-section">';
    html += '<div class="db-section-title">プロジェクト横断タイムライン</div>';

    if (validProjects.length === 0) {
      html += '<div style="color:var(--text-muted);font-size:var(--font-size-sm);padding:12px 0;">表示可能なプロジェクトがありません</div>';
      html += '</div>';
      return html;
    }

    // 全体の最小・最大日付を算出
    var globalStart = validProjects[0].startDate;
    var globalEnd = validProjects[0].endDate;
    for (var j = 0; j < validProjects.length; j++) {
      if (validProjects[j].startDate < globalStart) globalStart = validProjects[j].startDate;
      if (validProjects[j].endDate > globalEnd) globalEnd = validProjects[j].endDate;
    }

    // Extend the timeline: at least 30 days beyond latest end, or 90 days from today
    var extendedEnd30 = Utils.addDays(globalEnd, 30);
    var extendedEnd90 = Utils.addDays(Utils.todayStr(), 90);
    if (extendedEnd30 > globalEnd) globalEnd = extendedEnd30;
    if (extendedEnd90 > globalEnd) globalEnd = extendedEnd90;

    var totalDays = Utils.diffDays(globalEnd, globalStart);
    if (totalDays <= 0) totalDays = 1;

    var today = Utils.todayStr();
    var todayOffset = Utils.diffDays(today, globalStart);

    html += '<div class="db-timeline">';

    // 日付軸（月ラベル）を描画
    html += renderTimelineDateAxis(globalStart, globalEnd, totalDays, todayOffset);

    for (var k = 0; k < validProjects.length; k++) {
      var p = validProjects[k];
      var startOffset = Utils.diffDays(p.startDate, globalStart);
      var duration = Utils.diffDays(p.endDate, p.startDate);
      var leftPercent = (startOffset / totalDays) * 100;
      var widthPercent = (duration / totalDays) * 100;
      var barColor = TIMELINE_COLORS[k % TIMELINE_COLORS.length];

      html += '<div class="db-timeline-row">';
      html += '<div class="db-timeline-label" title="' + esc(p.name) + '">' + esc(p.name) + '</div>';
      html += '<div class="db-timeline-bar-area">';
      html += '<div class="db-timeline-bar" style="left:' + leftPercent + '%;width:' + widthPercent + '%;background:' + barColor + ';"></div>';

      // マイルストーン表示
      var tasks = Store.getTasks(p.id);
      for (var m = 0; m < tasks.length; m++) {
        if (tasks[m].isMilestone && tasks[m].startDate) {
          var msOffset = Utils.diffDays(tasks[m].startDate, globalStart);
          var msPercent = (msOffset / totalDays) * 100;
          html += '<div class="db-timeline-milestone" style="left:' + msPercent + '%;"></div>';
        }
      }

      // 今日線（バーエリア内）
      if (todayOffset >= 0 && todayOffset <= totalDays) {
        var todayBarPercent = (todayOffset / totalDays) * 100;
        html += '<div class="db-timeline-today" style="left:' + todayBarPercent + '%;"></div>';
      }

      html += '</div>';
      html += '</div>';
    }

    html += '</div>';
    html += '</div>';
    return html;
  }

  // ============================================================
  // セクション5: チームメンバーの負荷状況
  // ============================================================

  /**
   * チームメンバーの負荷状況セクションのHTMLを生成する。
   * 全プロジェクトからメンバーを収集し、未完了タスクの稼働日数を集計する。
   * 稼働日数に応じてバーの色を変え（緑: 20日未満、黄: 20-40日、赤: 40日超）、
   * 40日を超えるメンバーには警告アイコンを表示する。
   * @param {Array} projects - プロジェクト配列
   * @returns {string} セクションのHTML文字列
   */
  function renderWorkload(projects) {
    var esc = Utils.escapeHtml;

    // メンバーごとのタスク数と稼働日数を集計
    /** @type {Object.<string, {count: number, workdays: number}>} */
    var memberMap = {};

    for (var i = 0; i < projects.length; i++) {
      var tasks = Store.getTasks(projects[i].id);
      for (var j = 0; j < tasks.length; j++) {
        var t = tasks[j];
        if (!t.assignee) continue;
        // 完了タスクは除外
        if (t.workflowStatus === '完了' || t.workflowStatus === 'completed') continue;

        if (!memberMap[t.assignee]) {
          memberMap[t.assignee] = { count: 0, workdays: 0 };
        }
        memberMap[t.assignee].count++;

        if (t.startDate && t.endDate) {
          memberMap[t.assignee].workdays += Utils.workdaysBetween(t.startDate, t.endDate);
        }
      }
    }

    // メンバー名の配列を作成
    var members = [];
    for (var name in memberMap) {
      if (memberMap.hasOwnProperty(name)) {
        members.push({
          name: name,
          count: memberMap[name].count,
          workdays: memberMap[name].workdays
        });
      }
    }

    // 稼働日数降順でソート
    members.sort(function (a, b) {
      return b.workdays - a.workdays;
    });

    var html = '';
    html += '<div class="db-section">';
    html += '<div class="db-section-title">チームメンバーの負荷状況</div>';

    if (members.length === 0) {
      html += '<div style="color:var(--text-muted);font-size:var(--font-size-sm);padding:12px 0;">担当が設定されたタスクがありません</div>';
      html += '</div>';
      return html;
    }

    // バーの最大値を決定（最低60日、メンバーの最大値か閾値の大きい方）
    var maxDays = WORKLOAD_WARNING_THRESHOLD;
    for (var k = 0; k < members.length; k++) {
      if (members[k].workdays > maxDays) {
        maxDays = members[k].workdays;
      }
    }
    maxDays = Math.max(maxDays, 60);

    html += '<div class="db-workload">';

    for (var l = 0; l < members.length; l++) {
      var member = members[l];
      var barWidth = Math.round((member.workdays / maxDays) * 100);
      if (barWidth > 100) barWidth = 100;

      // レベル判定
      var levelClass = 'level-low';
      if (member.workdays > WORKLOAD_WARNING_THRESHOLD) {
        levelClass = 'level-high';
      } else if (member.workdays >= 20) {
        levelClass = 'level-mid';
      }

      html += '<div class="db-workload-row">';
      html += '<div class="db-workload-name" title="' + esc(member.name) + '">' + esc(member.name) + '</div>';
      html += '<div class="db-workload-bar-area">';
      html += '<div class="db-workload-bar ' + levelClass + '" style="width:' + barWidth + '%;"></div>';
      html += '<div class="db-workload-value">' + member.workdays + '日 (' + member.count + '件)</div>';
      html += '</div>';

      if (member.workdays > WORKLOAD_WARNING_THRESHOLD) {
        html += '<span class="db-workload-warning" title="負荷が高いメンバーです">&#9888;</span>';
      }

      html += '</div>';
    }

    html += '</div>';
    html += '</div>';
    return html;
  }

  // ============================================================
  // メイン描画
  // ============================================================

  /**
   * ダッシュボードビュー全体を描画する。
   * プロジェクトが存在しない場合は空状態メッセージを表示する。
   * プロジェクトが存在する場合は5つのセクションを順に描画する。
   */
  function render() {
    var container = document.getElementById('view-dashboard');
    if (!container) return;

    var projects = Store.getProjects();

    // プロジェクトが存在しない場合は空状態メッセージ
    if (projects.length === 0) {
      container.innerHTML =
        '<div style="text-align:center;color:var(--text-muted);margin-top:80px;font-size:var(--font-size-base);">' +
        '<p style="font-size:var(--font-size-lg);margin-bottom:12px;">プロジェクトを作成してダッシュボードを利用しましょう</p>' +
        '<p style="font-size:var(--font-size-sm);margin-bottom:20px;">プロジェクトを作成すると、進捗や期限アラートなどの情報がここに表示されます。</p>' +
        '<button class="btn btn-primary" onclick="Router.navigate(\'project\')" style="margin-right:8px;">プロジェクト一覧へ</button>' +
        '<button class="btn btn-success" onclick="Router.navigate(\'project\');setTimeout(function(){ProjectView.openCreateModal();},200);">＋ プロジェクトを作成</button>' +
        '</div>';
      return;
    }

    var html = '';

    // セクション1: 全プロジェクト進捗一覧
    html += renderProjectOverview(projects);

    // セクション2: 自分の担当タスク一覧
    html += renderMyTasks(projects);

    // セクション3: 期限切れ・期限間近のタスク
    html += renderAlerts(projects);

    // セクション4: プロジェクト横断タイムライン
    html += renderTimeline(projects);

    // セクション5: チームメンバーの負荷状況
    html += renderWorkload(projects);

    container.innerHTML = html;
  }

  // ============================================================
  // ナビゲーションヘルパー
  // ============================================================

  /**
   * 指定プロジェクトを選択してプロジェクト管理画面へ遷移する。
   * @param {string} projectId - 遷移先のプロジェクトID
   */
  function navigateToProject(projectId) {
    Store.setCurrentProject(projectId);
    Router.navigate('project');
  }

  /**
   * 指定プロジェクトを選択してガントチャート画面へ遷移する。
   * @param {string} projectId - 遷移先のプロジェクトID
   */
  function navigateToGantt(projectId) {
    Store.setCurrentProject(projectId);
    Router.navigate('gantt');
  }

  // ============================================================
  // イベントリスナーの設定
  // ============================================================

  /**
   * Storeイベントのリスナーを設定する。
   * プロジェクトまたはタスクが変更された場合、
   * ダッシュボードがアクティブビューなら再描画する。
   */
  function setup() {
    Store.on('project-changed', function () {
      if (Router.getCurrentView() === 'dashboard') {
        render();
      }
    });

    Store.on('task-changed', function () {
      if (Router.getCurrentView() === 'dashboard') {
        render();
      }
    });
  }

  // DOM 読み込み完了後にセットアップを実行
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', setup);
  } else {
    setup();
  }

  // ============================================================
  // 公開 API
  // ============================================================

  /** @namespace DashboardView */
  var DashboardView = {
    /** ダッシュボードビューを描画する */
    render: render,
    /** プロジェクト管理画面へ遷移する */
    navigateToProject: navigateToProject,
    /** ガントチャート画面へ遷移する */
    navigateToGantt: navigateToGantt
  };

  window.DashboardView = DashboardView;
})();
