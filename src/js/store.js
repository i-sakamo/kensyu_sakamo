/**
 * プロジェクト管理アプリ データストア
 * グローバルオブジェクト window.Store として公開
 * Utils が先に読み込まれている必要があります
 */
(function () {
  'use strict';

  // ============================================================
  // 定数
  // ============================================================

  /** @type {string} localStorage のキー */
  var STORAGE_KEY = 'ManagementTool_data';

  // ============================================================
  // デフォルトデータ
  // ============================================================

  /**
   * データのデフォルト構造を返す
   * @returns {Object} デフォルトデータ
   */
  function getDefaultData() {
    return {
      projects: [],
      tasks: [],
      memos: [],
      changelogs: [],
      members: [],
      settings: {
        userName: '',
        theme: 'light',
        lastProjectId: null,
        lastView: 'dashboard'
      }
    };
  }

  // ============================================================
  // 内部状態
  // ============================================================

  /** @type {Object} アプリケーションデータ */
  var _data = getDefaultData();

  /** @type {Object.<string, Function[]>} イベントリスナーマップ */
  var _listeners = {};

  /** @type {string|null} 現在選択中のプロジェクトID */
  var _currentProjectId = null;

  // ============================================================
  // 永続化
  // ============================================================

  /**
   * localStorage からデータを読み込む。
   * 存在しないフィールドはデフォルト値で補完する。
   */
  function load() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        var defaults = getDefaultData();

        _data.projects = Array.isArray(parsed.projects) ? parsed.projects : defaults.projects;
        _data.tasks = Array.isArray(parsed.tasks) ? parsed.tasks : defaults.tasks;
        _data.memos = Array.isArray(parsed.memos) ? parsed.memos : defaults.memos;
        _data.changelogs = Array.isArray(parsed.changelogs) ? parsed.changelogs : defaults.changelogs;
        _data.members = Array.isArray(parsed.members) ? parsed.members : defaults.members;

        if (parsed.settings && typeof parsed.settings === 'object') {
          _data.settings = {
            userName: parsed.settings.userName != null ? parsed.settings.userName : defaults.settings.userName,
            theme: parsed.settings.theme || defaults.settings.theme,
            lastProjectId: parsed.settings.lastProjectId != null ? parsed.settings.lastProjectId : defaults.settings.lastProjectId,
            lastView: parsed.settings.lastView || defaults.settings.lastView
          };
        } else {
          _data.settings = defaults.settings;
        }

        _currentProjectId = _data.settings.lastProjectId;
      }
    } catch (e) {
      console.error('Store.load: データの読み込みに失敗しました', e);
      _data = getDefaultData();
    }
  }

  /**
   * データを localStorage へ即座に保存する。
   * beforeunload など即時保存が必要な場面で使用する。
   */
  function forceSave() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(_data));
    } catch (e) {
      console.error('Store.forceSave: データの保存に失敗しました', e);
    }
  }

  /**
   * データを localStorage へ保存する（300ms デバウンス付き）。
   * 連続した変更をまとめて 1 回の書き込みに集約する。
   * @type {Function}
   */
  var save = Utils.debounce(function () {
    forceSave();
  }, 300);

  // ============================================================
  // データ取得
  // ============================================================

  /**
   * 全データオブジェクトを返す
   * @returns {Object} アプリケーションデータ全体
   */
  function getData() {
    return _data;
  }

  /**
   * 設定オブジェクトを返す
   * @returns {Object} settings オブジェクト
   */
  function getSettings() {
    return _data.settings;
  }

  /**
   * 設定を部分更新する
   * @param {Object} partial - 更新するフィールドを含むオブジェクト
   */
  function updateSettings(partial) {
    if (partial && typeof partial === 'object') {
      var keys = Object.keys(partial);
      for (var i = 0; i < keys.length; i++) {
        _data.settings[keys[i]] = partial[keys[i]];
      }
      save();
      emit('settings-changed', _data.settings);
    }
  }

  // ============================================================
  // プロジェクト CRUD
  // ============================================================

  /**
   * 全プロジェクトの一覧を返す
   * @returns {Array} プロジェクト配列
   */
  function getProjects() {
    return _data.projects;
  }

  /**
   * 指定 ID のプロジェクトを返す
   * @param {string} id - プロジェクトID
   * @returns {Object|undefined} プロジェクトオブジェクト、見つからなければ undefined
   */
  function getProject(id) {
    for (var i = 0; i < _data.projects.length; i++) {
      if (_data.projects[i].id === id) {
        return _data.projects[i];
      }
    }
    return undefined;
  }

  /**
   * 新しいプロジェクトを追加する。
   * id と createdAt は自動付与される。
   * @param {Object} data - プロジェクトデータ
   * @returns {Object} 追加されたプロジェクトオブジェクト
   */
  function addProject(data) {
    var project = {
      id: Utils.generateId(),
      name: data.name || '',
      description: data.description || '',
      startDate: data.startDate || '',
      endDate: data.endDate || '',
      status: data.status || 'planning',
      members: Array.isArray(data.members) ? data.members : [],
      createdAt: new Date().toISOString()
    };
    _data.projects.push(project);
    save();
    emit('project-changed', project);
    return project;
  }

  /**
   * 既存プロジェクトを更新する
   * @param {string} id - 更新対象のプロジェクトID
   * @param {Object} data - 更新するフィールドを含むオブジェクト
   * @returns {Object|null} 更新後のプロジェクト、見つからなければ null
   */
  function updateProject(id, data) {
    for (var i = 0; i < _data.projects.length; i++) {
      if (_data.projects[i].id === id) {
        var keys = Object.keys(data);
        for (var j = 0; j < keys.length; j++) {
          _data.projects[i][keys[j]] = data[keys[j]];
        }
        save();
        emit('project-changed', _data.projects[i]);
        return _data.projects[i];
      }
    }
    return null;
  }

  /**
   * プロジェクトを削除する。
   * 関連するタスク・メモ・変更履歴もすべて削除される。
   * @param {string} id - 削除対象のプロジェクトID
   * @returns {boolean} 削除に成功した場合 true
   */
  function deleteProject(id) {
    var idx = -1;
    for (var i = 0; i < _data.projects.length; i++) {
      if (_data.projects[i].id === id) {
        idx = i;
        break;
      }
    }
    if (idx === -1) return false;

    _data.projects.splice(idx, 1);

    // 関連タスクを削除
    _data.tasks = _data.tasks.filter(function (t) {
      return t.projectId !== id;
    });

    // 関連メモを削除
    _data.memos = _data.memos.filter(function (m) {
      return m.projectId !== id;
    });

    // 関連変更履歴を削除
    _data.changelogs = _data.changelogs.filter(function (c) {
      return c.projectId !== id;
    });

    if (_currentProjectId === id) {
      _currentProjectId = null;
      _data.settings.lastProjectId = null;
    }

    save();
    emit('project-changed', { id: id, deleted: true });
    return true;
  }

  // ============================================================
  // タスク CRUD
  // ============================================================

  /**
   * 指定プロジェクトのタスク一覧を返す
   * @param {string} projectId - プロジェクトID
   * @returns {Array} タスク配列
   */
  function getTasks(projectId) {
    return _data.tasks.filter(function (t) {
      return t.projectId === projectId;
    });
  }

  /**
   * 指定 ID のタスクを返す
   * @param {string} id - タスクID
   * @returns {Object|undefined} タスクオブジェクト、見つからなければ undefined
   */
  function getTask(id) {
    for (var i = 0; i < _data.tasks.length; i++) {
      if (_data.tasks[i].id === id) {
        return _data.tasks[i];
      }
    }
    return undefined;
  }

  /**
   * 全プロジェクトの全タスクを返す
   * @returns {Array} 全タスク配列
   */
  function getAllTasks() {
    return _data.tasks;
  }

  /**
   * 新しいタスクを追加する。
   * id, createdAt は自動付与、workflowStatus のデフォルトは '未着手'。
   * @param {Object} data - タスクデータ
   * @returns {Object} 追加されたタスクオブジェクト
   */
  function addTask(data) {
    var task = {
      id: Utils.generateId(),
      projectId: data.projectId || _currentProjectId,
      name: data.name || '',
      memo: data.memo || '',
      startDate: data.startDate || '',
      endDate: data.endDate || '',
      parentId: data.parentId || null,
      order: data.order != null ? data.order : 0,
      collapsed: data.collapsed || false,
      assignee: data.assignee || '',
      progress: data.progress != null ? data.progress : 0,
      color: data.color || '',
      isMilestone: data.isMilestone || false,
      priority: data.priority || 'medium',
      dependencies: Array.isArray(data.dependencies) ? data.dependencies : [],
      workflowStatus: data.workflowStatus || '未着手',
      reviewerId: data.reviewerId || '',
      reviewStatus: data.reviewStatus || null,
      reviewComment: data.reviewComment || '',
      createdAt: new Date().toISOString()
    };
    _data.tasks.push(task);
    save();
    emit('task-changed', task);
    return task;
  }

  /**
   * 既存タスクを更新する
   * @param {string} id - 更新対象のタスクID
   * @param {Object} data - 更新するフィールドを含むオブジェクト
   * @returns {Object|null} 更新後のタスク、見つからなければ null
   */
  function updateTask(id, data) {
    for (var i = 0; i < _data.tasks.length; i++) {
      if (_data.tasks[i].id === id) {
        var keys = Object.keys(data);
        for (var j = 0; j < keys.length; j++) {
          _data.tasks[i][keys[j]] = data[keys[j]];
        }
        save();
        emit('task-changed', _data.tasks[i]);
        return _data.tasks[i];
      }
    }
    return null;
  }

  /**
   * タスクを削除する。
   * 子孫タスク（parentId が再帰的に一致するもの）もすべて削除される。
   * @param {string} id - 削除対象のタスクID
   * @returns {boolean} 削除に成功した場合 true
   */
  function deleteTask(id) {
    // 削除対象のIDを再帰的に収集する
    var idsToDelete = [];

    function collectDescendants(parentId) {
      idsToDelete.push(parentId);
      for (var i = 0; i < _data.tasks.length; i++) {
        if (_data.tasks[i].parentId === parentId) {
          collectDescendants(_data.tasks[i].id);
        }
      }
    }

    // 対象タスクの存在確認
    var found = false;
    for (var i = 0; i < _data.tasks.length; i++) {
      if (_data.tasks[i].id === id) {
        found = true;
        break;
      }
    }
    if (!found) return false;

    collectDescendants(id);

    _data.tasks = _data.tasks.filter(function (t) {
      return idsToDelete.indexOf(t.id) === -1;
    });

    save();
    emit('task-changed', { id: id, deleted: true });
    return true;
  }

  // ============================================================
  // メモ CRUD
  // ============================================================

  /**
   * 指定プロジェクトのメモ一覧を返す
   * @param {string} projectId - プロジェクトID
   * @returns {Array} メモ配列
   */
  function getMemos(projectId) {
    return _data.memos.filter(function (m) {
      return m.projectId === projectId;
    });
  }

  /**
   * 指定 ID のメモを返す
   * @param {string} id - メモID
   * @returns {Object|undefined} メモオブジェクト、見つからなければ undefined
   */
  function getMemo(id) {
    for (var i = 0; i < _data.memos.length; i++) {
      if (_data.memos[i].id === id) {
        return _data.memos[i];
      }
    }
    return undefined;
  }

  /**
   * 新しいメモを追加する。
   * id, createdAt, updatedAt は自動付与される。
   * @param {Object} data - メモデータ
   * @returns {Object} 追加されたメモオブジェクト
   */
  function addMemo(data) {
    var now = new Date().toISOString();
    var memo = {
      id: Utils.generateId(),
      projectId: data.projectId || _currentProjectId,
      title: data.title || '',
      content: data.content || '',
      createdAt: now,
      updatedAt: now
    };
    _data.memos.push(memo);
    save();
    emit('memo-changed', memo);
    return memo;
  }

  /**
   * 既存メモを更新する。updatedAt は自動更新される。
   * @param {string} id - 更新対象のメモID
   * @param {Object} data - 更新するフィールドを含むオブジェクト
   * @returns {Object|null} 更新後のメモ、見つからなければ null
   */
  function updateMemo(id, data) {
    for (var i = 0; i < _data.memos.length; i++) {
      if (_data.memos[i].id === id) {
        var keys = Object.keys(data);
        for (var j = 0; j < keys.length; j++) {
          _data.memos[i][keys[j]] = data[keys[j]];
        }
        _data.memos[i].updatedAt = new Date().toISOString();
        save();
        emit('memo-changed', _data.memos[i]);
        return _data.memos[i];
      }
    }
    return null;
  }

  /**
   * メモを削除する
   * @param {string} id - 削除対象のメモID
   * @returns {boolean} 削除に成功した場合 true
   */
  function deleteMemo(id) {
    var idx = -1;
    for (var i = 0; i < _data.memos.length; i++) {
      if (_data.memos[i].id === id) {
        idx = i;
        break;
      }
    }
    if (idx === -1) return false;

    _data.memos.splice(idx, 1);
    save();
    emit('memo-changed', { id: id, deleted: true });
    return true;
  }

  // ============================================================
  // 変更履歴
  // ============================================================

  /**
   * 変更履歴を追加する。
   * id, projectId（現在のプロジェクト）, createdAt は自動付与される。
   * @param {string} type - 変更種別 ('add'|'update'|'delete'|'status')
   * @param {string} category - 対象カテゴリ ('project'|'task'|'workflow'|'memo')
   * @param {string} name - 対象の名前
   * @param {string} targetId - 対象のID
   * @param {Array} diffs - 差分配列
   * @param {Object} snapshot - 変更時のスナップショット
   * @returns {Object} 追加された変更履歴オブジェクト
   */
  function addChangelog(type, category, name, targetId, diffs, snapshot) {
    var entry = {
      id: Utils.generateId(),
      projectId: _currentProjectId,
      type: type,
      category: category,
      name: name || '',
      targetId: targetId || '',
      diffs: Array.isArray(diffs) ? diffs : [],
      snapshot: snapshot || null,
      createdAt: new Date().toISOString()
    };
    _data.changelogs.push(entry);
    save();
    emit('changelog-changed', entry);
    return entry;
  }

  /**
   * 指定プロジェクトの変更履歴を取得する。
   * フィルター条件で絞り込み可能。
   * @param {string} projectId - プロジェクトID
   * @param {Object} [filters] - フィルター条件
   * @param {string} [filters.type] - 変更種別で絞り込み
   * @param {string} [filters.dateFrom] - 開始日 (ISO文字列) 以降で絞り込み
   * @param {string} [filters.dateTo] - 終了日 (ISO文字列) 以前で絞り込み
   * @returns {Array} 変更履歴配列
   */
  function getChangelogs(projectId, filters) {
    var result = _data.changelogs.filter(function (c) {
      return c.projectId === projectId;
    });

    if (filters) {
      if (filters.type) {
        result = result.filter(function (c) {
          return c.type === filters.type;
        });
      }
      if (filters.dateFrom) {
        var from = new Date(filters.dateFrom).getTime();
        result = result.filter(function (c) {
          return new Date(c.createdAt).getTime() >= from;
        });
      }
      if (filters.dateTo) {
        var to = new Date(filters.dateTo).getTime();
        result = result.filter(function (c) {
          return new Date(c.createdAt).getTime() <= to;
        });
      }
    }

    return result;
  }

  /**
   * 指定プロジェクトの変更履歴をすべて削除する
   * @param {string} projectId - プロジェクトID
   */
  function clearChangelogs(projectId) {
    _data.changelogs = _data.changelogs.filter(function (c) {
      return c.projectId !== projectId;
    });
    save();
    emit('changelog-changed', { projectId: projectId, cleared: true });
  }

  // ============================================================
  // メンバー CRUD
  // ============================================================

  /**
   * グローバルメンバー一覧を返す
   * @returns {Array.<{id: string, name: string, createdAt: string}>} メンバー配列
   */
  function getMembers() {
    return _data.members;
  }

  /**
   * グローバルメンバーを追加する
   * @param {string} name - メンバー名
   * @returns {{id: string, name: string, createdAt: string}} 追加されたメンバーオブジェクト
   */
  function addMember(name) {
    var member = {
      id: Utils.generateId(),
      name: name,
      createdAt: new Date().toISOString()
    };
    _data.members.push(member);
    save();
    emit('member-changed', member);
    return member;
  }

  /**
   * グローバルメンバーを削除する
   * @param {string} id - 削除対象のメンバーID
   * @returns {boolean} 削除に成功した場合 true
   */
  function deleteMember(id) {
    var idx = -1;
    for (var i = 0; i < _data.members.length; i++) {
      if (_data.members[i].id === id) {
        idx = i;
        break;
      }
    }
    if (idx === -1) return false;

    _data.members.splice(idx, 1);
    save();
    emit('member-changed', { id: id, deleted: true });
    return true;
  }

  // ============================================================
  // イベントバス
  // ============================================================

  /**
   * イベントを購読する
   * @param {string} event - イベント名
   * @param {Function} callback - コールバック関数
   */
  function on(event, callback) {
    if (!_listeners[event]) {
      _listeners[event] = [];
    }
    _listeners[event].push(callback);
  }

  /**
   * イベントの購読を解除する
   * @param {string} event - イベント名
   * @param {Function} callback - 解除するコールバック関数
   */
  function off(event, callback) {
    if (!_listeners[event]) return;
    _listeners[event] = _listeners[event].filter(function (cb) {
      return cb !== callback;
    });
  }

  /**
   * イベントを発行する。登録されたすべてのリスナーにデータを通知する。
   * @param {string} event - イベント名
   * @param {*} data - リスナーに渡すデータ
   */
  function emit(event, data) {
    if (!_listeners[event]) return;
    var callbacks = _listeners[event].slice();
    for (var i = 0; i < callbacks.length; i++) {
      try {
        callbacks[i](data);
      } catch (e) {
        console.error('Store.emit: イベント "' + event + '" のリスナーでエラーが発生しました', e);
      }
    }
  }

  // ============================================================
  // 現在のプロジェクト管理
  // ============================================================

  /**
   * 現在のプロジェクトを設定する。
   * settings.lastProjectId にも反映される。
   * @param {string|null} id - プロジェクトID
   */
  function setCurrentProject(id) {
    _currentProjectId = id;
    _data.settings.lastProjectId = id;
    save();
    emit('project-changed', { currentProjectId: id });
  }

  // ============================================================
  // 公開 API
  // ============================================================

  /** @namespace Store */
  var Store = {
    // 永続化
    load: load,
    save: save,
    forceSave: forceSave,

    // データ取得
    getData: getData,
    getSettings: getSettings,
    updateSettings: updateSettings,

    // プロジェクト CRUD
    getProjects: getProjects,
    getProject: getProject,
    addProject: addProject,
    updateProject: updateProject,
    deleteProject: deleteProject,

    // タスク CRUD
    getTasks: getTasks,
    getTask: getTask,
    getAllTasks: getAllTasks,
    addTask: addTask,
    updateTask: updateTask,
    deleteTask: deleteTask,

    // メモ CRUD
    getMemos: getMemos,
    getMemo: getMemo,
    addMemo: addMemo,
    updateMemo: updateMemo,
    deleteMemo: deleteMemo,

    // メンバー CRUD
    getMembers: getMembers,
    addMember: addMember,
    deleteMember: deleteMember,

    // 変更履歴
    addChangelog: addChangelog,
    getChangelogs: getChangelogs,
    clearChangelogs: clearChangelogs,

    // イベントバス
    on: on,
    off: off,
    emit: emit,

    // 現在のプロジェクト
    setCurrentProject: setCurrentProject
  };

  // currentProjectId を getter/setter で公開
  Object.defineProperty(Store, 'currentProjectId', {
    /**
     * 現在選択中のプロジェクトIDを取得する
     * @returns {string|null} プロジェクトID
     */
    get: function () {
      return _currentProjectId;
    },
    /**
     * 現在選択中のプロジェクトIDを設定する。
     * settings.lastProjectId にも反映される。
     * @param {string|null} val - プロジェクトID
     */
    set: function (val) {
      _currentProjectId = val;
      _data.settings.lastProjectId = val;
      save();
    },
    enumerable: true,
    configurable: false
  });

  window.Store = Store;
})();
