(function () {
  'use strict';

  const L = window.WLLogic;
  const STORAGE_KEY = 'winter-lab-v1';
  const GROUP_COLORS = { g1: '#ff8a3d', g2: '#5aa7ff', g3: '#a38dff', g4: '#ffd166' };
  const WEEK_SHORT = { 1: '适应', 2: '递进', 3: '递进', 4: '递进', 5: '递进', 6: '递进', 7: '休', 8: '回归' };
  const HTML_ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

  let state = null;
  let toastTimer = null;

  const ui = {
    tab: 'training',
    selectedSession: null,
    selectedGroup: 'g1',
    selectedWeek: 1,
    kpiMode: 'overview',
    kpiGroup: 'all',
    testDate: null,
    testMetric: 'squat'
  };

  function esc(value) {
    return String(value === null || typeof value === 'undefined' ? '' : value)
      .replace(/[&<>"']/g, function (ch) { return HTML_ESC[ch]; });
  }

  function pctText(value) {
    return Math.round(Number(value || 0) * 100) + '%';
  }

  function formatKg(value) {
    if (value === null || typeof value === 'undefined' || !Number.isFinite(Number(value))) return '—';
    return String(Number(Number(value).toFixed(2)));
  }

  function normalizeState(raw) {
    const def = L.createDefaultState();
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.roster)) return def;

    const templates = L.getDefaultTemplates();
    L.TEMPLATE_ORDER.forEach(function (tid) {
      if (raw.templates && raw.templates[tid]) templates[tid] = raw.templates[tid];
    });

    const groups = def.groups.map(function (defGroup) {
      const found = Array.isArray(raw.groups) ? raw.groups.find(function (g) { return g.id === defGroup.id; }) : null;
      return found ? {
        id: defGroup.id,
        name: found.name || defGroup.name,
        startStation: Number.isFinite(Number(found.startStation)) ? Number(found.startStation) : defGroup.startStation
      } : defGroup;
    });

    const roster = raw.roster.map(function (a, index) {
      return {
        id: a && a.id ? String(a.id) : 'p' + (index + 1),
        name: a && a.name ? String(a.name) : '队员' + String(index + 1).padStart(2, '0'),
        group: a && groups.some(function (g) { return g.id === a.group; }) ? a.group : 'g1'
      };
    });

    return {
      version: 2,
      roster: roster,
      groups: groups,
      templates: templates,
      weights: raw.weights && typeof raw.weights === 'object' ? raw.weights : {},
      logs: raw.logs && typeof raw.logs === 'object' ? raw.logs : {},
      tests: raw.tests && typeof raw.tests === 'object' ? raw.tests : {},
      goals: raw.goals && typeof raw.goals === 'object' ? raw.goals : {}
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return normalizeState(JSON.parse(raw));
    } catch (error) {
      // Fall through to fresh data when the on-device store is unavailable or corrupt.
    }
    return L.createDefaultState();
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      showToast('本机存储不可用，记得导出备份');
    }
  }

  function ensureUi() {
    if (!ui.selectedSession || !L.SESSIONS.some(function (s) { return s.date === ui.selectedSession; })) {
      ui.selectedSession = L.getInitialSession(new Date());
    }
    if (!state.groups.some(function (g) { return g.id === ui.selectedGroup; })) {
      ui.selectedGroup = state.groups.length ? state.groups[0].id : 'g1';
    }
    if (!L.WEEK_NUMBERS.includes(Number(ui.selectedWeek))) {
      ui.selectedWeek = L.getSelectedWeekFromDate(ui.selectedSession || L.START_DATE);
    }
    if (!L.KPI_METRICS.some(function (metric) { return metric.key === ui.testMetric; })) {
      ui.testMetric = L.KPI_METRICS[0] ? L.KPI_METRICS[0].key : 'squat';
    }
    if (ui.kpiGroup !== 'all' && !state.groups.some(function (g) { return g.id === ui.kpiGroup; })) {
      ui.kpiGroup = 'all';
    }
    if (['overview', 'test', 'goals'].indexOf(ui.kpiMode) === -1) {
      ui.kpiMode = 'overview';
    }
  }

  function getSelectedSession() {
    return L.SESSIONS.find(function (s) { return s.date === ui.selectedSession; }) || L.SESSIONS[0];
  }

  function getSelectedGroup() {
    return L.getGroup(state, ui.selectedGroup) || state.groups[0];
  }

  function showToast(message) {
    const toast = document.getElementById('toast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('show');
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      toast.classList.remove('show');
    }, 1900);
  }

  function markNav() {
    document.querySelectorAll('.nav-item').forEach(function (button) {
      const active = button.dataset.tab === ui.tab;
      button.classList.toggle('active', active);
      button.setAttribute('aria-current', active ? 'page' : 'false');
    });
  }

  function centerSelectedDate() {
    const strip = document.querySelector('.date-strip');
    const active = strip && strip.querySelector('.date-chip.active');
    if (!strip || !active) return;
    const stripRect = strip.getBoundingClientRect();
    const activeRect = active.getBoundingClientRect();
    if (!stripRect.width) return;
    const target = strip.scrollLeft + (activeRect.left - stripRect.left) - (strip.clientWidth - activeRect.width) / 2;
    strip.scrollLeft = Math.max(0, target);
  }

  function render(options) {
    const opts = options || {};
    const scrollY = window.scrollY;
    ensureUi();
    let html = '';
    if (ui.tab === 'training') html = renderTraining();
    else if (ui.tab === 'plan') html = renderPlan();
    else if (ui.tab === 'weights') html = renderWeights();
    else if (ui.tab === 'kpi') html = renderKpi();
    else html = renderSettings();

    const main = document.getElementById('main');
    main.innerHTML = html;
    markNav();
    if (opts.keepScroll) window.scrollTo(0, scrollY);
    else window.scrollTo(0, 0);
    if (ui.tab === 'training') centerSelectedDate();
  }

  function groupTabsHtml() {
    return '<div class="segmented" role="tablist" aria-label="分组">' + state.groups.map(function (g) {
      const count = L.getGroupAthletes(state, g.id).length;
      return '<button type="button" class="seg-btn ' + (g.id === ui.selectedGroup ? 'active' : '') +
        '" data-action="select-group" data-group="' + esc(g.id) + '" role="tab" aria-selected="' +
        (g.id === ui.selectedGroup ? 'true' : 'false') + '">' + esc(g.name) + '<small>' + count + '人</small></button>';
    }).join('') + '</div>';
  }

  function weekTabsHtml() {
    return '<div class="h-strip" aria-label="训练周">' + [1, 2, 3, 4, 5, 6, 7, 8].map(function (n) {
      if (n === 7) {
        return '<span class="week-chip disabled" aria-disabled="true"><span class="wc-title">W7</span><span class="wc-sub">休</span></span>';
      }
      return '<button type="button" class="week-chip ' + (Number(ui.selectedWeek) === n ? 'active' : '') +
        '" data-action="select-week" data-week="' + n + '"><span class="wc-title">W' + n + '</span><span class="wc-sub">' +
        WEEK_SHORT[n] + '</span></button>';
    }).join('') + '</div>';
  }

  function renderDateStrip() {
    return '<div class="h-strip date-strip" aria-label="训练日期">' + L.SESSIONS.map(function (s) {
      return '<button type="button" class="date-chip ' + (s.date === ui.selectedSession ? 'active' : '') +
        '" data-action="select-session" data-date="' + s.date + '"><span class="dc-date">' +
        L.formatShort(s.date) + '</span><span class="dc-week">W' + s.weekIndex + ' · ' + L.weekdayCN(s.date) + '</span></button>';
    }).join('') + '</div>';
  }

  function renderTraining() {
    const session = getSelectedSession();
    if (!session) return '<div class="view"><div class="card">暂无训练安排</div></div>';
    const template = L.getSessionTemplate(state, session);
    const totalSets = L.getSessionTotalSets(state, session);
    const group = getSelectedGroup();
    const members = L.getGroupAthletes(state, group.id);
    const rotation = L.getGroupRotation(state, group.id);
    const maxSets = totalSets;

    const stationHtml = rotation.map(function (station, index) {
      const entries = (template.stations[station] || []);
      const rows = entries.map(function (entry) {
        const ex = L.EXERCISES[entry.ex] || { name: entry.ex, loaded: false };
        let weightTag = '';
        if (ex.loaded) {
          const weight = L.getWeight(state, group.id, entry.ex, session.weekIndex);
          weightTag = '<button type="button" class="weight-tag ' + (weight === null ? 'pending' : '') +
            '" data-action="go-weight" data-week="' + session.weekIndex + '">' +
            (weight === null ? '重量待填' : formatKg(weight) + ' kg') + '</button>';
        }
        return '<div class="exercise-row"><div class="exercise-main"><div class="ex-name">' + esc(ex.name) +
          (ex.loaded ? '<span class="load-tag">' + (ex.loadType === 'barbell' ? '杠铃' : '壶铃') + '</span>' : '') +
          '</div></div><div class="exercise-right"><span class="ex-reps">' + entry.sets + '组 × ' + esc(entry.reps) + '</span>' +
          weightTag + '</div></div>';
      }).join('');

      return '<section class="card station-card"><div class="station-head"><span class="station-badge station-' + station + '">' +
        station + '</span><div class="station-title">' + station + ' 循环</div><span class="station-step">第' + (index + 1) +
        '站</span></div><div class="exercise-list">' + rows + '</div></section>';
    }).join('');

    const logRows = members.map(function (athlete) {
      const log = L.getLog(state, session.date, athlete.id);
      const checked = !!(log && log.attend);
      const value = checked ? (log.sets === 0 ? 0 : log.sets) : '';
      return '<div class="log-row"><label class="log-person"><input type="checkbox" class="attend" data-change="attendance" data-date="' +
        session.date + '" data-athlete="' + esc(athlete.id) + '" ' + (checked ? 'checked' : '') +
        '><span class="log-name">' + esc(athlete.name) + '</span></label><div class="log-sets"><input type="number" inputmode="numeric" min="0" max="' +
        maxSets + '" step="1" value="' + value + '" ' + (checked ? '' : 'disabled') + ' data-change="sets-done" data-date="' +
        session.date + '" data-athlete="' + esc(athlete.id) + '"><span>组</span></div></div>';
    }).join('');

    return '<div class="view">' +
      renderDateStrip() +
      '<div class="card"><div class="session-head"><div><p class="eyebrow">W' + session.weekIndex + ' · ' + L.weekdayCN(session.date) +
      '</p><h2 class="session-date">' + L.formatMD(session.date) + '</h2><div class="session-sub"><span class="template-pill">' +
      esc(template.name) + '</span><span class="chip">热身后 · 不计组间休息</span></div></div><div class="session-summary"><strong>' +
      totalSets + '</strong><span>组 / 人</span></div></div></div>' +
      groupTabsHtml() +
      '<div class="card group-card"><div class="group-title-row"><div><div class="group-title">' + esc(group.name) + ' · ' +
      members.length + ' 人</div><div class="group-meta">四站全做，完成一个循环再换下一个</div></div><span class="chip">' +
      L.getPhaseForWeek(session.weekIndex) + '</span></div><div class="member-chips">' +
      members.map(function (athlete) { return '<span class="member-chip">' + esc(athlete.name) + '</span>'; }).join('') +
      '</div><div class="rotation-line"><span class="hint">轮转顺序</span>' + rotation.map(function (station, index) {
        return (index ? '<span class="arrow">→</span>' : '') + '<span class="rot-badge station-' + station + '">' + station + '</span>';
      }).join('') + '</div></div>' +
      stationHtml +
      '<div class="card"><div class="completion-head"><div><div class="completion-title">训练记录</div><div class="hint">勾选出勤；默认记满，可按实际改完成组数。只作过程记录，不计入 KPI</div></div></div>' +
      '<div class="completion-actions"><button type="button" class="btn btn-primary btn-small" data-action="group-complete" data-group="' +
      esc(group.id) + '">全组 ' + maxSets + ' 组</button><button type="button" class="btn btn-ghost btn-small" data-action="group-absent" data-group="' +
      esc(group.id) + '">全组缺席</button></div>' + logRows + '</div></div>';
  }

  function renderPlan() {
    const team = L.getTeamSummary(state, L.SESSIONS);
    const weeks = L.getWeeks();
    const weekHtml = weeks.map(function (week) {
      if (week.weekIndex === 7) {
        return '<div class="card holiday-card"><div class="week-head" style="justify-content:center"><span class="week-no">W7</span><span class="week-phase" style="margin-left:0">春节休整</span></div>' +
          '<div class="holiday-title" style="margin-top:10px">2/5–2/11 放假</div><div class="holiday-note">2/14 周日恢复训练</div></div>';
      }
      const sessionsHtml = week.sessions.map(function (session) {
        const template = L.getSessionTemplate(state, session);
        const logged = L.sessionHasLog(state, session.date);
        return '<button type="button" class="session-row ' + (session.date === ui.selectedSession ? 'selected' : '') +
          '" data-action="select-session" data-date="' + session.date + '"><span class="session-row-date">' + L.formatShort(session.date) +
          '</span><span class="session-row-day">' + L.weekdayCN(session.date) + '</span><span class="session-row-type">' +
          esc(template.name) + '</span>' + (logged ? '<span class="session-row-dot" aria-label="已记录"></span>' : '') + '</button>';
      }).join('');
      return '<div class="card week-card"><div class="week-head"><span class="week-no">W' + week.weekIndex + '</span><span class="week-range">' +
        week.range + '</span><span class="week-phase">' + L.getPhaseForWeek(week.weekIndex) + '</span></div>' + sessionsHtml + '</div>';
    }).join('');

    return '<div class="view">' +
      '<div class="plan-hero"><div class="card plan-hero-main"><p class="eyebrow">2026–27 冬训</p><h2>冬训 8 周</h2>' +
      '<p>12/27 – 2/20 · 每周二、四、日 · 春节 2/5–2/11 休息 · 已记录 ' + team.loggedSessions + '/' + team.plannedSessions + ' 次</p></div>' +
      '<div class="plan-hero-stat"><strong>' + L.SESSIONS.length + '</strong><span>次体能课</span></div></div>' +
      '<div class="section-title"><h2>8 周计划</h2><span class="hint">点课程进入当天</span></div>' +
      weekHtml + '</div>';
  }

  function weightContext(groupId, exId, week) {
    const ex = L.EXERCISES[exId];
    const current = L.getWeight(state, groupId, exId, week);
    const origin = L.getWeightOrigin(state, groupId, exId, week);
    if (week === 1) {
      return current === null ? '起始重量，填一次，后面自动算' : '起始重量 · 后续按达标自动递进';
    }
    if (week === 8) {
      const before = L.getWeight(state, groupId, exId, 6);
      if (before === null) return '待填 W1 起始重量';
      const base = '节前 W6 ' + formatKg(before) + ' → 回归 ' + formatKg(current) + '（约 87.5%）';
      return origin === 'manual' ? base + ' · 已手动改' : base;
    }
    const prev = L.getWeight(state, groupId, exId, week - 1);
    if (prev === null) return '待填 W1 起始重量';
    if (origin === 'manual') return '上周 ' + formatKg(prev) + ' → 本周手动';
    if (L.isHeld(state, groupId, exId, week - 1)) return '上周未达标，保持 ' + formatKg(prev) + ' kg';
    const next = L.advanceWeight(exId, prev);
    const type = ex.loadType === 'kettlebell' ? '（下一档壶铃）' : '';
    return '上周 ' + formatKg(prev) + ' → 自动 ' + formatKg(next) + type;
  }

  function renderWeights() {
    const group = getSelectedGroup();
    const week = Number(ui.selectedWeek);
    const used = L.getUsedLoadedExercises(state);
    let missing = 0;
    state.groups.forEach(function (g) {
      used.forEach(function (exId) {
        if (L.getWeight(state, g.id, exId, 1) === null) missing += 1;
      });
    });

    const rows = used.map(function (exId) {
      const ex = L.EXERCISES[exId];
      const weight = L.getWeight(state, group.id, exId, week);
      const origin = L.getWeightOrigin(state, group.id, exId, week);
      const held = L.isHeld(state, group.id, exId, week);
      const reps = L.getExerciseReps(state, exId);
      const context = weightContext(group.id, exId, week);
      const isManual = origin === 'manual';
      const metButton = week <= 6
        ? '<button type="button" class="met-toggle ' + (held ? 'off' : '') + '" data-action="toggle-hold" data-group="' + esc(group.id) +
          '" data-ex="' + exId + '" data-week="' + week + '"' + (weight === null ? ' disabled' : '') + '>' +
          (held ? '未达标' : '达标') + '</button>'
        : '';
      const resetButton = isManual
        ? '<button type="button" class="text-btn" data-action="clear-edit" data-group="' + esc(group.id) + '" data-ex="' + exId +
          '" data-week="' + week + '">恢复自动</button>'
        : '';
      return '<div class="weight-row"><div class="weight-row-top"><div><div class="weight-ex-name">' + esc(ex.name) +
        '<span class="load-tag">' + (ex.loadType === 'barbell' ? '杠铃' : '壶铃') + '</span>' + (isManual ? '<span class="chip chip-accent">手动</span>' : '') +
        '</div><div class="weight-meta">' + esc(reps) + '</div></div><div class="weight-input-wrap"><input class="weight-input" type="number" inputmode="decimal" step="0.5" min="0" placeholder="' +
        (week === 1 ? '填' : '自动') + '" value="' + (weight === null ? '' : formatKg(weight)) + '" data-change="weight" data-group="' +
        esc(group.id) + '" data-ex="' + exId + '" data-week="' + week + '" aria-label="' + esc(ex.name) + ' 第' + week + '周重量"><span class="weight-unit">kg</span></div></div>' +
        '<div class="weight-row-bottom"><span class="weight-context">' + esc(context) + '</span><span class="weight-actions">' +
        resetButton + metButton + '</span></div></div>';
    }).join('');

    const missingHtml = missing > 0
      ? '<div class="weight-note" style="margin-top:8px"><span class="chip chip-accent">还差 ' + missing + ' 项起始重量</span>' +
        (week !== 1 ? '<button type="button" class="text-btn" data-action="select-week" data-week="1">去 W1 填写</button>' : '<span>在 W1 逐个填入</span>') + '</div>'
      : '';

    return '<div class="view">' +
      weekTabsHtml() +
      '<div class="card weight-hero"><h2>重量与自动递进</h2><p>W1 填起始重量；每周按“达标才加”结算。默认达标，未达标点掉。任何一周的重量都能直接改，改完会作为后面几周的起点。当前按组统一重量。</p>' +
      '<p style="margin-top:6px">壶铃档位：5 / 8 / 10 / 15 / 20 kg；杠铃片最小 1.25 kg。</p>' + missingHtml + '</div>' +
      groupTabsHtml() +
      (used.length ? '<div class="card" style="padding-top:0;padding-bottom:0">' + rows + '</div>'
        : '<div class="card card-subtle"><span class="hint">当前模板里没有负重动作。</span></div>') +
      '</div>';
  }

  function getRosterSorted() {
    const groupOrder = state.groups.map(function (g) { return g.id; });
    return state.roster.slice().sort(function (a, b) {
      const diff = groupOrder.indexOf(a.group) - groupOrder.indexOf(b.group);
      return diff !== 0 ? diff : state.roster.indexOf(a) - state.roster.indexOf(b);
    });
  }

  function kpiGroupTabsHtml() {
    const options = [{ id: 'all', name: '全部' }].concat(state.groups.map(function (g) {
      return { id: g.id, name: g.name };
    }));
    return '<div class="segmented kpi-group-tabs" role="tablist" aria-label="KPI分组">' + options.map(function (g) {
      const active = ui.kpiGroup === g.id;
      return '<button type="button" class="seg-btn ' + (active ? 'active' : '') + '" data-action="select-kpi-group" data-group="' +
        esc(g.id) + '" role="tab" aria-selected="' + (active ? 'true' : 'false') + '">' + esc(g.name) + '</button>';
    }).join('') + '</div>';
  }

  function metricTabsHtml() {
    return '<div class="segmented kpi-metric-tabs" role="tablist" aria-label="KPI指标">' + L.KPI_METRICS.map(function (metric) {
      const active = metric.key === ui.testMetric;
      return '<button type="button" class="seg-btn ' + (active ? 'active' : '') + '" data-action="select-kpi-metric" data-metric="' +
        metric.key + '" role="tab" aria-selected="' + (active ? 'true' : 'false') + '">' + esc(metric.shortLabel) +
        '<small>' + esc(metric.unit) + '</small></button>';
    }).join('') + '</div>';
  }

  function formatDelta(value, unit) {
    if (value === null || typeof value === 'undefined' || !Number.isFinite(Number(value))) return '—';
    const n = Number(value);
    if (Math.abs(n) < 0.0001) return '0 ' + unit;
    return (n > 0 ? '+' : '') + formatKg(n) + ' ' + unit;
  }

  function getTestAthleteCount(date) {
    const test = state.tests && state.tests[date];
    if (!test) return 0;
    return state.roster.filter(function (athlete) {
      const row = test.values && test.values[athlete.id];
      return row && L.KPI_METRICS.some(function (metric) {
        const value = row[metric.key];
        return value !== null && value !== undefined && value !== '';
      });
    }).length;
  }

  function renderMetricTile(athlete, metric) {
    const summary = L.getMetricSummary(state, athlete.id, metric.key);
    const valueHtml = summary.latest === null
      ? '<span class="metric-value metric-untested">—</span>'
      : '<span class="metric-value">' + formatKg(summary.latest) + '</span>';

    let sub = '';
    if (!summary.tested) {
      sub = '<span class="metric-base">未测试</span>';
    } else if (!summary.hasChange) {
      sub = '<span class="metric-base">首次测试</span>';
    } else {
      const change = summary.change || 0;
      const cls = change > 0 ? 'up' : (change < 0 ? 'down' : 'flat');
      sub = '<span class="metric-base">起始 ' + formatKg(summary.baseline) + '</span><span class="metric-change ' + cls + '">' +
        formatDelta(change, metric.unit) + '</span>';
    }

    let goalLine = '';
    let goalBar = '';
    if (summary.hasGoal) {
      if (summary.latest === null) {
        goalLine = '<div class="metric-goal">目标 ' + formatKg(summary.goal) + ' ' + esc(metric.unit) + '</div>';
      } else if (summary.met) {
        goalLine = '<div class="metric-goal met">已达标 · 目标 ' + formatKg(summary.goal) + ' ' + esc(metric.unit) + '</div>';
      } else {
        goalLine = '<div class="metric-goal">目标 ' + formatKg(summary.goal) + ' · 还差 ' + formatKg(summary.goal - summary.latest) + ' ' +
          esc(metric.unit) + '</div>';
      }
      if (summary.goalProgress !== null) {
        goalBar = '<div class="bar"><span style="width:' + Math.round(summary.goalProgress * 100) + '%"></span></div>';
      }
    }

    return '<div class="metric-tile"><div class="metric-top"><span class="metric-name">' + esc(metric.shortLabel) +
      '</span><span class="metric-unit">' + esc(metric.unit) + '</span></div><div class="metric-value-row">' + valueHtml +
      '</div><div class="metric-sub">' + sub + '</div>' + goalLine + goalBar + '</div>';
  }

  function renderKpiAthleteCard(athlete) {
    const summaries = L.KPI_METRICS.map(function (metric) {
      return L.getMetricSummary(state, athlete.id, metric.key);
    });
    const goalCount = summaries.filter(function (s) { return s.hasGoal; }).length;
    const metCount = summaries.filter(function (s) { return s.hasGoal && s.latest !== null && s.met; }).length;
    const group = L.getGroup(state, athlete.group);
    const badge = goalCount
      ? '<span class="chip ' + (metCount === goalCount ? 'chip-green' : 'chip-accent') + '">KPI达标 ' + metCount + '/' + goalCount + '</span>'
      : '<span class="chip">目标未设</span>';
    return '<div class="card athlete-kpi"><div class="athlete-kpi-head"><div class="kpi-name-row"><span class="kpi-name">' +
      esc(athlete.name) + '</span><span class="kpi-group">' + esc(group ? group.name : '') + '</span></div>' + badge +
      '</div><div class="metric-grid">' + L.KPI_METRICS.map(function (metric) {
        return renderMetricTile(athlete, metric);
      }).join('') + '</div></div>';
  }

  function renderKpiOverview() {
    const testDates = L.getTestDates(state);
    const hero = '<div class="card kpi-banner"><p class="eyebrow">效果 KPI</p><h2>深蹲 · 卧推 · CMJ · 硬拉</h2>' +
      '<p>按测试日的成绩看变化。出勤和完成组数只作过程记录，不再计入个人 KPI。</p>' +
      '<div class="kpi-actions"><button type="button" class="btn btn-primary btn-small" data-action="open-new-test">新增测试日</button>' +
      '<button type="button" class="btn btn-ghost btn-small" data-action="open-goals">目标设置</button></div></div>';

    if (!testDates.length) {
      return '<div class="view">' + hero +
        '<div class="card kpi-empty"><div class="completion-title">还没有测试数据</div><p class="hint" style="margin-top:6px">先做一次起始测试，录入深蹲、卧推、CMJ、硬拉。之后这里会显示每个人的起始成绩、最近成绩和变化。</p></div>' +
        '</div>';
    }

    const testRows = testDates.map(function (date, index) {
      const first = index === 0;
      const last = index === testDates.length - 1;
      let tag = '';
      if (testDates.length === 1) tag = '<span class="chip">起始</span>';
      else if (first) tag = '<span class="chip">起始</span>';
      else if (last) tag = '<span class="chip chip-green">最近</span>';
      return '<button type="button" class="test-date-row" data-action="open-test-date" data-date="' + date + '">' +
        '<span class="test-date-main">' + L.formatMD(date) + ' · ' + L.weekdayCN(date) + '</span>' +
        '<span class="test-date-meta">已测 ' + getTestAthleteCount(date) + ' 人</span>' + tag + '<span class="test-date-arrow">›</span></button>';
    }).join('');
    const testCard = '<div class="card"><div class="completion-head"><div><div class="completion-title">测试日</div><div class="hint">点日期继续录入或修改</div></div></div>' +
      '<div class="test-date-list">' + testRows + '</div></div>';

    const roster = getRosterSorted();
    const selected = ui.kpiGroup === 'all' ? roster : roster.filter(function (athlete) { return athlete.group === ui.kpiGroup; });
    const cards = selected.map(renderKpiAthleteCard).join('');
    const groupFilter = kpiGroupTabsHtml();

    return '<div class="view">' + hero + testCard + groupFilter +
      (cards ? '<div class="kpi-list">' + cards + '</div>' : '<div class="card kpi-empty">这个组还没有队员。</div>') + '</div>';
  }

  function renderKpiTestEntry() {
    if (!ui.testDate) ui.testDate = L.getLatestTestDate(state) || L.toISO(new Date());
    const date = ui.testDate;
    const metric = L.KPI_METRICS.find(function (m) { return m.key === ui.testMetric; }) || L.KPI_METRICS[0];
    const test = state.tests && state.tests[date];
    const roster = getRosterSorted();
    const testedCount = getTestAthleteCount(date);
    const rows = roster.map(function (athlete) {
      const group = L.getGroup(state, athlete.group);
      const value = L.getTestValue(state, date, athlete.id, metric.key);
      return '<div class="test-row"><div class="test-person"><span class="test-name">' + esc(athlete.name) +
        '</span><span class="test-group">' + esc(group ? group.name : '') + '</span></div><div class="test-input-wrap">' +
        '<input type="number" inputmode="decimal" step="0.5" min="0" placeholder="未测" value="' + (value === null ? '' : formatKg(value)) +
        '" data-change="test-value" data-date="' + esc(date) + '" data-athlete="' + esc(athlete.id) + '" data-metric="' + metric.key +
        '" aria-label="' + esc(athlete.name) + ' ' + esc(metric.label) + '"><span class="test-unit">' + esc(metric.unit) + '</span></div></div>';
    }).join('');

    const testMeta = test
      ? '<div class="test-meta-line"><span>本次已测 ' + testedCount + ' / ' + roster.length +
        ' 人</span><button type="button" class="text-btn danger-text" data-action="delete-test">删除本次测试</button></div>'
      : '<div class="test-meta-line"><span>新测试日，录入任意一项后自动保存</span></div>';

    return '<div class="view">' +
      '<div class="subpage-head"><button type="button" class="text-btn" data-action="back-kpi">← 返回 KPI</button><h2>测试录入</h2></div>' +
      '<div class="card"><label class="field-label" for="test-date">测试日期</label><input id="test-date" class="text-input" type="date" value="' +
      esc(date) + '" data-change="test-date"><p class="hint" style="margin-top:8px">只填实际测到的项目，空白=未测。改日期即可新增或编辑另一次测试；输入后自动保存。</p>' +
      testMeta + '</div>' +
      metricTabsHtml() +
      '<div class="section-title"><h2>' + esc(metric.label) + ' · ' + esc(metric.unit) + '</h2><span class="hint">' +
      roster.length + ' 人</span></div>' +
      '<div class="card test-list">' + rows + '</div></div>';
  }

  function renderKpiGoals() {
    const metric = L.KPI_METRICS.find(function (m) { return m.key === ui.testMetric; }) || L.KPI_METRICS[0];
    const roster = getRosterSorted();
    const rows = roster.map(function (athlete) {
      const group = L.getGroup(state, athlete.group);
      const target = L.getGoal(state, athlete.id, metric.key);
      const latest = L.getMetricSummary(state, athlete.id, metric.key).latest;
      const reference = (group ? group.name : '') + (latest === null ? '' : ' · 最近 ' + formatKg(latest) + ' ' + metric.unit);
      return '<div class="test-row"><div class="test-person"><span class="test-name">' + esc(athlete.name) +
        '</span><span class="test-group">' + esc(reference) + '</span></div><div class="test-input-wrap">' +
        '<input type="number" inputmode="decimal" step="0.5" min="0" placeholder="不设" value="' + (target === null ? '' : formatKg(target)) +
        '" data-change="goal-value" data-athlete="' + esc(athlete.id) + '" data-metric="' + metric.key +
        '" aria-label="' + esc(athlete.name) + ' ' + esc(metric.label) + ' 目标"><span class="test-unit">' + esc(metric.unit) + '</span></div></div>';
    }).join('');

    return '<div class="view">' +
      '<div class="subpage-head"><button type="button" class="text-btn" data-action="back-kpi">← 返回 KPI</button><h2>KPI 目标</h2></div>' +
      '<div class="card kpi-empty"><p class="hint">目标用同样的测试单位：力量 kg、CMJ cm。留空 = 只看变化，不计算目标达成度。目标只看结果，不按训练数量。</p></div>' +
      metricTabsHtml() +
      '<div class="section-title"><h2>' + esc(metric.label) + ' 目标 · ' + esc(metric.unit) + '</h2><span class="hint">留空=不设</span></div>' +
      '<div class="card test-list">' + rows + '</div></div>';
  }

  function renderKpi() {
    if (ui.kpiMode === 'test') return renderKpiTestEntry();
    if (ui.kpiMode === 'goals') return renderKpiGoals();
    return renderKpiOverview();
  }

  function renderSettings() {
    const rosterRows = state.roster.map(function (athlete) {
      const groupOptions = state.groups.map(function (g) {
        return '<option value="' + esc(g.id) + '"' + (athlete.group === g.id ? ' selected' : '') + '>' + esc(g.name) + '</option>';
      }).join('');
      return '<div class="roster-row"><input class="text-input" type="text" value="' + esc(athlete.name) +
        '" data-change="athlete-name" data-athlete="' + esc(athlete.id) + '" aria-label="队员姓名"><select class="select" data-change="athlete-group" data-athlete="' +
        esc(athlete.id) + '" aria-label="分组">' + groupOptions + '</select></div>';
    }).join('');

    const stationRows = state.groups.map(function (g) {
      const start = L.STATIONS[((Number(g.startStation) || 0) % 4 + 4) % 4];
      const options = L.STATIONS.map(function (station, index) {
        return '<option value="' + index + '"' + ((Number(g.startStation) || 0) % 4 === index ? ' selected' : '') + '>' + station + '</option>';
      }).join('');
      return '<div class="station-setup-row"><div class="station-setup-label"><span class="rot-badge station-' + start + '">' +
        start + '</span>' + esc(g.name) + '</div><select class="select" data-change="start-station" data-group="' + esc(g.id) +
        '" aria-label="' + esc(g.name) + '起始站">' + options + '</select></div>';
    }).join('');

    const templateBlocks = L.TEMPLATE_ORDER.map(function (tid) {
      const template = state.templates[tid];
      if (!template) return '';
      const stations = L.STATIONS.map(function (station) {
        const entries = template.stations[station] || [];
        const rows = entries.map(function (entry, index) {
          const exerciseOptions = L.EXERCISE_ORDER.map(function (exId) {
            return '<option value="' + exId + '"' + (entry.ex === exId ? ' selected' : '') + '>' + esc(L.EXERCISES[exId].name) + '</option>';
          }).join('');
          return '<div class="ts-row"><select class="select" data-change="template-ex" data-tid="' + tid + '" data-station="' +
            station + '" data-index="' + index + '" aria-label="' + station + '站动作' + (index + 1) + '">' + exerciseOptions +
            '</select><input class="text-input" type="text" value="' + esc(entry.reps) + '" data-change="template-reps" data-tid="' + tid +
            '" data-station="' + station + '" data-index="' + index + '" aria-label="' + station + '站次数' + (index + 1) + '"></div>';
        }).join('');
        return '<div class="template-station"><div class="template-station-title"><span class="rot-badge station-' + station + '">' +
          station + '</span>' + station + ' 循环</div>' + rows + '</div>';
      }).join('');
      return '<details class="template-collapse"><summary><span>' + esc(template.description || template.name) + '</span><span class="template-collapse-note">' +
        esc(template.name) + '</span></summary><div class="template-body">' + stations + '</div></details>';
    }).join('');

    return '<div class="view">' +
      '<details class="card settings-section" open><summary>队员与分组<span class="summary-sub">' + state.roster.length + ' 人</span></summary>' +
      '<div class="settings-body"><p class="settings-note">名字和组别可以直接改；改完切回训练页生效。13 人默认分成 3 / 3 / 3 / 4。</p>' +
      rosterRows + '</div></details>' +
      '<details class="card settings-section"><summary>四组起始站<span class="summary-sub">错开 ABCD</span></summary>' +
      '<div class="settings-body"><p class="settings-note">四组错开起始循环，一圈走完每个站始终只有一组。默认 1组A、2组B、3组C、4组D。</p>' +
      stationRows + '</div></details>' +
      '<details class="card settings-section"><summary>训练模板<span class="summary-sub">A–D × 3 动作</span></summary>' +
      '<div class="settings-body"><p class="settings-note">改这里会同步到所有使用该模板的课；每组固定 4 组，可改动作和次数。周日用原版，周二用六角杠铃版，周四用俯卧撑版。</p>' +
      templateBlocks + '</div></details>' +
      '<div class="card"><div class="completion-title">数据与备份</div><p class="settings-note">数据只保存在这台手机的浏览器里，不会上传服务器。每节课后建议导出一次备份。</p>' +
      '<div class="data-actions"><button type="button" class="btn btn-primary btn-wide" data-action="export">导出备份</button>' +
      '<label class="btn btn-ghost import-label">导入备份<input type="file" accept="application/json,.json" data-change="import-file"></label>' +
      '<button type="button" class="btn btn-ghost" data-action="demo">填入演示数据</button>' +
      '<button type="button" class="btn btn-danger" data-action="reset">重置全部</button></div></div>' +
      '<div class="about-card"><strong>冬训工作台 v0.2</strong><br>2026–27 冬训 · 8 周 · 21 次体能课 · 13 人 · 4 组轮转 · 每人每课 48 组。<br>效果 KPI：深蹲、卧推、CMJ、硬拉，按测试日成绩看变化。计划中的次数、动作和重量都可改；当前暂按“组统一重量”记录，测试截图附件和个人单独重量后续加。</div>' +
      '</div>';
  }

  function updateAthleteName(athleteId, value) {
    const athlete = state.roster.find(function (a) { return a.id === athleteId; });
    if (!athlete) return;
    const name = String(value || '').trim();
    if (name) athlete.name = name;
    saveState();
  }

  function handleClick(event) {
    const el = event.target.closest('[data-action]');
    if (!el) return;
    const action = el.dataset.action;

    if (action === 'switch-tab') {
      const next = el.dataset.tab;
      if (next) {
        if (next === 'kpi') ui.kpiMode = 'overview';
        if (next !== ui.tab || next === 'kpi') {
          ui.tab = next;
          render();
        }
      }
      return;
    }

    if (action === 'select-kpi-group') {
      ui.kpiGroup = el.dataset.group;
      ensureUi();
      render({ keepScroll: true });
      return;
    }

    if (action === 'select-kpi-metric') {
      ui.testMetric = el.dataset.metric;
      ensureUi();
      render({ keepScroll: true });
      return;
    }

    if (action === 'open-new-test') {
      ui.tab = 'kpi';
      ui.kpiMode = 'test';
      ui.testDate = L.toISO(new Date());
      ui.testMetric = 'squat';
      render();
      return;
    }

    if (action === 'open-test-date') {
      ui.tab = 'kpi';
      ui.kpiMode = 'test';
      ui.testDate = el.dataset.date;
      render();
      return;
    }

    if (action === 'open-goals') {
      ui.tab = 'kpi';
      ui.kpiMode = 'goals';
      render();
      return;
    }

    if (action === 'back-kpi') {
      ui.kpiMode = 'overview';
      render();
      return;
    }

    if (action === 'delete-test') {
      const date = ui.testDate;
      if (!date || !state.tests || !state.tests[date]) return;
      if (!window.confirm('删除 ' + date + ' 这次测试的全部成绩？')) return;
      L.deleteTest(state, date);
      saveState();
      ui.kpiMode = 'overview';
      render();
      showToast('已删除测试日');
      return;
    }

    if (action === 'select-session') {
      const date = el.dataset.date;
      const session = L.SESSIONS.find(function (s) { return s.date === date; });
      if (!session) return;
      ui.selectedSession = date;
      ui.selectedWeek = session.weekIndex;
      ui.tab = 'training';
      render();
      return;
    }

    if (action === 'select-group') {
      ui.selectedGroup = el.dataset.group;
      ensureUi();
      render({ keepScroll: true });
      return;
    }

    if (action === 'select-week') {
      ui.selectedWeek = Number(el.dataset.week);
      ensureUi();
      render({ keepScroll: true });
      return;
    }

    if (action === 'go-weight') {
      ui.selectedWeek = Number(el.dataset.week);
      ui.tab = 'weights';
      render();
      return;
    }

    if (action === 'group-complete') {
      const session = getSelectedSession();
      L.markGroupComplete(state, session.date, el.dataset.group, L.getSessionTotalSets(state, session));
      saveState();
      render({ keepScroll: true });
      showToast('已记录全组完成');
      return;
    }

    if (action === 'group-absent') {
      const session = getSelectedSession();
      L.markGroupAbsent(state, session.date, el.dataset.group);
      saveState();
      render({ keepScroll: true });
      showToast('已记录全组缺席');
      return;
    }

    if (action === 'toggle-hold') {
      const groupId = el.dataset.group;
      const exId = el.dataset.ex;
      const week = Number(el.dataset.week);
      L.setHold(state, groupId, exId, week, !L.isHeld(state, groupId, exId, week));
      saveState();
      render({ keepScroll: true });
      return;
    }

    if (action === 'clear-edit') {
      L.clearWeekEdit(state, el.dataset.group, el.dataset.ex, Number(el.dataset.week));
      saveState();
      render({ keepScroll: true });
      return;
    }

    if (action === 'export') {
      exportBackup();
      return;
    }

    if (action === 'demo') {
      if (!window.confirm('填入演示数据会覆盖当前的重量、训练记录、测试成绩和目标，名单和模板保留。继续？')) return;
      state = L.fillDemo(state);
      ui.selectedSession = L.getInitialSession(new Date());
      ui.selectedWeek = L.getSelectedWeekFromDate(ui.selectedSession);
      ui.kpiMode = 'overview';
      ui.kpiGroup = 'all';
      ui.testMetric = 'squat';
      ui.tab = 'training';
      saveState();
      render();
      showToast('演示数据已填入');
      return;
    }

    if (action === 'reset') {
      if (!window.confirm('重置全部会清空名单、模板、重量、训练记录、测试成绩和目标，回到默认初始状态。继续？')) return;
      state = L.createDefaultState();
      ui.selectedSession = L.getInitialSession(new Date());
      ui.selectedWeek = L.getSelectedWeekFromDate(ui.selectedSession);
      ui.selectedGroup = state.groups[0].id;
      ui.kpiMode = 'overview';
      ui.kpiGroup = 'all';
      ui.testMetric = 'squat';
      ui.testDate = null;
      ui.tab = 'settings';
      saveState();
      render();
      showToast('已重置');
    }
  }

  function handleChange(event) {
    const el = event.target;
    const change = el.dataset.change;
    if (!change) return;

    if (change === 'attendance') {
      const session = L.SESSIONS.find(function (s) { return s.date === el.dataset.date; });
      if (!session) return;
      L.setAttendance(state, el.dataset.date, el.dataset.athlete, el.checked, L.getSessionTotalSets(state, session));
      saveState();
      render({ keepScroll: true });
      return;
    }

    if (change === 'sets-done') {
      const session = L.SESSIONS.find(function (s) { return s.date === el.dataset.date; });
      if (!session) return;
      L.setSetsDone(state, el.dataset.date, el.dataset.athlete, el.value, L.getSessionTotalSets(state, session));
      saveState();
      render({ keepScroll: true });
      return;
    }

    if (change === 'weight') {
      const groupId = el.dataset.group;
      const exId = el.dataset.ex;
      const week = Number(el.dataset.week);
      if (week === 1) L.setStartWeight(state, groupId, exId, el.value);
      else L.setWeekEdit(state, groupId, exId, week, el.value);
      saveState();
      render({ keepScroll: true });
      return;
    }

    if (change === 'start-station') {
      const group = L.getGroup(state, el.dataset.group);
      if (group) group.startStation = Number(el.value) || 0;
      saveState();
      return;
    }

    if (change === 'athlete-name') {
      updateAthleteName(el.dataset.athlete, el.value);
      return;
    }

    if (change === 'athlete-group') {
      const athlete = state.roster.find(function (a) { return a.id === el.dataset.athlete; });
      if (athlete) athlete.group = el.value;
      saveState();
      return;
    }

    if (change === 'template-ex') {
      const template = state.templates[el.dataset.tid];
      const entry = template && template.stations[el.dataset.station] && template.stations[el.dataset.station][Number(el.dataset.index)];
      if (entry) entry.ex = el.value;
      saveState();
      return;
    }

    if (change === 'template-reps') {
      const template = state.templates[el.dataset.tid];
      const entry = template && template.stations[el.dataset.station] && template.stations[el.dataset.station][Number(el.dataset.index)];
      if (entry) {
        const reps = String(el.value || '').trim();
        if (reps) entry.reps = reps;
      }
      saveState();
      return;
    }

    if (change === 'test-date') {
      ui.testDate = el.value ? String(el.value) : L.toISO(new Date());
      render({ keepScroll: true });
      return;
    }

    if (change === 'test-value') {
      L.setTestValue(state, el.dataset.date, el.dataset.athlete, el.dataset.metric, el.value);
      saveState();
      render({ keepScroll: true });
      return;
    }

    if (change === 'goal-value') {
      L.setGoal(state, el.dataset.athlete, el.dataset.metric, el.value);
      saveState();
      render({ keepScroll: true });
      return;
    }

    if (change === 'import-file') {
      const file = el.files && el.files[0];
      el.value = '';
      if (!file) return;
      handleImportFile(file);
    }
  }

  function exportBackup() {
    const now = new Date();
    const stamp = L.toISO(now) + '-' + String(now.getHours()).padStart(2, '0') + String(now.getMinutes()).padStart(2, '0');
    const filename = 'winter-lab-backup-' + stamp + '.json';
    const text = JSON.stringify(state, null, 2);

    const shareFile = new File([text], filename, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [shareFile] }) && navigator.share) {
      navigator.share({ files: [shareFile], title: '冬训工作台备份' }).then(function () {
        showToast('备份已分享 / 保存');
      }).catch(function (error) {
        if (error && error.name !== 'AbortError') fallbackDownload(filename, text);
      });
      return;
    }
    fallbackDownload(filename, text);
  }

  function fallbackDownload(filename, text) {
    const blob = new Blob([text], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    showToast('备份文件已生成');
  }

  function handleImportFile(file) {
    const reader = new FileReader();
    reader.onload = function () {
      try {
        const parsed = JSON.parse(String(reader.result || ''));
        if (!parsed || !Array.isArray(parsed.roster)) throw new Error('invalid backup');
        if (!window.confirm('导入备份会替换当前手机里的数据，继续？')) return;
        state = normalizeState(parsed);
        ui.selectedSession = L.getInitialSession(new Date());
        ui.selectedWeek = L.getSelectedWeekFromDate(ui.selectedSession);
        ui.selectedGroup = state.groups[0].id;
        ui.kpiMode = 'overview';
        ui.kpiGroup = 'all';
        ui.testDate = null;
        ui.testMetric = 'squat';
        ui.tab = 'training';
        saveState();
        render();
        showToast('备份已导入');
      } catch (error) {
        showToast('导入失败：文件格式不对');
      }
    };
    reader.onerror = function () {
      showToast('读取备份文件失败');
    };
    reader.readAsText(file);
  }

  function bind() {
    document.addEventListener('click', handleClick);
    document.addEventListener('change', handleChange);
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    if (!window.isSecureContext) return;
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js').catch(function () {
        // The app still works online or locally without a service worker.
      });
    });
  }

  function init() {
    try {
      state = loadState();
      ui.selectedSession = L.getInitialSession(new Date());
      ui.selectedWeek = L.getSelectedWeekFromDate(ui.selectedSession);
      ui.selectedGroup = state.groups[0].id;
      bind();
      render();
      registerServiceWorker();
      if (navigator.storage && navigator.storage.persist) {
        navigator.storage.persist().catch(function () {});
      }
    } catch (error) {
      const main = document.getElementById('main');
      if (main) {
        main.innerHTML = '<div class="view"><div class="card"><div class="completion-title">原型加载出错</div><p class="hint" style="margin-top:8px;white-space:pre-wrap">' +
          esc(error && (error.stack || error.message) || String(error)) + '</p></div></div>';
      }
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
