/**
 * プロジェクト管理アプリ クライアントサイドルーター
 * サイドバーナビゲーションによるビュー切り替えを管理する。
 * グローバルオブジェクト window.Router として公開
 * Store が先に読み込まれている必要があります
 */
(function () {
  'use strict';

  // ============================================================
  // 内部状態
  // ============================================================

  /** @type {Object.<string, {render: Function, title: string}>} 登録済みルート */
  var _routes = {};

  /** @type {string|null} 現在表示中のビュー名 */
  var _currentView = null;

  // ============================================================
  // ルート管理
  // ============================================================

  /**
   * ルートを一括登録する。
   * 各ルートは render 関数と title 文字列を持つオブジェクト。
   * @param {Object.<string, {render: Function, title: string}>} routes - ルート定義マップ
   */
  function init(routes) {
    if (!routes || typeof routes !== 'object') {
      console.error('Router.init: ルート定義オブジェクトが必要です');
      return;
    }
    var keys = Object.keys(routes);
    for (var i = 0; i < keys.length; i++) {
      _routes[keys[i]] = routes[keys[i]];
    }
  }

  /**
   * 指定したビューへナビゲートする。
   * 現在のビューを非表示にし、対象ビューを表示して render を呼び出す。
   * サイドバーのアクティブ状態も更新し、Store に最終ビューを保存する。
   * @param {string} viewName - 遷移先のビュー名（ルート登録時のキー）
   */
  function navigate(viewName) {
    // ルートが存在しない場合は警告して終了
    if (!_routes[viewName]) {
      console.warn('Router.navigate: 未登録のビュー "' + viewName + '"');
      return;
    }

    // 1. すべてのビューコンテナから .active を削除
    var viewContainers = document.querySelectorAll('.view-container');
    for (var i = 0; i < viewContainers.length; i++) {
      viewContainers[i].classList.remove('active');
    }

    // 2. 対象ビューに .active を追加
    var targetView = document.getElementById('view-' + viewName);
    if (targetView) {
      targetView.classList.add('active');
    }

    // 3. すべてのサイドバーナビアイテムから .active を削除
    var navItems = document.querySelectorAll('.sidebar-nav-item');
    for (var j = 0; j < navItems.length; j++) {
      navItems[j].classList.remove('active');
    }

    // 4. 対象のサイドバーナビアイテムに .active を追加
    var targetNavItem = document.querySelector('[data-view="' + viewName + '"]');
    if (targetNavItem) {
      targetNavItem.classList.add('active');
    }

    // 5. メインヘッダーのタイトルを更新
    var route = _routes[viewName];
    var headerTitle = document.getElementById('mainHeaderTitle');
    if (headerTitle && route.title) {
      headerTitle.textContent = route.title;
    }

    // 6. ルートの render 関数を呼び出す
    if (typeof route.render === 'function') {
      try {
        route.render();
      } catch (e) {
        console.error('Router.navigate: ビュー "' + viewName + '" の render でエラーが発生しました', e);
      }
    }

    // 7. Store に最終ビューを保存
    if (typeof Store !== 'undefined' && typeof Store.updateSettings === 'function') {
      Store.updateSettings({ lastView: viewName });
    }

    // 8. 現在のビューを更新
    _currentView = viewName;
  }

  /**
   * 現在表示中のビュー名を返す
   * @returns {string|null} 現在のビュー名。未ナビゲート時は null
   */
  function getCurrentView() {
    return _currentView;
  }

  // ============================================================
  // 公開 API
  // ============================================================

  /** @namespace Router */
  var Router = {
    /** @type {Object.<string, {render: Function, title: string}>} 登録済みルート */
    routes: _routes,
    /** @type {string|null} 現在表示中のビュー名 */
    currentView: _currentView,

    init: init,
    navigate: navigate,
    getCurrentView: getCurrentView
  };

  // currentView を getter で公開（常に最新の値を返す）
  Object.defineProperty(Router, 'currentView', {
    /**
     * 現在表示中のビュー名を取得する
     * @returns {string|null} ビュー名
     */
    get: function () {
      return _currentView;
    },
    enumerable: true,
    configurable: false
  });

  window.Router = Router;
})();
