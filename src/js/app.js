/**
 * プロジェクト管理アプリ メインエントリーポイント
 * アプリケーションの初期化・グローバルイベント・共通UIを管理する。
 * グローバルオブジェクト window.App として公開
 * Store, Router, Utils および各コンポーネントモジュールが先に読み込まれている必要があります
 */
(function () {
  'use strict';

  // ============================================================
  // 定数
  // ============================================================

  /** @type {string[]} ビュー名の順序（キーボードショートカット Alt+1〜8 に対応） */
  var VIEW_ORDER = [
    'dashboard',
    'project',
    'gantt',
    'calendar',
    'workflow',
    'memo',
    'changelog',
    'export'
  ];

  /** @type {Array.<{key: string, description: string}>} キーボードショートカット一覧 */
  var SHORTCUTS = [
    { key: 'Alt + 1', description: 'ダッシュボード' },
    { key: 'Alt + 2', description: 'プロジェクト管理' },
    { key: 'Alt + 3', description: 'ガントチャート' },
    { key: 'Alt + 4', description: 'カレンダー' },
    { key: 'Alt + 5', description: 'ワークフロー' },
    { key: 'Alt + 6', description: 'メモ' },
    { key: 'Alt + 7', description: '変更履歴' },
    { key: 'Alt + 8', description: 'エクスポート / インポート' },
    { key: 'Ctrl/⌘ + K', description: 'コマンドパレットを開く' },
    { key: '?', description: 'ショートカットヘルプの表示 / 非表示' },
    { key: 'Escape', description: 'モーダルを閉じる' }
  ];

  // ============================================================
  // 初期化
  // ============================================================

  /**
   * アプリケーションを初期化する。
   * Store の読み込み、テーマ適用、ルート登録、イベント設定を行う。
   */
  function init() {
    // 1. Store を読み込む
    Store.load();

    // 2. テーマを適用する
    applyTheme();

    // 3. ルートを登録する
    registerRoutes();

    // 4. 最後の状態を復元
    var settings = Store.getSettings();
    if (settings.lastProjectId) {
      var project = Store.getProject(settings.lastProjectId);
      if (project) {
        Store.setCurrentProject(settings.lastProjectId);
      }
    }

    // 5. サイドバーを描画
    renderSidebar();

    // 6. 最後に表示していたビューへナビゲートする（デフォルト: dashboard）
    var lastView = settings.lastView || 'dashboard';
    // プロジェクト未選択なのにプロジェクト固有ビューの場合はダッシュボードに
    if (!Store.currentProjectId && ['gantt','calendar','workflow','memo','changelog','export'].indexOf(lastView) !== -1) {
      lastView = 'dashboard';
    }
    Router.navigate(lastView);

    // 7. グローバルイベントリスナーを設定する
    setupEventListeners();

    // 8. コマンドパレットのイベントを設定する
    setupCommandPaletteEvents();
  }

  // ============================================================
  // テーマ
  // ============================================================

  /**
   * Store の設定に基づいてテーマを適用する
   */
  function applyTheme() {
    var settings = Store.getSettings();
    var theme = settings.theme || 'light';
    document.documentElement.dataset.theme = theme;
  }

  /**
   * ダークモードとライトモードを切り替える。
   * テーマを反転し、Store に保存して DOM に反映する。
   */
  function toggleDarkMode() {
    var settings = Store.getSettings();
    var currentTheme = settings.theme || 'light';
    var newTheme = currentTheme === 'light' ? 'dark' : 'light';
    Store.updateSettings({ theme: newTheme });
    document.documentElement.dataset.theme = newTheme;
  }

  // ============================================================
  // サイドバー描画
  // ============================================================

  /**
   * サイドバーのナビゲーションを現在のモード（トップ / プロジェクト）に応じて動的に描画する
   */
  function renderSidebar() {
    var nav = document.getElementById('sidebarNav');
    if (!nav) return;

    var projectId = Store.currentProjectId;
    var html = '';

    if (projectId) {
      // === プロジェクトモード ===
      var project = Store.getProject(projectId);
      var projName = project ? project.name : 'プロジェクト';

      // プロジェクト名表示
      html += '<div style="padding:8px 16px;font-size:0.82rem;color:var(--text-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">📁 ' + Utils.escapeHtml(projName) + '</div>';

      // トップへ戻る
      html += '<a class="sidebar-nav-item" data-view="top">';
      html += '<span class="nav-icon">🏠</span> <span class="sidebar-nav-text">トップへ戻る</span>';
      html += '</a>';

      html += '<div class="sidebar-divider"></div>';

      // プロジェクト固有メニュー
      html += '<a class="sidebar-nav-item" data-view="gantt"><span class="nav-icon">📅</span> <span class="sidebar-nav-text">ガントチャート</span></a>';
      html += '<a class="sidebar-nav-item" data-view="calendar"><span class="nav-icon">🗓️</span> <span class="sidebar-nav-text">カレンダー</span></a>';
      html += '<a class="sidebar-nav-item" data-view="workflow"><span class="nav-icon">🔄</span> <span class="sidebar-nav-text">ワークフロー</span></a>';

      html += '<div class="sidebar-divider"></div>';

      html += '<a class="sidebar-nav-item" data-view="memo"><span class="nav-icon">📝</span> <span class="sidebar-nav-text">メモ</span></a>';
      html += '<a class="sidebar-nav-item" data-view="changelog"><span class="nav-icon">📜</span> <span class="sidebar-nav-text">変更履歴</span></a>';
      html += '<a class="sidebar-nav-item" data-view="export"><span class="nav-icon">💾</span> <span class="sidebar-nav-text">エクスポート / インポート</span></a>';
    } else {
      // === トップモード ===
      html += '<a class="sidebar-nav-item" data-view="dashboard"><span class="nav-icon">📊</span> <span class="sidebar-nav-text">ダッシュボード</span></a>';
      html += '<a class="sidebar-nav-item" data-view="project"><span class="nav-icon">📁</span> <span class="sidebar-nav-text">プロジェクト管理</span></a>';
      html += '<a class="sidebar-nav-item" data-view="mycalendar"><span class="nav-icon">🗓️</span> <span class="sidebar-nav-text">マイカレンダー</span></a>';
    }

    nav.innerHTML = html;

    // クリックイベントを再バインド
    bindSidebarNavEvents();

    // 現在のビューをハイライト
    var currentView = Router.getCurrentView();
    if (currentView) {
      var activeItem = nav.querySelector('[data-view="' + currentView + '"]');
      if (activeItem) activeItem.classList.add('active');
    }
  }

  /**
   * サイドバーナビアイテムにクリックイベントをバインドする
   */
  function bindSidebarNavEvents() {
    var navItems = document.querySelectorAll('.sidebar-nav-item');
    for (var i = 0; i < navItems.length; i++) {
      navItems[i].addEventListener('click', function (e) {
        e.preventDefault();
        var viewName = this.getAttribute('data-view');
        if (viewName === 'top') {
          // トップへ戻る: プロジェクト選択解除 + サイドバー再描画 + ダッシュボードへ
          Store.setCurrentProject(null);
          renderSidebar();
          Router.navigate('dashboard');
        } else if (viewName) {
          Router.navigate(viewName);
        }
      });
    }
  }

  // ============================================================
  // ルート登録
  // ============================================================

  /**
   * Router にすべてのビュールートを登録する
   */
  function registerRoutes() {
    Router.init({
      dashboard: {
        render: function () { DashboardView.render(); },
        title: 'ダッシュボード'
      },
      project: {
        render: function () { ProjectView.render(); },
        title: 'プロジェクト管理'
      },
      gantt: {
        render: function () { GanttView.render(); },
        title: 'ガントチャート'
      },
      calendar: {
        render: function () { CalendarView.render(); },
        title: 'カレンダー'
      },
      mycalendar: {
        render: function () { CalendarView.renderMyCalendar(); },
        title: 'マイカレンダー'
      },
      workflow: {
        render: function () { WorkflowView.render(); },
        title: 'ワークフロー'
      },
      memo: {
        render: function () { MemoView.render(); },
        title: 'メモ'
      },
      changelog: {
        render: function () { ChangelogView.render(); },
        title: '変更履歴'
      },
      export: {
        render: function () { ExporterView.render(); },
        title: 'エクスポート / インポート'
      }
    });
  }

  // ============================================================
  // イベントリスナー
  // ============================================================

  /**
   * グローバルなイベントリスナーをすべて設定する
   */
  function setupEventListeners() {
    // ページ離脱前にデータを強制保存する
    window.addEventListener('beforeunload', function () {
      Store.forceSave();
    });

    // プロジェクト変更時にサイドバーを再描画する
    Store.on('project-changed', function () {
      renderSidebar();
    });

    // タスク変更時に現在のビューを再描画する
    Store.on('task-changed', function () {
      var currentView = Router.getCurrentView();
      if (currentView) {
        Router.navigate(currentView);
      }
    });

    // ダークモード切り替えボタン
    setupDarkModeToggle();

    // グローバルキーボードショートカット
    setupKeyboardShortcuts();

    // 設定モーダル
    setupSettingsModal();

    // サイドバー折りたたみ
    setupSidebarToggle();
  }

  /**
   * サイドバー折りたたみトグルのクリックハンドラーを設定する
   */
  function setupSidebarToggle() {
    var sidebarToggle = document.getElementById('sidebarToggle');
    if (sidebarToggle) {
      sidebarToggle.addEventListener('click', function() {
        var sidebar = document.querySelector('.sidebar');
        if (!sidebar) return;
        var isCollapsed = sidebar.classList.toggle('collapsed');
        this.textContent = isCollapsed ? '▶' : '◀';
        this.title = isCollapsed ? 'サイドバーを展開する' : 'サイドバーを折りたたむ';
      });
    }
  }

  /**
   * ダークモード切り替えボタンのクリックハンドラーを設定する
   */
  function setupDarkModeToggle() {
    var toggleBtn = document.getElementById('darkModeToggle');
    if (!toggleBtn) return;

    toggleBtn.addEventListener('click', function () {
      toggleDarkMode();
    });
  }

  /**
   * グローバルキーボードショートカットを設定する。
   * 入力フィールドにフォーカス中は無視する。
   */
  function setupKeyboardShortcuts() {
    document.addEventListener('keydown', function (e) {
      // Ctrl+K / Cmd+K: コマンドパレットを開く（入力中でも有効）
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        openCommandPalette();
        return;
      }

      // 入力フィールドにフォーカス中はショートカットを無視する
      var tag = document.activeElement ? document.activeElement.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select') {
        // Escape のみ入力中でも処理する
        if (e.key === 'Escape') {
          closeAllModals();
        }
        return;
      }

      // Alt + 1〜8: ビュー切り替え
      if (e.altKey && e.key >= '1' && e.key <= '8') {
        e.preventDefault();
        var index = parseInt(e.key, 10) - 1;
        if (index < VIEW_ORDER.length) {
          Router.navigate(VIEW_ORDER[index]);
        }
        return;
      }

      // ?: ショートカットヘルプモーダルの表示 / 非表示
      if (e.key === '?') {
        e.preventDefault();
        toggleShortcutHelpModal();
        return;
      }

      // Escape: モーダルを閉じる
      if (e.key === 'Escape') {
        closeAllModals();
        return;
      }
    });
  }

  // ============================================================
  // モーダル
  // ============================================================

  /**
   * 開いているすべてのモーダルを閉じる
   */
  function closeAllModals() {
    var modals = document.querySelectorAll('.modal-overlay.open, .modal.open');
    for (var i = 0; i < modals.length; i++) {
      modals[i].classList.remove('open');
    }
    // コマンドパレットも閉じる
    closeCommandPalette();
  }

  /**
   * ショートカットヘルプモーダルの表示 / 非表示を切り替える
   */
  function toggleShortcutHelpModal() {
    var modal = document.getElementById('shortcutHelpModal');

    // モーダルが存在しない場合は動的に生成する
    if (!modal) {
      modal = createShortcutHelpModal();
      document.body.appendChild(modal);
    }

    // 表示 / 非表示を切り替える
    var isVisible = modal.classList.contains('open');
    if (isVisible) {
      modal.classList.remove('open');
    } else {
      modal.classList.add('open');
    }
  }

  /**
   * ショートカットヘルプモーダルの DOM 要素を生成する
   * @returns {HTMLElement} モーダル要素
   */
  function createShortcutHelpModal() {
    var modal = document.createElement('div');
    modal.id = 'shortcutHelpModal';
    modal.className = 'modal';
    modal.style.display = 'none';

    var content = document.createElement('div');
    content.className = 'modal-content';

    // ヘッダー
    var header = document.createElement('div');
    header.className = 'modal-header';
    header.innerHTML = '<h3>キーボードショートカット</h3>';

    var closeBtn = document.createElement('button');
    closeBtn.className = 'modal-close';
    closeBtn.textContent = '\u00d7';
    closeBtn.addEventListener('click', function () {
      modal.classList.remove('open');
      modal.style.display = 'none';
    });
    header.appendChild(closeBtn);

    // ショートカット一覧をグリッドで表示
    var body = document.createElement('div');
    body.className = 'modal-body';

    var grid = document.createElement('div');
    grid.className = 'shortcut-grid';
    grid.style.display = 'grid';
    grid.style.gridTemplateColumns = 'auto 1fr';
    grid.style.gap = '8px 16px';

    for (var i = 0; i < SHORTCUTS.length; i++) {
      var keyEl = document.createElement('kbd');
      keyEl.textContent = SHORTCUTS[i].key;
      keyEl.style.padding = '2px 8px';
      keyEl.style.borderRadius = '4px';
      keyEl.style.border = '1px solid var(--border-color, #ccc)';
      keyEl.style.backgroundColor = 'var(--bg-secondary, #f5f5f5)';
      keyEl.style.fontFamily = 'monospace';
      keyEl.style.fontSize = '0.9em';

      var descEl = document.createElement('span');
      descEl.textContent = SHORTCUTS[i].description;

      grid.appendChild(keyEl);
      grid.appendChild(descEl);
    }

    body.appendChild(grid);
    content.appendChild(header);
    content.appendChild(body);
    modal.appendChild(content);

    // モーダル背景クリックで閉じる
    modal.addEventListener('click', function (e) {
      if (e.target === modal) {
        modal.classList.remove('open');
        modal.style.display = 'none';
      }
    });

    return modal;
  }

  // ============================================================
  // 設定モーダル
  // ============================================================

  /**
   * 設定モーダルのイベントハンドラーを設定する。
   * サイドバーフッターの設定ボタンから開く。
   */
  function setupSettingsModal() {
    var openBtn = document.getElementById('openSettingsModal');
    if (openBtn) {
      openBtn.addEventListener('click', function () {
        openSettingsModal();
      });
    }

    // HTML 側の設定保存ボタンにハンドラーを設定
    var saveBtn = document.getElementById('settingsSaveBtn');
    if (saveBtn) {
      saveBtn.addEventListener('click', function () {
        saveSettings();
      });
    }
  }

  /**
   * 設定を保存してモーダルを閉じる
   */
  function saveSettings() {
    var modal = document.getElementById('settingsModal');
    if (!modal) return;

    var nameInput = modal.querySelector('#settingsUserName');
    var themeSelect = modal.querySelector('#settingsTheme');

    var updates = {};
    if (nameInput) updates.userName = nameInput.value.trim();
    if (themeSelect) updates.theme = themeSelect.value;

    Store.updateSettings(updates);
    document.documentElement.dataset.theme = updates.theme || 'light';
    modal.classList.remove('open');
    App.toast('設定を保存しました', 'success');
  }

  /**
   * 設定モーダルを開く。
   * モーダルが存在しない場合は動的に生成する。
   */
  function openSettingsModal() {
    var modal = document.getElementById('settingsModal');

    // モーダルが存在しない場合は動的に生成する
    if (!modal) {
      modal = createSettingsModal();
      document.body.appendChild(modal);
    }

    // 現在の設定値をフォームに反映する
    var settings = Store.getSettings();
    var nameInput = modal.querySelector('#settingsUserName');
    var themeSelect = modal.querySelector('#settingsTheme');

    if (nameInput) {
      nameInput.value = settings.userName || '';
    }
    if (themeSelect) {
      themeSelect.value = settings.theme || 'light';
    }

    modal.classList.add('open');
  }

  /**
   * 設定モーダルの DOM 要素を生成する
   * @returns {HTMLElement} モーダル要素
   */
  function createSettingsModal() {
    var modal = document.createElement('div');
    modal.id = 'settingsModal';
    modal.className = 'modal';
    modal.style.display = 'none';

    var content = document.createElement('div');
    content.className = 'modal-content';

    // ヘッダー
    var header = document.createElement('div');
    header.className = 'modal-header';
    header.innerHTML = '<h3>設定</h3>';

    var closeBtn = document.createElement('button');
    closeBtn.className = 'modal-close';
    closeBtn.textContent = '\u00d7';
    closeBtn.addEventListener('click', function () {
      modal.classList.remove('open');
      modal.style.display = 'none';
    });
    header.appendChild(closeBtn);

    // ボディ
    var body = document.createElement('div');
    body.className = 'modal-body';

    // ユーザー名入力
    var nameGroup = document.createElement('div');
    nameGroup.className = 'form-group';
    nameGroup.style.marginBottom = '16px';

    var nameLabel = document.createElement('label');
    nameLabel.setAttribute('for', 'settingsUserName');
    nameLabel.textContent = 'ユーザー名';
    nameLabel.style.display = 'block';
    nameLabel.style.marginBottom = '4px';
    nameLabel.style.fontWeight = 'bold';

    var nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.id = 'settingsUserName';
    nameInput.className = 'form-input';
    nameInput.placeholder = 'ユーザー名を入力';
    nameInput.style.width = '100%';
    nameInput.style.padding = '8px';
    nameInput.style.boxSizing = 'border-box';

    nameGroup.appendChild(nameLabel);
    nameGroup.appendChild(nameInput);

    // テーマ選択
    var themeGroup = document.createElement('div');
    themeGroup.className = 'form-group';
    themeGroup.style.marginBottom = '16px';

    var themeLabel = document.createElement('label');
    themeLabel.setAttribute('for', 'settingsThemeSelect');
    themeLabel.textContent = 'テーマ';
    themeLabel.style.display = 'block';
    themeLabel.style.marginBottom = '4px';
    themeLabel.style.fontWeight = 'bold';

    var themeSelect = document.createElement('select');
    themeSelect.id = 'settingsThemeSelect';
    themeSelect.className = 'form-select';
    themeSelect.style.width = '100%';
    themeSelect.style.padding = '8px';
    themeSelect.style.boxSizing = 'border-box';

    var lightOption = document.createElement('option');
    lightOption.value = 'light';
    lightOption.textContent = 'ライト';

    var darkOption = document.createElement('option');
    darkOption.value = 'dark';
    darkOption.textContent = 'ダーク';

    themeSelect.appendChild(lightOption);
    themeSelect.appendChild(darkOption);

    themeGroup.appendChild(themeLabel);
    themeGroup.appendChild(themeSelect);

    body.appendChild(nameGroup);
    body.appendChild(themeGroup);

    // フッター（保存ボタン）
    var footer = document.createElement('div');
    footer.className = 'modal-footer';
    footer.style.textAlign = 'right';
    footer.style.marginTop = '16px';

    var saveBtn = document.createElement('button');
    saveBtn.className = 'btn btn-primary';
    saveBtn.textContent = '保存';
    saveBtn.addEventListener('click', function () {
      var userName = nameInput.value.trim();
      var theme = themeSelect.value;

      Store.updateSettings({
        userName: userName,
        theme: theme
      });

      document.documentElement.dataset.theme = theme;

      modal.classList.remove('open');
      modal.style.display = 'none';

      toast('設定を保存しました', 'success');
    });

    footer.appendChild(saveBtn);

    content.appendChild(header);
    content.appendChild(body);
    content.appendChild(footer);
    modal.appendChild(content);

    // モーダル背景クリックで閉じる
    modal.addEventListener('click', function (e) {
      if (e.target === modal) {
        modal.classList.remove('open');
        modal.style.display = 'none';
      }
    });

    return modal;
  }

  // ============================================================
  // トースト通知
  // ============================================================

  /**
   * トースト通知を表示する。
   * 3秒後に自動で消える。
   * @param {string} message - 表示するメッセージ
   * @param {string} [type='info'] - 通知タイプ ('success'|'error'|'info')
   */
  function toast(message, type) {
    if (!type) {
      type = 'info';
    }

    // トーストコンテナを取得または作成する
    var container = document.querySelector('.toast-container');
    if (!container) {
      container = document.createElement('div');
      container.className = 'toast-container';
      document.body.appendChild(container);
    }

    // トースト要素を作成する
    var toastEl = document.createElement('div');
    toastEl.className = 'toast toast-' + type;
    toastEl.textContent = message;

    container.appendChild(toastEl);

    // 3秒後に自動削除する
    setTimeout(function () {
      if (toastEl.parentNode) {
        toastEl.parentNode.removeChild(toastEl);
      }
    }, 3000);
  }

  // ============================================================
  // コマンドパレット
  // ============================================================

  /** ナビゲーションコマンドの定義（固定） */
  var NAV_COMMANDS = [
    { icon: '📊', text: 'ダッシュボード',          view: 'dashboard' },
    { icon: '📁', text: 'プロジェクト管理',        view: 'project' },
    { icon: '📅', text: 'ガントチャート',          view: 'gantt' },
    { icon: '🗓️', text: 'カレンダー',              view: 'calendar' },
    { icon: '🔄', text: 'ワークフロー',            view: 'workflow' },
    { icon: '📝', text: 'メモ',                    view: 'memo' },
    { icon: '📜', text: '変更履歴',                view: 'changelog' },
    { icon: '💾', text: 'エクスポート / インポート', view: 'export' }
  ];

  /** 現在選択中のインデックス */
  var _paletteSelectedIndex = -1;

  /**
   * コマンドパレットを開く
   */
  function openCommandPalette() {
    var overlay = document.getElementById('cmdPalette');
    var input = document.getElementById('cmdPaletteInput');
    if (!overlay || !input) return;

    overlay.classList.add('open');
    input.value = '';
    _paletteSelectedIndex = -1;

    // デフォルト結果を表示
    searchCommandPalette('');

    // 入力フィールドにフォーカス
    setTimeout(function () { input.focus(); }, 50);
  }

  /**
   * コマンドパレットを閉じる
   */
  function closeCommandPalette() {
    var overlay = document.getElementById('cmdPalette');
    var input = document.getElementById('cmdPaletteInput');
    if (!overlay) return;

    overlay.classList.remove('open');
    if (input) input.value = '';
    _paletteSelectedIndex = -1;
  }

  /**
   * コマンドパレットの検索を実行する。
   * クエリが空の場合はナビゲーションコマンドを表示する。
   * @param {string} query - 検索クエリ
   */
  function searchCommandPalette(query) {
    var q = (query || '').toLowerCase().trim();
    var results = [];
    var maxResults = 20;

    // --- ナビゲーションコマンドの検索 ---
    var navResults = [];
    for (var i = 0; i < NAV_COMMANDS.length; i++) {
      var cmd = NAV_COMMANDS[i];
      if (!q || cmd.text.toLowerCase().indexOf(q) !== -1) {
        navResults.push({
          category: 'ナビゲーション',
          icon: cmd.icon,
          text: cmd.text,
          hint: '',
          action: 'nav:' + cmd.view
        });
      }
    }
    results = results.concat(navResults);

    // クエリがある場合のみデータを検索する
    if (q) {
      // --- プロジェクトの検索 ---
      var projects = Store.getProjects();
      var projResults = [];
      for (var pi = 0; pi < projects.length && results.length + projResults.length < maxResults; pi++) {
        var proj = projects[pi];
        if (proj.name.toLowerCase().indexOf(q) !== -1) {
          projResults.push({
            category: 'プロジェクト',
            icon: '📁',
            text: proj.name,
            hint: 'プロジェクト',
            action: 'project:' + proj.id
          });
        }
      }
      results = results.concat(projResults);

      // --- タスクの検索 ---
      var allTasks = Store.getAllTasks();
      var taskResults = [];
      for (var ti = 0; ti < allTasks.length && results.length + taskResults.length < maxResults; ti++) {
        var task = allTasks[ti];
        if (task.name && task.name.toLowerCase().indexOf(q) !== -1) {
          // プロジェクト名を取得してヒントに表示
          var taskProj = Store.getProject(task.projectId);
          var taskProjName = taskProj ? taskProj.name : '';
          taskResults.push({
            category: 'タスク',
            icon: '📋',
            text: task.name,
            hint: taskProjName,
            action: 'task:' + task.projectId
          });
        }
      }
      results = results.concat(taskResults);

      // --- メモの検索 ---
      var memoResults = [];
      for (var mi = 0; mi < projects.length && results.length + memoResults.length < maxResults; mi++) {
        var memos = Store.getMemos(projects[mi].id);
        for (var mj = 0; mj < memos.length && results.length + memoResults.length < maxResults; mj++) {
          var memo = memos[mj];
          var memoText = (memo.title || '') + ' ' + (memo.content || '');
          if (memoText.toLowerCase().indexOf(q) !== -1) {
            memoResults.push({
              category: 'メモ',
              icon: '📝',
              text: memo.title || '（無題）',
              hint: projects[mi].name,
              action: 'memo:' + projects[mi].id
            });
          }
        }
      }
      results = results.concat(memoResults);
    }

    // 最大件数に制限
    if (results.length > maxResults) {
      results = results.slice(0, maxResults);
    }

    _paletteSelectedIndex = -1;
    renderCommandPaletteResults(results);
  }

  /**
   * コマンドパレットの検索結果を描画する。
   * カテゴリごとにグループラベルを付けて表示する。
   * @param {Array} results - 検索結果の配列
   */
  function renderCommandPaletteResults(results) {
    var container = document.getElementById('cmdPaletteResults');
    if (!container) return;

    // 結果が空の場合
    if (results.length === 0) {
      container.innerHTML = '<div class="cmd-palette-empty">該当する結果がありません</div>';
      return;
    }

    // カテゴリごとにグループ化して HTML を生成
    var html = '';
    var currentCategory = '';
    for (var i = 0; i < results.length; i++) {
      var r = results[i];

      // カテゴリが変わったらグループラベルを挿入
      if (r.category !== currentCategory) {
        currentCategory = r.category;
        html += '<div class="cmd-palette-group-label">' + Utils.escapeHtml(currentCategory) + '</div>';
      }

      html += '<div class="cmd-palette-item" data-index="' + i + '" data-action="' + Utils.escapeHtml(r.action) + '">'
            + '<span class="cmd-palette-item-icon">' + r.icon + '</span>'
            + '<span class="cmd-palette-item-text">' + Utils.escapeHtml(r.text) + '</span>'
            + (r.hint ? '<span class="cmd-palette-item-hint">' + Utils.escapeHtml(r.hint) + '</span>' : '')
            + '</div>';
    }

    container.innerHTML = html;

    // 各アイテムにクリックハンドラーを設定
    var items = container.querySelectorAll('.cmd-palette-item');
    for (var j = 0; j < items.length; j++) {
      items[j].addEventListener('click', function () {
        executeCommandPaletteAction(this.getAttribute('data-action'));
      });
    }
  }

  /**
   * コマンドパレットのアクションを実行する。
   * @param {string} action - "nav:viewName" / "project:id" / "task:projectId" / "memo:projectId"
   */
  function executeCommandPaletteAction(action) {
    if (!action) return;

    var parts = action.split(':');
    var type = parts[0];
    var value = parts.slice(1).join(':');

    closeCommandPalette();

    switch (type) {
      case 'nav':
        // ナビゲーションコマンド: 指定ビューに遷移
        Router.navigate(value);
        break;
      case 'project':
        // プロジェクト選択 → プロジェクト管理ビューへ
        Store.setCurrentProject(value);
        renderSidebar();
        Router.navigate('project');
        break;
      case 'task':
        // タスクのプロジェクトを選択 → ガントチャートへ
        Store.setCurrentProject(value);
        renderSidebar();
        Router.navigate('gantt');
        break;
      case 'memo':
        // メモのプロジェクトを選択 → メモビューへ
        Store.setCurrentProject(value);
        renderSidebar();
        Router.navigate('memo');
        break;
    }
  }

  /**
   * コマンドパレット内のキーボードナビゲーションを設定する。
   * 上下キーで選択移動、Enter で実行、Escape で閉じる。
   */
  function setupCommandPaletteEvents() {
    var input = document.getElementById('cmdPaletteInput');
    if (!input) return;

    // 入力イベント: リアルタイム検索
    input.addEventListener('input', function () {
      searchCommandPalette(this.value);
    });

    // キーボードナビゲーション
    input.addEventListener('keydown', function (e) {
      var container = document.getElementById('cmdPaletteResults');
      if (!container) return;

      var items = container.querySelectorAll('.cmd-palette-item');
      var count = items.length;

      if (e.key === 'ArrowDown') {
        // 下キー: 次のアイテムを選択
        e.preventDefault();
        _paletteSelectedIndex = (_paletteSelectedIndex + 1) % count;
        updatePaletteSelection(items);
      } else if (e.key === 'ArrowUp') {
        // 上キー: 前のアイテムを選択
        e.preventDefault();
        _paletteSelectedIndex = (_paletteSelectedIndex - 1 + count) % count;
        updatePaletteSelection(items);
      } else if (e.key === 'Enter') {
        // Enter: 選択中のアイテムを実行
        e.preventDefault();
        if (_paletteSelectedIndex >= 0 && _paletteSelectedIndex < count) {
          var action = items[_paletteSelectedIndex].getAttribute('data-action');
          executeCommandPaletteAction(action);
        }
      } else if (e.key === 'Escape') {
        // Escape: パレットを閉じる
        e.preventDefault();
        closeCommandPalette();
      }
    });
  }

  /**
   * コマンドパレットの選択状態を更新する。
   * @param {NodeList} items - アイテム要素のリスト
   */
  function updatePaletteSelection(items) {
    for (var i = 0; i < items.length; i++) {
      if (i === _paletteSelectedIndex) {
        items[i].classList.add('selected');
        // 選択アイテムが見えるようにスクロール
        items[i].scrollIntoView({ block: 'nearest' });
      } else {
        items[i].classList.remove('selected');
      }
    }
  }

  // ============================================================
  // タスク詳細サイドパネル
  // ============================================================

  var _sidePanelTaskId = null;

  function openTaskSidePanel(taskId) {
    var task = Store.getTask(taskId);
    if (!task) return;
    _sidePanelTaskId = taskId;

    var panel = document.getElementById('taskSidePanel');
    var title = document.getElementById('taskSidePanelTitle');
    var body = document.getElementById('taskSidePanelBody');
    if (!panel || !body) return;

    title.textContent = task.name || 'タスク詳細';

    // 各フィールドを表示
    var project = Store.getProject(task.projectId);
    var projName = project ? project.name : '';
    var progress = task.progress || 0;
    var barColor = task.color || 'var(--color-primary)';
    var workdays = (task.startDate && task.endDate) ? Utils.workdaysBetween(task.startDate, task.endDate) + ' 日' : '-';

    var statusLabels = { '未着手':'未着手','着手中':'着手中','対応済み':'対応済み','レビュー依頼中':'レビュー依頼中','差し戻し':'差し戻し','完了':'完了' };
    var prioLabels = { high:'高', medium:'中', low:'低' };
    var esc = Utils.escapeHtml;

    var html = '';

    // 基本情報
    html += '<div class="task-side-panel-row"><span class="task-side-panel-label">プロジェクト</span><span class="task-side-panel-value">' + esc(projName) + '</span></div>';
    html += '<div class="task-side-panel-row"><span class="task-side-panel-label">種別</span><span class="task-side-panel-value">' + (task.isMilestone ? '◆ マイルストーン' : '📋 タスク') + '</span></div>';

    if (!task.isMilestone) {
      html += '<div class="task-side-panel-row"><span class="task-side-panel-label">開始日</span><span class="task-side-panel-value">' + Utils.formatDateJP(task.startDate) + '</span></div>';
      html += '<div class="task-side-panel-row"><span class="task-side-panel-label">終了日</span><span class="task-side-panel-value">' + Utils.formatDateJP(task.endDate) + '</span></div>';
      html += '<div class="task-side-panel-row"><span class="task-side-panel-label">稼働日数</span><span class="task-side-panel-value">' + workdays + '</span></div>';
      html += '<div class="task-side-panel-row"><span class="task-side-panel-label">進捗率</span><span class="task-side-panel-value">' + progress + '%';
      html += '<div class="task-side-panel-progress-bar"><div class="task-side-panel-progress-fill" style="width:' + progress + '%;background:' + barColor + ';"></div></div>';
      html += '</span></div>';
    } else {
      html += '<div class="task-side-panel-row"><span class="task-side-panel-label">日付</span><span class="task-side-panel-value">' + Utils.formatDateJP(task.startDate) + '</span></div>';
    }

    html += '<div class="task-side-panel-row"><span class="task-side-panel-label">担当者</span><span class="task-side-panel-value">' + esc(task.assignee || '未設定') + '</span></div>';
    html += '<div class="task-side-panel-row"><span class="task-side-panel-label">レビュアー</span><span class="task-side-panel-value">' + esc(task.reviewerId || '未設定') + '</span></div>';
    html += '<div class="task-side-panel-row"><span class="task-side-panel-label">優先度</span><span class="task-side-panel-value">' + (prioLabels[task.priority] || '中') + '</span></div>';
    html += '<div class="task-side-panel-row"><span class="task-side-panel-label">ステータス</span><span class="task-side-panel-value">' + esc(statusLabels[task.workflowStatus] || task.workflowStatus || '未着手') + '</span></div>';

    if (task.reviewStatus) {
      html += '<div class="task-side-panel-row"><span class="task-side-panel-label">レビュー</span><span class="task-side-panel-value">' + esc(task.reviewStatus) + '</span></div>';
    }

    // メモ
    if (task.memo) {
      html += '<div class="task-side-panel-section">メモ</div>';
      html += '<div class="task-side-panel-memo">' + esc(task.memo) + '</div>';
    }

    // 依存タスク
    if (task.dependencies && task.dependencies.length > 0) {
      html += '<div class="task-side-panel-section">依存タスク</div>';
      for (var i = 0; i < task.dependencies.length; i++) {
        var dep = Store.getTask(task.dependencies[i]);
        if (dep) {
          html += '<div style="font-size:0.86rem;margin-bottom:4px;color:var(--text-secondary);">・' + esc(dep.name) + '</div>';
        }
      }
    }

    // SharePoint リンク
    if (task.links && task.links.length > 0) {
      html += '<div class="task-side-panel-section">📂 SharePoint リンク</div>';
      for (var li = 0; li < task.links.length; li++) {
        var link = task.links[li];
        html += '<div style="font-size:0.86rem;margin-bottom:6px;">';
        html += '<a href="' + esc(link.url) + '" target="_blank" rel="noopener" style="color:var(--text-link);">📄 ' + esc(link.name || link.url) + '</a>';
        html += '</div>';
      }
    }

    body.innerHTML = html;
    panel.classList.add('open');

    // 編集・削除ボタンのイベント
    document.getElementById('taskSidePanelEditBtn').onclick = function() {
      closeTaskSidePanel();
      TaskView.openEditModal(taskId);
    };
    document.getElementById('taskSidePanelDeleteBtn').onclick = function() {
      closeTaskSidePanel();
      TaskView.deleteTask(taskId);
    };
  }

  function closeTaskSidePanel() {
    var panel = document.getElementById('taskSidePanel');
    if (panel) panel.classList.remove('open');
    _sidePanelTaskId = null;
  }

  // ============================================================
  // 公開 API
  // ============================================================

  /** @namespace App */
  var App = {
    init: init,
    toast: toast,
    renderSidebar: renderSidebar,
    openCommandPalette: openCommandPalette,
    closeCommandPalette: closeCommandPalette,
    openTaskSidePanel: openTaskSidePanel,
    closeTaskSidePanel: closeTaskSidePanel
  };

  window.App = App;
})();
