(function () {
  'use strict';

  const L = window.WLLogic;
  const STORAGE_KEY = 'winter-lab-v1';
  const CYCLE_TONES = [
    { bg: '#fff0e2', fg: '#b65a20' },
    { bg: '#e9f4fb', fg: '#2d6d95' },
    { bg: '#f0edff', fg: '#6752b6' },
    { bg: '#e9f6f1', fg: '#287867' },
    { bg: '#fff4d9', fg: '#94681b' },
    { bg: '#ffecef', fg: '#a14d5a' },
    { bg: '#e8f3f4', fg: '#3f707a' },
    { bg: '#f0eef5', fg: '#6a5b82' }
  ];
  const WEEK_SHORT = { 1: '适应', 2: '递进', 3: '递进', 4: '递进', 5: '递进', 6: '递进', 7: '休', 8: '回归' };
  const HTML_ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

  let state = null;
  let toastTimer = null;

  const ui = {
    tab: 'macro',
    weekMode: 'overview',
    selectedSession: null,
    selectedGroup: 'g1',
    selectedWeek: 1,
    kpiMode: 'overview',
    kpiGroup: 'all',
    testDate: null,
    testMetric: 'squat',
    openDetails: new Set()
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

  function cycleTone(index) {
    return CYCLE_TONES[((Number(index) || 0) % CYCLE_TONES.length + CYCLE_TONES.length) % CYCLE_TONES.length];
  }

  function normalizeState(raw) {
    const def = L.createDefaultState();
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.roster)) return def;

    const templates = L.normalizeTemplates(raw.templates);

    const seenGroupIds = new Set();
    let groups = (Array.isArray(raw.groups) ? raw.groups : []).filter(function (g) {
      return g && typeof g === 'object';
    }).map(function (g, index) {
      return {
        id: g.id ? String(g.id) : 'g' + (index + 1),
        name: g.name ? String(g.name) : '第' + (index + 1) + '组'
      };
    }).filter(function (g) {
      if (seenGroupIds.has(g.id)) return false;
      seenGroupIds.add(g.id);
      return true;
    });
    if (!groups.length) groups = L.clone(def.groups);
    const firstGroupId = groups[0].id;

    const roster = raw.roster.map(function (a, index) {
      return {
        id: a && a.id ? String(a.id) : 'p' + (index + 1),
        name: a && a.name ? String(a.name) : '队员' + String(index + 1).padStart(2, '0'),
        group: a && groups.some(function (g) { return g.id === a.group; }) ? a.group : firstGroupId
      };
    });

    return {
      version: 4,
      roster: roster,
      groups: groups,
      templates: templates,
      templateAssignments: L.normalizeTemplateAssignments(raw.templateAssignments, templates),
      weights: raw.weights && typeof raw.weights === 'object' ? raw.weights : {},
      logs: raw.logs && typeof raw.logs === 'object' ? raw.logs : {},
      tests: raw.tests && typeof raw.tests === 'object' ? raw.tests : {},
      goals: raw.goals && typeof raw.goals === 'object' ? raw.goals : {},
      macro: L.normalizeMacro(raw.macro)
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
    if (!Number.isInteger(Number(ui.selectedWeek)) || Number(ui.selectedWeek) < 1 || Number(ui.selectedWeek) > L.MACRO_WEEKS) {
      ui.selectedWeek = 1;
    }
    if (ui.weekMode !== 'weights') ui.weekMode = 'overview';
    const weekSessions = getSessionsForWeek(ui.selectedWeek);
    if (!ui.selectedSession || !weekSessions.some(function (s) { return s.date === ui.selectedSession; })) {
      ui.selectedSession = weekSessions.length ? weekSessions[0].date : null;
    }
    if (!state.groups.some(function (g) { return g.id === ui.selectedGroup; })) {
      ui.selectedGroup = state.groups.length ? state.groups[0].id : 'g1';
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
    if (ui.tab === 'week' && ui.weekMode === 'weights' && !L.WEEK_NUMBERS.includes(Number(ui.selectedWeek))) {
      ui.weekMode = 'overview';
    }
  }

  function getSessionsForWeek(weekIndex) {
    return L.SESSIONS.filter(function (session) { return session.weekIndex === Number(weekIndex); });
  }

  function getMacroWeek(weekIndex) {
    return L.getMacroWeeks().find(function (week) { return week.weekIndex === Number(weekIndex); }) || null;
  }

  function getSelectedSession() {
    return L.SESSIONS.find(function (s) { return s.date === ui.selectedSession; }) || null;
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

  function centerScrollableStrip(stripSelector, activeSelector) {
    const strip = document.querySelector(stripSelector);
    const active = strip && strip.querySelector(activeSelector);
    if (!strip || !active) return;
    const stripRect = strip.getBoundingClientRect();
    const activeRect = active.getBoundingClientRect();
    if (!stripRect.width) return;
    const target = strip.scrollLeft + (activeRect.left - stripRect.left) - (strip.clientWidth - activeRect.width) / 2;
    strip.scrollLeft = Math.max(0, target);
  }

  function centerSelectedWeek() {
    centerScrollableStrip('.week-jump-strip', '.week-jump.active');
  }

  function captureOpenDetails() {
    if (!document.querySelector('.settings-view')) return;
    const open = new Set();
    document.querySelectorAll('details[data-detail-key]').forEach(function (details) {
      if (details.open) open.add(details.dataset.detailKey);
    });
    ui.openDetails = open;
  }

  function openAttribute(key) {
    return ui.openDetails && ui.openDetails.has(key) ? ' open' : '';
  }

  function render(options) {
    const opts = options || {};
    const scrollY = window.scrollY;
    captureOpenDetails();
    if (opts.openDetail) ui.openDetails.add(opts.openDetail);
    ensureUi();
    let html = '';
    if (ui.tab === 'macro') html = renderMacro();
    else if (ui.tab === 'week') html = ui.weekMode === 'weights' ? renderWeights() : renderWeek();
    else if (ui.tab === 'day') html = renderDay();
    else if (ui.tab === 'kpi') html = renderKpi();
    else html = renderSettings();

    const main = document.getElementById('main');
    main.innerHTML = html;
    markNav();
    if (opts.keepScroll) window.scrollTo(0, scrollY);
    else window.scrollTo(0, 0);
    if (ui.tab === 'macro') window.requestAnimationFrame(centerSelectedWeek);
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

  function loadTypeLabel(loadType) {
    const item = L.LOAD_TYPES.find(function (type) { return type.key === loadType; });
    return item ? item.shortLabel : '';
  }

  function buildLoadChart() {
    const width = 360;
    const height = 205;
    const left = 25;
    const right = 10;
    const top = 14;
    const bottom = 23;
    const plotW = width - left - right;
    const plotH = height - top - bottom;
    const xFor = function (week) { return left + ((week - 1) / (L.MACRO_WEEKS - 1)) * plotW; };
    const yFor = function (value) { return top + (1 - Math.min(10, Math.max(0, Number(value) || 0)) / 10) * plotH; };
    const weeks = [];
    for (let w = 1; w <= L.MACRO_WEEKS; w++) {
      const load = L.getWeeklyLoad(state, w);
      weeks.push({ week: w, volume: load.volume, intensity: load.intensity, score: L.getMacroLoadIndex(load.volume, load.intensity) });
    }
    const points = function (field) {
      return weeks.map(function (item, index) {
        return (index ? 'L' : 'M') + xFor(item.week).toFixed(1) + ' ' + yFor(item[field]).toFixed(1);
      }).join(' ');
    };
    const areaPath = points('score') + ' L' + xFor(L.MACRO_WEEKS).toFixed(1) + ' ' + (top + plotH) + ' L' + xFor(1).toFixed(1) + ' ' + (top + plotH) + ' Z';
    const grid = [2, 4, 6, 8, 10].map(function (value) {
      const y = yFor(value).toFixed(1);
      return '<line x1="' + left + '" x2="' + (width - right) + '" y1="' + y + '" y2="' + y + '" stroke="#e8ecef" stroke-width="1"/>' +
        '<text x="' + (left - 5) + '" y="' + (Number(y) + 3) + '" text-anchor="end" font-size="7.5" fill="#96a3ae">' + value + '</text>';
    }).join('');
    const xLabels = [];
    for (let w = 1; w <= L.MACRO_WEEKS; w += 4) {
      xLabels.push('<text x="' + xFor(w).toFixed(1) + '" y="' + (height - 7) + '" text-anchor="middle" font-size="8" fill="#8b98a4">W' + w + '</text>');
    }
    const phases = (state.macro && state.macro.phases) || [];
    const phaseBands = phases.map(function (phase) {
      const start = Math.max(1, Number(phase.startWeek) || 1);
      const end = Math.min(L.MACRO_WEEKS, Number(phase.endWeek) || start);
      const x1 = Math.max(left, xFor(start) - 4);
      const x2 = Math.min(width - right, xFor(end) + 4);
      return '<rect x="' + x1.toFixed(1) + '" y="' + top + '" width="' + Math.max(0, x2 - x1).toFixed(1) + '" height="' + plotH +
        '" fill="' + esc(phase.color || '#8aa0a8') + '" opacity="0.055"/>';
    }).join('');
    const selectedX = xFor(Number(ui.selectedWeek) || 1).toFixed(1);
    const selectedLoad = L.getWeeklyLoad(state, ui.selectedWeek);
    const selectedScore = L.getMacroLoadIndex(selectedLoad.volume, selectedLoad.intensity);
    return '<svg class="load-svg" viewBox="0 0 ' + width + ' ' + height + '" role="img" aria-label="52周训练负荷曲线：容量、强度与负荷指数">' +
      '<defs><linearGradient id="loadAreaFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2e8b7a" stop-opacity="0.32"/><stop offset="1" stop-color="#2e8b7a" stop-opacity="0.02"/></linearGradient></defs>' +
      '<rect x="' + left + '" y="' + top + '" width="' + plotW + '" height="' + plotH + '" rx="6" fill="#fbfcfd"/>' +
      phaseBands + grid + xLabels +
      '<line x1="' + selectedX + '" x2="' + selectedX + '" y1="' + top + '" y2="' + (top + plotH) + '" stroke="#9aa8b4" stroke-width="1" stroke-dasharray="2 3"/>' +
      '<path d="' + areaPath + '" fill="url(#loadAreaFill)"/>' +
      '<path d="' + points('score') + '" fill="none" stroke="#2e8b7a" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>' +
      '<path d="' + points('volume') + '" fill="none" stroke="#357fb1" stroke-width="1.25" stroke-linejoin="round"/>' +
      '<path d="' + points('intensity') + '" fill="none" stroke="#df7b2c" stroke-width="1.25" stroke-linejoin="round"/>' +
      '<circle cx="' + selectedX + '" cy="' + yFor(selectedScore).toFixed(1) + '" r="4.3" fill="#ffffff" stroke="#2e8b7a" stroke-width="2"/>' +
      '</svg>';
  }

  function renderMacro() {
    const weeks = L.getMacroWeeks();
    const phases = (state.macro && state.macro.phases) || [];
    const events = (state.macro && state.macro.events) || [];
    const selectedPhase = L.getMacroPhase(state, ui.selectedWeek);
    const hero = '<section class="macro-hero">' +
      '<div class="macro-hero-top"><span class="hero-kicker">大周期 · 2026–27</span><span class="hero-flag">52 周</span></div>' +
      '<h2>从冬训到 <em>11 月主赛</em></h2>' +
      '<p class="macro-hero-sub">2026.12.27 — 2027.12.25</p>' +
      '<div class="macro-hero-stats"><div><strong>' + phases.length + '</strong><span>阶段</span></div><div><strong>' +
      events.length + '</strong><span>比赛标记</span></div><div><strong>3</strong><span>次 / 周</span></div></div>' +
      '</section>';

    const ribbonSegments = phases.map(function (phase) {
      const start = Math.max(1, Math.min(L.MACRO_WEEKS, Number(phase.startWeek) || 1));
      const end = Math.max(start, Math.min(L.MACRO_WEEKS, Number(phase.endWeek) || start));
      const width = (end - start + 1) / L.MACRO_WEEKS * 100;
      return '<button type="button" class="ribbon-seg" style="width:' + width.toFixed(3) + '%;background:' + esc(phase.color) +
        '" data-action="open-week" data-week="' + start + '" title="' + esc(phase.name) + ' · W' + start + '–W' + end +
        '" aria-label="' + esc(phase.name) + '">' + (width >= 6 ? '<span>' + esc(phase.shortName || phase.name) + '</span>' : '') + '</button>';
    }).join('');
    const eventChips = events.map(function (event) {
      return '<span class="event-chip"><span class="event-star">★</span>' + esc(event.name) + ' · W' + event.week +
        (event.date ? ' · ' + esc(L.formatMD(event.date)) : '') + (event.provisional ? '<span class="event-provisional">暂定</span>' : '') + '</span>';
    }).join('') || '<span class="hint">还没有比赛日标记</span>';
    const ribbonCard = '<section class="card macro-ribbon-card">' +
      '<div class="card-head"><div><p class="section-kicker">阶段时间轴</p><h2>大周期</h2></div><span class="soft-tag">W1–W52</span></div>' +
      '<div class="phase-ribbon" role="group" aria-label="大周期阶段">' + ribbonSegments + '</div>' +
      '<div class="ribbon-scale"><span>W1 · ' + esc(L.formatShort(weeks[0].start)) + '</span><span>点色带进入阶段</span><span>W52 · ' +
      esc(L.formatShort(weeks[weeks.length - 1].end)) + '</span></div>' +
      '<div class="event-row">' + eventChips + '</div>' +
      '</section>';

    const chartCard = '<section class="card load-card">' +
      '<div class="card-head"><div><p class="section-kicker">周次 1–10 评分</p><h2>训练负荷曲线</h2></div>' +
      '<div class="load-legend"><span><i style="background:#357fb1"></i>容量</span><span><i style="background:#df7b2c"></i>强度</span>' +
      '<span><i style="background:#2e8b7a"></i>负荷指数</span></div></div>' +
      buildLoadChart() +
      '<div class="load-notes"><span>负荷指数 = 容量 × 强度 ÷ 10</span><span>评分可进小周期修改</span></div>' +
      '</section>';

    const weekJumps = weeks.map(function (week) {
      const phase = L.getMacroPhase(state, week.weekIndex);
      const load = L.getWeeklyLoad(state, week.weekIndex);
      const level = L.getLoadLevel(L.getMacroLoadIndex(load.volume, load.intensity));
      const event = L.getEventsForWeek(state, week.weekIndex).length > 0;
      const active = Number(ui.selectedWeek) === week.weekIndex;
      const month = L.parseISO(week.start).getMonth() + 1;
      return '<button type="button" class="week-jump ' + (active ? 'active' : '') + '" data-action="open-week" data-week="' +
        week.weekIndex + '" style="--phase-color:' + esc(phase ? phase.color : '#8a9aa7') + '" aria-label="第' + week.weekIndex +
        '周，' + esc(week.range) + '，' + esc(phase ? phase.name : '') + '">' +
        '<span class="wj-top"></span><span class="wj-month">' + month + '月</span><span class="wj-week">W' + week.weekIndex +
        '</span><span class="wj-date">' + esc(L.formatShort(week.start)) + '</span>' +
        '<span class="wj-load" style="background:' + esc(level.color) + '" title="负荷指数 ' + L.getMacroLoadIndex(load.volume, load.intensity) +
        ' · ' + esc(level.label) + '"></span>' + (event ? '<span class="wj-event">★</span>' : '') +
        (week.weekIndex === 7 ? '<span class="wj-rest">休</span>' : '') + '</button>';
    }).join('');
    const weekCard = '<section class="card week-picker-card">' +
      '<div class="card-head"><div><p class="section-kicker">小周期</p><h2>52 周导航</h2></div><span class="soft-tag">左右滑动</span></div>' +
      '<div class="week-jump-strip" aria-label="选择小周期">' + weekJumps + '</div>' +
      '<div class="week-picker-footer"><span>已选 <strong>W' + ui.selectedWeek + '</strong>' +
      (selectedPhase ? ' · ' + esc(selectedPhase.shortName || selectedPhase.name) : '') + '</span>' +
      '<button type="button" class="btn btn-primary btn-small" data-action="open-week" data-week="' + ui.selectedWeek + '">查看小周期 →</button></div>' +
      '</section>';

    const phaseRows = phases.map(function (phase, index) {
      const startWeek = weeks.find(function (w) { return w.weekIndex === Number(phase.startWeek); });
      const endWeek = weeks.find(function (w) { return w.weekIndex === Number(phase.endWeek); });
      const count = Math.max(0, Number(phase.endWeek) - Number(phase.startWeek) + 1);
      const dateLabel = startWeek && endWeek ? L.formatShort(startWeek.start).replace('/', '.') + '–' +
        L.formatShort(endWeek.end).replace('/', '.') : '';
      const active = selectedPhase && selectedPhase.id === phase.id;
      return '<button type="button" class="phase-row ' + (active ? 'active' : '') + '" data-action="open-week" data-week="' + phase.startWeek +
        '" style="--phase-color:' + esc(phase.color) + '"><span class="phase-color-bar"></span><span class="phase-row-main">' +
        '<span class="phase-row-head"><span class="phase-name">' + esc(phase.name) + '</span><span class="phase-range">W' + phase.startWeek +
        (Number(phase.endWeek) !== Number(phase.startWeek) ? '–W' + phase.endWeek : '') + '</span></span>' +
        '<span class="phase-date">' + esc(dateLabel) + ' · ' + count + ' 周</span>' +
        '<span class="phase-focus">' + esc(phase.focus) + '</span></span><span class="phase-chev">›</span></button>';
    }).join('');
    const phaseCard = '<section class="card phase-list-card">' +
      '<div class="card-head"><div><p class="section-kicker">阶段重点</p><h2>大周期阶段</h2></div></div>' +
      '<div class="phase-list">' + phaseRows + '</div>' +
      '<p class="hint phase-footnote">这是按 2026–27 赛季初排的阶段草稿，可在“设置 → 大周期阶段”修改名称、起止周和重点。</p>' +
      '</section>';

    return '<div class="view macro-view">' + hero + ribbonCard + chartCard + weekCard + phaseCard + '</div>';
  }

  function renderWeek() {
    const week = getMacroWeek(ui.selectedWeek);
    const phase = L.getMacroPhase(state, ui.selectedWeek);
    const load = L.getWeeklyLoad(state, ui.selectedWeek);
    const score = L.getMacroLoadIndex(load.volume, load.intensity);
    const level = L.getLoadLevel(score);
    const sessions = getSessionsForWeek(ui.selectedWeek);
    const weekTag = L.getPhaseForWeek(ui.selectedWeek);
    const phaseColor = phase ? phase.color : '#6b8fa8';

    const dayCards = sessions.map(function (session) {
      const template = L.getSessionTemplate(state, session);
      const totalSets = L.getSessionTotalSets(state, session);
      return '<button type="button" class="day-row" data-action="open-day" data-date="' + session.date + '">' +
        '<span class="day-row-date"><span class="day-weekday">' + L.weekdayCN(session.date) + '</span><span class="day-md">' +
        esc(L.formatShort(session.date)) + '</span></span><span class="day-row-main"><span class="day-row-title">' +
        esc(template.name) + '</span><span class="day-row-desc">' + esc(template.description || '循环轮转') + '</span></span>' +
        '<span class="day-row-sets">' + totalSets + '组</span><span class="phase-chev">›</span></button>';
    }).join('');

    let schedule;
    if (sessions.length) {
      schedule = '<section class="week-schedule"><div class="card-head"><div><p class="section-kicker">本小周期</p><h2>训练安排</h2></div><span class="soft-tag">' +
        sessions.length + ' 次课</span></div><div class="day-list">' + dayCards + '</div></section>';
    } else if (ui.selectedWeek === 7) {
      schedule = '<section class="card quiet-card"><div class="quiet-icon">休</div><h3>春节休整</h3><p>2/5–2/11 放假，本周不排体能课。2/14 周日进入 W8 回归。</p></section>';
    } else {
      schedule = '<section class="card quiet-card"><div class="quiet-icon">⌁</div><h3>详细课表待编排</h3><p>这个阶段的大周期框架和负荷评分已经出来了，春训 / 夏训 / 赛前的每日课表还没有细化。当前可直接查看并训练的是 W1–W8 冬训 8 周。</p>' +
        '<button type="button" class="btn btn-primary btn-small" data-action="open-week" data-week="1">去看冬训 W1 →</button></section>';
    }

    const weightCta = L.WEEK_NUMBERS.includes(Number(ui.selectedWeek))
      ? '<button type="button" class="btn btn-primary btn-wide" data-action="go-weight" data-week="' + ui.selectedWeek + '">进入重量与自动递进 →</button>'
      : '';
    const weekTagHtml = weekTag ? '<span class="chip">' + esc(weekTag) + '</span>' : '';
    const titleNav = '<div class="week-top-nav"><button type="button" class="back-link" data-action="switch-tab" data-tab="macro">← 大周期</button>' +
      '<div class="week-arrows"><button type="button" class="round-arrow" aria-label="上一周" data-action="week-prev"' + (ui.selectedWeek <= 1 ? ' disabled' : '') + '>‹</button>' +
      '<span>W' + ui.selectedWeek + ' / 52</span><button type="button" class="round-arrow" aria-label="下一周" data-action="week-next"' +
      (ui.selectedWeek >= L.MACRO_WEEKS ? ' disabled' : '') + '>›</button></div></div>';

    const hero = titleNav +
      '<section class="week-hero" style="--phase-color:' + esc(phaseColor) + '"><p class="hero-kicker">小周期 · W' + ui.selectedWeek + '</p>' +
      '<div class="week-hero-main"><div><h2>第 ' + ui.selectedWeek + ' 周</h2><p class="week-hero-phase">' + esc(phase ? phase.name : '未归入阶段') +
      '</p><p class="week-hero-dates">' + esc(week.range) + '<span class="dot-sep">·</span>2026–27 大周期</p></div>' +
      weekTagHtml + '<div class="week-hero-number">W' + ui.selectedWeek + '</div></div></section>';

    const focusCard = phase
      ? '<section class="card week-focus-card" style="--phase-color:' + esc(phase.color) + '"><div class="card-head"><div><p class="section-kicker">本阶段重点</p><h2>' +
        esc(phase.name) + '</h2></div></div><p class="week-focus-text">' + esc(phase.focus) + '</p></section>'
      : '';
    const loadCard = '<section class="card week-load-card"><div class="card-head"><div><p class="section-kicker">本周负荷</p><h2>容量 × 强度</h2></div>' +
      '<span class="load-level-badge" style="background:' + esc(level.color) + '">' + esc(level.label) + ' · ' + score + '</span></div>' +
      '<div class="week-load-fields"><label><span>容量 <small>1–10</small></span><input type="number" inputmode="numeric" min="1" max="10" step="1" value="' +
      load.volume + '" data-change="week-volume" data-week="' + ui.selectedWeek + '" aria-label="第' + ui.selectedWeek + '周容量"></label>' +
      '<span class="times">×</span><label><span>强度 <small>1–10</small></span><input type="number" inputmode="numeric" min="1" max="10" step="1" value="' +
      load.intensity + '" data-change="week-intensity" data-week="' + ui.selectedWeek + '" aria-label="第' + ui.selectedWeek +
      '周强度"></label><div class="week-load-result"><span>负荷指数</span><strong>' + score + '</strong></div></div>' +
      '<p class="hint">负荷指数 = 容量 × 强度 ÷ 10；改评分会同步到“大周期”的负荷曲线。</p>' +
      (weightCta ? '<div class="week-load-cta">' + weightCta + '</div>' : '') + '</section>';

    return '<div class="view week-view">' + hero + focusCard + schedule + loadCard + '</div>';
  }

  function renderWeekDayStrip(sessions) {
    return '<div class="day-switch" aria-label="本小周期训练日">' + sessions.map(function (session) {
      const active = session.date === ui.selectedSession;
      return '<button type="button" class="day-switch-btn ' + (active ? 'active' : '') + '" data-action="select-session" data-date="' +
        session.date + '"><span>' + L.weekdayCN(session.date) + '</span><strong>' + esc(L.formatShort(session.date)) + '</strong></button>';
    }).join('') + '</div>';
  }

  function renderDay() {
    const session = getSelectedSession();
    if (!session) {
      const week = getMacroWeek(ui.selectedWeek);
      const phase = L.getMacroPhase(state, ui.selectedWeek);
      const message = ui.selectedWeek === 7
        ? '本周是春节休整（2/5–2/11），没有训练课。'
        : '这个阶段目前只有大周期框架，详细课表还没有编排。';
      return '<div class="view day-view"><div class="day-top-nav"><button type="button" class="back-link" data-action="switch-tab" data-tab="week">← 小周期 W' +
        ui.selectedWeek + '</button></div><section class="card quiet-card"><div class="quiet-icon">' + (ui.selectedWeek === 7 ? '休' : '⌁') +
        '</div><h3>W' + ui.selectedWeek + ' · ' + (phase ? esc(phase.shortName || phase.name) : '暂无详细课表') + '</h3><p>' + message +
        '</p><p class="hint">' + esc(week ? week.range : '') + '</p><div class="quiet-actions"><button type="button" class="btn btn-primary btn-small" data-action="open-week" data-week="1">去看冬训 W1 →</button>' +
        '<button type="button" class="btn btn-ghost btn-small" data-action="switch-tab" data-tab="macro">回到大周期</button></div></section></div>';
    }

    const template = L.getSessionTemplate(state, session);
    const totalSets = L.getSessionTotalSets(state, session);
    const group = getSelectedGroup();
    const members = L.getGroupAthletes(state, group.id);
    const rotation = L.getGroupRotation(state, group.id, template);
    const phase = L.getMacroPhase(state, session.weekIndex);
    const weekLoad = L.getWeeklyLoad(state, session.weekIndex);
    const score = L.getMacroLoadIndex(weekLoad.volume, weekLoad.intensity);
    const level = L.getLoadLevel(score);
    const weekSessions = getSessionsForWeek(session.weekIndex);
    const phaseColor = phase ? phase.color : '#647f98';
    const exerciseCount = (template.cycles || []).reduce(function (sum, cycle) {
      return sum + ((cycle.entries || []).length);
    }, 0);

    const stationHtml = rotation.map(function (cycleIndex, index) {
      const cycle = (template.cycles || [])[cycleIndex] || { entries: [] };
      const entries = cycle.entries || [];
      const cycleName = L.cycleLabel(cycleIndex);
      const tone = cycleTone(cycleIndex);
      const rows = entries.map(function (entry) {
        const loaded = entry.loadType && entry.loadType !== 'none';
        let weightTag = '';
        if (loaded) {
          const weight = L.getWeight(state, group.id, entry.ex, session.weekIndex);
          weightTag = '<button type="button" class="weight-tag ' + (weight === null ? 'pending' : '') +
            '" data-action="go-weight" data-week="' + session.weekIndex + '">' +
            (weight === null ? '重量待填' : formatKg(weight) + ' kg') + '</button>';
        }
        const loadTag = loaded ? '<span class="load-tag">' + esc(loadTypeLabel(entry.loadType)) + '</span>' : '';
        return '<div class="exercise-row"><div class="exercise-main"><div class="ex-name">' + esc(entry.name) + loadTag +
          '</div></div><div class="exercise-right"><span class="ex-reps">' + entry.sets + '组 × ' + esc(entry.reps) + '</span>' +
          weightTag + '</div></div>';
      }).join('');
      return '<section class="card station-card"><div class="station-head"><span class="station-badge" style="background:' +
        tone.bg + ';color:' + tone.fg + '">' + cycleName + '</span><div class="station-title">' + cycleName +
        ' 循环</div><span class="station-step">第' + (index + 1) + '循环</span></div><div class="exercise-list">' +
        (rows || '<div class="cycle-empty">这个循环还没有动作</div>') + '</div></section>';
    }).join('');

    const effectCard = '<section class="card day-effect" style="--phase-color:' + esc(phaseColor) + '">' +
      '<div class="effect-copy"><p class="section-kicker">今日训练效果</p><h2>' + esc(phase ? phase.name : '每日训练') + '</h2><p>' +
      esc(phase ? phase.focus : '按计划完成所有循环，按目标重量执行。') + '</p></div>' +
      '<div class="effect-load" style="background:' + esc(level.color) + '"><strong>' + esc(level.label) + '</strong><span>负荷 ' + score + '</span></div>' +
      '<div class="effect-grid"><div><strong>' + totalSets + '</strong><span>组 / 人</span></div><div><strong>' + exerciseCount +
      '</strong><span>个动作</span></div><div><strong>' + weekLoad.volume + ' / ' + weekLoad.intensity + '</strong><span>容量 / 强度</span></div>' +
      '</div></section>';

    const header = '<div class="day-top-nav"><button type="button" class="back-link" data-action="switch-tab" data-tab="week">← 小周期 W' +
      session.weekIndex + '</button><span class="soft-tag">每日训练</span></div>' +
      renderWeekDayStrip(weekSessions) +
      '<section class="day-hero" style="--phase-color:' + esc(phaseColor) + '"><div class="day-hero-date"><span>' + L.weekdayCN(session.date) +
      '</span><strong>' + L.parseISO(session.date).getDate() + '</strong><small>' + (L.parseISO(session.date).getMonth() + 1) + '月</small></div>' +
      '<div class="day-hero-main"><p class="hero-kicker">W' + session.weekIndex + ' · 每日训练</p><h2>' + esc(template.name) + '</h2><p>' +
      esc(template.description || '') + '</p></div></section>';

    return '<div class="view day-view">' + header + effectCard + groupTabsHtml() +
      '<div class="card group-card"><div class="group-title-row"><div><div class="group-title">' + esc(group.name) + ' · ' +
      members.length + ' 人</div><div class="group-meta">所有循环全做，完成一个循环再换下一个</div></div><span class="chip">' +
      esc(L.getPhaseForWeek(session.weekIndex) || (phase ? phase.shortName : '')) + '</span></div><div class="member-chips">' +
      members.map(function (athlete) { return '<span class="member-chip">' + esc(athlete.name) + '</span>'; }).join('') +
      '</div><div class="rotation-line"><span class="hint">轮转顺序</span>' + rotation.map(function (cycleIndex, index) {
        const tone = cycleTone(cycleIndex);
        return (index ? '<span class="arrow">→</span>' : '') + '<span class="rot-badge" style="background:' + tone.bg +
          ';color:' + tone.fg + '">' + L.cycleLabel(cycleIndex) + '</span>';
      }).join('') + '</div></div>' +
      stationHtml + '</div>';
  }

  function weightContext(groupId, exId, week) {
    const def = L.getExerciseDefinition(state, exId) || { loadType: 'none', increment: 0 };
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
    const next = L.advanceWeightByDef(def, prev);
    const type = def.loadType === 'kettlebell' ? '（下一档壶铃）' : '';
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
      const def = L.getExerciseDefinition(state, exId) || { name: exId, loadType: 'none' };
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
      return '<div class="weight-row"><div class="weight-row-top"><div><div class="weight-ex-name">' + esc(def.name) +
        '<span class="load-tag">' + esc(loadTypeLabel(def.loadType)) + '</span>' + (isManual ? '<span class="chip chip-accent">手动</span>' : '') +
        '</div><div class="weight-meta">' + esc(reps) + '</div></div><div class="weight-input-wrap"><input class="weight-input" type="number" inputmode="decimal" step="0.5" min="0" placeholder="' +
        (week === 1 ? '填' : '自动') + '" value="' + (weight === null ? '' : formatKg(weight)) + '" data-change="weight" data-group="' +
        esc(group.id) + '" data-ex="' + exId + '" data-week="' + week + '" aria-label="' + esc(def.name) + ' 第' + week + '周重量"><span class="weight-unit">kg</span></div></div>' +
        '<div class="weight-row-bottom"><span class="weight-context">' + esc(context) + '</span><span class="weight-actions">' +
        resetButton + metButton + '</span></div></div>';
    }).join('');

    const missingHtml = missing > 0
      ? '<div class="weight-note" style="margin-top:8px"><span class="chip chip-accent">还差 ' + missing + ' 项起始重量</span>' +
        (week !== 1 ? '<button type="button" class="text-btn" data-action="select-week" data-week="1">去 W1 填写</button>' : '<span>在 W1 逐个填入</span>') + '</div>'
      : '';

    return '<div class="view weights-view">' +
      '<div class="week-top-nav"><button type="button" class="back-link" data-action="week-overview">← 返回小周期 W' + week +
      '</button><span class="soft-tag">按组统一重量</span></div>' +
      '<section class="card weight-hero"><p class="section-kicker">W1–W8</p><h2>重量与自动递进</h2>' +
      '<p>W1 填起始重量；每周按“达标才加”自动算。默认达标，未达标再点一下。任何一周都能手动改，改完会作为后面几周的起点。</p>' +
      '<p class="weight-rules">壶铃档位 5 / 8 / 10 / 15 / 20 kg · 杠铃片最小 1.25 kg · 下肢杠铃 +5 kg、上肢杠铃 +2.5 kg</p>' + missingHtml + '</section>' +
      weekTabsHtml() + groupTabsHtml() +
      (used.length ? '<div class="card weight-list-card">' + rows + '</div>'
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
      '<p>只看测试日成绩：起点、最近一次和变化。训练完成情况不再记录。</p>' +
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

  function assignedDaysLabel(tid) {
    return L.TRAINING_DAYS.filter(function (weekday) {
      return state.templateAssignments && state.templateAssignments[weekday] === tid;
    }).map(function (weekday) { return L.WEEKDAYS[weekday]; }).join('/');
  }

  function renderSettings() {
    const groupRows = state.groups.map(function (g, index) {
      const count = L.getGroupAthletes(state, g.id).length;
      return '<div class="group-edit-row"><span class="group-index">' + (index + 1) + '</span>' +
        '<input class="text-input" type="text" value="' + esc(g.name) + '" data-change="group-name" data-group="' + esc(g.id) +
        '" aria-label="分组名称"><span class="group-count">' + count + ' 人</span>' +
        '<button type="button" class="row-remove" data-action="remove-group" data-group="' + esc(g.id) + '" aria-label="删除分组 ' +
        esc(g.name) + '" title="' + (count > 0 ? '先把这个组的队员移到其他组' : '删除分组') + '"' +
        (state.groups.length <= 1 ? ' disabled' : '') + '>×</button></div>';
    }).join('');

    const rosterRows = state.roster.map(function (athlete) {
      const groupOptions = state.groups.map(function (g) {
        return '<option value="' + esc(g.id) + '"' + (athlete.group === g.id ? ' selected' : '') + '>' + esc(g.name) + '</option>';
      }).join('');
      return '<div class="roster-row"><input class="text-input" type="text" value="' + esc(athlete.name) +
        '" data-change="athlete-name" data-athlete="' + esc(athlete.id) + '" aria-label="队员姓名"><select class="select" data-change="athlete-group" data-athlete="' +
        esc(athlete.id) + '" aria-label="分组">' + groupOptions + '</select><button type="button" class="row-remove" data-action="remove-athlete" data-athlete="' +
        esc(athlete.id) + '" aria-label="删除队员 ' + esc(athlete.name) + '" title="删除队员">×</button></div>';
    }).join('');

    const templateOrder = L.getTemplateOrder(state);
    const assignmentRows = L.TRAINING_DAYS.map(function (weekday) {
      const current = state.templateAssignments && state.templateAssignments[weekday];
      const options = templateOrder.map(function (tid) {
        return '<option value="' + esc(tid) + '"' + (current === tid ? ' selected' : '') + '>' + esc(state.templates[tid].name) + '</option>';
      }).join('');
      return '<label class="day-assign-row"><span>' + L.WEEKDAYS[weekday] + '</span><select class="select" data-change="template-assignment" data-weekday="' +
        weekday + '" aria-label="' + L.WEEKDAYS[weekday] + '使用的模板">' + options + '</select></label>';
    }).join('');

    const templateBlocks = templateOrder.map(function (tid) {
      const template = state.templates[tid];
      if (!template) return '';
      const assignedDays = assignedDaysLabel(tid);
      const totalActions = (template.cycles || []).reduce(function (sum, cycle) { return sum + (cycle.entries || []).length; }, 0);
      const totalSets = (template.cycles || []).reduce(function (sum, cycle) {
        return sum + (cycle.entries || []).reduce(function (inner, entry) { return inner + (Number(entry.sets) || 0); }, 0);
      }, 0);
      const cycleBlocks = (template.cycles || []).map(function (cycle, cycleIndex) {
        const entries = cycle.entries || [];
        const cycleName = L.cycleLabel(cycleIndex);
        const tone = cycleTone(cycleIndex);
        const rows = entries.map(function (entry, index) {
          const loadOptions = L.LOAD_TYPES.map(function (type) {
            return '<option value="' + esc(type.key) + '"' + (entry.loadType === type.key ? ' selected' : '') + '>' + esc(type.label) + '</option>';
          }).join('');
          return '<div class="ts-row">' +
            '<input class="text-input ts-name" type="text" value="' + esc(entry.name) + '" placeholder="动作名称" data-change="action-name" data-tid="' +
            esc(tid) + '" data-cycle="' + cycleIndex + '" data-index="' + index + '" aria-label="' + cycleName + '循环动作' + (index + 1) + '名称">' +
            '<input class="text-input ts-reps" type="text" value="' + esc(entry.reps) + '" data-change="action-reps" data-tid="' + esc(tid) +
            '" data-cycle="' + cycleIndex + '" data-index="' + index + '" aria-label="' + cycleName + '循环动作' + (index + 1) + '次数">' +
            '<button type="button" class="row-remove ts-remove" data-action="remove-entry" data-tid="' + esc(tid) + '" data-cycle="' + cycleIndex +
            '" data-index="' + index + '" aria-label="删除动作 ' + esc(entry.name) + '" title="删除动作">×</button>' +
            '<select class="select ts-load" data-change="action-load" data-tid="' + esc(tid) + '" data-cycle="' + cycleIndex +
            '" data-index="' + index + '" aria-label="' + cycleName + '循环动作' + (index + 1) + '负重规则">' + loadOptions + '</select>' +
            '</div>';
        }).join('');
        return '<section class="cycle-block" style="--cycle-bg:' + tone.bg + ';--cycle-fg:' + tone.fg + '">' +
          '<div class="cycle-head"><div class="cycle-title"><span class="cycle-badge">' + cycleName + '</span><div><strong>' + cycleName +
          ' 循环</strong><small>' + entries.length + ' 个动作</small></div></div>' +
          '<button type="button" class="text-btn cycle-remove" data-action="remove-cycle" data-tid="' + esc(tid) + '" data-cycle="' + cycleIndex +
          '"' + ((template.cycles || []).length <= 1 ? ' disabled' : '') + '>删除循环</button></div>' +
          '<div class="cycle-entries">' + (rows || '<div class="cycle-empty">这个循环还没有动作，点下面的按钮添加。</div>') + '</div>' +
          '<button type="button" class="btn btn-ghost btn-small add-entry-btn" data-action="add-entry" data-tid="' + esc(tid) +
          '" data-cycle="' + cycleIndex + '">＋ 添加动作</button></section>';
      }).join('');
      const canDelete = templateOrder.length > 1 && !assignedDays;
      return '<details class="template-collapse" data-detail-key="template:' + esc(tid) + '"' + openAttribute('template:' + tid) +
        '><summary><span>' + esc(template.name) + '</span><span class="template-collapse-note">' + esc(assignedDays || '未分配') +
        '</span></summary><div class="template-body">' +
        '<div class="template-meta-fields"><label class="field-label">模板名称<input class="text-input" type="text" value="' + esc(template.name) +
        '" data-change="template-title" data-tid="' + esc(tid) + '"></label><label class="field-label">说明<input class="text-input" type="text" value="' +
        esc(template.description || '') + '" data-change="template-description" data-tid="' + esc(tid) + '"></label></div>' +
        '<p class="template-meta-line">' + (template.cycles || []).length + ' 个循环 · ' + totalActions + ' 个动作 · 共 ' + totalSets + ' 组 / 人</p>' +
        '<div class="cycle-list">' + cycleBlocks + '</div>' +
        '<div class="template-footer-actions"><button type="button" class="btn btn-ghost btn-small" data-action="add-cycle" data-tid="' + esc(tid) +
        '">＋ 添加循环</button><button type="button" class="btn btn-danger btn-small" data-action="remove-template" data-tid="' + esc(tid) + '"' +
        (canDelete ? '' : ' disabled') + ' title="' + (assignedDays ? '先到每日课型里把这一天改用别的模板' : (templateOrder.length <= 1 ? '至少保留一个模板' : '删除模板')) +
        '">删除模板</button></div></div></details>';
    }).join('');

    const phaseBlocks = state.macro.phases.map(function (phase) {
      return '<details class="phase-edit-block" data-detail-key="phase:' + esc(phase.id) + '" style="--phase-color:' + esc(phase.color) + '"' +
        openAttribute('phase:' + phase.id) + '><summary><span class="phase-dot"></span><span class="phase-edit-title">' +
        esc(phase.name) + '</span><span class="summary-sub">W' + phase.startWeek + '–W' + phase.endWeek + '</span></summary>' +
        '<div class="phase-edit-body">' +
        '<label class="field-label">阶段名称<input class="text-input" type="text" value="' + esc(phase.name) + '" data-change="macro-phase-name" data-phase="' +
        esc(phase.id) + '"></label>' +
        '<div class="phase-week-edit"><label class="field-label">开始周<input class="text-input" type="number" min="1" max="52" step="1" value="' +
        phase.startWeek + '" data-change="macro-phase-start" data-phase="' + esc(phase.id) + '"></label><label class="field-label">结束周<input class="text-input" type="number" min="1" max="52" step="1" value="' +
        phase.endWeek + '" data-change="macro-phase-end" data-phase="' + esc(phase.id) + '"></label></div>' +
        '<label class="field-label">阶段重点<textarea class="text-input textarea" rows="2" data-change="macro-phase-focus" data-phase="' + esc(phase.id) + '">' +
        esc(phase.focus) + '</textarea></label></div></details>';
    }).join('');

    const eventBlocks = (state.macro.events || []).map(function (event) {
      return '<div class="event-edit-block"><label class="field-label">比赛名称<input class="text-input" type="text" value="' + esc(event.name) +
        '" data-change="macro-event-name" data-event="' + esc(event.id) + '"></label><div class="phase-week-edit"><label class="field-label">所在周<input class="text-input" type="number" min="1" max="52" step="1" value="' +
        event.week + '" data-change="macro-event-week" data-event="' + esc(event.id) + '"></label><label class="field-label">日期（可空）<input class="text-input" type="date" value="' +
        esc(event.date || '') + '" data-change="macro-event-date" data-event="' + esc(event.id) + '"></label></div></div>';
    }).join('');

    const minCycles = Math.min.apply(null, templateOrder.map(function (tid) { return (state.templates[tid].cycles || []).length; }));
    const rotationWarning = templateOrder.length && state.groups.length > minCycles
      ? '<p class="template-warning">现在有 ' + state.groups.length + ' 个组，有的模板只有 ' + minCycles + ' 个循环。轮转按分组顺序自动错开，组数多于循环数时会有多组在同一循环。</p>'
      : '';

    return '<div class="view settings-view">' +
      '<section class="settings-intro"><p class="section-kicker">设置</p><h2>训练设置</h2><p>名单、分队、训练模板和大周期阶段都可以在手机上直接改。</p></section>' +
      '<details class="card settings-section" data-detail-key="settings:people"' + openAttribute('settings:people') + '><summary>队员与分组<span class="summary-sub">' + state.roster.length + ' 人 · ' + state.groups.length + ' 组</span></summary>' +
      '<div class="settings-body"><p class="settings-note">分组名称可以直接改；点“添加分组”加新组，点“添加队员”加新队员（先放进第一个组，右边的下拉可以改组）。轮转按分组顺序自动错开，不再单独设置起始站。</p>' +
      '<div class="settings-subsection-head"><span>分组</span><button type="button" class="btn btn-ghost btn-small" data-action="add-group">＋ 添加分组</button></div>' +
      '<div class="group-edit-list">' + groupRows + '</div>' +
      '<div class="settings-subsection-head roster-subhead"><span>队员</span><button type="button" class="btn btn-ghost btn-small" data-action="add-athlete">＋ 添加队员</button></div>' +
      '<div class="roster-list">' + rosterRows + '</div></div></details>' +
      '<details class="card settings-section" data-detail-key="settings:templates"' + openAttribute('settings:templates') + '><summary>训练模板<span class="summary-sub">' + templateOrder.length + ' 个模板 · 可增删循环</span></summary>' +
      '<div class="settings-body"><p class="settings-note">每个模板可以改名称、添加或减少循环，每个循环里可以添加或减少动作。动作名称直接输入，负重规则用于自动算重量。每个模板至少保留一个循环，整个应用至少保留一个模板。</p>' +
      '<div class="template-assignment-panel"><div class="settings-subtitle">每日课型</div><div class="day-assign-list">' + assignmentRows + '</div>' +
      '<p class="settings-note">给周日、周二、周四各选一个训练模板。新增模板后在这里选用。</p></div>' +
      '<div class="template-toolbar"><button type="button" class="btn btn-ghost btn-small" data-action="add-template">＋ 新建训练模板</button></div>' +
      rotationWarning + templateBlocks + '</div></details>' +
      '<details class="card settings-section" data-detail-key="settings:macro"' + openAttribute('settings:macro') + '><summary>大周期阶段<span class="summary-sub">2026–27 · 52 周</span></summary>' +
      '<div class="settings-body"><p class="settings-note">这里是按大周期表先排的 2026–27 草稿，可改阶段名称、起止周和重点；改完回到“大周期”查看。大周期色带会按阶段颜色显示。</p>' +
      phaseBlocks + '<div class="settings-subtitle">比赛日</div>' + (eventBlocks || '<p class="hint">没有比赛标记</p>') +
      '<div class="data-actions" style="margin-top:12px"><button type="button" class="btn btn-ghost btn-small" data-action="reset-macro">恢复默认大周期</button></div></div></details>' +
      '<section class="card settings-data"><div class="card-head"><div><p class="section-kicker">数据与备份</p><h2>数据只在这台手机</h2></div></div>' +
      '<p class="settings-note">数据保存在本机浏览器，不会上传服务器。升级、换机或清理浏览器前，记得导出备份。</p>' +
      '<div class="data-actions"><button type="button" class="btn btn-primary btn-wide" data-action="export">导出备份</button>' +
      '<label class="btn btn-ghost import-label">导入备份<input type="file" accept="application/json,.json" data-change="import-file"></label>' +
      '<button type="button" class="btn btn-ghost" data-action="demo">填入演示数据</button>' +
      '<button type="button" class="btn btn-danger" data-action="reset">重置全部</button></div></section>' +
      '<div class="about-card"><strong>冬训工作台 v0.4</strong><br>2026–27 大周期 · 52 周 · 队员和分组可增改 · 模板/循环/动作可增删。<br>效果 KPI：深蹲、卧推、CMJ、硬拉，只看测试日结果。训练记录和完成度不再记录；动作名称可自由输入，大周期、小周期、每日训练和重量递进都可以在手机上查看。</div>' +
      '</div>';
  }

  function nextId(prefix, ids) {
    let n = 1;
    while (ids.indexOf(prefix + n) !== -1) n++;
    return prefix + n;
  }

  function uniqueName(base, names) {
    if (names.indexOf(base) === -1) return base;
    let n = 2;
    while (names.indexOf(base + ' ' + n) !== -1) n++;
    return base + ' ' + n;
  }

  function allExerciseKeys() {
    const keys = new Set();
    L.getTemplateOrder(state).forEach(function (tid) {
      const template = state.templates[tid];
      (template.cycles || []).forEach(function (cycle) {
        (cycle.entries || []).forEach(function (entry) { keys.add(entry.ex); });
      });
    });
    return keys;
  }

  function newExerciseEntry() {
    const used = allExerciseKeys();
    let key;
    do {
      key = 'custom-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
    } while (used.has(key));
    return { ex: key, name: '新动作', sets: 4, reps: '8–10', loadType: 'none', increment: 0 };
  }

  function deleteAthleteReferences(athleteId) {
    if (state.tests) {
      Object.keys(state.tests).forEach(function (date) {
        const test = state.tests[date];
        if (!test || !test.values) return;
        delete test.values[athleteId];
        if (!Object.keys(test.values).length) delete state.tests[date];
      });
    }
    if (state.goals) delete state.goals[athleteId];
    if (state.logs) {
      Object.keys(state.logs).forEach(function (date) {
        if (state.logs[date]) delete state.logs[date][athleteId];
      });
    }
  }

  function deleteGroupReferences(groupId) {
    if (!state.weights) return;
    Object.keys(state.weights).forEach(function (key) {
      if (key.indexOf(groupId + '|') === 0) delete state.weights[key];
    });
  }

  function templateEntryAt(tid, cycleIndex, entryIndex) {
    const template = state.templates[tid];
    const cycle = template && template.cycles && template.cycles[Number(cycleIndex)];
    const entry = cycle && cycle.entries && cycle.entries[Number(entryIndex)];
    return entry ? { template: template, cycle: cycle, entry: entry } : null;
  }

  function handleClick(event) {
    const el = event.target.closest('[data-action]');
    if (!el) return;
    const action = el.dataset.action;

    if (action === 'switch-tab') {
      const next = el.dataset.tab;
      if (next) {
        if (next === 'kpi') ui.kpiMode = 'overview';
        if (next === 'week') ui.weekMode = 'overview';
        ui.tab = next;
        render();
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
      ui.tab = 'day';
      render();
      return;
    }

    if (action === 'open-day') {
      const date = el.dataset.date;
      const session = L.SESSIONS.find(function (s) { return s.date === date; });
      if (!session) return;
      ui.selectedSession = date;
      ui.selectedWeek = session.weekIndex;
      ui.tab = 'day';
      render();
      return;
    }

    if (action === 'open-week') {
      const week = Number(el.dataset.week);
      if (!Number.isFinite(week) || week < 1 || week > L.MACRO_WEEKS) return;
      ui.selectedWeek = week;
      const sessions = getSessionsForWeek(week);
      ui.selectedSession = sessions.length ? sessions[0].date : null;
      ui.weekMode = 'overview';
      ui.tab = 'week';
      render();
      return;
    }

    if (action === 'week-prev' || action === 'week-next') {
      const next = Number(ui.selectedWeek) + (action === 'week-next' ? 1 : -1);
      if (next < 1 || next > L.MACRO_WEEKS) return;
      ui.selectedWeek = next;
      const sessions = getSessionsForWeek(next);
      ui.selectedSession = sessions.length ? sessions[0].date : null;
      ui.weekMode = 'overview';
      render();
      return;
    }

    if (action === 'week-overview') {
      ui.weekMode = 'overview';
      ui.tab = 'week';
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
      ui.weekMode = 'weights';
      ui.tab = 'week';
      render();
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

    if (action === 'add-athlete') {
      const id = nextId('p', state.roster.map(function (athlete) { return athlete.id; }));
      const name = uniqueName('新队员', state.roster.map(function (athlete) { return athlete.name; }));
      state.roster.push({ id: id, name: name, group: state.groups[0].id });
      saveState();
      render({ keepScroll: true });
      showToast('已添加队员，可在下面改名字和分组');
      return;
    }

    if (action === 'remove-athlete') {
      const athlete = state.roster.find(function (item) { return item.id === el.dataset.athlete; });
      if (!athlete) return;
      if (!window.confirm('删除队员「' + athlete.name + '」？这个队员的测试和目标也会删除。')) return;
      state.roster = state.roster.filter(function (item) { return item.id !== athlete.id; });
      deleteAthleteReferences(athlete.id);
      saveState();
      render({ keepScroll: true });
      showToast('已删除队员');
      return;
    }

    if (action === 'add-group') {
      const id = nextId('g', state.groups.map(function (group) { return group.id; }));
      const name = uniqueName('新分组', state.groups.map(function (group) { return group.name; }));
      state.groups.push({ id: id, name: name });
      saveState();
      render({ keepScroll: true });
      showToast('已添加分组');
      return;
    }

    if (action === 'remove-group') {
      const groupId = el.dataset.group;
      const group = L.getGroup(state, groupId);
      if (!group) return;
      if (state.groups.length <= 1) {
        showToast('至少保留一个分组');
        return;
      }
      const count = L.getGroupAthletes(state, groupId).length;
      if (count > 0) {
        showToast('这个组还有 ' + count + ' 名队员，先把他们改到别的组');
        return;
      }
      if (!window.confirm('删除分组「' + group.name + '」？')) return;
      state.groups = state.groups.filter(function (item) { return item.id !== groupId; });
      deleteGroupReferences(groupId);
      saveState();
      render({ keepScroll: true });
      showToast('已删除分组');
      return;
    }

    if (action === 'add-template') {
      const templateOrder = L.getTemplateOrder(state);
      const id = nextId('tpl-', templateOrder);
      const name = uniqueName('新模板', templateOrder.map(function (tid) { return state.templates[tid].name; }));
      state.templates[id] = {
        id: id,
        name: name,
        description: '',
        cycles: [{ entries: [newExerciseEntry()] }]
      };
      saveState();
      render({ keepScroll: true, openDetail: 'template:' + id });
      showToast('已新建训练模板，记得选它用于哪一天');
      return;
    }

    if (action === 'remove-template') {
      const tid = el.dataset.tid;
      const template = state.templates[tid];
      if (!template) return;
      if (L.getTemplateOrder(state).length <= 1) {
        showToast('至少保留一个训练模板');
        return;
      }
      if (assignedDaysLabel(tid)) {
        showToast('这个模板正用于训练日，先到“每日课型”换掉');
        return;
      }
      if (!window.confirm('删除训练模板「' + template.name + '」？里面的循环和动作也会删除。')) return;
      delete state.templates[tid];
      ui.openDetails.delete('template:' + tid);
      saveState();
      render({ keepScroll: true });
      showToast('已删除训练模板');
      return;
    }

    if (action === 'add-cycle') {
      const template = state.templates[el.dataset.tid];
      if (!template) return;
      template.cycles = template.cycles || [];
      template.cycles.push({ entries: [newExerciseEntry()] });
      saveState();
      render({ keepScroll: true });
      showToast('已添加循环');
      return;
    }

    if (action === 'remove-cycle') {
      const template = state.templates[el.dataset.tid];
      const cycleIndex = Number(el.dataset.cycle);
      if (!template || !template.cycles || !template.cycles[cycleIndex]) return;
      if (template.cycles.length <= 1) {
        showToast('每个模板至少保留一个循环');
        return;
      }
      const entryCount = (template.cycles[cycleIndex].entries || []).length;
      if (!window.confirm('删除「' + L.cycleLabel(cycleIndex) + ' 循环」和里面的 ' + entryCount + ' 个动作？')) return;
      template.cycles.splice(cycleIndex, 1);
      saveState();
      render({ keepScroll: true });
      showToast('已删除循环');
      return;
    }

    if (action === 'add-entry') {
      const template = state.templates[el.dataset.tid];
      const cycle = template && template.cycles && template.cycles[Number(el.dataset.cycle)];
      if (!cycle) return;
      cycle.entries = cycle.entries || [];
      cycle.entries.push(newExerciseEntry());
      saveState();
      render({ keepScroll: true });
      return;
    }

    if (action === 'remove-entry') {
      const template = state.templates[el.dataset.tid];
      const cycle = template && template.cycles && template.cycles[Number(el.dataset.cycle)];
      const entryIndex = Number(el.dataset.index);
      const entry = cycle && cycle.entries && cycle.entries[entryIndex];
      if (!entry) return;
      if (!window.confirm('删除动作「' + entry.name + '」？')) return;
      cycle.entries.splice(entryIndex, 1);
      saveState();
      render({ keepScroll: true });
      showToast('已删除动作');
      return;
    }

    if (action === 'export') {
      exportBackup();
      return;
    }

    if (action === 'reset-macro') {
      if (!window.confirm('恢复默认大周期阶段和默认负荷评分？名单、模板、重量和 KPI 不受影响。')) return;
      state.macro = L.createDefaultMacro();
      saveState();
      render({ keepScroll: true });
      showToast('大周期已恢复默认草稿');
      return;
    }

    if (action === 'demo') {
      if (!window.confirm('填入演示数据会覆盖当前的重量、测试成绩和目标，名单、模板和大周期保留。继续？')) return;
      state = L.fillDemo(state);
      ui.selectedSession = L.getInitialSession(new Date());
      ui.selectedWeek = ui.selectedSession ? L.getSelectedWeekFromDate(ui.selectedSession) : 1;
      ui.kpiMode = 'overview';
      ui.kpiGroup = 'all';
      ui.testMetric = 'squat';
      ui.weekMode = 'overview';
      ui.tab = 'macro';
      saveState();
      render();
      showToast('演示数据已填入');
      return;
    }

    if (action === 'reset') {
      if (!window.confirm('重置全部会清空名单、模板、重量、测试成绩、目标和自定义的大周期，回到默认初始状态。继续？')) return;
      state = L.createDefaultState();
      ui.selectedSession = L.getInitialSession(new Date());
      ui.selectedWeek = ui.selectedSession ? L.getSelectedWeekFromDate(ui.selectedSession) : 1;
      ui.selectedGroup = state.groups[0].id;
      ui.kpiMode = 'overview';
      ui.kpiGroup = 'all';
      ui.testMetric = 'squat';
      ui.testDate = null;
      ui.weekMode = 'overview';
      ui.tab = 'macro';
      saveState();
      render();
      showToast('已重置');
    }
  }

  function handleChange(event) {
    const el = event.target;
    const change = el.dataset.change;
    if (!change) return;

    if (change === 'week-volume' || change === 'week-intensity') {
      const week = Number(el.dataset.week);
      if (!week || week < 1 || week > L.MACRO_WEEKS) return;
      const current = L.getWeeklyLoad(state, week);
      const value = Math.max(1, Math.min(10, Math.round(Number(el.value) || 1)));
      if (!state.macro.weeklyLoad) state.macro.weeklyLoad = {};
      state.macro.weeklyLoad[week] = {
        volume: change === 'week-volume' ? value : current.volume,
        intensity: change === 'week-intensity' ? value : current.intensity
      };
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

    if (change === 'athlete-name') {
      const athlete = state.roster.find(function (a) { return a.id === el.dataset.athlete; });
      if (!athlete) return;
      const name = String(el.value || '').trim();
      if (!name) {
        el.value = athlete.name;
        showToast('队员姓名不能为空');
        return;
      }
      athlete.name = name;
      saveState();
      return;
    }

    if (change === 'athlete-group') {
      const athlete = state.roster.find(function (a) { return a.id === el.dataset.athlete; });
      if (athlete && L.getGroup(state, el.value)) athlete.group = el.value;
      saveState();
      render({ keepScroll: true });
      return;
    }

    if (change === 'group-name') {
      const group = L.getGroup(state, el.dataset.group);
      if (!group) return;
      const name = String(el.value || '').trim();
      if (!name) {
        el.value = group.name;
        showToast('分组名称不能为空');
        return;
      }
      group.name = name;
      document.querySelectorAll('.roster-row select option').forEach(function (option) {
        if (option.value === group.id) option.textContent = name;
      });
      saveState();
      return;
    }

    if (change === 'template-title') {
      const template = state.templates[el.dataset.tid];
      if (!template) return;
      const name = String(el.value || '').trim();
      if (!name) {
        el.value = template.name;
        showToast('模板名称不能为空');
        return;
      }
      template.name = name;
      document.querySelectorAll('details.template-collapse').forEach(function (details) {
        if (details.dataset.detailKey !== 'template:' + template.id) return;
        const firstSpan = details.querySelector('summary span');
        if (firstSpan) firstSpan.textContent = name;
      });
      document.querySelectorAll('.day-assign-list select option').forEach(function (option) {
        if (option.value === template.id) option.textContent = name;
      });
      saveState();
      return;
    }

    if (change === 'template-description') {
      const template = state.templates[el.dataset.tid];
      if (template) template.description = String(el.value || '').trim();
      saveState();
      return;
    }

    if (change === 'template-assignment') {
      const weekday = Number(el.dataset.weekday);
      if (!state.templateAssignments) state.templateAssignments = {};
      if (L.TRAINING_DAYS.indexOf(weekday) === -1 || !state.templates[el.value]) return;
      state.templateAssignments[weekday] = el.value;
      saveState();
      render({ keepScroll: true });
      return;
    }

    if (change === 'action-name') {
      const found = templateEntryAt(el.dataset.tid, el.dataset.cycle, el.dataset.index);
      if (!found) return;
      const name = String(el.value || '').trim();
      if (!name) {
        el.value = found.entry.name;
        showToast('动作名称不能为空');
        return;
      }
      found.entry.name = name;
      saveState();
      return;
    }

    if (change === 'action-reps') {
      const found = templateEntryAt(el.dataset.tid, el.dataset.cycle, el.dataset.index);
      if (!found) return;
      const reps = String(el.value || '').trim();
      if (!reps) {
        el.value = found.entry.reps;
        showToast('组次不能为空');
        return;
      }
      found.entry.reps = reps;
      saveState();
      return;
    }

    if (change === 'action-load') {
      const found = templateEntryAt(el.dataset.tid, el.dataset.cycle, el.dataset.index);
      if (!found) return;
      if (!L.LOAD_TYPES.some(function (type) { return type.key === el.value; })) return;
      const increment = el.value === 'barbellLower' ? 5 : (el.value === 'barbellUpper' ? 2.5 : 0);
      // The same exercise can appear in several templates or cycles. Its loading
      // rule applies everywhere, so keep matching entries consistent.
      L.getTemplateOrder(state).forEach(function (tid) {
        const template = state.templates[tid];
        if (!template) return;
        (template.cycles || []).forEach(function (cycle) {
          (cycle.entries || []).forEach(function (item) {
            if (item.ex === found.entry.ex) {
              item.loadType = el.value;
              item.increment = increment;
            }
          });
        });
      });
      saveState();
      return;
    }

    if (change === 'macro-phase-name' || change === 'macro-phase-focus' || change === 'macro-phase-start' || change === 'macro-phase-end') {
      const phase = state.macro.phases.find(function (item) { return item.id === el.dataset.phase; });
      if (!phase) return;
      if (change === 'macro-phase-name') {
        const name = String(el.value || '').trim();
        if (!name) {
          el.value = phase.name;
          showToast('阶段名称不能为空');
          return;
        }
        phase.name = name;
        phase.shortName = name.split(/[·\-—–]/)[0].trim().slice(0, 4) || '阶段';
        const title = document.querySelector('[data-change="macro-phase-name"][data-phase="' + phase.id + '"]');
        const block = title && title.closest('.phase-edit-block');
        const summaryTitle = block && block.querySelector('.phase-edit-title');
        if (summaryTitle) summaryTitle.textContent = name;
      } else if (change === 'macro-phase-focus') {
        phase.focus = String(el.value || '').trim();
      } else {
        const week = Math.max(1, Math.min(L.MACRO_WEEKS, Math.round(Number(el.value) || 1)));
        el.value = week;
        if (change === 'macro-phase-start') {
          phase.startWeek = week;
          if (phase.endWeek < week) {
            phase.endWeek = week;
            const endInput = document.querySelector('[data-change="macro-phase-end"][data-phase="' + phase.id + '"]');
            if (endInput) endInput.value = week;
          }
        } else {
          phase.endWeek = week;
          if (phase.startWeek > week) {
            phase.startWeek = week;
            const startInput = document.querySelector('[data-change="macro-phase-start"][data-phase="' + phase.id + '"]');
            if (startInput) startInput.value = week;
          }
        }
      }
      const phaseBlock = el.closest('.phase-edit-block');
      const sub = phaseBlock && phaseBlock.querySelector('.summary-sub');
      if (sub) sub.textContent = 'W' + phase.startWeek + '–W' + phase.endWeek;
      saveState();
      return;
    }

    if (change === 'macro-event-name' || change === 'macro-event-week' || change === 'macro-event-date') {
      const event = (state.macro.events || []).find(function (item) { return item.id === el.dataset.event; });
      if (!event) return;
      if (change === 'macro-event-name') {
        const name = String(el.value || '').trim();
        if (name) event.name = name;
      } else if (change === 'macro-event-week') {
        event.week = Math.max(1, Math.min(L.MACRO_WEEKS, Math.round(Number(el.value) || 1)));
        el.value = event.week;
      } else {
        event.date = el.value ? String(el.value) : null;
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
        ui.selectedWeek = ui.selectedSession ? L.getSelectedWeekFromDate(ui.selectedSession) : 1;
        ui.selectedGroup = state.groups[0].id;
        ui.kpiMode = 'overview';
        ui.kpiGroup = 'all';
        ui.testDate = null;
        ui.testMetric = 'squat';
        ui.weekMode = 'overview';
        ui.tab = 'macro';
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
      ui.selectedWeek = ui.selectedSession ? L.getSelectedWeekFromDate(ui.selectedSession) : 1;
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
