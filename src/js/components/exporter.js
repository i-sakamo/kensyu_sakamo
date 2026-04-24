/**
 * プロジェクト管理アプリ エクスポート／インポートビューコンポーネント
 * Excel・PDF・JSONへのエクスポートおよびJSONインポート機能を提供する。
 * グローバルオブジェクト window.ExporterView として公開
 * Store, Utils, App が先に読み込まれている必要があります
 */
(function () {
  'use strict';

  // ============================================================
  // 内部状態
  // ============================================================

  /** @type {Object|null} インポートプレビュー用に一時保持するパース済みデータ */
  var _pendingImportData = null;

  // ============================================================
  // 描画
  // ============================================================

  /**
   * エクスポート／インポートビューを #view-export に描画する。
   * Excel・PDF・JSONエクスポートおよびJSONインポートの4セクションをカード形式で表示する。
   */
  function render() {
    var container = document.getElementById('view-export');
    if (!container) return;

    var projectId = Store.currentProjectId;
    var html = '';

    if (!projectId) {
      html += '<div style="text-align:center;padding:60px 20px;color:var(--text-muted);">' +
        '<div style="font-size:2rem;margin-bottom:12px;">💾</div>' +
        '<h3 style="margin:0 0 8px;font-size:1.1rem;color:var(--text-primary);">エクスポート / インポート</h3>' +
        '<p style="margin:0 0 20px;font-size:0.9rem;line-height:1.6;">プロジェクトのデータをExcel・PDF・JSON形式で出力したり、バックアップデータをインポートできます。<br>※ Excel・PDF出力にはプロジェクトの選択が必要です。</p>' +
        '<div style="display:flex;gap:8px;justify-content:center;">' +
        '<button class="btn btn-secondary" onclick="Router.navigate(\'project\')">プロジェクト一覧へ</button>' +
        '</div>' +
        '</div>';

      // JSONバックアップとインポートはプロジェクト選択不要なので表示
      html += '<div class="card" style="margin-bottom:20px;padding:20px;">';
      html += '<h3 style="margin-top:0;">💾 JSON バックアップ</h3>';
      html += '<p style="color:var(--text-secondary);margin-bottom:16px;">';
      html += 'すべてのプロジェクト・タスク・メモ・変更履歴を含む完全なバックアップをJSON形式でダウンロードします。';
      html += 'インポート機能で復元できます。';
      html += '</p>';
      html += '<button class="btn btn-primary" onclick="ExporterView.exportJson()">';
      html += '📥 JSON をダウンロード</button>';
      html += '</div>';

      html += '<div class="card" style="margin-bottom:20px;padding:20px;">';
      html += '<h3 style="margin-top:0;">📂 JSON インポート</h3>';
      html += '<p style="color:var(--text-secondary);margin-bottom:16px;">';
      html += 'JSONバックアップファイルを読み込み、データを復元またはマージします。';
      html += 'インポート前にプレビューで内容を確認できます。';
      html += '</p>';
      html += '<input type="file" id="importFileInput" accept=".json" ';
      html += 'onchange="ExporterView.onImportFileSelect(this)" ';
      html += 'style="display:block;margin-top:8px;">';
      html += '</div>';

      container.innerHTML = html;
      return;
    }

    // --- Excel エクスポート ---
    html += '<div class="card" style="margin-bottom:20px;padding:20px;">';
    html += '<h3 style="margin-top:0;">📊 Excel エクスポート</h3>';
    html += '<p style="color:var(--text-secondary);margin-bottom:16px;">';
    html += '現在選択中のプロジェクトのタスク一覧をExcelファイル (.xlsx) としてダウンロードします。';
    html += 'タスク名・種別・日程・担当者・進捗率・稼働日数・優先度・ステータス・メモが含まれます。';
    html += '</p>';
    html += '<button class="btn btn-primary" onclick="ExporterView.exportExcel()">';
    html += '📥 Excel をダウンロード</button>';
    html += '</div>';

    // --- PDF エクスポート ---
    html += '<div class="card" style="margin-bottom:20px;padding:20px;">';
    html += '<h3 style="margin-top:0;">📄 PDF エクスポート</h3>';
    html += '<p style="color:var(--text-secondary);margin-bottom:16px;">';
    html += '現在選択中のプロジェクトのガントチャートデータをPDFファイルとしてダウンロードします。';
    html += 'A4横向きのテーブル形式で出力されます。';
    html += '</p>';
    html += '<button class="btn btn-primary" onclick="ExporterView.exportPdf()">';
    html += '📥 PDF をダウンロード</button>';
    html += '</div>';

    // --- JSON バックアップ ---
    html += '<div class="card" style="margin-bottom:20px;padding:20px;">';
    html += '<h3 style="margin-top:0;">💾 JSON バックアップ</h3>';
    html += '<p style="color:var(--text-secondary);margin-bottom:16px;">';
    html += 'すべてのプロジェクト・タスク・メモ・変更履歴を含む完全なバックアップをJSON形式でダウンロードします。';
    html += 'インポート機能で復元できます。';
    html += '</p>';
    html += '<button class="btn btn-primary" onclick="ExporterView.exportJson()">';
    html += '📥 JSON をダウンロード</button>';
    html += '</div>';

    // --- JSON インポート ---
    html += '<div class="card" style="margin-bottom:20px;padding:20px;">';
    html += '<h3 style="margin-top:0;">📂 JSON インポート</h3>';
    html += '<p style="color:var(--text-secondary);margin-bottom:16px;">';
    html += 'JSONバックアップファイルを読み込み、データを復元またはマージします。';
    html += 'インポート前にプレビューで内容を確認できます。';
    html += '</p>';
    html += '<input type="file" id="importFileInput" accept=".json" ';
    html += 'onchange="ExporterView.onImportFileSelect(this)" ';
    html += 'style="display:block;margin-top:8px;">';
    html += '</div>';

    container.innerHTML = html;
  }

  // ============================================================
  // Excel エクスポート
  // ============================================================

  /**
   * 現在選択中のプロジェクトのタスク一覧をExcelファイルとしてダウンロードする。
   * SheetJS (XLSX) ライブラリを使用してワークブックを生成する。
   * プロジェクトが未選択の場合はトーストで通知する。
   */
  function exportExcel() {
    var projectId = Store.currentProjectId;
    if (!projectId) {
      App.toast('プロジェクトを選択してください', 'warning');
      return;
    }

    var project = Store.getProject(projectId);
    if (!project) {
      App.toast('プロジェクトが見つかりません', 'error');
      return;
    }

    var tasks = Store.getTasks(projectId).slice().sort(function (a, b) {
      return (a.order || 0) - (b.order || 0);
    });

    // ヘッダー行
    var headers = [
      'タスク名', '種別', '開始日', '終了日', '担当者',
      '進捗率(%)', '稼働日数', '優先度', 'ステータス', 'メモ'
    ];

    var data = [headers];

    for (var i = 0; i < tasks.length; i++) {
      var t = tasks[i];
      var workDays = 0;
      if (t.startDate && t.endDate) {
        workDays = Utils.workdaysBetween(t.startDate, t.endDate);
      }
      data.push([
        t.name || '',
        t.isMilestone ? 'マイルストーン' : 'タスク',
        t.startDate || '',
        t.endDate || '',
        t.assignee || '',
        t.progress != null ? t.progress : 0,
        workDays,
        t.priority || '',
        t.workflowStatus || '',
        t.memo || ''
      ]);
    }

    // SheetJS でワークブック生成
    var ws = XLSX.utils.aoa_to_sheet(data);

    // 列幅の自動調整
    var colWidths = [];
    for (var c = 0; c < headers.length; c++) {
      var maxLen = headers[c].length;
      for (var r = 1; r < data.length; r++) {
        var cellVal = data[r][c] != null ? String(data[r][c]) : '';
        if (cellVal.length > maxLen) {
          maxLen = cellVal.length;
        }
      }
      colWidths.push({ wch: maxLen + 2 });
    }
    ws['!cols'] = colWidths;

    var wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'ガントチャート');

    var wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    var blob = new Blob([wbout], { type: 'application/octet-stream' });
    var filename = (project.name || 'project') + '_ガントチャート.xlsx';
    downloadBlob(blob, filename);

    App.toast('Excelファイルをダウンロードしました', 'success');
  }

  // ============================================================
  // PDF エクスポート
  // ============================================================

  /**
   * 現在選択中のプロジェクトのガントチャートデータをPDFファイルとしてダウンロードする。
   * jsPDF ライブラリを使用してA4横向きのテーブル形式で出力する。
   * プロジェクトが未選択の場合はトーストで通知する。
   */
  function exportPdf() {
    var projectId = Store.currentProjectId;
    if (!projectId) {
      App.toast('プロジェクトを選択してください', 'warning');
      return;
    }

    var project = Store.getProject(projectId);
    if (!project) {
      App.toast('プロジェクトが見つかりません', 'error');
      return;
    }

    var tasks = Store.getTasks(projectId).slice().sort(function (a, b) {
      return (a.order || 0) - (b.order || 0);
    });

    // jsPDF インスタンス生成 (A4 横向き)
    var doc = new window.jspdf.jsPDF({
      orientation: 'landscape',
      unit: 'mm',
      format: 'a4'
    });

    // タイトル
    doc.setFontSize(16);
    doc.text((project.name || 'Project') + ' - Gantt Chart', 14, 15);

    // テーブルヘッダー
    var tableHeaders = ['#', 'Task Name', 'Type', 'Start', 'End', 'Assignee', 'Progress', 'Status', 'Work Days'];
    var colWidths = [10, 50, 25, 25, 25, 30, 20, 30, 20];
    var startX = 14;
    var startY = 25;
    var rowHeight = 8;
    var pageHeight = 190; // A4横向きの有効印刷高さ (約)

    var currentY = startY;

    // ヘッダー描画
    drawTableHeader(doc, tableHeaders, colWidths, startX, currentY, rowHeight);
    currentY += rowHeight;

    // データ行描画
    for (var i = 0; i < tasks.length; i++) {
      // ページブレーク判定
      if (currentY + rowHeight > pageHeight) {
        doc.addPage();
        currentY = 15;
        drawTableHeader(doc, tableHeaders, colWidths, startX, currentY, rowHeight);
        currentY += rowHeight;
      }

      var t = tasks[i];
      var workDays = 0;
      if (t.startDate && t.endDate) {
        workDays = Utils.workdaysBetween(t.startDate, t.endDate);
      }

      var rowData = [
        String(i + 1),
        t.name || '',
        t.isMilestone ? 'Milestone' : 'Task',
        t.startDate || '',
        t.endDate || '',
        t.assignee || '',
        (t.progress != null ? t.progress : 0) + '%',
        t.workflowStatus || '',
        String(workDays)
      ];

      // ストライプ行の背景色
      if (i % 2 === 0) {
        doc.setFillColor(245, 245, 245);
        var totalWidth = 0;
        for (var w = 0; w < colWidths.length; w++) {
          totalWidth += colWidths[w];
        }
        doc.rect(startX, currentY, totalWidth, rowHeight, 'F');
      }

      // セルテキスト描画
      doc.setFontSize(8);
      doc.setTextColor(0, 0, 0);
      var cellX = startX;
      for (var j = 0; j < rowData.length; j++) {
        doc.text(String(rowData[j]).substring(0, 20), cellX + 2, currentY + 5.5);
        cellX += colWidths[j];
      }

      currentY += rowHeight;
    }

    var filename = (project.name || 'project') + '_GanttChart.pdf';
    doc.save(filename);

    App.toast('PDFファイルをダウンロードしました', 'success');
  }

  /**
   * PDFテーブルのヘッダー行を描画する。
   * @param {Object} doc - jsPDF インスタンス
   * @param {string[]} headers - ヘッダー文字列の配列
   * @param {number[]} colWidths - 各列の幅 (mm)
   * @param {number} x - 描画開始X座標
   * @param {number} y - 描画開始Y座標
   * @param {number} rowHeight - 行の高さ (mm)
   */
  function drawTableHeader(doc, headers, colWidths, x, y, rowHeight) {
    // ヘッダー背景
    doc.setFillColor(60, 60, 60);
    var totalWidth = 0;
    for (var w = 0; w < colWidths.length; w++) {
      totalWidth += colWidths[w];
    }
    doc.rect(x, y, totalWidth, rowHeight, 'F');

    // ヘッダーテキスト
    doc.setFontSize(8);
    doc.setTextColor(255, 255, 255);
    var cellX = x;
    for (var i = 0; i < headers.length; i++) {
      doc.text(headers[i], cellX + 2, y + 5.5);
      cellX += colWidths[i];
    }
  }

  // ============================================================
  // JSON エクスポート
  // ============================================================

  /**
   * 全データ（プロジェクト・タスク・メモ・変更履歴・設定）をJSON形式でダウンロードする。
   * エクスポート日時とバージョン情報を _meta フィールドに付与する。
   */
  function exportJson() {
    var data = Store.getData();
    var exportData = {
      _meta: {
        exportedAt: new Date().toISOString(),
        version: '1.0'
      },
      projects: data.projects || [],
      tasks: data.tasks || [],
      memos: data.memos || [],
      changelogs: data.changelogs || [],
      settings: data.settings || {}
    };

    var jsonStr = JSON.stringify(exportData, null, 2);
    var blob = new Blob([jsonStr], { type: 'application/json' });

    var today = Utils.todayStr();
    var filename = 'pm_backup_' + today + '.json';
    downloadBlob(blob, filename);

    App.toast('JSONバックアップをダウンロードしました', 'success');
  }

  // ============================================================
  // JSON インポート
  // ============================================================

  /**
   * ファイル入力要素からJSONファイルを読み込み、インポートプレビューを表示する。
   * ファイルの内容をテキストとして読み取り、JSONパースして一時保存する。
   * @param {HTMLInputElement} inputEl - ファイル入力要素
   */
  function onImportFileSelect(inputEl) {
    var file = inputEl.files && inputEl.files[0];
    if (!file) return;

    var reader = new FileReader();
    reader.onload = function (e) {
      try {
        var parsed = JSON.parse(e.target.result);
        _pendingImportData = parsed;
        showImportPreview(parsed);
      } catch (err) {
        App.toast('JSONファイルの読み込みに失敗しました: ' + err.message, 'error');
      }
    };
    reader.readAsText(file);
  }

  /**
   * インポートプレビューモーダルを表示する。
   * インポートデータと現在のデータを比較し、各アイテムの状態（新規・上書き・同一）を表示する。
   * @param {Object} data - パース済みのインポートデータ
   */
  function showImportPreview(data) {
    var modal = document.getElementById('importPreviewModal');
    var body = document.getElementById('importPreviewBody');
    if (!modal || !body) return;

    var currentData = Store.getData();
    var esc = Utils.escapeHtml;
    var html = '';

    /** @type {Array.<{key: string, label: string, nameField: string}>} 比較対象カテゴリ */
    var categories = [
      { key: 'projects', label: 'プロジェクト', nameField: 'name' },
      { key: 'tasks', label: 'タスク', nameField: 'name' },
      { key: 'memos', label: 'メモ', nameField: 'title' },
      { key: 'changelogs', label: '変更履歴', nameField: 'name' }
    ];

    for (var c = 0; c < categories.length; c++) {
      var cat = categories[c];
      var importItems = data[cat.key];
      if (!Array.isArray(importItems) || importItems.length === 0) continue;

      html += '<h4 style="margin-top:16px;margin-bottom:8px;">' + esc(cat.label) + '</h4>';

      // 現在データのIDマップを作成
      var currentMap = {};
      var currentItems = currentData[cat.key] || [];
      for (var ci = 0; ci < currentItems.length; ci++) {
        currentMap[currentItems[ci].id] = currentItems[ci];
      }

      for (var i = 0; i < importItems.length; i++) {
        var item = importItems[i];
        var existing = currentMap[item.id];
        var badge = '';
        var checked = true;

        if (!existing) {
          // 新規アイテム
          badge = '<span style="display:inline-block;padding:2px 8px;border-radius:4px;font-size:12px;color:var(--text-on-primary);background:var(--color-success);margin-left:8px;">新規</span>';
        } else if (JSON.stringify(existing) !== JSON.stringify(item)) {
          // 既存だが差異あり
          badge = '<span style="display:inline-block;padding:2px 8px;border-radius:4px;font-size:12px;color:var(--text-primary);background:var(--color-warning);margin-left:8px;">上書き</span>';
        } else {
          // 同一
          badge = '<span style="display:inline-block;padding:2px 8px;border-radius:4px;font-size:12px;color:var(--text-on-primary);background:var(--text-muted);margin-left:8px;">同一</span>';
          checked = false;
        }

        var displayName = item[cat.nameField] || item.id || '(名称なし)';

        html += '<label style="display:block;padding:4px 0;cursor:pointer;">';
        html += '<input type="checkbox" ';
        html += 'data-import-category="' + esc(cat.key) + '" ';
        html += 'data-import-index="' + i + '" ';
        html += (checked ? 'checked ' : '');
        html += 'style="margin-right:8px;">';
        html += esc(displayName);
        html += badge;
        html += '</label>';
      }
    }

    if (!html) {
      html = '<p style="color:var(--text-secondary);">インポート可能なデータが見つかりませんでした。</p>';
    }

    body.innerHTML = html;
    modal.style.display = 'flex';
  }

  /**
   * インポートプレビューでチェックされたアイテムを実際にStoreに反映する。
   * 新規アイテムは追加、既存アイテムは上書きされる。
   * 完了後にトースト通知を表示し、モーダルを閉じる。
   */
  function executeImport() {
    if (!_pendingImportData) {
      App.toast('インポートデータがありません', 'warning');
      return;
    }

    var checkboxes = document.querySelectorAll('#importPreviewBody input[type="checkbox"]:checked');
    var currentData = Store.getData();
    var importCount = 0;

    /** @type {Array.<{key: string}>} カテゴリ定義 */
    var categoryKeys = ['projects', 'tasks', 'memos', 'changelogs'];

    for (var i = 0; i < checkboxes.length; i++) {
      var cb = checkboxes[i];
      var category = cb.getAttribute('data-import-category');
      var index = parseInt(cb.getAttribute('data-import-index'), 10);

      if (categoryKeys.indexOf(category) === -1) continue;

      var importItems = _pendingImportData[category];
      if (!Array.isArray(importItems) || index >= importItems.length) continue;

      var item = importItems[index];
      var targetArray = currentData[category];
      if (!Array.isArray(targetArray)) continue;

      // 既存アイテムを検索
      var existingIdx = -1;
      for (var j = 0; j < targetArray.length; j++) {
        if (targetArray[j].id === item.id) {
          existingIdx = j;
          break;
        }
      }

      if (existingIdx >= 0) {
        // 上書き
        var keys = Object.keys(item);
        for (var k = 0; k < keys.length; k++) {
          targetArray[existingIdx][keys[k]] = item[keys[k]];
        }
      } else {
        // 新規追加
        targetArray.push(item);
      }

      importCount++;
    }

    // 保存してイベント発行
    Store.forceSave();

    Store.emit('project-changed', {});
    Store.emit('task-changed', {});
    Store.emit('memo-changed', {});
    Store.emit('changelog-changed', {});

    App.toast(importCount + ' 件のデータをインポートしました', 'success');

    // モーダルを閉じてクリーンアップ
    closeImportModal();
  }

  /**
   * インポートをキャンセルしてモーダルを閉じる。
   * 一時保持データとファイル入力をクリアする。
   */
  function cancelImport() {
    closeImportModal();
  }

  /**
   * インポートプレビューモーダルを閉じ、関連する一時データをクリアする。
   */
  function closeImportModal() {
    var modal = document.getElementById('importPreviewModal');
    if (modal) {
      modal.style.display = 'none';
    }

    var fileInput = document.getElementById('importFileInput');
    if (fileInput) {
      fileInput.value = '';
    }

    _pendingImportData = null;
  }

  // ============================================================
  // ユーティリティ
  // ============================================================

  /**
   * Blobデータをファイルとしてダウンロードする。
   * 非表示のアンカー要素を作成してクリックし、オブジェクトURLを解放する。
   * @param {Blob} blob - ダウンロード対象のBlobオブジェクト
   * @param {string} filename - ダウンロード時のファイル名
   */
  function downloadBlob(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  // ============================================================
  // 初期化
  // ============================================================

  document.addEventListener('DOMContentLoaded', function () {
    var executeBtn = document.getElementById('executeImportBtn');
    if (executeBtn) {
      executeBtn.addEventListener('click', function () {
        ExporterView.executeImport();
      });
    }
  });

  // ============================================================
  // 公開 API
  // ============================================================

  /** @namespace ExporterView */
  var ExporterView = {
    render: render,
    exportExcel: exportExcel,
    exportPdf: exportPdf,
    exportJson: exportJson,
    onImportFileSelect: onImportFileSelect,
    showImportPreview: showImportPreview,
    executeImport: executeImport,
    cancelImport: cancelImport
  };

  window.ExporterView = ExporterView;
})();
