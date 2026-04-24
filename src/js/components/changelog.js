/**
 * プロジェクト管理アプリ 変更履歴ビューコンポーネント
 * 変更履歴の一覧表示・フィルタリング・ロールバック機能を提供する。
 * グローバルオブジェクト window.ChangelogView として公開
 * Store, Utils, App, Router が先に読み込まれている必要があります
 */
(function () {
  'use strict';

  // ============================================================
  // 定数
  // ============================================================

  /** @type {Object.<string, string>} カテゴリラベルマップ */
  var CATEGORY_LABELS = {
    project: 'プロジェクト',
    task: 'タスク',
    workflow: 'ワークフロー',
    memo: 'メモ'
  };

  /** @type {Object.<string, string>} 変更種別ラベルマップ */
  var TYPE_LABELS = {
    add: '追加',
    update: '変更',
    delete: '削除',
    status: 'ステータス変更'
  };

  /** @type {Object.<string, string>} 変更種別ごとの左ボーダー色 */
  var TYPE_COLORS = {
    add: '#22c55e',
    update: '#eab308',
    delete: '#ef4444',
    status: '#a855f7'
  };

  // ============================================================
  // 内部状態
  // ============================================================

  /** @type {string} 種別フィルター ('all'|'add'|'update'|'delete'|'status') */
  var _filterType = 'all';

  /** @type {string} 日付フィルター開始日 */
  var _filterDateFrom = '';

  /** @type {string} 日付フィルター終了日 */
  var _filterDateTo = '';

  /** @type {string} プロジェクトフィルター ('' = 現在のプロジェクト, 'all' = すべて, その他 = 指定プロジェクトID) */
  var _filterProjectId = '';

  // ============================================================
  // ツールバー描画
  // ============================================================

  /**
   * フィルターツールバーのHTMLを生成する。
   * 種別フィルターボタン、日付範囲入力、履歴クリアボタンを含む。
   * @returns {string} ツールバーのHTML文字列
   */
  function renderToolbar() {
    var esc = Utils.escapeHtml;
    var html = '';

    html += '<div class="changelog-toolbar" style="display:flex;flex-wrap:wrap;align-items:center;gap:12px;padding:16px;border-bottom:1px solid var(--border-color);">';

    // 種別フィルターボタン群
    html += '<div style="display:flex;gap:4px;flex-wrap:wrap;">';
    var filters = [
      { value: 'all', label: 'すべて' },
      { value: 'add', label: '追加' },
      { value: 'update', label: '変更' },
      { value: 'delete', label: '削除' },
      { value: 'status', label: 'ステータス変更' }
    ];
    for (var i = 0; i < filters.length; i++) {
      var f = filters[i];
      var isActive = _filterType === f.value;
      html += '<button class="btn ' + (isActive ? 'btn-primary' : 'btn-secondary') + '" onclick="ChangelogView.setFilterType(\'' + f.value + '\')" style="font-size:var(--font-size-xs);padding:4px 12px;">' + esc(f.label) + '</button>';
    }
    html += '</div>';

    // 日付プリセットボタン
    html += '<div style="display:flex;align-items:center;gap:4px;margin-left:auto;">';
    html += '<button class="btn btn-secondary" onclick="ChangelogView.setDatePreset(\'today\')" style="font-size:var(--font-size-xs);padding:4px 8px;">今日</button>';
    html += '<button class="btn btn-secondary" onclick="ChangelogView.setDatePreset(\'week\')" style="font-size:var(--font-size-xs);padding:4px 8px;">今週</button>';
    html += '<button class="btn btn-secondary" onclick="ChangelogView.setDatePreset(\'month\')" style="font-size:var(--font-size-xs);padding:4px 8px;">今月</button>';
    html += '<button class="btn btn-secondary" onclick="ChangelogView.setDatePreset(\'all\')" style="font-size:var(--font-size-xs);padding:4px 8px;">すべて</button>';
    html += '</div>';

    // 日付範囲フィルター
    html += '<div style="display:flex;align-items:center;gap:6px;">';
    html += '<input type="date" value="' + esc(_filterDateFrom) + '" onchange="ChangelogView.setDateFilter(this.value, document.querySelector(\'.changelog-date-to\').value)" style="padding:4px 8px;border:1px solid var(--border-color);border-radius:4px;font-size:var(--font-size-xs);">';
    html += '<span style="color:var(--text-muted);font-size:var(--font-size-xs);">〜</span>';
    html += '<input type="date" class="changelog-date-to" value="' + esc(_filterDateTo) + '" onchange="ChangelogView.setDateFilter(document.querySelector(\'.changelog-date-from\').value, this.value)" style="padding:4px 8px;border:1px solid var(--border-color);border-radius:4px;font-size:var(--font-size-xs);">';
    html += '</div>';

    // 履歴クリアボタン
    html += '<button class="btn btn-danger" onclick="ChangelogView.clearLogs()" style="font-size:var(--font-size-xs);padding:4px 12px;">履歴をクリア</button>';

    html += '</div>';

    return html;
  }

  // ============================================================
  // エントリカード描画
  // ============================================================

  /**
   * 変更履歴エントリ1件分のカードHTMLを生成する。
   * 左ボーダーの色は変更種別に応じて変わる。
   * @param {Object} entry - 変更履歴エントリオブジェクト
   * @returns {string} エントリカードのHTML文字列
   */
  function renderEntryCard(entry) {
    var esc = Utils.escapeHtml;
    var borderColor = TYPE_COLORS[entry.type] || '#999';
    var typeLabel = TYPE_LABELS[entry.type] || entry.type;
    var categoryLabel = CATEGORY_LABELS[entry.category] || entry.category;
    var timestamp = Utils.formatDateTime(entry.createdAt);

    var html = '';

    html += '<div class="changelog-entry" style="border-left:4px solid ' + borderColor + ';background:var(--bg-card);border-radius:6px;padding:14px 16px;margin-bottom:10px;box-shadow:0 1px 3px rgba(0,0,0,0.08);">';

    // ヘッダー行: 種別バッジ、カテゴリバッジ、プロジェクト名（全プロジェクト表示時）、タイムスタンプ
    html += '<div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;">';
    html += '<span style="display:inline-block;padding:2px 8px;border-radius:3px;font-size:var(--font-size-xs);font-weight:600;color:var(--text-on-primary);background:' + borderColor + ';">' + esc(typeLabel) + '</span>';
    html += '<span style="display:inline-block;padding:2px 8px;border-radius:3px;font-size:var(--font-size-xs);background:var(--border-color);color:var(--text-primary);">' + esc(categoryLabel) + '</span>';
    if (true) {
      var entryProject = Store.getProject(entry.projectId);
      var projectName = entryProject ? entryProject.name : entry.projectId;
      html += '<span style="display:inline-block;padding:2px 8px;border-radius:3px;font-size:var(--font-size-xs);background:var(--color-primary-light, #e0e7ff);color:var(--color-primary, #3b82f6);">' + esc(projectName) + '</span>';
    }
    html += '<span style="margin-left:auto;font-size:var(--font-size-xs);color:var(--text-muted);">' + esc(timestamp) + '</span>';
    html += '</div>';

    // エントリ名
    html += '<div style="font-weight:600;font-size:var(--font-size-sm);margin-bottom:6px;">' + esc(entry.name) + '</div>';

    // 差分セクション（update / status の場合）
    if ((entry.type === 'update' || entry.type === 'status') && entry.diffs && entry.diffs.length > 0) {
      html += '<div style="margin-top:8px;padding:8px 12px;background:var(--bg-hover);border-radius:4px;font-size:var(--font-size-xs);">';
      for (var i = 0; i < entry.diffs.length; i++) {
        var diff = entry.diffs[i];
        var oldVal = diff.old != null ? String(diff.old) : '';
        var newVal = diff['new'] != null ? String(diff['new']) : '';
        html += '<div style="margin-bottom:4px;">';
        html += '<span style="color:var(--text-muted);">' + esc(diff.label) + ': </span>';
        html += '<span style="text-decoration:line-through;color:var(--color-danger);">' + esc(oldVal) + '</span>';
        html += ' <span style="color:var(--text-muted);">\u2192</span> ';
        html += '<span style="font-weight:600;color:var(--color-success);">' + esc(newVal) + '</span>';
        html += '</div>';
      }
      html += '</div>';
    }

    // ロールバックボタン（delete / update でスナップショットがある場合）
    if ((entry.type === 'delete' || entry.type === 'update') && entry.snapshot) {
      html += '<div style="margin-top:10px;text-align:right;">';
      html += '<button class="btn btn-secondary" onclick="ChangelogView.rollback(\'' + esc(entry.id) + '\')" style="font-size:var(--font-size-xs);padding:4px 12px;">ロールバック</button>';
      html += '</div>';
    }

    html += '</div>';

    return html;
  }

  // ============================================================
  // メイン描画
  // ============================================================

  /**
   * 変更履歴ビュー全体を描画する。
   * プロジェクトが選択されていない場合はメッセージを表示する。
   * フィルター条件に基づいて変更履歴を絞り込み、新しい順に表示する。
   */
  function render() {
    var container = document.getElementById('view-changelog');
    if (!container) return;

    var projectId = Store.currentProjectId;
    if (!projectId) {
      container.innerHTML = '<div style="padding:32px;text-align:center;color:var(--text-muted);">プロジェクトを選択してください</div>';
      return;
    }

    // フィルター条件を構築する
    var filters = {};
    if (_filterType !== 'all') {
      filters.type = _filterType;
    }
    if (_filterDateFrom) {
      filters.dateFrom = _filterDateFrom;
    }
    if (_filterDateTo) {
      filters.dateTo = _filterDateTo + 'T23:59:59.999Z';
    }

    // 選択中プロジェクトの変更履歴を取得
    var entries = Store.getChangelogs(projectId, filters);

    // 新しい順にソートする
    entries.sort(function (a, b) {
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

    var html = '';

    // ツールバー
    html += renderToolbar();

    // 変更履歴リスト
    html += '<div class="changelog-list" style="padding:16px;overflow-y:auto;flex:1;">';

    if (entries.length === 0) {
      html += '<div style="text-align:center;padding:60px 20px;color:var(--text-muted);">';
      html += '<div style="font-size:2rem;margin-bottom:12px;">📋</div>';
      html += '<h3 style="margin:0 0 8px;font-size:1.1rem;color:var(--text-primary);">変更履歴がありません</h3>';
      html += '<p style="margin:0 0 20px;font-size:0.9rem;line-height:1.6;">タスクの追加・変更・削除、ステータス変更が自動的に記録されます。<br>プロジェクトで作業を開始すると、ここに履歴が表示されます。</p>';
      html += '</div>';
    } else {
      for (var i = 0; i < entries.length; i++) {
        html += renderEntryCard(entries[i]);
      }
    }

    html += '</div>';

    container.innerHTML = html;
  }

  // ============================================================
  // フィルター操作
  // ============================================================

  /**
   * 種別フィルターを変更して再描画する。
   * @param {string} type - フィルター種別 ('all'|'add'|'update'|'delete'|'status')
   */
  function setFilterType(type) {
    _filterType = type;
    render();
  }

  /**
   * 日付プリセットを適用して再描画する。
   * @param {string} type - プリセット種別 ('today'|'week'|'month'|'all')
   */
  function setDatePreset(type) {
    var today = new Date();
    var yyyy = today.getFullYear();
    var mm = String(today.getMonth() + 1);
    if (mm.length < 2) mm = '0' + mm;
    var dd = String(today.getDate());
    if (dd.length < 2) dd = '0' + dd;
    var todayStr = yyyy + '-' + mm + '-' + dd;

    if (type === 'today') {
      setDateFilter(todayStr, todayStr);
    } else if (type === 'week') {
      // 今週の月曜日を算出する
      var dayOfWeek = today.getDay();
      var mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
      var monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() + mondayOffset);
      var mYyyy = monday.getFullYear();
      var mMm = String(monday.getMonth() + 1);
      if (mMm.length < 2) mMm = '0' + mMm;
      var mDd = String(monday.getDate());
      if (mDd.length < 2) mDd = '0' + mDd;
      setDateFilter(mYyyy + '-' + mMm + '-' + mDd, todayStr);
    } else if (type === 'month') {
      setDateFilter(yyyy + '-' + mm + '-01', todayStr);
    } else {
      setDateFilter('', '');
    }
  }

  /**
   * 日付フィルターを変更して再描画する。
   * @param {string} from - 開始日 ('YYYY-MM-DD' 形式、空文字で解除)
   * @param {string} to - 終了日 ('YYYY-MM-DD' 形式、空文字で解除)
   */
  function setDateFilter(from, to) {
    _filterDateFrom = from || '';
    _filterDateTo = to || '';
    render();
  }

  /**
   * プロジェクトフィルターを変更して再描画する。
   * @param {string} projectId - '' で現在のプロジェクト、'all' で全プロジェクト、それ以外は指定プロジェクトID
   */
  function setProjectFilter(projectId) {
    _filterProjectId = projectId;
    render();
  }

  // ============================================================
  // ロールバック
  // ============================================================

  /**
   * 指定した変更履歴エントリからデータをロールバック（復元）する。
   * delete タイプの場合はスナップショットから対象を再追加する。
   * update タイプの場合はスナップショットのデータで現在のデータを置き換える。
   * ロールバック実行後、新たな変更履歴エントリを記録する。
   * @param {string} logId - ロールバック対象の変更履歴ID
   */
  function rollback(logId) {
    var projectId = Store.currentProjectId;
    if (!projectId) return;

    // 対象の変更履歴エントリを検索する
    var entries = Store.getChangelogs(projectId);
    var entry = null;
    for (var i = 0; i < entries.length; i++) {
      if (entries[i].id === logId) {
        entry = entries[i];
        break;
      }
    }

    if (!entry || !entry.snapshot) {
      App.toast('ロールバックできるデータがありません', 'error');
      return;
    }

    var snapshot = entry.snapshot;

    if (entry.type === 'delete') {
      // 削除されたアイテムを再追加する
      if (entry.category === 'task') {
        Store.addTask(snapshot);
      } else if (entry.category === 'project') {
        Store.addProject(snapshot);
      } else if (entry.category === 'memo') {
        Store.addMemo(snapshot);
      }

      // ロールバック操作の変更履歴を記録する
      Store.addChangelog('add', entry.category, entry.name, entry.targetId, [], null);

    } else if (entry.type === 'update') {
      // スナップショットのデータで現在のデータを上書きする
      if (entry.category === 'task') {
        Store.updateTask(entry.targetId, snapshot);
      } else if (entry.category === 'project') {
        Store.updateProject(entry.targetId, snapshot);
      } else if (entry.category === 'memo') {
        Store.updateMemo(entry.targetId, snapshot);
      }

      // ロールバック操作の変更履歴を記録する
      Store.addChangelog('update', entry.category, entry.name, entry.targetId, [], null);
    }

    App.toast('「' + (entry.name || '') + '」をロールバックしました', 'success');
    render();
  }

  // ============================================================
  // 履歴クリア
  // ============================================================

  /**
   * 現在のプロジェクトの変更履歴をすべて削除する。
   * 確認ダイアログを表示し、OKの場合のみ実行する。
   */
  function clearLogs() {
    var projectId = Store.currentProjectId;
    if (!projectId) return;

    if (!confirm('このプロジェクトの変更履歴をすべて削除しますか？この操作は取り消せません。')) return;

    Store.clearChangelogs(projectId);
    render();
  }

  // ============================================================
  // Storeイベントリスナー
  // ============================================================

  /**
   * 変更履歴変更イベントのハンドラー。
   * 外部から変更履歴が更新された場合にビューを再描画する。
   */
  Store.on('changelog-changed', function () {
    render();
  });

  /**
   * プロジェクト変更時にフィルター状態をリセットして再描画する。
   */
  Store.on('project-changed', function () {
    _filterType = 'all';
    _filterDateFrom = '';
    _filterDateTo = '';
    render();
  });

  // ============================================================
  // 公開API
  // ============================================================

  /** @namespace ChangelogView */
  var ChangelogView = {
    /** 変更履歴ビュー全体を描画する */
    render: render,
    /** 種別フィルターを変更して再描画する */
    setFilterType: setFilterType,
    /** 日付フィルターを変更して再描画する */
    setDateFilter: setDateFilter,
    /** 日付プリセットを適用して再描画する */
    setDatePreset: setDatePreset,
    /** プロジェクトフィルターを変更して再描画する */
    setProjectFilter: setProjectFilter,
    /** 指定した変更履歴からロールバックする */
    rollback: rollback,
    /** 現在のプロジェクトの変更履歴をすべて削除する */
    clearLogs: clearLogs
  };

  window.ChangelogView = ChangelogView;
})();
