/**
 * プロジェクト管理アプリ タスクビューコンポーネント
 * タスクのCRUD操作およびツリー・依存関係ユーティリティを提供する。
 * Gantt、Workflow、Dashboard等の各ビューから共通利用される。
 * グローバルオブジェクト window.TaskView として公開
 * Store, Utils が先に読み込まれている必要があります
 */
(function () {
  'use strict';

  // ============================================================
  // 定数
  // ============================================================

  /** @type {Array.<{key: string, label: string}>} 変更履歴の差分比較フィールド */
  var TASK_FIELDS = [
    { key: 'name', label: 'タスク名' },
    { key: 'startDate', label: '開始日' },
    { key: 'endDate', label: '終了日' },
    { key: 'assignee', label: '担当者' },
    { key: 'progress', label: '進捗率' },
    { key: 'priority', label: '優先度' },
    { key: 'color', label: '色' },
    { key: 'memo', label: 'メモ' },
    { key: 'workflowStatus', label: 'ステータス' },
    { key: 'reviewerId', label: 'レビュアー' },
    { key: 'parentId', label: '親タスク' }
  ];

  // ============================================================
  // 内部状態
  // ============================================================

  /** @type {string|null} 編集中のタスクID（新規作成時は null） */
  var _editingTaskId = null;

  /** @type {string|null} 新規作成時の親タスクID */
  var _defaultParentId = null;

  // ============================================================
  // ツリーユーティリティ
  // ============================================================

  /**
   * 指定プロジェクトの表示可能なタスクをフラット配列で返す。
   * 折りたたみ状態を考慮し、折りたたまれたタスクの子孫はスキップする。
   * @param {string} projectId - プロジェクトID
   * @returns {Array.<{task: Object, depth: number}>} タスクと深さの配列
   */
  function getVisibleTasks(projectId) {
    var tasks = Store.getTasks(projectId);
    var result = [];

    // ルートタスク（parentId が null）を order 順で取得
    var roots = [];
    for (var i = 0; i < tasks.length; i++) {
      if (tasks[i].parentId === null || tasks[i].parentId === '') {
        roots.push(tasks[i]);
      }
    }
    roots.sort(function (a, b) {
      return (a.order || 0) - (b.order || 0);
    });

    /**
     * 再帰的に子タスクを収集する
     * @param {string|null} parentId - 親タスクID
     * @param {number} depth - 現在の深さ
     */
    function collectChildren(parentId, depth) {
      var children = [];
      for (var j = 0; j < tasks.length; j++) {
        if (tasks[j].parentId === parentId) {
          children.push(tasks[j]);
        }
      }
      children.sort(function (a, b) {
        return (a.order || 0) - (b.order || 0);
      });
      for (var k = 0; k < children.length; k++) {
        result.push({ task: children[k], depth: depth });
        if (!children[k].collapsed) {
          collectChildren(children[k].id, depth + 1);
        }
      }
    }

    // ルートタスクから順に処理
    for (var r = 0; r < roots.length; r++) {
      result.push({ task: roots[r], depth: 0 });
      if (!roots[r].collapsed) {
        collectChildren(roots[r].id, 1);
      }
    }

    return result;
  }

  /**
   * 指定タスクの全子孫タスクIDを再帰的に取得する。
   * @param {string} taskId - タスクID
   * @returns {Array.<string>} 子孫タスクIDの配列
   */
  function getDescendantIds(taskId) {
    var allTasks = Store.getAllTasks();
    var ids = [];

    /**
     * 再帰的に子孫を収集する
     * @param {string} parentId - 親タスクID
     */
    function collect(parentId) {
      for (var i = 0; i < allTasks.length; i++) {
        if (allTasks[i].parentId === parentId) {
          ids.push(allTasks[i].id);
          collect(allTasks[i].id);
        }
      }
    }

    collect(taskId);
    return ids;
  }

  /**
   * 指定タスクに子タスクが存在するか判定する。
   * @param {string} taskId - タスクID
   * @returns {boolean} 子タスクが存在すれば true
   */
  function hasChildren(taskId) {
    var allTasks = Store.getAllTasks();
    for (var i = 0; i < allTasks.length; i++) {
      if (allTasks[i].parentId === taskId) {
        return true;
      }
    }
    return false;
  }

  /**
   * 親タスクの日付と進捗率を子タスクから再計算する。
   * startDate = 子タスクの最小開始日、endDate = 子タスクの最大終了日、
   * progress = 子タスクの進捗率の平均値。
   * 再帰的に祖先タスクも再計算する。
   * @param {string} taskId - 起点タスクID（このタスクの親から再計算開始）
   */
  function recalcParentDates(taskId) {
    var task = Store.getTask(taskId);
    if (!task || !task.parentId) return;

    var parent = Store.getTask(task.parentId);
    if (!parent) return;

    var allTasks = Store.getAllTasks();
    var children = [];
    for (var i = 0; i < allTasks.length; i++) {
      if (allTasks[i].parentId === parent.id) {
        children.push(allTasks[i]);
      }
    }

    if (children.length === 0) return;

    var minStart = null;
    var maxEnd = null;
    var totalProgress = 0;

    for (var j = 0; j < children.length; j++) {
      var child = children[j];
      if (child.startDate) {
        if (minStart === null || child.startDate < minStart) {
          minStart = child.startDate;
        }
      }
      if (child.endDate) {
        if (maxEnd === null || child.endDate > maxEnd) {
          maxEnd = child.endDate;
        }
      }
      totalProgress += (child.progress || 0);
    }

    var updates = {};
    if (minStart !== null) updates.startDate = minStart;
    if (maxEnd !== null) updates.endDate = maxEnd;
    updates.progress = Math.round(totalProgress / children.length);

    Store.updateTask(parent.id, updates);

    // 祖先タスクも再帰的に再計算
    if (parent.parentId) {
      recalcParentDates(parent.id);
    }
  }

  // ============================================================
  // 依存関係ユーティリティ
  // ============================================================

  /**
   * 指定タスクに新しい依存関係を追加した場合に循環が発生するか判定する。
   * BFSで依存関係チェーンを探索し、起点タスクに到達するか確認する。
   * @param {string} taskId - 依存元タスクID
   * @param {string} newDepId - 追加しようとする依存先タスクID
   * @returns {boolean} 循環が発生する場合 true
   */
  function wouldCreateCycle(taskId, newDepId) {
    if (taskId === newDepId) return true;

    var allTasks = Store.getAllTasks();

    // タスクIDからタスクを高速検索するためのマップ
    var taskMap = {};
    for (var i = 0; i < allTasks.length; i++) {
      taskMap[allTasks[i].id] = allTasks[i];
    }

    // BFS: newDepId からその依存先をたどり、taskId に到達するか確認
    var queue = [newDepId];
    var visited = {};
    visited[newDepId] = true;

    while (queue.length > 0) {
      var current = queue.shift();
      var currentTask = taskMap[current];
      if (!currentTask || !Array.isArray(currentTask.dependencies)) continue;

      for (var j = 0; j < currentTask.dependencies.length; j++) {
        var depId = currentTask.dependencies[j];
        if (depId === taskId) return true;
        if (!visited[depId]) {
          visited[depId] = true;
          queue.push(depId);
        }
      }
    }

    return false;
  }

  /**
   * 指定タスクのツリー内での深さレベルを返す。
   * ルートタスク（parentId が null）は 0。
   * @param {string} taskId - タスクID
   * @returns {number} 深さレベル
   */
  function getDepth(taskId) {
    var depth = 0;
    var current = Store.getTask(taskId);
    while (current && current.parentId) {
      depth++;
      current = Store.getTask(current.parentId);
    }
    return depth;
  }

  /**
   * 指定プロジェクトのクリティカルパスを計算する。
   * トポロジカルソート後、前進パス（ES/EF）と後退パス（LS/LF）を実行し、
   * ES === LS のタスクをクリティカルパスとして返す。
   * @param {string} projectId - プロジェクトID
   * @returns {Array.<string>} クリティカルパス上のタスクIDの配列
   */
  function getCriticalPath(projectId) {
    var tasks = Store.getTasks(projectId);
    if (tasks.length === 0) return [];

    var project = Store.getProject(projectId);
    var projectStart = (project && project.startDate) ? project.startDate : '';

    // タスクマップの構築
    var taskMap = {};
    for (var i = 0; i < tasks.length; i++) {
      taskMap[tasks[i].id] = tasks[i];
    }

    /**
     * タスクの工期（日数）を計算する
     * @param {Object} t - タスクオブジェクト
     * @returns {number} 工期（日数）
     */
    function getDuration(t) {
      if (!t.startDate || !t.endDate) return 0;
      var diff = Utils.diffDays(t.endDate, t.startDate);
      return diff > 0 ? diff : 0;
    }

    // トポロジカルソート（カーンのアルゴリズム）
    var inDegree = {};
    var adjList = {};
    for (var a = 0; a < tasks.length; a++) {
      inDegree[tasks[a].id] = 0;
      adjList[tasks[a].id] = [];
    }
    for (var b = 0; b < tasks.length; b++) {
      var deps = tasks[b].dependencies;
      if (!Array.isArray(deps)) continue;
      for (var c = 0; c < deps.length; c++) {
        if (taskMap[deps[c]]) {
          adjList[deps[c]].push(tasks[b].id);
          inDegree[tasks[b].id]++;
        }
      }
    }

    var queue = [];
    for (var d = 0; d < tasks.length; d++) {
      if (inDegree[tasks[d].id] === 0) {
        queue.push(tasks[d].id);
      }
    }

    var sorted = [];
    while (queue.length > 0) {
      var node = queue.shift();
      sorted.push(node);
      var neighbors = adjList[node];
      for (var e = 0; e < neighbors.length; e++) {
        inDegree[neighbors[e]]--;
        if (inDegree[neighbors[e]] === 0) {
          queue.push(neighbors[e]);
        }
      }
    }

    // 循環がある場合は空配列を返す
    if (sorted.length !== tasks.length) return [];

    // 前進パス（ES: Earliest Start, EF: Earliest Finish）
    var es = {};
    var ef = {};
    for (var f = 0; f < sorted.length; f++) {
      var tid = sorted[f];
      var t = taskMap[tid];
      var deps2 = Array.isArray(t.dependencies) ? t.dependencies : [];
      var maxEf = 0;
      for (var g = 0; g < deps2.length; g++) {
        if (ef[deps2[g]] != null && ef[deps2[g]] > maxEf) {
          maxEf = ef[deps2[g]];
        }
      }
      // 依存がないタスクの場合、プロジェクト開始日を基準にする
      if (deps2.length === 0 && projectStart && t.startDate) {
        var offsetFromProject = Utils.diffDays(t.startDate, projectStart);
        if (offsetFromProject > maxEf) {
          maxEf = offsetFromProject;
        }
      }
      es[tid] = maxEf;
      ef[tid] = maxEf + getDuration(t);
    }

    // プロジェクト全体の最大 EF
    var projectEf = 0;
    for (var h = 0; h < sorted.length; h++) {
      if (ef[sorted[h]] > projectEf) {
        projectEf = ef[sorted[h]];
      }
    }

    // 後退パス（LS: Latest Start, LF: Latest Finish）
    var ls = {};
    var lf = {};
    for (var k = sorted.length - 1; k >= 0; k--) {
      var tid2 = sorted[k];
      var t2 = taskMap[tid2];
      var successors = adjList[tid2];
      var minLs = projectEf;
      for (var m = 0; m < successors.length; m++) {
        if (ls[successors[m]] != null && ls[successors[m]] < minLs) {
          minLs = ls[successors[m]];
        }
      }
      lf[tid2] = minLs;
      ls[tid2] = minLs - getDuration(t2);
    }

    // クリティカルパス: ES === LS のタスク
    var critical = [];
    for (var n = 0; n < sorted.length; n++) {
      var tid3 = sorted[n];
      if (es[tid3] === ls[tid3]) {
        critical.push(tid3);
      }
    }

    return critical;
  }

  // ============================================================
  // モーダルヘルパー
  // ============================================================

  /**
   * タスク追加モーダルを開く。
   * フォームを空にリセットし、親タスクセレクト・担当者セレクト・
   * 依存タスクセレクトを現在のプロジェクトのデータで生成する。
   * @param {string|null} parentId - 新規タスクの親タスクID（null でルートタスク）
   */
  function openAddModal(parentId) {
    _editingTaskId = null;
    _defaultParentId = parentId || null;

    var modal = document.getElementById('taskModal');
    if (!modal) return;

    var title = document.getElementById('taskModalTitle');
    if (title) title.textContent = 'タスク追加';

    // デフォルト日付の計算
    var defaultStart = Utils.todayStr();
    var defaultEnd = Utils.addDays(defaultStart, 7);

    // プロジェクトの開始日が未来なら、それをデフォルト開始日にする
    var projectId = Store.currentProjectId;
    if (projectId) {
      var project = Store.getProject(projectId);
      if (project && project.startDate && project.startDate > defaultStart) {
        defaultStart = project.startDate;
        defaultEnd = Utils.addDays(defaultStart, 7);
      }
    }

    // フォームをリセット
    setField('taskName', '');
    setField('taskPriority', 'medium');
    setField('taskStart', defaultStart);
    setField('taskEnd', defaultEnd);
    setField('taskMilestoneDate', '');
    setField('taskAssignee', '');
    setField('taskReviewer', '');
    setField('taskProgress', '0');
    setField('taskColor', '#3498db');
    setField('taskMemo', '');

    var progressLabel = document.getElementById('taskProgressLabel');
    if (progressLabel) progressLabel.textContent = '0';

    var milestoneChk = document.getElementById('taskIsMilestone');
    if (milestoneChk) milestoneChk.checked = false;

    // マイルストーン日付フィールドの表示を初期化
    toggleMilestoneFields(false);

    // セレクトボックスの生成
    fillParentSelect(null, _defaultParentId);
    fillMemberSelects();
    fillDependencySelect(null, []);

    // リンクをリセット
    _taskEditingLinks = [];

    modal.classList.add('open');
    renderTaskLinkList();
  }

  /**
   * タスク編集モーダルを開く。
   * 既存タスクのデータをフォームに反映する。
   * @param {string} taskId - 編集対象のタスクID
   */
  function openEditModal(taskId) {
    var task = Store.getTask(taskId);
    if (!task) return;

    _editingTaskId = taskId;
    _defaultParentId = null;

    var modal = document.getElementById('taskModal');
    if (!modal) return;

    var title = document.getElementById('taskModalTitle');
    if (title) title.textContent = 'タスク編集';

    // フォームにデータを反映
    setField('taskName', task.name || '');
    setField('taskPriority', task.priority || 'medium');
    setField('taskStart', task.startDate || '');
    setField('taskEnd', task.endDate || '');
    setField('taskMilestoneDate', task.isMilestone ? (task.startDate || '') : '');
    setField('taskAssignee', task.assignee || '');
    setField('taskReviewer', task.reviewerId || '');
    setField('taskProgress', String(task.progress || 0));
    setField('taskColor', task.color || '#3498db');
    setField('taskMemo', task.memo || '');

    var progressLabel = document.getElementById('taskProgressLabel');
    if (progressLabel) progressLabel.textContent = String(task.progress || 0);

    var milestoneChk = document.getElementById('taskIsMilestone');
    if (milestoneChk) milestoneChk.checked = !!task.isMilestone;

    // マイルストーン日付フィールドの表示を切り替え
    toggleMilestoneFields(!!task.isMilestone);

    // セレクトボックスの生成
    fillParentSelect(taskId, task.parentId);
    fillMemberSelects();
    fillDependencySelect(taskId, Array.isArray(task.dependencies) ? task.dependencies : []);

    // リンクを既存データから復元
    _taskEditingLinks = Array.isArray(task.links) ? JSON.parse(JSON.stringify(task.links)) : [];

    modal.classList.add('open');
    renderTaskLinkList();
  }

  /**
   * マイルストーンチェックボックスの変更時に日付フィールドの表示を切り替える。
   * マイルストーンの場合は開始日・終了日を非表示にし、マイルストーン日付を表示する。
   */
  function onMilestoneChange() {
    var milestoneChk = document.getElementById('taskIsMilestone');
    var isMilestone = milestoneChk ? milestoneChk.checked : false;
    toggleMilestoneFields(isMilestone);
  }

  /**
   * マイルストーン状態に応じて日付フィールドの表示を切り替える内部関数。
   * @param {boolean} isMilestone - マイルストーンであるか
   */
  function toggleMilestoneFields(isMilestone) {
    var dateFields = document.getElementById('taskDateFields');
    var milestoneField = document.getElementById('taskMilestoneDateField');

    if (dateFields) {
      if (isMilestone) {
        dateFields.classList.add('hidden');
        dateFields.style.display = 'none';
      } else {
        dateFields.classList.remove('hidden');
        dateFields.style.display = '';
      }
    }
    if (milestoneField) {
      if (isMilestone) {
        milestoneField.classList.remove('hidden');
        milestoneField.style.display = '';
      } else {
        milestoneField.classList.add('hidden');
        milestoneField.style.display = 'none';
      }
    }
  }

  /**
   * タスクを保存する（新規作成または更新）。
   * バリデーション: タスク名は必須。マイルストーンでなければ日付も必須。
   * 依存関係の循環チェックを行い、変更履歴を記録する。
   * 保存後に親タスクの日付・進捗率を再計算する。
   */
  function save() {
    var name = getFieldValue('taskName');
    var isMilestone = false;
    var milestoneChk = document.getElementById('taskIsMilestone');
    if (milestoneChk) isMilestone = milestoneChk.checked;

    // バリデーション: タスク名必須
    if (!name) {
      var errEl = document.getElementById('errorTaskName');
      if (errEl) errEl.style.display = 'block';
      if (typeof App !== 'undefined' && App.toast) {
        App.toast('タスク名を入力してください', 'error');
      }
      return;
    }

    var errHide = document.getElementById('errorTaskName');
    if (errHide) errHide.style.display = 'none';

    var startDate, endDate;
    if (isMilestone) {
      var mDate = getFieldValue('taskMilestoneDate');
      if (!mDate) {
        if (typeof App !== 'undefined' && App.toast) {
          App.toast('マイルストーン日付を入力してください', 'error');
        }
        return;
      }
      startDate = mDate;
      endDate = mDate;
    } else {
      startDate = getFieldValue('taskStart');
      endDate = getFieldValue('taskEnd');
      if (!startDate || !endDate) {
        if (typeof App !== 'undefined' && App.toast) {
          App.toast('開始日と終了日を入力してください', 'error');
        }
        return;
      }
      if (endDate < startDate) {
        if (typeof App !== 'undefined' && App.toast) {
          App.toast('終了日は開始日以降に設定してください', 'error');
        }
        return;
      }
    }

    // 依存タスクの取得
    var depsSelect = document.getElementById('taskDependencies');
    var dependencies = [];
    if (depsSelect) {
      for (var i = 0; i < depsSelect.options.length; i++) {
        if (depsSelect.options[i].selected) {
          dependencies.push(depsSelect.options[i].value);
        }
      }
    }

    // 依存関係の循環チェック
    var checkId = _editingTaskId;
    if (checkId) {
      for (var c = 0; c < dependencies.length; c++) {
        if (wouldCreateCycle(checkId, dependencies[c])) {
          if (typeof App !== 'undefined' && App.toast) {
            App.toast('依存関係に循環が発生するため保存できません', 'error');
          }
          return;
        }
      }
    }

    var data = {
      name: name,
      parentId: getFieldValue('taskParent') || null,
      priority: getFieldValue('taskPriority') || 'medium',
      isMilestone: isMilestone,
      startDate: startDate,
      endDate: endDate,
      assignee: getFieldValue('taskAssignee'),
      reviewerId: getFieldValue('taskReviewer'),
      progress: parseInt(getFieldValue('taskProgress'), 10) || 0,
      color: getFieldValue('taskColor') || '#3498db',
      memo: getFieldValue('taskMemo'),
      dependencies: dependencies,
      links: _taskEditingLinks.slice()
    };

    if (_editingTaskId) {
      // 更新: 変更履歴を記録
      var before = Store.getTask(_editingTaskId);
      Store.updateTask(_editingTaskId, data);

      if (before) {
        var diffs = Utils.diffObject(before, data, TASK_FIELDS);
        if (diffs) {
          Store.addChangelog('update', 'task', name, _editingTaskId, diffs, data);
        }
      }

      if (typeof App !== 'undefined' && App.toast) {
        App.toast('タスクを更新しました', 'success');
      }

      // 親タスクの日付・進捗率を再計算
      recalcParentDates(_editingTaskId);
    } else {
      // 新規作成
      data.projectId = Store.currentProjectId;
      data.workflowStatus = '未着手';

      var newTask = Store.addTask(data);
      Store.addChangelog('add', 'task', name, newTask.id, [], data);

      if (typeof App !== 'undefined' && App.toast) {
        App.toast('タスクを追加しました', 'success');
      }

      // 親タスクの日付・進捗率を再計算
      recalcParentDates(newTask.id);
    }

    // モーダルを閉じる
    closeTaskModal();
  }

  /**
   * タスクを削除する。
   * 確認ダイアログを表示し、承認された場合にStore経由で削除する。
   * 子孫タスクのカスケード削除はStoreが処理する。
   * 変更履歴を記録し、親タスクの日付・進捗率を再計算する。
   * @param {string} taskId - 削除対象のタスクID
   */
  function deleteTask(taskId) {
    var task = Store.getTask(taskId);
    if (!task) return;

    var descendantIds = getDescendantIds(taskId);
    var childCount = descendantIds.length;
    var message = 'タスク「' + task.name + '」を削除しますか？';
    if (childCount > 0) {
      message += '\n（子タスク ' + childCount + ' 件も削除されます）';
    }

    if (!confirm(message)) return;

    var parentId = task.parentId;
    var taskName = task.name;

    Store.deleteTask(taskId);
    Store.addChangelog('delete', 'task', taskName, taskId, [], null);

    if (typeof App !== 'undefined' && App.toast) {
      App.toast('タスク「' + taskName + '」を削除しました', 'success');
    }

    // 親タスクの日付・進捗率を再計算
    if (parentId) {
      // 親タスク自体を起点に再計算するため、ダミーのタスクIDではなく
      // 親の子タスクを起点にする
      var siblings = Store.getAllTasks();
      for (var i = 0; i < siblings.length; i++) {
        if (siblings[i].parentId === parentId) {
          recalcParentDates(siblings[i].id);
          break;
        }
      }
    }
  }

  // ============================================================
  // セレクト生成ヘルパー
  // ============================================================

  /**
   * 親タスクセレクトボックスにツリー構造でインデントされたオプションを生成する。
   * 自身および自身の子孫は選択肢から除外される。
   * @param {string|null} selfId - 編集中のタスクID（新規作成時は null）
   * @param {string|null} currentParentId - 現在の親タスクID
   */
  function fillParentSelect(selfId, currentParentId) {
    var sel = document.getElementById('taskParent');
    if (!sel) return;

    var projectId = Store.currentProjectId;
    if (!projectId) {
      sel.innerHTML = '<option value="">\uff08\u306a\u3057 - \u30eb\u30fc\u30c8\u30bf\u30b9\u30af\uff09</option>';
      return;
    }

    // 自身と子孫のIDを除外リストに追加
    var excludeIds = {};
    if (selfId) {
      excludeIds[selfId] = true;
      var descIds = getDescendantIds(selfId);
      for (var i = 0; i < descIds.length; i++) {
        excludeIds[descIds[i]] = true;
      }
    }

    var visible = getVisibleTasksAll(projectId);
    var html = '<option value="">\uff08\u306a\u3057 - \u30eb\u30fc\u30c8\u30bf\u30b9\u30af\uff09</option>';

    for (var j = 0; j < visible.length; j++) {
      var item = visible[j];
      if (excludeIds[item.task.id]) continue;

      var indent = '';
      for (var d = 0; d < item.depth; d++) {
        indent += '\u00A0\u00A0\u00A0\u00A0';
      }

      var selected = (item.task.id === currentParentId) ? ' selected' : '';
      html += '<option value="' + Utils.escapeHtml(item.task.id) + '"' + selected + '>';
      html += indent + Utils.escapeHtml(item.task.name);
      html += '</option>';
    }

    sel.innerHTML = html;
  }

  /**
   * 担当者とレビュアーのセレクトボックスをメンバーで生成する。
   * プロジェクトにメンバーが設定されている場合はプロジェクトメンバーのみ表示し、
   * 設定されていない場合はグローバルメンバー全員を表示する。
   */
  function fillMemberSelects() {
    var projectId = Store.currentProjectId;
    var project = projectId ? Store.getProject(projectId) : null;
    var projectMembers = (project && Array.isArray(project.members)) ? project.members : [];
    var globalMembers = Store.getMembers();

    // 表示するメンバー名リストを決定
    var members;
    if (projectMembers.length > 0) {
      // プロジェクトメンバーが設定済み: グローバルメンバーのうちプロジェクトに含まれるもののみ
      var projectMemberSet = {};
      for (var p = 0; p < projectMembers.length; p++) {
        projectMemberSet[projectMembers[p]] = true;
      }
      members = [];
      for (var g = 0; g < globalMembers.length; g++) {
        if (projectMemberSet[globalMembers[g].name]) {
          members.push(globalMembers[g].name);
        }
      }
      // グローバル未登録だがプロジェクトに含まれるメンバーも追加
      for (var q = 0; q < projectMembers.length; q++) {
        if (members.indexOf(projectMembers[q]) === -1) {
          members.push(projectMembers[q]);
        }
      }
    } else {
      // プロジェクトメンバー未設定: グローバルメンバー全員を表示
      members = [];
      for (var a = 0; a < globalMembers.length; a++) {
        members.push(globalMembers[a].name);
      }
    }

    var assigneeSel = document.getElementById('taskAssignee');
    var reviewerSel = document.getElementById('taskReviewer');

    var assigneeVal = assigneeSel ? assigneeSel.value : '';
    var reviewerVal = reviewerSel ? reviewerSel.value : '';

    var optionsHtml = '<option value="">\u672a\u8a2d\u5b9a</option>';
    for (var i = 0; i < members.length; i++) {
      optionsHtml += '<option value="' + Utils.escapeHtml(members[i]) + '">';
      optionsHtml += Utils.escapeHtml(members[i]);
      optionsHtml += '</option>';
    }

    if (assigneeSel) {
      assigneeSel.innerHTML = optionsHtml;
      assigneeSel.value = assigneeVal;
    }
    if (reviewerSel) {
      reviewerSel.innerHTML = optionsHtml;
      reviewerSel.value = reviewerVal;
    }
  }

  /**
   * 依存タスク（先行タスク）のマルチセレクトボックスを生成する。
   * 自身は選択肢から除外される。
   * @param {string|null} selfId - 編集中のタスクID（新規作成時は null）
   * @param {Array.<string>} currentDeps - 現在選択されている依存タスクIDの配列
   */
  function fillDependencySelect(selfId, currentDeps) {
    var sel = document.getElementById('taskDependencies');
    if (!sel) return;

    var projectId = Store.currentProjectId;
    if (!projectId) {
      sel.innerHTML = '';
      return;
    }

    var tasks = Store.getTasks(projectId);
    var depsMap = {};
    for (var i = 0; i < currentDeps.length; i++) {
      depsMap[currentDeps[i]] = true;
    }

    var html = '';
    for (var j = 0; j < tasks.length; j++) {
      if (tasks[j].id === selfId) continue;

      var selected = depsMap[tasks[j].id] ? ' selected' : '';
      html += '<option value="' + Utils.escapeHtml(tasks[j].id) + '"' + selected + '>';
      html += Utils.escapeHtml(tasks[j].name);
      html += '</option>';
    }

    sel.innerHTML = html;
  }

  // ============================================================
  // 内部ヘルパー
  // ============================================================

  /**
   * 折りたたみ状態を無視して全タスクをツリー順で返す（セレクトボックス用）。
   * @param {string} projectId - プロジェクトID
   * @returns {Array.<{task: Object, depth: number}>} タスクと深さの配列
   */
  function getVisibleTasksAll(projectId) {
    var tasks = Store.getTasks(projectId);
    var result = [];

    var roots = [];
    for (var i = 0; i < tasks.length; i++) {
      if (tasks[i].parentId === null || tasks[i].parentId === '') {
        roots.push(tasks[i]);
      }
    }
    roots.sort(function (a, b) {
      return (a.order || 0) - (b.order || 0);
    });

    /**
     * 再帰的に子タスクを収集する（折りたたみ無視）
     * @param {string} parentId - 親タスクID
     * @param {number} depth - 現在の深さ
     */
    function collectAll(parentId, depth) {
      var children = [];
      for (var j = 0; j < tasks.length; j++) {
        if (tasks[j].parentId === parentId) {
          children.push(tasks[j]);
        }
      }
      children.sort(function (a, b) {
        return (a.order || 0) - (b.order || 0);
      });
      for (var k = 0; k < children.length; k++) {
        result.push({ task: children[k], depth: depth });
        collectAll(children[k].id, depth + 1);
      }
    }

    for (var r = 0; r < roots.length; r++) {
      result.push({ task: roots[r], depth: 0 });
      collectAll(roots[r].id, 1);
    }

    return result;
  }

  /**
   * フォームフィールドに値を設定する
   * @param {string} id - DOM要素のID
   * @param {string} value - 設定する値
   */
  function setField(id, value) {
    var el = document.getElementById(id);
    if (el) el.value = value;
  }

  /**
   * フォームフィールドから値を取得する
   * @param {string} id - DOM要素のID
   * @returns {string} フィールドの値（前後の空白を除去）
   */
  function getFieldValue(id) {
    var el = document.getElementById(id);
    if (!el) return '';
    var val = el.value;
    if (typeof val === 'string') {
      return val.replace(/^\s+|\s+$/g, '');
    }
    return val || '';
  }

  /**
   * タスクモーダルを閉じる
   */
  function closeTaskModal() {
    var modal = document.getElementById('taskModal');
    if (modal) {
      modal.classList.remove('open');
    }
  }

  // ============================================================
  // イベントリスナーの設定
  // ============================================================

  /**
   * ボタンクリックのリスナーを設定する。
   * DOMContentLoaded 後に呼び出される。
   */
  function setup() {
    var saveBtn = document.getElementById('taskSaveBtn');
    if (saveBtn) {
      saveBtn.addEventListener('click', function () {
        TaskView.save();
      });
    }
  }

  // DOM 読み込み完了後にセットアップを実行
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', setup);
  } else {
    setup();
  }

  // ============================================================
  // SharePoint リンク管理（タスク用）
  // ============================================================

  /** @type {Array} タスク編集中のリンク一覧 */
  var _taskEditingLinks = [];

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
   * タスクモーダルのリンク一覧を描画する（インライン編集対応）
   */
  function renderTaskLinkList() {
    var container = document.getElementById('taskLinkList');
    if (!container) return;

    if (_taskEditingLinks.length === 0) {
      container.innerHTML = '<div style="font-size:var(--font-size-xs);color:var(--text-muted);padding:4px 0;">リンクなし</div>';
      return;
    }

    var esc = Utils.escapeHtml;
    var html = '';
    for (var i = 0; i < _taskEditingLinks.length; i++) {
      var link = _taskEditingLinks[i];
      html += '<div style="display:flex;align-items:center;gap:6px;padding:6px 0;border-bottom:1px solid var(--border-color-light);font-size:var(--font-size-sm);">';
      html += '<span style="flex-shrink:0;">📄</span>';
      html += '<div style="flex:1;min-width:0;">';
      html += '<input type="text" value="' + esc(link.name) + '" onchange="TaskView.updateLinkName(' + i + ',this.value)" style="width:100%;padding:2px 6px;border:1px solid var(--border-color-light);border-radius:3px;font-size:var(--font-size-sm);background:var(--bg-input);color:var(--text-primary);margin-bottom:2px;">';
      html += '<input type="text" value="' + esc(link.url) + '" onchange="TaskView.updateLinkUrl(' + i + ',this.value)" style="width:100%;padding:2px 6px;border:1px solid var(--border-color-light);border-radius:3px;font-size:var(--font-size-xs);background:var(--bg-input);color:var(--text-muted);">';
      html += '</div>';
      html += '<a href="' + esc(link.url) + '" target="_blank" rel="noopener" class="btn btn-ghost" style="padding:2px 6px;font-size:0.8rem;color:var(--text-link);" title="開く">🔗</a>';
      html += '<button type="button" class="btn btn-ghost" onclick="TaskView.removeLink(' + i + ')" style="padding:2px 6px;font-size:0.8rem;color:var(--text-muted);" title="削除">✕</button>';
      html += '</div>';
    }
    container.innerHTML = html;
  }

  /**
   * タスクモーダルにリンクを追加する。
   * URLからファイル名/フォルダ名を自動推測して表示名に設定する。
   */
  function addTaskLink() {
    var nameInput = document.getElementById('taskLinkName');
    var urlInput = document.getElementById('taskLinkUrl');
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

    if (!name) {
      name = guessNameFromUrl(url);
    }

    _taskEditingLinks.push({ name: name, url: url });
    if (nameInput) nameInput.value = '';
    urlInput.value = '';
    renderTaskLinkList();
  }

  /**
   * タスクリンクの表示名を更新する
   */
  function updateTaskLinkName(index, newName) {
    if (_taskEditingLinks[index]) {
      _taskEditingLinks[index].name = newName.trim() || _taskEditingLinks[index].url;
    }
  }

  /**
   * タスクリンクのURLを更新する
   */
  function updateTaskLinkUrl(index, newUrl) {
    if (_taskEditingLinks[index]) {
      _taskEditingLinks[index].url = newUrl.trim();
    }
  }

  /**
   * タスクモーダルからリンクを削除する
   */
  function removeTaskLink(index) {
    _taskEditingLinks.splice(index, 1);
    renderTaskLinkList();
  }

  // ============================================================
  // 公開 API
  // ============================================================

  /** @namespace TaskView */
  var TaskView = {
    // ツリーユーティリティ
    /** 表示可能なタスクをフラット配列で返す */
    getVisibleTasks: getVisibleTasks,
    /** 全子孫タスクIDを取得する */
    getDescendantIds: getDescendantIds,
    /** 子タスクが存在するか判定する */
    hasChildren: hasChildren,
    /** 親タスクの日付・進捗率を再計算する */
    recalcParentDates: recalcParentDates,

    // 依存関係ユーティリティ
    /** 依存関係の循環を検出する */
    wouldCreateCycle: wouldCreateCycle,
    /** ツリー内の深さレベルを返す */
    getDepth: getDepth,
    /** クリティカルパスを計算する */
    getCriticalPath: getCriticalPath,

    // モーダルヘルパー
    /** タスク追加モーダルを開く */
    openAddModal: openAddModal,
    /** タスク編集モーダルを開く */
    openEditModal: openEditModal,
    /** マイルストーンチェックボックスの変更処理 */
    onMilestoneChange: onMilestoneChange,
    /** タスクを保存する（作成または更新） */
    save: save,
    /** タスクを削除する */
    deleteTask: deleteTask,

    // セレクト生成ヘルパー
    /** 親タスクセレクトを生成する */
    fillParentSelect: fillParentSelect,
    /** 担当者・レビュアーセレクトを生成する */
    fillMemberSelects: fillMemberSelects,
    /** 依存タスクセレクトを生成する */
    fillDependencySelect: fillDependencySelect,

    // SharePoint リンク
    /** タスクモーダルにリンクを追加する */
    addLink: addTaskLink,
    /** タスクモーダルからリンクを削除する */
    removeLink: removeTaskLink,
    /** タスクリンクの表示名を更新する */
    updateLinkName: updateTaskLinkName,
    /** タスクリンクのURLを更新する */
    updateLinkUrl: updateTaskLinkUrl
  };

  window.TaskView = TaskView;
})();
