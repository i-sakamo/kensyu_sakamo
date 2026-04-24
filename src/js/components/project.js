/**
 * プロジェクト管理アプリ プロジェクトビューコンポーネント
 * プロジェクトの一覧表示・作成・編集・削除・選択を管理する。
 * グローバルオブジェクト window.ProjectView として公開
 * Store, Utils, App (トースト通知), Router が先に読み込まれている必要があります
 */
(function () {
  'use strict';

  // ============================================================
  // 定数
  // ============================================================

  /** @type {Object.<string, string>} ステータスの内部値から表示ラベルへのマップ */
  var STATUS_LABELS = {
    planning: '計画中',
    active: '進行中',
    completed: '完了',
    'on-hold': '保留'
  };

  /** @type {Object.<string, string>} ステータスに対応するボタンCSSクラス */
  var STATUS_BADGE_CLASSES = {
    planning: 'btn-secondary',
    active: 'btn-primary',
    completed: 'btn-success',
    'on-hold': 'btn-warning'
  };

  /** @type {number} プロジェクト期間の最大年数 */
  var MAX_YEARS = 3;

  /** @type {Array.<{key: string, label: string}>} 変更履歴の差分比較フィールド */
  var CHANGELOG_FIELDS = [
    { key: 'name', label: 'プロジェクト名' },
    { key: 'description', label: '説明' },
    { key: 'startDate', label: '開始日' },
    { key: 'endDate', label: '終了日' },
    { key: 'status', label: 'ステータス' }
  ];

  // ============================================================
  // 内部状態
  // ============================================================

  /** @type {string|null} 編集中のプロジェクトID（新規作成時は null） */
  var _editingProjectId = null;

  /** @type {string|null} 削除対象のプロジェクトID */
  var _deletingProjectId = null;

  /** @type {Array.<string>} モーダル内で選択中のメンバー名リスト */
  var _selectedMembers = [];

  // ============================================================
  // 描画
  // ============================================================

  /**
   * プロジェクト一覧ビューを描画する。
   * ツールバー、プロジェクトカードのグリッド、または空状態メッセージを生成する。
   */
  function render() {
    var container = document.getElementById('view-project');
    if (!container) return;

    var projects = Store.getProjects();
    var html = '';

    // メンバー管理セクション
    html += renderMemberManagement();

    // ツールバー
    html += '<div class="project-toolbar" style="display:flex;justify-content:space-between;align-items:center;margin-bottom:20px;">';
    html += '  <h2 style="margin:0;font-size:1.2rem;color:var(--text-primary);">プロジェクト一覧</h2>';
    html += '  <button class="btn btn-primary" onclick="ProjectView.openCreateModal()">＋ 新規プロジェクト</button>';
    html += '</div>';

    if (projects.length === 0) {
      // 空状態メッセージ
      html += '<div style="text-align:center;color:var(--text-muted);margin-top:60px;font-size:1.05rem;">';
      html += '  <p>プロジェクトがありません。</p>';
      html += '  <p style="margin-top:8px;font-size:0.9rem;">「＋ 新規プロジェクト」ボタンからプロジェクトを作成してください。</p>';
      html += '</div>';
    } else {
      // カードグリッド
      html += '<div class="project-card-grid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:16px;">';
      for (var i = 0; i < projects.length; i++) {
        html += renderProjectCard(projects[i]);
      }
      html += '</div>';
    }

    container.innerHTML = html;
  }

  /**
   * グローバルメンバー管理セクションのHTMLを生成する。
   * 登録済みメンバーをタグ表示し、追加・削除を行うUIを提供する。
   * @returns {string} メンバー管理セクションのHTML文字列
   */
  function renderMemberManagement() {
    var esc = Utils.escapeHtml;
    var members = Store.getMembers();
    var html = '';

    html += '<div style="background:var(--bg-card);border-radius:10px;padding:16px 20px;box-shadow:0 2px 10px rgba(0,0,0,0.08);margin-bottom:24px;">';
    html += '  <h3 style="margin:0 0 12px 0;font-size:1rem;color:var(--text-primary);">メンバー管理</h3>';

    // 追加行
    html += '  <div style="display:flex;gap:8px;align-items:center;margin-bottom:12px;">';
    html += '    <input type="text" id="globalMemberInput" placeholder="メンバー名を入力" style="flex:1;padding:6px 10px;border:1px solid var(--border-color);border-radius:6px;background:var(--bg-input);color:var(--text-primary);font-size:0.9rem;">';
    html += '    <button class="btn btn-primary" onclick="ProjectView.addGlobalMember()" style="font-size:0.85rem;padding:6px 14px;">追加</button>';
    html += '  </div>';

    // メンバータグ一覧
    html += '  <div style="display:flex;flex-wrap:wrap;gap:6px;">';
    if (members.length === 0) {
      html += '    <span style="font-size:0.85rem;color:var(--text-muted);">登録されたメンバーはいません。</span>';
    } else {
      for (var i = 0; i < members.length; i++) {
        html += '    <span style="display:inline-flex;align-items:center;gap:4px;background:var(--color-primary, #3498db);color:var(--text-on-primary);border-radius:14px;padding:4px 10px;font-size:0.82rem;">';
        html += '      ' + esc(members[i].name);
        html += '      <button onclick="ProjectView.deleteGlobalMember(\'' + esc(members[i].id) + '\')" style="background:none;border:none;color:var(--text-on-primary);cursor:pointer;font-size:0.9rem;padding:0 2px;line-height:1;" title="削除">&#10005;</button>';
        html += '    </span>';
      }
    }
    html += '  </div>';

    html += '</div>';
    return html;
  }

  /**
   * グローバルメンバーを追加する（UI操作用）。
   * 入力欄からメンバー名を取得し、Store に登録してビューを再描画する。
   */
  function addGlobalMember() {
    var input = document.getElementById('globalMemberInput');
    if (!input) return;

    var name = input.value.replace(/^\s+|\s+$/g, '');
    if (!name) {
      App.toast('メンバー名を入力してください', 'error');
      return;
    }

    // 重複チェック
    var existing = Store.getMembers();
    for (var i = 0; i < existing.length; i++) {
      if (existing[i].name === name) {
        App.toast('同じ名前のメンバーが既に登録されています', 'error');
        return;
      }
    }

    Store.addMember(name);
    App.toast('メンバー「' + name + '」を追加しました', 'success');
    render();
  }

  /**
   * グローバルメンバーを削除する（UI操作用）。
   * @param {string} id - 削除対象のメンバーID
   */
  function deleteGlobalMember(id) {
    Store.deleteMember(id);
    App.toast('メンバーを削除しました', 'success');
    render();
  }

  /**
   * プロジェクトモーダル内のメンバー選択エリアを描画する。
   * 登録済みメンバーをクリック可能なタグ（チップ）として表示し、
   * 選択済みメンバーをハイライトする。Teamsライクなタグ選択UI。
   */
  function renderMemberTagSelector() {
    var container = document.getElementById('projMembersTagArea');
    if (!container) return;

    var esc = Utils.escapeHtml;
    var members = Store.getMembers();
    var html = '';

    // 自分（設定のユーザー名）を選択肢に含める（重複排除）
    var userName = Store.getSettings().userName;
    var allNames = [];
    if (userName) {
      allNames.push(userName);
    }
    for (var mi = 0; mi < members.length; mi++) {
      if (members[mi].name !== userName) {
        allNames.push(members[mi].name);
      }
    }

    if (allNames.length === 0) {
      html += '<span style="font-size:0.85rem;color:var(--text-muted);">メンバーが未登録です。設定でユーザー名を登録するか、メンバーを追加してください。</span>';
    } else {
      for (var i = 0; i < allNames.length; i++) {
        var isSelected = _selectedMembers.indexOf(allNames[i]) !== -1;
        var bgColor = isSelected ? 'var(--color-primary, #3498db)' : 'var(--border-color)';
        var textColor = isSelected ? '#fff' : 'var(--text-primary)';
        html += '<span onclick="ProjectView.toggleMemberSelection(\'' + esc(allNames[i].replace(/'/g, "\\'")) + '\')" ';
        html += 'style="display:inline-flex;align-items:center;cursor:pointer;user-select:none;';
        html += 'background:' + bgColor + ';color:' + textColor + ';';
        html += 'border-radius:14px;padding:4px 12px;font-size:0.82rem;transition:background 0.15s,color 0.15s;">';
        html += esc(allNames[i]);
        if (allNames[i] === userName) html += ' <span style="font-size:0.72rem;opacity:0.8;">(自分)</span>';
        html += '</span>';
      }
    }

    container.innerHTML = html;
  }

  /**
   * メンバー選択のトグル処理。タグクリック時に選択状態を切り替える。
   * @param {string} name - メンバー名
   */
  function toggleMemberSelection(name) {
    var idx = _selectedMembers.indexOf(name);
    if (idx === -1) {
      _selectedMembers.push(name);
    } else {
      _selectedMembers.splice(idx, 1);
    }
    renderMemberTagSelector();
  }

  /**
   * 個別のプロジェクトカードHTMLを生成する。
   * カードにはプロジェクト名、説明、日付範囲、ステータスバッジ、メンバー数、
   * 進捗バー、操作ボタンが含まれる。
   * @param {Object} project - プロジェクトオブジェクト
   * @returns {string} カードのHTML文字列
   */
  function renderProjectCard(project) {
    var esc = Utils.escapeHtml;
    var statusLabel = STATUS_LABELS[project.status] || project.status;
    var badgeClass = STATUS_BADGE_CLASSES[project.status] || 'btn-secondary';
    var memberCount = Array.isArray(project.members) ? project.members.length : 0;
    var progress = calcProjectProgress(project.id);
    var dateRange = '';

    if (project.startDate && project.endDate) {
      dateRange = Utils.formatDateRange(project.startDate, project.endDate);
    }

    var isCurrent = Store.currentProjectId === project.id;

    var html = '';
    html += '<div class="project-card" ondblclick="ProjectView.enterProject(\'' + esc(project.id) + '\')" title="ダブルクリックでプロジェクトを開く" style="cursor:pointer;background:var(--bg-card);border-radius:10px;padding:20px;box-shadow:0 2px 10px rgba(0,0,0,0.08);';
    if (isCurrent) {
      html += 'border:2px solid var(--color-primary, #3498db);';
    } else {
      html += 'border:2px solid transparent;';
    }
    html += 'display:flex;flex-direction:column;gap:10px;">';

    // プロジェクト名
    html += '<h3 style="margin:0;font-size:1.1rem;color:var(--text-primary);">' + esc(project.name) + '</h3>';

    // 説明（2行に切り詰め）
    html += '<p style="margin:0;font-size:0.85rem;color:var(--text-muted);overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;line-height:1.4;">';
    html += esc(project.description || '');
    html += '</p>';

    // 日付範囲
    if (dateRange) {
      html += '<div style="font-size:0.82rem;color:var(--text-secondary);">' + esc(dateRange) + '</div>';
    }

    // ステータスバッジとメンバー数
    html += '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">';
    html += '  <span class="btn ' + badgeClass + '" style="font-size:0.75rem;padding:2px 10px;cursor:default;">' + esc(statusLabel) + '</span>';
    html += '  <span style="font-size:0.82rem;color:var(--text-secondary);">メンバー: ' + memberCount + '名</span>';
    html += '</div>';

    // 進捗バー
    html += '<div style="width:100%;">';
    html += '  <div style="display:flex;justify-content:space-between;font-size:0.78rem;color:var(--text-muted);margin-bottom:3px;">';
    html += '    <span>進捗</span><span>' + Math.round(progress) + '%</span>';
    html += '  </div>';
    html += '  <div style="background:var(--border-color);border-radius:4px;height:8px;overflow:hidden;">';
    html += '    <div style="background:var(--color-success, #27ae60);height:100%;width:' + Math.round(progress) + '%;border-radius:4px;transition:width 0.3s;"></div>';
    html += '  </div>';
    html += '</div>';

    // 操作ボタン
    html += '<div style="display:flex;gap:6px;margin-top:4px;">';
    html += '  <button class="btn btn-light" onclick="ProjectView.openEditModal(\'' + esc(project.id) + '\')">編集</button>';
    html += '  <button class="btn btn-danger" onclick="ProjectView.openDeleteModal(\'' + esc(project.id) + '\')">削除</button>';
    html += '</div>';

    html += '</div>';
    return html;
  }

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
  // 作成モーダル
  // ============================================================

  /**
   * プロジェクト作成モーダルを開く。
   * フォームフィールドを空にし、モーダルタイトルを「プロジェクト作成」に設定する。
   */
  function openCreateModal() {
    _editingProjectId = null;
    var modal = document.getElementById('projectModal');
    if (!modal) return;

    var title = modal.querySelector('.modal-header h3');
    if (title) {
      title.textContent = 'プロジェクト作成';
    }

    // フォームをリセット
    setModalField('projName', '');
    setModalField('projDescription', '');
    setModalField('projStart', '');
    setModalField('projEnd', '');
    setModalField('projStatus', 'planning');

    // メンバー選択をリセット
    _selectedMembers = [];
    // リンクをリセット
    _editingLinks = [];

    modal.classList.add('open');
    renderMemberTagSelector();
    renderLinkList('proj');
  }

  // ============================================================
  // 編集モーダル
  // ============================================================

  /**
   * プロジェクト編集モーダルを開く。
   * 既存のプロジェクトデータをフォームフィールドに反映し、
   * モーダルタイトルを「プロジェクト編集」に設定する。
   * @param {string} projectId - 編集対象のプロジェクトID
   */
  function openEditModal(projectId) {
    var project = Store.getProject(projectId);
    if (!project) return;

    _editingProjectId = projectId;
    var modal = document.getElementById('projectModal');
    if (!modal) return;

    var title = modal.querySelector('.modal-header h3');
    if (title) {
      title.textContent = 'プロジェクト編集';
    }

    // フォームにデータを反映
    setModalField('projName', project.name || '');
    setModalField('projDescription', project.description || '');
    setModalField('projStart', project.startDate || '');
    setModalField('projEnd', project.endDate || '');
    setModalField('projStatus', project.status || 'planning');

    // メンバー選択を既存データから復元
    _selectedMembers = Array.isArray(project.members) ? project.members.slice() : [];
    // リンクを既存データから復元
    _editingLinks = Array.isArray(project.links) ? JSON.parse(JSON.stringify(project.links)) : [];

    modal.classList.add('open');
    renderMemberTagSelector();
    renderLinkList('proj');
  }

  // ============================================================
  // 保存
  // ============================================================

  /**
   * プロジェクトを保存する（新規作成または更新）。
   * バリデーション: プロジェクト名、開始日、終了日は必須。
   * 終了日は開始日より後でなければならない。期間は最大3年。
   * 更新時は変更履歴を記録する。
   */
  function save() {
    var name = getModalFieldValue('projName');
    var description = getModalFieldValue('projDescription');
    var startDate = getModalFieldValue('projStart');
    var endDate = getModalFieldValue('projEnd');
    var status = getModalFieldValue('projStatus');

    // バリデーション: 必須項目
    if (!name) {
      App.toast('プロジェクト名を入力してください', 'error');
      return;
    }
    if (!startDate) {
      App.toast('開始日を入力してください', 'error');
      return;
    }
    if (!endDate) {
      App.toast('終了日を入力してください', 'error');
      return;
    }

    // バリデーション: 終了日 > 開始日
    if (endDate <= startDate) {
      App.toast('終了日は開始日より後に設定してください', 'error');
      return;
    }

    // バリデーション: 最大3年
    var diffMs = Utils.parseDate(endDate).getTime() - Utils.parseDate(startDate).getTime();
    var diffYears = diffMs / (1000 * 60 * 60 * 24 * 365);
    if (diffYears > MAX_YEARS) {
      App.toast('プロジェクト期間は最大' + MAX_YEARS + '年までです', 'error');
      return;
    }

    // タグ選択UIから選択済みメンバーを取得
    var members = _selectedMembers.slice();

    var data = {
      name: name,
      description: description,
      startDate: startDate,
      endDate: endDate,
      status: status,
      members: members,
      links: _editingLinks.slice()
    };

    if (_editingProjectId) {
      // 更新: 変更履歴を記録
      var before = Store.getProject(_editingProjectId);
      Store.updateProject(_editingProjectId, data);

      if (before) {
        var diffs = Utils.diffObject(before, data, CHANGELOG_FIELDS);
        if (diffs) {
          Store.addChangelog('update', 'project', name, _editingProjectId, diffs, data);
        }
      }

      App.toast('プロジェクトを更新しました', 'success');
    } else {
      // 新規作成
      var newProject = Store.addProject(data);
      Store.addChangelog('add', 'project', name, newProject.id, [], data);
      Store.setCurrentProject(newProject.id);
      App.toast('プロジェクト「' + name + '」を作成し、選択しました', 'success');
    }

    // モーダルを閉じる
    closeProjectModal();

    // ビューを再描画
    render();
  }

  // ============================================================
  // 削除モーダル
  // ============================================================

  /**
   * プロジェクト削除確認モーダルを開く。
   * 削除対象のプロジェクトIDを内部に保持する。
   * @param {string} projectId - 削除対象のプロジェクトID
   */
  function openDeleteModal(projectId) {
    _deletingProjectId = projectId;
    var modal = document.getElementById('deleteProjectModal');
    if (!modal) return;

    modal.classList.add('open');
  }

  /**
   * プロジェクトの削除を確定する。
   * Store から削除し、現在選択中のプロジェクトが削除対象の場合はクリアする。
   * トースト通知を表示し、ビューを再描画する。
   */
  function confirmDelete() {
    if (!_deletingProjectId) return;

    var project = Store.getProject(_deletingProjectId);
    var projectName = project ? project.name : '';

    // 現在選択中のプロジェクトが削除対象の場合はクリア
    if (Store.currentProjectId === _deletingProjectId) {
      Store.setCurrentProject(null);
    }

    Store.deleteProject(_deletingProjectId);

    if (projectName) {
      Store.addChangelog('delete', 'project', projectName, _deletingProjectId, [], null);
    }

    App.toast('プロジェクト「' + (projectName || '') + '」を削除しました', 'success');

    _deletingProjectId = null;

    // モーダルを閉じる
    closeDeleteModal();

    // ビューを再描画
    render();
  }

  // ============================================================
  // プロジェクト選択
  // ============================================================

  /**
   * プロジェクトに入る（ダブルクリック時）。
   * プロジェクトを選択し、サイドバーをプロジェクトモードに切り替え、ガントチャートへ遷移する。
   * @param {string} projectId - 対象のプロジェクトID
   */
  function enterProject(projectId) {
    Store.setCurrentProject(projectId);
    App.renderSidebar();
    Router.navigate('gantt');
    App.toast('プロジェクト「' + (Store.getProject(projectId) || {}).name + '」を開きました', 'success');
  }

  // ============================================================
  // モーダルヘルパー
  // ============================================================

  /**
   * モーダルのフォームフィールドに値を設定する
   * @param {string} id - フィールドのDOM要素ID
   * @param {string} value - 設定する値
   */
  function setModalField(id, value) {
    var el = document.getElementById(id);
    if (el) {
      el.value = value;
    }
  }

  /**
   * モーダルのフォームフィールドから値を取得する
   * @param {string} id - フィールドのDOM要素ID
   * @returns {string} フィールドの値（前後の空白を除去）
   */
  function getModalFieldValue(id) {
    var el = document.getElementById(id);
    if (!el) return '';
    var val = el.value;
    if (typeof val === 'string') {
      return val.replace(/^\s+|\s+$/g, '');
    }
    return val || '';
  }

  /**
   * プロジェクト作成・編集モーダルを閉じる
   */
  function closeProjectModal() {
    var modal = document.getElementById('projectModal');
    if (modal) {
      modal.classList.remove('open');
    }
  }

  /**
   * プロジェクト削除確認モーダルを閉じる
   */
  function closeDeleteModal() {
    var modal = document.getElementById('deleteProjectModal');
    if (modal) {
      modal.classList.remove('open');
    }
  }

  // ============================================================
  // イベントリスナーの設定
  // ============================================================

  /**
   * ボタンクリックおよびStoreイベントのリスナーを設定する。
   * DOMContentLoaded 後に呼び出される。
   */
  function setup() {
    // 保存ボタン
    var saveBtn = document.getElementById('projectSaveBtn');
    if (saveBtn) {
      saveBtn.addEventListener('click', function () {
        ProjectView.save();
      });
    }

    // 削除確定ボタン
    var deleteBtn = document.getElementById('confirmDeleteProjectBtn');
    if (deleteBtn) {
      deleteBtn.addEventListener('click', function () {
        ProjectView.confirmDelete();
      });
    }

    // Store のプロジェクト変更イベントを監視し、このビューがアクティブなら再描画
    Store.on('project-changed', function () {
      if (Router.getCurrentView() === 'project') {
        render();
      }
    });

    // メンバー変更イベントを監視し、このビューがアクティブなら再描画
    Store.on('member-changed', function () {
      if (Router.getCurrentView() === 'project') {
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
  // SharePoint リンク管理
  // ============================================================

  /** @type {Array} 編集中のリンク一覧 */
  var _editingLinks = [];

  /**
   * URLパスからファイル名/フォルダ名を推測する
   * @param {string} url - SharePoint URL
   * @returns {string} 推測した名前
   */
  function guessNameFromUrl(url) {
    try {
      var path = decodeURIComponent(url.split('?')[0].split('#')[0]);
      var segments = path.split('/').filter(function(s) { return s.length > 0; });
      var last = segments.length > 0 ? segments[segments.length - 1] : '';
      return last || url;
    } catch (e) {
      return url;
    }
  }

  /**
   * リンク一覧を描画する（インライン編集対応）
   * @param {string} prefix - 'proj' または 'task'
   */
  function renderLinkList(prefix) {
    var container = document.getElementById(prefix + 'LinkList');
    if (!container) return;

    if (_editingLinks.length === 0) {
      container.innerHTML = '<div style="font-size:var(--font-size-xs);color:var(--text-muted);padding:4px 0;">リンクなし</div>';
      return;
    }

    var esc = Utils.escapeHtml;
    var html = '';
    for (var i = 0; i < _editingLinks.length; i++) {
      var link = _editingLinks[i];
      html += '<div style="display:flex;align-items:center;gap:6px;padding:6px 0;border-bottom:1px solid var(--border-color-light);font-size:var(--font-size-sm);">';
      html += '<span style="flex-shrink:0;">📄</span>';
      html += '<div style="flex:1;min-width:0;">';
      // 表示名（インライン編集可能）
      html += '<input type="text" value="' + esc(link.name) + '" onchange="ProjectView.updateLinkName(' + i + ',this.value)" style="width:100%;padding:2px 6px;border:1px solid var(--border-color-light);border-radius:3px;font-size:var(--font-size-sm);background:var(--bg-input);color:var(--text-primary);margin-bottom:2px;">';
      // URL（インライン編集可能）
      html += '<input type="text" value="' + esc(link.url) + '" onchange="ProjectView.updateLinkUrl(' + i + ',this.value)" style="width:100%;padding:2px 6px;border:1px solid var(--border-color-light);border-radius:3px;font-size:var(--font-size-xs);background:var(--bg-input);color:var(--text-muted);">';
      html += '</div>';
      html += '<a href="' + esc(link.url) + '" target="_blank" rel="noopener" class="btn btn-ghost" style="padding:2px 6px;font-size:0.8rem;color:var(--text-link);" title="開く">🔗</a>';
      html += '<button type="button" class="btn btn-ghost" onclick="ProjectView.removeLink(' + i + ')" style="padding:2px 6px;font-size:0.8rem;color:var(--text-muted);" title="削除">✕</button>';
      html += '</div>';
    }
    container.innerHTML = html;
  }

  /**
   * プロジェクトモーダルにリンクを追加する。
   * URLからファイル名/フォルダ名を自動推測して表示名に設定する。
   */
  function addProjLink() {
    var nameInput = document.getElementById('projLinkName');
    var urlInput = document.getElementById('projLinkUrl');
    if (!urlInput) return;

    var url = urlInput.value.trim();
    var name = nameInput ? nameInput.value.trim() : '';

    if (!url) {
      App.toast('URLを入力してください', 'error');
      return;
    }
    if (url.indexOf('https://') !== 0) {
      App.toast('https:// で始まるURLを入力してください', 'error');
      return;
    }

    // 表示名が未入力ならURLからファイル名を推測
    if (!name) {
      name = guessNameFromUrl(url);
    }

    _editingLinks.push({ name: name, url: url });
    if (nameInput) nameInput.value = '';
    urlInput.value = '';
    renderLinkList('proj');
  }

  /**
   * リンクの表示名を更新する
   * @param {number} index - リンクのインデックス
   * @param {string} newName - 新しい表示名
   */
  function updateLinkName(index, newName) {
    if (_editingLinks[index]) {
      _editingLinks[index].name = newName.trim() || _editingLinks[index].url;
    }
  }

  /**
   * リンクのURLを更新する
   * @param {number} index - リンクのインデックス
   * @param {string} newUrl - 新しいURL
   */
  function updateLinkUrl(index, newUrl) {
    if (_editingLinks[index]) {
      _editingLinks[index].url = newUrl.trim();
    }
  }

  /**
   * リンクを削除する
   * @param {number} index - 削除するリンクのインデックス
   */
  function removeLink(index) {
    _editingLinks.splice(index, 1);
    renderLinkList('proj');
  }

  // ============================================================
  // 公開 API
  // ============================================================

  /** @namespace ProjectView */
  var ProjectView = {
    /** プロジェクト一覧ビューを描画する */
    render: render,
    /** プロジェクト作成モーダルを開く */
    openCreateModal: openCreateModal,
    /** プロジェクト編集モーダルを開く */
    openEditModal: openEditModal,
    /** プロジェクトを保存する（作成または更新） */
    save: save,
    /** プロジェクト削除確認モーダルを開く */
    openDeleteModal: openDeleteModal,
    /** プロジェクトの削除を確定する */
    confirmDelete: confirmDelete,
    /** プロジェクトに入る（ダブルクリック） */
    enterProject: enterProject,
    /** グローバルメンバーを追加する */
    addGlobalMember: addGlobalMember,
    /** グローバルメンバーを削除する */
    deleteGlobalMember: deleteGlobalMember,
    /** メンバー選択をトグルする */
    toggleMemberSelection: toggleMemberSelection,
    /** プロジェクトモーダルにリンクを追加する */
    addLink: addProjLink,
    /** リンクを削除する */
    removeLink: removeLink,
    /** リンクの表示名を更新する */
    updateLinkName: updateLinkName,
    /** リンクのURLを更新する */
    updateLinkUrl: updateLinkUrl
  };

  window.ProjectView = ProjectView;
})();
