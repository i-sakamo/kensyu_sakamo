/**
 * プロジェクト管理アプリ メモビューコンポーネント
 * Markdown対応のメモ管理機能を提供する。
 * サイドバー（メモ一覧・検索）とエディタエリア（編集・プレビュー・分割表示）で構成。
 * グローバルオブジェクト window.MemoView として公開
 * Store, Utils, App, Router が先に読み込まれている必要があります
 */
(function () {
  'use strict';

  // ============================================================
  // 内部状態
  // ============================================================

  /** @type {string|null} 現在選択中のメモID */
  var _currentMemoId = null;

  /** @type {string} 表示モード ('edit'|'preview'|'split') */
  var _memoViewMode = 'edit';

  /** @type {number|null} デバウンス用タイマーID */
  var _memoSaveTimer = null;

  /** @type {string} メモ検索クエリ */
  var _searchQuery = '';

  // ============================================================
  // デバウンス保存ヘルパー
  // ============================================================

  /**
   * デバウンス付きでメモを保存する。
   * 400ms以内に再度呼ばれた場合はタイマーをリセットする。
   * @param {string} memoId - 保存対象のメモID
   * @param {Object} data - 更新するフィールドを含むオブジェクト
   */
  function debouncedSave(memoId, data) {
    if (_memoSaveTimer !== null) {
      clearTimeout(_memoSaveTimer);
    }
    _memoSaveTimer = setTimeout(function () {
      _memoSaveTimer = null;
      Store.updateMemo(memoId, data);
      showSaveIndicator();
    }, 400);
  }

  /**
   * 保存完了インジケーターを表示する。
   * ツールバー内に「保存しました」テキストを一時的に表示してフェードアウトする。
   */
  function showSaveIndicator() {
    var toolbar = document.querySelector('.memo-toolbar');
    if (!toolbar) return;

    // 既存のインジケーターがあれば削除
    var existing = toolbar.querySelector('.memo-save-indicator');
    if (existing) {
      existing.parentNode.removeChild(existing);
    }

    var indicator = document.createElement('span');
    indicator.className = 'memo-save-indicator';
    indicator.textContent = '保存しました';
    indicator.style.cssText = 'font-size:var(--font-size-xs);color:var(--color-success, #27ae60);opacity:1;transition:opacity 0.5s;margin-left:4px;white-space:nowrap;';

    // 削除ボタンの前に挿入
    var deleteBtn = toolbar.querySelector('.btn-danger');
    if (deleteBtn) {
      toolbar.insertBefore(indicator, deleteBtn);
    } else {
      toolbar.appendChild(indicator);
    }

    // 1.5秒後にフェードアウトして削除
    setTimeout(function () {
      indicator.style.opacity = '0';
      setTimeout(function () {
        if (indicator.parentNode) {
          indicator.parentNode.removeChild(indicator);
        }
      }, 500);
    }, 1500);
  }

  // ============================================================
  // サイドバー描画
  // ============================================================

  /**
   * メモ一覧をフィルタリングして返す。
   * 検索クエリがある場合はタイトルまたは本文にマッチするメモのみを返す。
   * 結果はupdatedAtの降順でソートされる。
   * @param {string} projectId - プロジェクトID
   * @returns {Array} フィルタリング・ソート済みメモ配列
   */
  function getFilteredMemos(projectId) {
    var memos = Store.getMemos(projectId);
    var query = _searchQuery.toLowerCase();

    if (query) {
      memos = memos.filter(function (m) {
        var title = (m.title || '').toLowerCase();
        var content = (m.content || '').toLowerCase();
        return title.indexOf(query) !== -1 || content.indexOf(query) !== -1;
      });
    }

    memos.sort(function (a, b) {
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });

    return memos;
  }

  /**
   * サイドバーのHTMLを生成する。
   * 検索入力欄、新規作成ボタン、メモ一覧を含む。
   * @param {Array} memos - 表示するメモ配列
   * @returns {string} サイドバーのHTML文字列
   */
  function renderSidebar(memos) {
    var esc = Utils.escapeHtml;
    var html = '';

    html += '<div class="memo-sidebar" style="width:240px;min-width:240px;border-right:1px solid var(--border-color);display:flex;flex-direction:column;overflow:hidden;">';

    // 検索入力欄
    html += '<div style="padding:12px 12px 8px 12px;">';
    html += '<input type="text" class="memo-search-input" placeholder="メモを検索…" value="' + esc(_searchQuery) + '" oninput="MemoView.filterMemos(this.value)" style="width:100%;padding:6px 10px;border:1px solid var(--border-color);border-radius:4px;font-size:var(--font-size-sm);box-sizing:border-box;">';
    html += '</div>';

    // 新規作成ボタン
    html += '<div style="padding:0 12px 8px 12px;">';
    html += '<button class="btn btn-primary" onclick="MemoView.createMemo()" style="width:100%;padding:6px 0;font-size:var(--font-size-sm);">＋ 新規メモ</button>';
    html += '</div>';

    // メモ一覧
    html += '<div class="memo-list" style="flex:1;overflow-y:auto;" onclick="MemoView._onSidebarClick(event)">';
    for (var i = 0; i < memos.length; i++) {
      var m = memos[i];
      var isActive = m.id === _currentMemoId;
      var title = m.title || '無題のメモ';
      var truncatedTitle = title.length > 20 ? title.substring(0, 20) + '…' : title;
      var updatedDate = Utils.formatDateTime(m.updatedAt);

      html += '<div class="memo-list-item" data-memo-id="' + esc(m.id) + '" style="padding:10px 12px;cursor:pointer;border-bottom:1px solid var(--border-color);' + (isActive ? 'background:var(--color-primary);color:var(--text-on-primary);' : '') + '">';
      html += '<div style="font-size:var(--font-size-sm);font-weight:600;' + (isActive ? '' : 'color:var(--text-primary);') + 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + esc(truncatedTitle) + '</div>';
      html += '<div style="font-size:var(--font-size-xs);margin-top:4px;' + (isActive ? 'color:rgba(255,255,255,0.8);' : 'color:var(--text-muted);') + '">' + esc(updatedDate) + '</div>';
      html += '</div>';
    }

    if (memos.length === 0) {
      if (_searchQuery) {
        html += '<div style="padding:20px 12px;text-align:center;color:var(--text-muted);font-size:var(--font-size-sm);">一致するメモがありません</div>';
      } else {
        html += '<div style="text-align:center;padding:60px 20px;color:var(--text-muted);">';
        html += '<div style="font-size:2rem;margin-bottom:12px;">📝</div>';
        html += '<p style="margin:0 0 20px;font-size:0.9rem;line-height:1.6;">メモがまだありません。<br>新しいメモを作成しましょう。</p>';
        html += '<div style="display:flex;gap:8px;justify-content:center;">';
        html += '<button class="btn btn-primary" onclick="MemoView.createMemo()">＋ 新規メモ</button>';
        html += '</div>';
        html += '</div>';
      }
    }

    html += '</div>';
    html += '</div>';

    return html;
  }

  // ============================================================
  // エディタエリア描画
  // ============================================================

  /**
   * エディタエリアのHTMLを生成する。
   * メモが選択されていない場合は空状態メッセージを表示する。
   * メモが選択されている場合はツールバーと編集/プレビュー領域を表示する。
   * @returns {string} エディタエリアのHTML文字列
   */
  function renderEditor() {
    var esc = Utils.escapeHtml;
    var html = '';

    html += '<div class="memo-editor" style="flex:1;display:flex;flex-direction:column;overflow:hidden;">';

    if (!_currentMemoId) {
      // 空状態
      html += '<div style="flex:1;display:flex;align-items:center;justify-content:center;color:var(--text-muted);font-size:var(--font-size-base);">';
      html += 'メモを選択または新規作成してください';
      html += '</div>';
      html += '</div>';
      return html;
    }

    var memo = Store.getMemo(_currentMemoId);
    if (!memo) {
      html += '<div style="flex:1;display:flex;align-items:center;justify-content:center;color:var(--text-muted);font-size:var(--font-size-base);">';
      html += 'メモが見つかりません';
      html += '</div>';
      html += '</div>';
      return html;
    }

    // ツールバー
    html += '<div class="memo-toolbar" style="display:flex;align-items:center;gap:8px;padding:10px 16px;border-bottom:1px solid var(--border-color);flex-shrink:0;">';

    // タイトル入力
    html += '<input type="text" class="memo-title-input" value="' + esc(memo.title) + '" placeholder="メモタイトル" oninput="MemoView.onTitleChange(this.value)" style="flex:1;padding:6px 10px;border:1px solid var(--border-color);border-radius:4px;font-size:var(--font-size-base);font-weight:600;">';

    // 表示モード切替ボタン
    html += '<div style="display:flex;gap:2px;">';
    html += '<button class="btn ' + (_memoViewMode === 'edit' ? 'btn-primary' : 'btn-secondary') + '" onclick="MemoView.setViewMode(\'edit\')" style="font-size:var(--font-size-xs);padding:4px 10px;">編集</button>';
    html += '<button class="btn ' + (_memoViewMode === 'preview' ? 'btn-primary' : 'btn-secondary') + '" onclick="MemoView.setViewMode(\'preview\')" style="font-size:var(--font-size-xs);padding:4px 10px;">プレビュー</button>';
    html += '<button class="btn ' + (_memoViewMode === 'split' ? 'btn-primary' : 'btn-secondary') + '" onclick="MemoView.setViewMode(\'split\')" style="font-size:var(--font-size-xs);padding:4px 10px;">分割</button>';
    html += '</div>';

    // 削除ボタン
    html += '<button class="btn btn-danger" onclick="MemoView.deleteMemo()" style="font-size:var(--font-size-xs);padding:4px 10px;">削除</button>';

    html += '</div>';

    // 本文エリア
    html += '<div class="memo-body" style="flex:1;display:flex;overflow:hidden;">';

    // 編集ペイン
    var showEdit = _memoViewMode === 'edit' || _memoViewMode === 'split';
    var showPreview = _memoViewMode === 'preview' || _memoViewMode === 'split';

    if (showEdit) {
      html += '<div class="memo-edit-pane" style="' + (_memoViewMode === 'split' ? 'flex:1;' : 'flex:1;') + 'display:flex;flex-direction:column;' + (showPreview ? 'border-right:1px solid var(--border-color);' : '') + '">';
      html += '<textarea class="memo-content-textarea" oninput="MemoView.onContentChange(this.value)" placeholder="Markdownで記述できます…" style="flex:1;width:100%;padding:16px;border:none;resize:none;font-family:monospace;font-size:var(--font-size-sm);line-height:1.6;outline:none;box-sizing:border-box;background:var(--bg-card);color:var(--text-primary);">' + esc(memo.content) + '</textarea>';
      html += '</div>';
    }

    // プレビューペイン
    if (showPreview) {
      var renderedHtml = Utils.renderMarkdown(memo.content);
      html += '<div class="memo-preview-pane" style="flex:1;padding:16px;overflow-y:auto;line-height:1.6;font-size:var(--font-size-sm);">';
      html += '<div class="memo-preview-content">' + renderedHtml + '</div>';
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
   * メモビュー全体を描画する。
   * プロジェクトが選択されていない場合はメッセージを表示する。
   * サイドバー（メモ一覧）とエディタエリアをフレックスレイアウトで配置する。
   */
  function render() {
    var container = document.getElementById('view-memo');
    if (!container) return;

    var projectId = Store.currentProjectId;
    if (!projectId) {
      container.innerHTML = '<div style="text-align:center;padding:60px 20px;color:var(--text-muted);">' +
        '<div style="font-size:2rem;margin-bottom:12px;">📝</div>' +
        '<h3 style="margin:0 0 8px;font-size:1.1rem;color:var(--text-primary);">メモ</h3>' +
        '<p style="margin:0 0 20px;font-size:0.9rem;line-height:1.6;">Markdown対応のメモを作成・管理できます。編集・プレビュー・分割表示に対応しています。</p>' +
        '<div style="display:flex;gap:8px;justify-content:center;">' +
        '<button class="btn btn-secondary" onclick="Router.navigate(\'project\')">プロジェクト一覧へ</button>' +
        '<button class="btn btn-primary" onclick="Router.navigate(\'project\');setTimeout(function(){ProjectView.openCreateModal();},200);">＋ プロジェクトを作成</button>' +
        '</div>' +
        '</div>';
      return;
    }

    var memos = getFilteredMemos(projectId);

    var html = '';
    html += '<div class="memo-container" style="display:flex;height:100%;overflow:hidden;">';
    html += renderSidebar(memos);
    html += renderEditor();
    html += '</div>';

    container.innerHTML = html;
  }

  // ============================================================
  // メモ操作
  // ============================================================

  /**
   * 指定したメモを選択して表示する。
   * 選択状態を更新し、ビューを再描画する。
   * @param {string} memoId - 選択するメモのID
   */
  function selectMemo(memoId) {
    _currentMemoId = memoId;
    render();
  }

  /**
   * 新しいメモを作成する。
   * Store経由でメモを追加し、自動的に選択してタイトル入力欄にフォーカスする。
   */
  function createMemo() {
    var projectId = Store.currentProjectId;
    if (!projectId) return;

    var memo = Store.addMemo({
      projectId: projectId,
      title: '',
      content: ''
    });

    _currentMemoId = memo.id;
    render();

    // タイトル入力欄にフォーカスする
    var titleInput = document.querySelector('.memo-title-input');
    if (titleInput) {
      titleInput.focus();
    }
  }

  /**
   * 現在選択中のメモを削除する。
   * 確認ダイアログを表示し、OKの場合のみ削除を実行する。
   * 削除後は選択状態をクリアして再描画する。
   */
  function deleteMemo() {
    if (!_currentMemoId) return;

    var memo = Store.getMemo(_currentMemoId);
    var title = memo ? (memo.title || '無題のメモ') : 'このメモ';

    if (!confirm('「' + title + '」を削除しますか？')) return;

    Store.deleteMemo(_currentMemoId);
    _currentMemoId = null;
    render();
  }

  /**
   * 表示モードを切り替える。
   * 'edit', 'preview', 'split' のいずれかを受け取り、再描画する。
   * @param {string} mode - 設定する表示モード
   */
  function setViewMode(mode) {
    _memoViewMode = mode;
    render();
  }

  /**
   * タイトル変更時のハンドラー。
   * 400msのデバウンス付きでStoreに保存する。
   * サイドバーのメモ一覧も更新する。
   * @param {string} value - 新しいタイトルの値
   */
  function onTitleChange(value) {
    if (!_currentMemoId) return;
    debouncedSave(_currentMemoId, { title: value });

    // サイドバーのタイトル表示をリアルタイム更新する
    var listItems = document.querySelectorAll('.memo-list-item');
    for (var i = 0; i < listItems.length; i++) {
      if (listItems[i].getAttribute('data-memo-id') === _currentMemoId) {
        var titleEl = listItems[i].querySelector('div:first-child');
        if (titleEl) {
          var displayTitle = value || '無題のメモ';
          var truncated = displayTitle.length > 20 ? displayTitle.substring(0, 20) + '…' : displayTitle;
          titleEl.textContent = truncated;
        }
        break;
      }
    }
  }

  /**
   * 本文変更時のハンドラー。
   * 400msのデバウンス付きでStoreに保存する。
   * 分割モードの場合はプレビューペインをリアルタイム更新する。
   * @param {string} value - 新しい本文の値
   */
  function onContentChange(value) {
    if (!_currentMemoId) return;
    debouncedSave(_currentMemoId, { content: value });

    // 分割モードの場合、プレビューをリアルタイム更新する
    if (_memoViewMode === 'split') {
      var previewContent = document.querySelector('.memo-preview-content');
      if (previewContent) {
        previewContent.innerHTML = Utils.renderMarkdown(value);
      }
    }
  }

  /**
   * メモ一覧を検索クエリでフィルタリングする。
   * 検索クエリを更新してビューを再描画する。
   * @param {string} query - 検索クエリ文字列
   */
  function filterMemos(query) {
    _searchQuery = query || '';
    render();

    // 検索入力欄にフォーカスを戻してカーソル位置を維持する
    var searchInput = document.querySelector('.memo-search-input');
    if (searchInput) {
      searchInput.focus();
      searchInput.setSelectionRange(searchInput.value.length, searchInput.value.length);
    }
  }

  // ============================================================
  // イベントデリゲーション
  // ============================================================

  /**
   * サイドバーのクリックイベントをデリゲーションで処理する。
   * クリックされた要素からメモIDを取得し、該当メモを選択する。
   * @param {Event} event - クリックイベント
   */
  function onSidebarClick(event) {
    var target = event.target;

    // クリックされた要素からmemo-list-itemを探す
    while (target && !target.classList.contains('memo-list-item')) {
      if (target.classList.contains('memo-list')) break;
      target = target.parentElement;
    }

    if (target && target.classList.contains('memo-list-item')) {
      var memoId = target.getAttribute('data-memo-id');
      if (memoId) {
        selectMemo(memoId);
      }
    }
  }

  // ============================================================
  // Storeイベントリスナー
  // ============================================================

  /**
   * メモ変更イベントのハンドラー。
   * 外部からメモが変更された場合にビューを再描画する。
   * @param {Object} data - 変更されたメモデータ
   */
  function onMemoChanged(data) {
    // 削除されたメモが現在選択中の場合、選択をクリアする
    if (data && data.deleted && data.id === _currentMemoId) {
      _currentMemoId = null;
    }
    render();
  }

  // Storeのメモ変更イベントを購読する
  Store.on('memo-changed', onMemoChanged);

  // プロジェクト変更時にメモ選択をリセットする
  Store.on('project-changed', function () {
    _currentMemoId = null;
    _searchQuery = '';
    render();
  });

  // ============================================================
  // 公開API
  // ============================================================

  /** @namespace MemoView */
  var MemoView = {
    /** メモビュー全体を描画する */
    render: render,
    /** 指定メモを選択して表示する */
    selectMemo: selectMemo,
    /** 新規メモを作成する */
    createMemo: createMemo,
    /** 現在のメモを削除する */
    deleteMemo: deleteMemo,
    /** 表示モードを切り替える */
    setViewMode: setViewMode,
    /** タイトル変更ハンドラー */
    onTitleChange: onTitleChange,
    /** 本文変更ハンドラー */
    onContentChange: onContentChange,
    /** メモ一覧をフィルタリングする */
    filterMemos: filterMemos,
    /** @private サイドバークリックのイベントデリゲーション */
    _onSidebarClick: onSidebarClick
  };

  window.MemoView = MemoView;
})();
