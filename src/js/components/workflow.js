/**
 * プロジェクト管理アプリ ワークフロービューコンポーネント
 * タスクのワークフローステータスとレビューフローの管理・表示を行う。
 * グローバルオブジェクト window.WorkflowView として公開
 * Store, Utils, App (トースト通知), Router が先に読み込まれている必要があります
 */
(function () {
  'use strict';

  // ============================================================
  // 定数
  // ============================================================

  /** @type {Object.<string, Array.<string>>} タスクステータスの遷移マップ */
  var TASK_TRANSITIONS = {
    '未着手': ['着手中'],
    '着手中': ['対応済み'],
    '対応済み': ['レビュー依頼中'],
    'レビュー依頼中': [],
    '差し戻し': ['着手中'],
    '完了': []
  };

  /** @type {Object.<string, Array.<string>>} タスクステータスの逆遷移マップ（戻し操作用） */
  var REVERSE_TRANSITIONS = {
    '着手中': ['未着手'],
    '対応済み': ['着手中'],
    'レビュー依頼中': ['対応済み'],
    '差し戻し': ['着手中'],
    '完了': ['レビュー依頼中']
  };

  /** @type {Object.<string, Array.<string>>} レビューステータスの遷移マップ */
  var REVIEW_TRANSITIONS = {
    'レビュー依頼受注': ['レビュー中'],
    'レビュー中': ['差し戻し依頼', '完了'],
    '差し戻し依頼': [],
    '完了': []
  };

  /** @type {Array.<string>} ワークフローステップの順序 */
  var WORKFLOW_STEPS = ['未着手', '着手中', '対応済み', 'レビュー依頼中', '差し戻し', '完了'];

  /** @type {Object.<string, string>} ステータスに対応するCSSクラスサフィックス */
  var STATUS_CSS_MAP = {
    '未着手': 'not-started',
    '着手中': 'in-progress',
    '対応済み': 'done',
    'レビュー依頼中': 'review-requested',
    '差し戻し': 'rejected',
    '完了': 'completed'
  };

  /** @type {Object.<string, string>} ステータスに対応するバッジCSSクラス */
  var STATUS_BADGE_MAP = {
    '未着手': 'badge-secondary',
    '着手中': 'badge-primary',
    '対応済み': 'badge-warning',
    'レビュー依頼中': 'wf-badge-review-request',
    '差し戻し': 'badge-danger',
    '完了': 'badge-success'
  };

  /** @type {Object.<string, string>} レビューステータスに対応するバッジCSSクラス */
  var REVIEW_BADGE_MAP = {
    'レビュー依頼受注': 'badge-primary',
    'レビュー中': 'badge-warning',
    '差し戻し依頼': 'badge-danger',
    '完了': 'badge-success'
  };

  /** @type {Object.<string, string>} 優先度に対応するバッジCSSクラス */
  var PRIORITY_BADGE_MAP = {
    'high': 'wf-priority-high',
    'medium': 'wf-priority-medium',
    'low': 'wf-priority-low'
  };

  /** @type {Object.<string, string>} 優先度の表示ラベル */
  var PRIORITY_LABELS = {
    'high': '高',
    'medium': '中',
    'low': '低'
  };

  // ============================================================
  // 内部状態
  // ============================================================

  /** @type {string} 現在のフィルターステータス（'すべて' で全件表示） */
  var _filterStatus = 'すべて';

  /** @type {string} 現在のフィルター担当者（空文字で全件表示） */
  var _filterAssignee = '';

  /** @type {string} プロジェクトフィルター ('' = 現在のプロジェクト, 'all' = すべて, その他 = 指定プロジェクトID) */
  var _filterProjectId = '';

  // ============================================================
  // 描画
  // ============================================================

  /**
   * ワークフロービューを描画する。
   * フィルターバーとタスクカードリスト、または空状態メッセージを生成する。
   */
  function render() {
    var container = document.getElementById('view-workflow');
    if (!container) return;

    var projectId = Store.currentProjectId;
    if (!projectId) {
      container.innerHTML =
        '<div class="wf-empty">' +
        '<p style="font-size:1.1rem;margin-bottom:16px;">プロジェクトを選択してください</p>' +
        '<p style="font-size:0.9rem;margin-bottom:20px;">ワークフローを表示するには、プロジェクトを選択または作成してください。</p>' +
        '<button class="btn btn-primary" onclick="Router.navigate(\'project\')" style="margin-right:8px;">プロジェクト一覧へ</button>' +
        '<button class="btn btn-success" onclick="Router.navigate(\'project\');setTimeout(function(){ProjectView.openCreateModal();},200);">＋ プロジェクトを作成</button>' +
        '</div>';
      return;
    }

    // 選択中プロジェクトのタスクとメンバーを取得
    var tasks = Store.getTasks(projectId);
    var project = Store.getProject(projectId);
    var members = (project && Array.isArray(project.members)) ? project.members : [];

    // フィルタリング
    var filtered = filterTasks(tasks);

    var html = '';

    // フィルターバー
    html += renderFilterBar(members);

    // タスクリスト
    if (filtered.length === 0) {
      html += '<div class="wf-empty">条件に一致するタスクがありません。</div>';
    } else {
      html += '<div class="wf-task-list">';
      for (var i = 0; i < filtered.length; i++) {
        html += renderTaskCard(filtered[i]);
      }
      html += '</div>';
    }

    container.innerHTML = html;

    // イベントリスナーのバインド
    bindFilterEvents(container);
  }

  /**
   * フィルターバーのHTMLを生成する。
   * ステータスフィルターボタンと担当者フィルタードロップダウンを含む。
   * @param {Array.<string>} members - プロジェクトメンバー一覧
   * @returns {string} フィルターバーのHTML文字列
   */
  function renderFilterBar(members) {
    var esc = Utils.escapeHtml;
    var html = '<div class="wf-filter-bar">';

    // ステータスフィルターボタン
    var statuses = ['すべて'].concat(WORKFLOW_STEPS);
    for (var i = 0; i < statuses.length; i++) {
      var activeClass = (statuses[i] === _filterStatus) ? ' active' : '';
      html += '<button class="wf-filter-btn' + activeClass + '" data-wf-status="' + Utils.escapeHtml(statuses[i]) + '">';
      html += Utils.escapeHtml(statuses[i]);
      html += '</button>';
    }

    // 担当者フィルタードロップダウン
    html += '<select class="wf-filter-assignee" data-wf-assignee>';
    html += '<option value="">担当者/レビュアー: すべて</option>';
    for (var j = 0; j < members.length; j++) {
      var selected = (members[j] === _filterAssignee) ? ' selected' : '';
      html += '<option value="' + Utils.escapeHtml(members[j]) + '"' + selected + '>';
      html += Utils.escapeHtml(members[j]);
      html += '</option>';
    }
    html += '</select>';

    html += '</div>';
    return html;
  }

  /**
   * タスクカードのHTMLを生成する。
   * タスク名、担当者・レビュアーバッジ、ステップインジケーター、
   * ステータスバッジ、アクションボタン、優先度バッジ、日付範囲を含む。
   * @param {Object} task - タスクオブジェクト
   * @returns {string} タスクカードのHTML文字列
   */
  function renderTaskCard(task) {
    var esc = Utils.escapeHtml;
    var status = task.workflowStatus || '未着手';
    var cssClass = STATUS_CSS_MAP[status] || 'not-started';

    var html = '<div class="wf-task-card wf-status-' + cssClass + '">';

    // ヘッダー（タスク名 + プロジェクト名バッジ + ステータスバッジ）
    html += '<div class="wf-task-header">';
    html += '<span class="wf-task-name">' + esc(task.name || '') + '</span>';
    if (_filterProjectId === 'all' || (_filterProjectId && _filterProjectId !== Store.currentProjectId)) {
      var taskProject = Store.getProject(task.projectId);
      var taskProjectName = taskProject ? taskProject.name : (task.projectId || '');
      html += '<span class="badge badge-secondary" style="font-size:var(--font-size-xs);margin-right:4px;">' + esc(taskProjectName) + '</span>';
    }
    html += '<span class="badge ' + (STATUS_BADGE_MAP[status] || 'badge-secondary') + '">' + esc(status) + '</span>';
    html += '</div>';

    // メタ情報（担当者、レビュアー、優先度、日付範囲）
    html += '<div class="wf-task-meta">';
    if (task.assignee) {
      html += '<span class="badge badge-primary">担当: ' + esc(task.assignee) + '</span>';
    }
    if (task.reviewerId) {
      html += '<span class="badge badge-secondary">レビュアー: ' + esc(task.reviewerId) + '</span>';
    }
    if (task.priority) {
      var priorityClass = PRIORITY_BADGE_MAP[task.priority] || 'wf-priority-medium';
      var priorityLabel = PRIORITY_LABELS[task.priority] || task.priority;
      html += '<span class="badge ' + priorityClass + '">優先度: ' + esc(priorityLabel) + '</span>';
    }
    if (task.startDate && task.endDate) {
      html += '<span>' + esc(Utils.formatDateRange(task.startDate, task.endDate)) + '</span>';
    }
    html += '</div>';

    // ステップインジケーター
    html += renderStepIndicator(status);

    // アクションボタン（タスクフロー）
    html += '<div class="wf-actions">';
    var transitions = TASK_TRANSITIONS[status];
    if (transitions && transitions.length > 0) {
      for (var i = 0; i < transitions.length; i++) {
        var btnClass = getTransitionBtnClass(transitions[i]);
        html += '<button class="btn btn-sm ' + btnClass + '" ';
        html += 'data-wf-transition="' + esc(task.id) + '" ';
        html += 'data-wf-new-status="' + esc(transitions[i]) + '">';
        html += esc(transitions[i]) + 'にする';
        html += '</button>';
      }
    }

    // 戻すボタン（未着手以外のステータスで表示）
    var reverseTargets = REVERSE_TRANSITIONS[status];
    if (reverseTargets && reverseTargets.length > 0) {
      for (var r = 0; r < reverseTargets.length; r++) {
        html += '<button class="btn btn-sm btn-ghost" ';
        html += 'data-wf-revert="' + esc(task.id) + '" ';
        html += 'title="' + esc(reverseTargets[r]) + 'に戻す">';
        html += '↩ 戻す';
        html += '</button>';
      }
    }
    html += '</div>';

    // レビューセクション
    if (task.reviewStatus) {
      html += renderReviewSection(task);
    }

    html += '</div>';
    return html;
  }

  /**
   * ステップインジケーターのHTMLを生成する。
   * 6ステップ（未着手→着手中→対応済み→レビュー依頼中→差し戻し→完了）を表示し、
   * 現在のステップをアクティブ、完了ステップにチェックマークを付ける。
   * @param {string} currentStatus - 現在のワークフローステータス
   * @returns {string} ステップインジケーターのHTML文字列
   */
  function renderStepIndicator(currentStatus) {
    var currentIndex = -1;
    for (var i = 0; i < WORKFLOW_STEPS.length; i++) {
      if (WORKFLOW_STEPS[i] === currentStatus) {
        currentIndex = i;
        break;
      }
    }

    var html = '<div class="wf-step-indicator">';

    for (var j = 0; j < WORKFLOW_STEPS.length; j++) {
      if (j > 0) {
        html += '<div class="wf-step-line"></div>';
      }

      var stepClass = 'wf-step';
      var circleClass = 'wf-step-circle';
      var content = String(j + 1);

      if (j < currentIndex) {
        circleClass += ' completed';
        content = '&#10003;';
      } else if (j === currentIndex) {
        circleClass += ' active';
      }

      html += '<div class="' + stepClass + '">';
      html += '<div class="' + circleClass + '">' + content + '</div>';
      html += '<div class="wf-step-label">' + Utils.escapeHtml(WORKFLOW_STEPS[j]) + '</div>';
      html += '</div>';
    }

    html += '</div>';
    return html;
  }

  /**
   * レビューセクションのHTMLを生成する。
   * レビューステータスバッジ、遷移ボタン、レビューコメントテキストエリアを含む。
   * @param {Object} task - タスクオブジェクト
   * @returns {string} レビューセクションのHTML文字列
   */
  function renderReviewSection(task) {
    var esc = Utils.escapeHtml;
    var reviewStatus = task.reviewStatus;
    var badgeClass = REVIEW_BADGE_MAP[reviewStatus] || 'badge-secondary';

    var html = '<div class="wf-review-section">';
    html += '<div class="wf-review-header">レビュー</div>';
    html += '<span class="badge ' + badgeClass + '">' + esc(reviewStatus) + '</span>';

    // レビューコメント（既存のコメント表示）
    if (task.reviewComment) {
      html += '<div class="wf-review-comment-display">' + esc(task.reviewComment) + '</div>';
    }

    // レビュー遷移ボタン
    var reviewTransitions = REVIEW_TRANSITIONS[reviewStatus];
    if (reviewTransitions && reviewTransitions.length > 0) {
      html += '<div class="wf-actions">';
      for (var i = 0; i < reviewTransitions.length; i++) {
        var btnClass = getReviewTransitionBtnClass(reviewTransitions[i]);
        html += '<button class="btn btn-sm ' + btnClass + '" ';
        html += 'data-wf-review-transition="' + esc(task.id) + '" ';
        html += 'data-wf-new-review-status="' + esc(reviewTransitions[i]) + '">';
        html += esc(reviewTransitions[i]);
        html += '</button>';
      }
      html += '</div>';

      // レビューコメント入力欄
      html += '<textarea class="wf-review-comment" ';
      html += 'data-wf-review-comment="' + esc(task.id) + '" ';
      html += 'placeholder="レビューコメントを入力..."></textarea>';
    }

    html += '</div>';
    return html;
  }

  // ============================================================
  // フィルタリング
  // ============================================================

  /**
   * タスク配列を現在のフィルター条件で絞り込む。
   * ステータスフィルターと担当者フィルターを適用する。
   * @param {Array.<Object>} tasks - タスク配列
   * @returns {Array.<Object>} フィルター済みタスク配列
   */
  function filterTasks(tasks) {
    var result = [];
    for (var i = 0; i < tasks.length; i++) {
      var task = tasks[i];
      var status = task.workflowStatus || '未着手';

      // ステータスフィルター
      if (_filterStatus !== 'すべて' && status !== _filterStatus) {
        continue;
      }

      // 担当者フィルター（担当者またはレビュアーが一致すれば表示）
      if (_filterAssignee && task.assignee !== _filterAssignee && task.reviewerId !== _filterAssignee) {
        continue;
      }

      result.push(task);
    }
    return result;
  }

  // ============================================================
  // イベントバインド
  // ============================================================

  /**
   * フィルターバーおよびアクションボタンのイベントリスナーをバインドする。
   * @param {HTMLElement} container - ビューコンテナ要素
   */
  function bindFilterEvents(container) {
    // プロジェクトフィルタードロップダウン
    var projectSelect = container.querySelector('[data-wf-project]');
    if (projectSelect) {
      projectSelect.addEventListener('change', function () {
        setProjectFilter(this.value);
      });
    }

    // ステータスフィルターボタン
    var filterBtns = container.querySelectorAll('[data-wf-status]');
    for (var i = 0; i < filterBtns.length; i++) {
      filterBtns[i].addEventListener('click', function () {
        _filterStatus = this.getAttribute('data-wf-status');
        render();
      });
    }

    // 担当者フィルタードロップダウン
    var assigneeSelect = container.querySelector('[data-wf-assignee]');
    if (assigneeSelect) {
      assigneeSelect.addEventListener('change', function () {
        _filterAssignee = this.value;
        render();
      });
    }

    // タスクステータス遷移ボタン
    var transitionBtns = container.querySelectorAll('[data-wf-transition]');
    for (var j = 0; j < transitionBtns.length; j++) {
      transitionBtns[j].addEventListener('click', function () {
        var taskId = this.getAttribute('data-wf-transition');
        var newStatus = this.getAttribute('data-wf-new-status');
        transitionTask(taskId, newStatus);
      });
    }

    // 戻すボタン
    var revertBtns = container.querySelectorAll('[data-wf-revert]');
    for (var r = 0; r < revertBtns.length; r++) {
      revertBtns[r].addEventListener('click', function () {
        var taskId = this.getAttribute('data-wf-revert');
        revertTask(taskId);
      });
    }

    // レビューステータス遷移ボタン
    var reviewBtns = container.querySelectorAll('[data-wf-review-transition]');
    for (var k = 0; k < reviewBtns.length; k++) {
      reviewBtns[k].addEventListener('click', function () {
        var taskId = this.getAttribute('data-wf-review-transition');
        var newReviewStatus = this.getAttribute('data-wf-new-review-status');
        // コメント入力欄からコメントを取得
        var commentEl = container.querySelector('[data-wf-review-comment="' + taskId + '"]');
        var comment = commentEl ? commentEl.value.replace(/^\s+|\s+$/g, '') : '';
        transitionReview(taskId, newReviewStatus, comment);
      });
    }
  }

  // ============================================================
  // ステータス遷移
  // ============================================================

  /**
   * 指定したステータス遷移が有効か判定する。
   * @param {string} currentStatus - 現在のステータス
   * @param {string} newStatus - 遷移先のステータス
   * @returns {boolean} 遷移が有効であれば true
   */
  function canTransition(currentStatus, newStatus) {
    var allowed = TASK_TRANSITIONS[currentStatus];
    if (!allowed) return false;
    for (var i = 0; i < allowed.length; i++) {
      if (allowed[i] === newStatus) return true;
    }
    return false;
  }

  /**
   * タスクのワークフローステータスを遷移させる。
   * バリデーション、ステータス更新、自動レビューステータス設定、
   * 変更履歴記録、トースト通知、再描画を行う。
   * @param {string} taskId - タスクID
   * @param {string} newStatus - 遷移先のステータス
   */
  function transitionTask(taskId, newStatus) {
    var task = Store.getTask(taskId);
    if (!task) return;

    var currentStatus = task.workflowStatus || '未着手';

    // バリデーション
    if (!canTransition(currentStatus, newStatus)) {
      App.toast('「' + currentStatus + '」から「' + newStatus + '」への遷移はできません', 'error');
      return;
    }

    // 旧ステータスを記録
    var oldStatus = currentStatus;

    // ステータスを更新
    var updates = { workflowStatus: newStatus };

    // 自動レビューステータス設定
    if (newStatus === 'レビュー依頼中') {
      updates.reviewStatus = 'レビュー依頼受注';
    }

    Store.updateTask(taskId, updates);

    // 変更履歴を記録
    Store.addChangelog('update', 'workflow', task.name || '', taskId, [
      { field: 'workflowStatus', label: 'ステータス', before: oldStatus, after: newStatus }
    ], updates);

    // トースト通知
    App.toast('「' + (task.name || '') + '」を「' + newStatus + '」に変更しました', 'success');

    // 再描画
    render();
  }

  /**
   * レビューステータスを遷移させる。
   * バリデーション、ステータス更新、自動タスクステータス変更、
   * 変更履歴記録、トースト通知、再描画を行う。
   * @param {string} taskId - タスクID
   * @param {string} newReviewStatus - 遷移先のレビューステータス
   * @param {string} comment - レビューコメント
   */
  function transitionReview(taskId, newReviewStatus, comment) {
    var task = Store.getTask(taskId);
    if (!task) return;

    var currentReviewStatus = task.reviewStatus;

    // バリデーション
    if (!currentReviewStatus || !REVIEW_TRANSITIONS[currentReviewStatus]) {
      App.toast('レビューステータスの遷移ができません', 'error');
      return;
    }

    var allowed = REVIEW_TRANSITIONS[currentReviewStatus];
    var isValid = false;
    for (var i = 0; i < allowed.length; i++) {
      if (allowed[i] === newReviewStatus) {
        isValid = true;
        break;
      }
    }

    if (!isValid) {
      App.toast('「' + currentReviewStatus + '」から「' + newReviewStatus + '」への遷移はできません', 'error');
      return;
    }

    // ステータスを更新
    var updates = {
      reviewStatus: newReviewStatus,
      reviewComment: comment || task.reviewComment || ''
    };

    // 自動タスクステータス変更
    if (newReviewStatus === '差し戻し依頼') {
      updates.workflowStatus = '差し戻し';
    } else if (newReviewStatus === '完了') {
      updates.workflowStatus = '完了';
    }

    Store.updateTask(taskId, updates);

    // 変更履歴を記録
    var diffs = [
      { field: 'reviewStatus', label: 'レビューステータス', before: currentReviewStatus, after: newReviewStatus }
    ];
    if (updates.workflowStatus) {
      diffs.push({
        field: 'workflowStatus',
        label: 'ステータス',
        before: task.workflowStatus,
        after: updates.workflowStatus
      });
    }

    Store.addChangelog('update', 'workflow', task.name || '', taskId, diffs, updates);

    // トースト通知
    App.toast('「' + (task.name || '') + '」のレビューを「' + newReviewStatus + '」に変更しました', 'success');

    // 再描画
    render();
  }

  // ============================================================
  // ステータス戻し
  // ============================================================

  /**
   * タスクのワークフローステータスを一つ前の状態に戻す。
   * REVERSE_TRANSITIONS マップに基づき逆遷移を行い、
   * レビュー関連ステータスも適切にクリア・復元する。
   * @param {string} taskId - 対象タスクのID
   */
  function revertTask(taskId) {
    var task = Store.getTask(taskId);
    if (!task) return;

    var currentStatus = task.workflowStatus || '未着手';
    var targets = REVERSE_TRANSITIONS[currentStatus];
    if (!targets || targets.length === 0) {
      App.toast('「' + currentStatus + '」はこれ以上戻せません', 'error');
      return;
    }

    var prevStatus = targets[0];
    var oldStatus = currentStatus;

    var updates = { workflowStatus: prevStatus };

    // レビュー依頼中から戻す場合、reviewStatus をクリア
    if (currentStatus === 'レビュー依頼中') {
      updates.reviewStatus = null;
    }

    // 完了から戻す場合、reviewStatus を「レビュー中」に復元
    if (currentStatus === '完了') {
      updates.reviewStatus = 'レビュー中';
    }

    Store.updateTask(taskId, updates);

    // 変更履歴を記録
    Store.addChangelog('update', 'workflow', task.name || '', taskId, [
      { field: 'workflowStatus', label: 'ステータス', before: oldStatus, after: prevStatus }
    ], updates);

    // トースト通知
    App.toast('「' + (task.name || '') + '」を「' + prevStatus + '」に戻しました', 'success');

    // 再描画
    render();
  }

  // ============================================================
  // ヘルパー
  // ============================================================

  /**
   * プロジェクトフィルターを変更して再描画する。
   * @param {string} projectId - '' で現在のプロジェクト、'all' で全プロジェクト、それ以外は指定プロジェクトID
   */
  function setProjectFilter(projectId) {
    _filterProjectId = projectId;
    render();
  }

  /**
   * タスクステータス遷移ボタンのCSSクラスを返す。
   * @param {string} targetStatus - 遷移先のステータス
   * @returns {string} ボタンのCSSクラス
   */
  function getTransitionBtnClass(targetStatus) {
    switch (targetStatus) {
      case '着手中': return 'btn-primary';
      case '対応済み': return 'btn-warning';
      case 'レビュー依頼中': return 'btn-secondary';
      case '完了': return 'btn-success';
      default: return 'btn-secondary';
    }
  }

  /**
   * レビューステータス遷移ボタンのCSSクラスを返す。
   * @param {string} targetStatus - 遷移先のレビューステータス
   * @returns {string} ボタンのCSSクラス
   */
  function getReviewTransitionBtnClass(targetStatus) {
    switch (targetStatus) {
      case 'レビュー中': return 'btn-primary';
      case '差し戻し依頼': return 'btn-danger';
      case '完了': return 'btn-success';
      default: return 'btn-secondary';
    }
  }

  // ============================================================
  // 公開 API
  // ============================================================

  /** @namespace WorkflowView */
  var WorkflowView = {
    /** ワークフロービューを描画する */
    render: render,
    /** ステータス遷移が有効か判定する */
    canTransition: canTransition,
    /** タスクのワークフローステータスを遷移させる */
    transitionTask: transitionTask,
    /** レビューステータスを遷移させる */
    transitionReview: transitionReview,
    /** タスクのステータスを一つ前に戻す */
    revertTask: revertTask,
    /** プロジェクトフィルターを変更して再描画する */
    setProjectFilter: setProjectFilter
  };

  window.WorkflowView = WorkflowView;
})();
