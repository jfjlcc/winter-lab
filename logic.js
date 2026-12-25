(function (global) {
  'use strict';

  const START_DATE = '2026-12-27';
  const END_DATE = '2027-02-20';
  const MACRO_START_DATE = '2026-12-27';
  const MACRO_END_DATE = '2027-12-25';
  const MACRO_WEEKS = 52;
  const HOLIDAY_START = '2027-02-05';
  const HOLIDAY_END = '2027-02-11';
  const TRAINING_DAYS = [0, 2, 4]; // Sunday, Tuesday, Thursday
  const KETTLEBELL_SIZES = [5, 8, 10, 15, 20];
  const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const STATIONS = ['A', 'B', 'C', 'D'];
  const TEMPLATE_ORDER = ['base', 'trapbar', 'pushup'];
  const DEFAULT_TEMPLATE_ASSIGNMENTS = { 0: 'base', 2: 'trapbar', 4: 'pushup' };
  const WEEK_NUMBERS = [1, 2, 3, 4, 5, 6, 8];
  const KPI_METRICS = [
    { key: 'squat', label: '深蹲', shortLabel: '深蹲', unit: 'kg' },
    { key: 'bench', label: '卧推', shortLabel: '卧推', unit: 'kg' },
    { key: 'cmj', label: 'CMJ', shortLabel: 'CMJ', unit: 'cm' },
    { key: 'deadlift', label: '六角杠铃硬拉', shortLabel: '硬拉', unit: 'kg' }
  ];

  const LOAD_TYPES = [
    { key: 'none', label: '自重 / 不计重量', shortLabel: '自重' },
    { key: 'barbellLower', label: '杠铃 · 下肢（+5 kg）', shortLabel: '杠铃' },
    { key: 'barbellUpper', label: '杠铃 · 上肢（+2.5 kg）', shortLabel: '杠铃' },
    { key: 'kettlebell', label: '壶铃（下一档加重）', shortLabel: '壶铃' }
  ];

  const LOAD_LEVELS = [
    { key: 'high', label: '高', min: 8, color: '#d8574d' },
    { key: 'midHigh', label: '中高', min: 6.5, color: '#e39a45' },
    { key: 'mid', label: '中', min: 5, color: '#67a86b' },
    { key: 'midLow', label: '中低', min: 3.5, color: '#2f9b8d' },
    { key: 'low', label: '低', min: 0, color: '#6f9bc4' }
  ];

  const EXERCISES = {
    squat: { name: '深蹲', loaded: true, loadType: 'barbellLower', increment: 5 },
    trapbar: { name: '六角杠铃硬拉', loaded: true, loadType: 'barbellLower', increment: 5 },
    bench: { name: '卧推', loaded: true, loadType: 'barbellUpper', increment: 2.5 },
    bulgarian: { name: '保加利亚蹲', loaded: true, loadType: 'kettlebell', increment: 0 },
    ohp: { name: '推举', loaded: true, loadType: 'kettlebell', increment: 0 },
    lateral: { name: '侧平举', loaded: true, loadType: 'kettlebell', increment: 0 },
    twist: { name: '俄罗斯转体', loaded: true, loadType: 'kettlebell', increment: 0 },
    pullup: { name: '引体向上', loaded: false, loadType: 'none', increment: 0 },
    pushup: { name: '俯卧撑', loaded: false, loadType: 'none', increment: 0 },
    boxjump: { name: '跳箱', loaded: false, loadType: 'none', increment: 0 },
    crunch: { name: '卷腹', loaded: false, loadType: 'none', increment: 0 },
    vup: { name: '两头起', loaded: false, loadType: 'none', increment: 0 },
    lungejump: { name: '弓步跳', loaded: false, loadType: 'none', increment: 0 },
    plank: { name: '平板撑', loaded: false, loadType: 'none', increment: 0 }
  };

  const LOADED_ORDER = ['squat', 'trapbar', 'bench', 'bulgarian', 'ohp', 'lateral', 'twist'];
  const EXERCISE_ORDER = Object.keys(EXERCISES);

  const DEFAULT_MACRO_PHASES = [
    { id: 'winter', name: '冬训 · 力量储备', shortName: '冬训', startWeek: 1, endWeek: 8, color: '#2e7d6b', focus: '强化软组织刚性，提升肌力水平' },
    { id: 'spring', name: '春季学期 · 转化与维持', shortName: '春季', startWeek: 9, endWeek: 28, color: '#6a9f3f', focus: '维持力量，发展速度、爆发与篮球专项体能' },
    { id: 'summer', name: '夏训 · 专项强化', shortName: '夏训', startWeek: 29, endWeek: 36, color: '#e08a2e', focus: '专项力量、速度、爆发与体能强化，提高训练密度' },
    { id: 'preseason', name: '赛前准备 · 专项整合', shortName: '赛前', startWeek: 37, endWeek: 47, color: '#d95d4f', focus: '专项整合，力量与爆发维持，逐步减量' },
    { id: 'competition', name: '锦标赛周', shortName: '比赛', startWeek: 48, endWeek: 48, color: '#7c5cd6', focus: '赛前激活，维持状态，比赛' },
    { id: 'transition', name: '过渡恢复', shortName: '恢复', startWeek: 49, endWeek: 52, color: '#6b8fa8', focus: '主动恢复、伤病修复、复盘，准备下一周期' }
  ];

  const DEFAULT_MACRO_EVENTS = [
    { id: 'main-comp', name: '11月底锦标赛', week: 48, date: '2027-11-27', provisional: true }
  ];

  const DEFAULT_VOLUMES = [
    5, 6, 7, 7, 8, 8, 2, 5,
    6, 7, 7, 8, 8, 6, 7, 7, 8, 8, 6, 7, 8, 8, 8, 6, 7, 7, 8, 6,
    8, 8, 9, 9, 9, 9, 8, 7,
    7, 7, 8, 8, 7, 7, 7, 6, 6, 4, 3,
    2,
    3, 3, 2, 2
  ];

  const DEFAULT_INTENSITIES = [
    4, 5, 6, 6, 7, 8, 2, 5,
    5, 6, 6, 7, 7, 5, 6, 6, 7, 7, 5, 6, 7, 7, 7, 5, 6, 6, 7, 5,
    6, 6, 7, 7, 8, 8, 8, 7,
    7, 7, 8, 8, 8, 8, 8, 8, 7, 6, 6,
    8,
    3, 3, 3, 3
  ];

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function parseISO(iso) {
    const parts = String(iso).split('-').map(Number);
    return new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0, 0);
  }

  function toISO(date) {
    return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate());
  }

  function addDays(date, amount) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + amount, 12, 0, 0, 0);
  }

  function diffDays(startISO, endISO) {
    const a = parseISO(startISO);
    const b = parseISO(endISO);
    const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
    const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
    return Math.round((utcB - utcA) / 86400000);
  }

  function formatMD(iso) {
    const d = parseISO(iso);
    return (d.getMonth() + 1) + '月' + d.getDate() + '日';
  }

  function formatShort(iso) {
    const d = parseISO(iso);
    return (d.getMonth() + 1) + '/' + d.getDate();
  }

  function weekdayCN(iso) {
    return WEEKDAYS[parseISO(iso).getDay()];
  }

  function formatDateCN(iso) {
    return formatMD(iso) + ' · ' + weekdayCN(iso);
  }

  function isHoliday(iso) {
    return iso >= HOLIDAY_START && iso <= HOLIDAY_END;
  }

  function templateForWeekday(weekday) {
    if (weekday === 0) return 'base';
    if (weekday === 2) return 'trapbar';
    if (weekday === 4) return 'pushup';
    return null;
  }

  function getSessions() {
    const sessions = [];
    const start = parseISO(START_DATE);
    const end = parseISO(END_DATE);
    for (let d = start; d <= end; d = addDays(d, 1)) {
      const iso = toISO(d);
      const weekday = d.getDay();
      if (!TRAINING_DAYS.includes(weekday)) continue;
      if (isHoliday(iso)) continue;
      const weekIndex = Math.floor(diffDays(START_DATE, iso) / 7) + 1;
      sessions.push({
        date: iso,
        weekIndex: weekIndex,
        weekday: weekday,
        templateId: templateForWeekday(weekday)
      });
    }
    return sessions;
  }

  const SESSIONS = getSessions();

  function getWeeks() {
    const weeks = [];
    for (let n = 1; n <= 8; n++) {
      const start = addDays(parseISO(START_DATE), (n - 1) * 7);
      const end = addDays(start, 6);
      weeks.push({
        weekIndex: n,
        start: toISO(start),
        end: toISO(end),
        range: formatShort(toISO(start)) + '–' + formatShort(toISO(end)),
        sessions: SESSIONS.filter(function (s) { return s.weekIndex === n; })
      });
    }
    return weeks;
  }

  function getPhaseForWeek(weekIndex) {
    if (weekIndex === 1) return '适应';
    if (weekIndex >= 2 && weekIndex <= 6) return '储备 · 递进';
    if (weekIndex === 7) return '春节休整';
    if (weekIndex === 8) return '回归';
    return '';
  }

  function createDefaultWeeklyLoad() {
    const load = {};
    for (let i = 0; i < MACRO_WEEKS; i++) {
      load[i + 1] = {
        volume: DEFAULT_VOLUMES[i],
        intensity: DEFAULT_INTENSITIES[i]
      };
    }
    return load;
  }

  function createDefaultMacro() {
    return {
      phases: clone(DEFAULT_MACRO_PHASES),
      events: clone(DEFAULT_MACRO_EVENTS),
      weeklyLoad: createDefaultWeeklyLoad()
    };
  }

  function normalizeMacro(raw) {
    const def = createDefaultMacro();
    if (!raw || typeof raw !== 'object') return def;
    const colors = DEFAULT_MACRO_PHASES.map(function (p) { return p.color; });
    const phases = Array.isArray(raw.phases) && raw.phases.length
      ? raw.phases.map(function (p, index) {
          const fallback = DEFAULT_MACRO_PHASES[index] || {};
          const startWeek = Math.max(1, Math.min(MACRO_WEEKS, Number(p.startWeek) || fallback.startWeek || 1));
          const endWeek = Math.max(startWeek, Math.min(MACRO_WEEKS, Number(p.endWeek) || fallback.endWeek || startWeek));
          return {
            id: p.id || fallback.id || 'phase-' + (index + 1),
            name: p.name || fallback.name || '阶段',
            shortName: p.shortName || fallback.shortName || (p.name ? String(p.name).slice(0, 2) : '阶段'),
            startWeek: startWeek,
            endWeek: endWeek,
            color: p.color || fallback.color || colors[index % colors.length],
            focus: p.focus !== undefined ? String(p.focus) : (fallback.focus || '')
          };
        })
      : def.phases;

    const events = Array.isArray(raw.events)
      ? raw.events.filter(function (e) { return e && (e.name || e.label); }).map(function (e, index) {
          return {
            id: e.id || 'event-' + (index + 1),
            name: e.name || e.label,
            week: Math.max(1, Math.min(MACRO_WEEKS, Number(e.week) || 1)),
            date: e.date || null,
            provisional: !!e.provisional
          };
        })
      : def.events;

    const weeklyLoad = {};
    for (let week = 1; week <= MACRO_WEEKS; week++) {
      const source = raw.weeklyLoad && (raw.weeklyLoad[week] || raw.weeklyLoad[String(week)]);
      const fallback = def.weeklyLoad[week];
      const volume = source && Number.isFinite(Number(source.volume)) ? Number(source.volume) : fallback.volume;
      const intensity = source && Number.isFinite(Number(source.intensity)) ? Number(source.intensity) : fallback.intensity;
      weeklyLoad[week] = {
        volume: Math.max(1, Math.min(10, Math.round(volume))),
        intensity: Math.max(1, Math.min(10, Math.round(intensity)))
      };
    }
    return { phases: phases, events: events, weeklyLoad: weeklyLoad };
  }

  function getMacroWeeks() {
    const weeks = [];
    const start = parseISO(MACRO_START_DATE);
    for (let n = 1; n <= MACRO_WEEKS; n++) {
      const weekStart = addDays(start, (n - 1) * 7);
      const weekEnd = addDays(weekStart, 6);
      weeks.push({
        weekIndex: n,
        start: toISO(weekStart),
        end: toISO(weekEnd),
        range: formatShort(toISO(weekStart)) + '–' + formatShort(toISO(weekEnd)),
        sessions: SESSIONS.filter(function (session) { return session.weekIndex === n; })
      });
    }
    return weeks;
  }

  function getMacroPhase(state, weekIndex) {
    const week = Number(weekIndex);
    const phases = (state.macro && state.macro.phases) || [];
    return phases.find(function (phase) {
      return week >= Number(phase.startWeek) && week <= Number(phase.endWeek);
    }) || null;
  }

  function getWeeklyLoad(state, weekIndex) {
    const week = Number(weekIndex);
    const stored = state.macro && state.macro.weeklyLoad && (state.macro.weeklyLoad[week] || state.macro.weeklyLoad[String(week)]);
    if (stored) {
      return {
        volume: Math.max(1, Math.min(10, Number(stored.volume) || 1)),
        intensity: Math.max(1, Math.min(10, Number(stored.intensity) || 1))
      };
    }
    const defaults = createDefaultWeeklyLoad();
    return defaults[week] || { volume: 1, intensity: 1 };
  }

  function getMacroLoadIndex(volume, intensity) {
    const v = Math.max(1, Math.min(10, Number(volume) || 1));
    const i = Math.max(1, Math.min(10, Number(intensity) || 1));
    return Number((v * i / 10).toFixed(1));
  }

  function getLoadLevel(score) {
    const value = Number(score) || 0;
    for (const level of LOAD_LEVELS) {
      if (value >= level.min) return level;
    }
    return LOAD_LEVELS[LOAD_LEVELS.length - 1];
  }

  function getEventsForWeek(state, weekIndex) {
    const week = Number(weekIndex);
    return ((state.macro && state.macro.events) || []).filter(function (event) {
      return Number(event.week) === week;
    });
  }

  function defaultEntry(exId, sets, reps) {
    const ex = EXERCISES[exId] || { name: exId, loadType: 'none', increment: 0 };
    return {
      ex: exId,
      name: ex.name,
      sets: sets,
      reps: reps,
      loadType: ex.loadType,
      increment: ex.increment || 0
    };
  }

  function makeCycle(entries) {
    return { entries: entries };
  }

  function getDefaultTemplates() {
    return {
      base: {
        id: 'base',
        name: '原版',
        description: '周日 · 原版四循环',
        cycles: [
          makeCycle([
            defaultEntry('squat', 4, '8–10'),
            defaultEntry('boxjump', 4, '5'),
            defaultEntry('crunch', 4, '12–15')
          ]),
          makeCycle([
            defaultEntry('bench', 4, '8–10'),
            defaultEntry('pullup', 4, '6–10'),
            defaultEntry('vup', 4, '12–15')
          ]),
          makeCycle([
            defaultEntry('bulgarian', 4, '8–10/腿'),
            defaultEntry('lungejump', 4, '8/腿'),
            defaultEntry('twist', 4, '12–15')
          ]),
          makeCycle([
            defaultEntry('ohp', 4, '8–10'),
            defaultEntry('lateral', 4, '12–15'),
            defaultEntry('plank', 4, '30–45秒')
          ])
        ]
      },
      trapbar: {
        id: 'trapbar',
        name: '六角杠铃硬拉版',
        description: '周二 · A站主项换六角杠铃硬拉',
        cycles: [
          makeCycle([
            defaultEntry('trapbar', 4, '8–10'),
            defaultEntry('boxjump', 4, '5'),
            defaultEntry('crunch', 4, '12–15')
          ]),
          makeCycle([
            defaultEntry('bench', 4, '8–10'),
            defaultEntry('pullup', 4, '6–10'),
            defaultEntry('vup', 4, '12–15')
          ]),
          makeCycle([
            defaultEntry('bulgarian', 4, '8–10/腿'),
            defaultEntry('lungejump', 4, '8/腿'),
            defaultEntry('twist', 4, '12–15')
          ]),
          makeCycle([
            defaultEntry('ohp', 4, '8–10'),
            defaultEntry('lateral', 4, '12–15'),
            defaultEntry('plank', 4, '30–45秒')
          ])
        ]
      },
      pushup: {
        id: 'pushup',
        name: '俯卧撑版',
        description: '周四 · B站主项换俯卧撑',
        cycles: [
          makeCycle([
            defaultEntry('squat', 4, '8–10'),
            defaultEntry('boxjump', 4, '5'),
            defaultEntry('crunch', 4, '12–15')
          ]),
          makeCycle([
            defaultEntry('pushup', 4, '10–15'),
            defaultEntry('pullup', 4, '6–10'),
            defaultEntry('vup', 4, '12–15')
          ]),
          makeCycle([
            defaultEntry('bulgarian', 4, '8–10/腿'),
            defaultEntry('lungejump', 4, '8/腿'),
            defaultEntry('twist', 4, '12–15')
          ]),
          makeCycle([
            defaultEntry('ohp', 4, '8–10'),
            defaultEntry('lateral', 4, '12–15'),
            defaultEntry('plank', 4, '30–45秒')
          ])
        ]
      }
    };
  }

  function normalizeEntry(raw, fallback) {
    const old = raw && typeof raw === 'object' ? raw : null;
    const base = fallback || { ex: 'custom', name: '新动作', sets: 4, reps: '8–10', loadType: 'none', increment: 0 };
    const key = old && (old.ex || old.key) ? String(old.ex || old.key) : String(base.ex);
    const catalog = EXERCISES[key] || {};
    const name = old && old.name ? String(old.name) : (catalog.name || base.name || key);
    const requestedLoadType = old && old.loadType ? old.loadType : (catalog.loadType || base.loadType || 'none');
    const validLoadType = LOAD_TYPES.some(function (item) { return item.key === requestedLoadType; }) ? requestedLoadType : 'none';
    let increment = 0;
    if (validLoadType === 'barbellLower') increment = 5;
    else if (validLoadType === 'barbellUpper') increment = 2.5;
    else if (old && Number.isFinite(Number(old.increment))) increment = Number(old.increment);
    else if (catalog && Number.isFinite(Number(catalog.increment))) increment = Number(catalog.increment);
    return {
      ex: key,
      name: name,
      sets: old && Number(old.sets) > 0 ? Number(old.sets) : (Number(base.sets) || 4),
      reps: old && old.reps !== undefined && old.reps !== null && String(old.reps) !== '' ? String(old.reps) : String(base.reps),
      loadType: validLoadType,
      increment: increment
    };
  }

  function normalizeCycles(rawCycles, defaultCycles, legacyStations) {
    let source = null;
    if (Array.isArray(rawCycles)) source = rawCycles;
    else if (legacyStations && typeof legacyStations === 'object') {
      source = Object.keys(legacyStations).filter(function (key) {
        return Array.isArray(legacyStations[key]);
      }).map(function (key) {
        return { entries: legacyStations[key] };
      });
    }
    if (!source || !source.length) return clone(defaultCycles || [makeCycle([])]);
    return source.map(function (rawCycle, cycleIndex) {
      const oldEntries = rawCycle && Array.isArray(rawCycle.entries) ? rawCycle.entries : [];
      const fallbackCycle = defaultCycles && defaultCycles[cycleIndex];
      const fallbackEntries = fallbackCycle && Array.isArray(fallbackCycle.entries) ? fallbackCycle.entries : [];
      return {
        entries: oldEntries.filter(function (entry) { return entry && typeof entry === 'object'; }).map(function (entry, entryIndex) {
          return normalizeEntry(entry, fallbackEntries[entryIndex] || null);
        })
      };
    });
  }

  function normalizeTemplates(rawTemplates) {
    const defaults = getDefaultTemplates();
    const source = rawTemplates && typeof rawTemplates === 'object' ? rawTemplates : {};
    const sourceIds = Object.keys(source).filter(function (tid) {
      return source[tid] && typeof source[tid] === 'object';
    });
    const ids = sourceIds.length ? sourceIds : TEMPLATE_ORDER.slice();
    const output = {};
    ids.forEach(function (tid, index) {
      const raw = source[tid] && typeof source[tid] === 'object' ? source[tid] : null;
      const def = defaults[tid];
      const fallbackCycles = def ? def.cycles : null;
      const fallbackName = def ? def.name : '模板 ' + (index + 1);
      const fallbackDescription = def ? def.description : '';
      const name = raw && raw.name && String(raw.name).trim() ? String(raw.name) : fallbackName;
      const description = raw && raw.description !== undefined ? String(raw.description) : fallbackDescription;
      const cycles = normalizeCycles(raw && raw.cycles, fallbackCycles, raw && raw.stations);
      output[tid] = {
        id: tid,
        name: name,
        description: description,
        cycles: cycles
      };
    });
    return output;
  }

  function createDefaultState() {
    const roster = [];
    const groupIds = ['g1', 'g2', 'g3', 'g4'];
    for (let i = 1; i <= 13; i++) {
      let groupId;
      if (i <= 3) groupId = 'g1';
      else if (i <= 6) groupId = 'g2';
      else if (i <= 9) groupId = 'g3';
      else groupId = 'g4';
      roster.push({
        id: 'p' + i,
        name: '队员' + pad2(i),
        group: groupId,
        bodyWeight: null
      });
    }
    return {
      version: 5,
      roster: roster,
      groups: [
        { id: 'g1', name: '1组' },
        { id: 'g2', name: '2组' },
        { id: 'g3', name: '3组' },
        { id: 'g4', name: '4组' }
      ],
      templates: getDefaultTemplates(),
      templateAssignments: clone(DEFAULT_TEMPLATE_ASSIGNMENTS),
      weights: {},
      logs: {},
      tests: {},
      goals: {},
      macro: createDefaultMacro()
    };
  }

  function getGroupAthletes(state, groupId) {
    return state.roster.filter(function (a) { return a.group === groupId; });
  }

  function getGroup(state, groupId) {
    return state.groups.find(function (g) { return g.id === groupId; });
  }

  function getTemplateOrder(state) {
    return state.templates && typeof state.templates === 'object' ? Object.keys(state.templates) : [];
  }

  function normalizeTemplateAssignments(rawAssignments, templates) {
    const output = {};
    const ids = getTemplateOrder({ templates: templates || {} });
    TRAINING_DAYS.forEach(function (weekday) {
      const rawId = rawAssignments && (rawAssignments[weekday] || rawAssignments[String(weekday)]);
      const defaultId = DEFAULT_TEMPLATE_ASSIGNMENTS[weekday];
      if (rawId && templates && templates[rawId]) output[weekday] = rawId;
      else if (defaultId && templates && templates[defaultId]) output[weekday] = defaultId;
      else output[weekday] = ids[0] || '';
    });
    return output;
  }

  function getTemplate(state, templateId) {
    const ids = getTemplateOrder(state);
    if (!ids.length) return null;
    return (templateId && state.templates[templateId]) || state.templates[ids[0]];
  }

  function getSessionTemplate(state, session) {
    const assignments = state.templateAssignments || {};
    const assignedId = assignments[session.weekday] || assignments[String(session.weekday)];
    if (assignedId && state.templates && state.templates[assignedId]) {
      return state.templates[assignedId];
    }
    return getTemplate(state, session.templateId);
  }

  function getTemplateLabel(state, session) {
    const t = getSessionTemplate(state, session);
    return t.description || t.name || session.templateId;
  }

  function getSessionTotalSets(state, session) {
    const template = getSessionTemplate(state, session);
    let total = 0;
    (template.cycles || []).forEach(function (cycle) {
      (cycle.entries || []).forEach(function (entry) {
        total += Number(entry.sets) || 0;
      });
    });
    return total;
  }

  function cycleLabel(index) {
    let n = Math.max(0, Number(index) || 0) + 1;
    let label = '';
    while (n > 0) {
      label = String.fromCharCode(65 + ((n - 1) % 26)) + label;
      n = Math.floor((n - 1) / 26);
    }
    return label;
  }

  function getGroupRotation(state, groupId, template) {
    let tpl = template;
    if (!tpl) tpl = getTemplate(state, sessionTemplateFallbackId(state));
    const count = tpl && Array.isArray(tpl.cycles) ? tpl.cycles.length : 0;
    if (!count) return [];
    const groupIndex = state.groups.findIndex(function (g) { return g.id === groupId; });
    const start = ((groupIndex < 0 ? 0 : groupIndex) % count + count) % count;
    const order = [];
    for (let i = 0; i < count; i++) order.push((start + i) % count);
    return order;
  }

  function sessionTemplateFallbackId(state) {
    return (state && state.templateAssignments && state.templateAssignments[0]) || getTemplateOrder(state)[0];
  }

  function getExerciseDefinition(state, key) {
    for (const tid of getTemplateOrder(state)) {
      const template = state.templates[tid];
      if (!template) continue;
      for (let cycleIndex = 0; cycleIndex < (template.cycles || []).length; cycleIndex++) {
        const entries = template.cycles[cycleIndex].entries || [];
        for (const found of entries) {
          if (found.ex !== key) continue;
          const catalog = EXERCISES[key] || {};
          return {
            ex: key,
            name: found.name || catalog.name || key,
            loadType: found.loadType || catalog.loadType || 'none',
            increment: found.increment !== undefined ? Number(found.increment) : (Number(catalog.increment) || 0),
            sets: Number(found.sets) || 4,
            reps: found.reps || '',
            templateId: tid,
            cycleIndex: cycleIndex,
            cycleLabel: cycleLabel(cycleIndex)
          };
        }
      }
    }
    const catalog = EXERCISES[key];
    if (!catalog) return null;
    return {
      ex: key,
      name: catalog.name,
      loadType: catalog.loadType || 'none',
      increment: Number(catalog.increment) || 0,
      sets: 4,
      reps: '',
      templateId: null,
      cycleIndex: null,
      cycleLabel: ''
    };
  }

  function getExerciseName(state, key) {
    const def = getExerciseDefinition(state, key);
    return def ? def.name : key;
  }

  function getExerciseLoadType(state, key) {
    const def = getExerciseDefinition(state, key);
    return def ? def.loadType : 'none';
  }

  function getUsedLoadedExercises(state) {
    const found = new Set();
    getTemplateOrder(state).forEach(function (tid) {
      const template = state.templates[tid];
      if (!template) return;
      (template.cycles || []).forEach(function (cycle) {
        (cycle.entries || []).forEach(function (entry) {
          if (entry.loadType && entry.loadType !== 'none') found.add(entry.ex);
        });
      });
    });
    const ordered = [];
    LOADED_ORDER.forEach(function (ex) {
      if (found.has(ex)) {
        ordered.push(ex);
        found.delete(ex);
      }
    });
    found.forEach(function (ex) { ordered.push(ex); });
    return ordered;
  }

  function getExerciseReps(state, exId) {
    const def = getExerciseDefinition(state, exId);
    if (!def) return '';
    return def.sets + '组 × ' + def.reps;
  }

  function weightKey(groupId, exId) {
    return groupId + '|' + exId;
  }

  function isLoaded(exId) {
    return !!(EXERCISES[exId] && EXERCISES[exId].loaded);
  }

  function isLoadedType(loadType) {
    return !!loadType && loadType !== 'none';
  }

  function getWeightState(state, groupId, exId) {
    return state.weights[weightKey(groupId, exId)] || null;
  }

  function numberOrNull(value) {
    if (value === '' || value === null || typeof value === 'undefined') return null;
    const n = Number(value);
    return Number.isFinite(n) && n >= 0 ? n : null;
  }

  function nextKettlebell(prev) {
    for (const size of KETTLEBELL_SIZES) {
      if (size > prev + 0.001) return size;
    }
    return prev;
  }

  function nearestKettlebell(value) {
    let best = KETTLEBELL_SIZES[0];
    let bestDiff = Math.abs(best - value);
    KETTLEBELL_SIZES.forEach(function (size) {
      const diff = Math.abs(size - value);
      if (diff < bestDiff - 0.0001 || (Math.abs(diff - bestDiff) <= 0.0001 && size < best)) {
        best = size;
        bestDiff = diff;
      }
    });
    return best;
  }

  function roundToPlate(value) {
    const rounded = Math.round(value / 2.5) * 2.5;
    return Math.max(2.5, Number(rounded.toFixed(2)));
  }

  function advanceWeightByDef(def, prev) {
    if (!def || !isLoadedType(def.loadType) || prev == null) return prev;
    if (def.loadType === 'kettlebell') return nextKettlebell(prev);
    return Number((prev + (Number(def.increment) || 2.5)).toFixed(2));
  }

  function returnWeightByDef(def, prev) {
    if (!def || !isLoadedType(def.loadType) || prev == null) return prev;
    const target = prev * 0.875;
    if (def.loadType === 'kettlebell') return nearestKettlebell(target);
    return roundToPlate(target);
  }

  function advanceWeight(exId, prev) {
    const ex = EXERCISES[exId];
    if (!ex || !ex.loaded || prev == null) return prev;
    return advanceWeightByDef({ loadType: ex.loadType, increment: ex.increment }, prev);
  }

  function returnWeight(exId, prev) {
    const ex = EXERCISES[exId];
    if (!ex || !ex.loaded || prev == null) return prev;
    return returnWeightByDef({ loadType: ex.loadType }, prev);
  }

  function getWeight(state, groupId, exId, week) {
    const def = getExerciseDefinition(state, exId);
    if (!def || !isLoadedType(def.loadType)) return null;
    const ws = getWeightState(state, groupId, exId);
    if (!ws) return null;
    const w = Number(week);
    if (w === 1) return numberOrNull(ws.start);
    if (ws.edits && ws.edits[w] !== undefined && ws.edits[w] !== null && ws.edits[w] !== '') {
      return Number(ws.edits[w]);
    }
    if (w === 8) {
      const beforeBreak = getWeight(state, groupId, exId, 6);
      return beforeBreak == null ? null : returnWeightByDef(def, beforeBreak);
    }
    const prev = getWeight(state, groupId, exId, w - 1);
    if (prev == null) return null;
    if (ws.holds && ws.holds[w - 1]) return prev;
    return advanceWeightByDef(def, prev);
  }

  function getWeightOrigin(state, groupId, exId, week) {
    const ws = getWeightState(state, groupId, exId);
    if (!ws) return 'none';
    if (week === 1) return ws.start == null ? 'none' : 'start';
    if (ws.edits && ws.edits[week] !== undefined && ws.edits[week] !== null && ws.edits[week] !== '') return 'manual';
    return getWeight(state, groupId, exId, week) == null ? 'none' : 'auto';
  }

  function ensureWeightState(state, groupId, exId) {
    const key = weightKey(groupId, exId);
    if (!state.weights[key]) {
      state.weights[key] = { start: null, edits: {}, holds: {} };
    }
    const ws = state.weights[key];
    if (!ws.edits) ws.edits = {};
    if (!ws.holds) ws.holds = {};
    return ws;
  }

  function setStartWeight(state, groupId, exId, value) {
    const ws = ensureWeightState(state, groupId, exId);
    const n = numberOrNull(value);
    ws.start = n;
    return n;
  }

  function setWeekEdit(state, groupId, exId, week, value) {
    const ws = ensureWeightState(state, groupId, exId);
    if (value === '' || value === null || typeof value === 'undefined') {
      delete ws.edits[week];
      return null;
    }
    const n = numberOrNull(value);
    if (n === null) {
      delete ws.edits[week];
      return null;
    }
    ws.edits[week] = n;
    return n;
  }

  function clearWeekEdit(state, groupId, exId, week) {
    const ws = ensureWeightState(state, groupId, exId);
    delete ws.edits[week];
  }

  function isHeld(state, groupId, exId, week) {
    const ws = getWeightState(state, groupId, exId);
    return !!(ws && ws.holds && ws.holds[week]);
  }

  function setHold(state, groupId, exId, week, held) {
    const ws = ensureWeightState(state, groupId, exId);
    if (held) ws.holds[week] = true;
    else delete ws.holds[week];
  }

  function getSelectedWeekFromDate(iso) {
    const session = SESSIONS.find(function (s) { return s.date === iso; });
    return session ? session.weekIndex : 1;
  }

  function getInitialSession(now) {
    const today = now ? toISO(now) : toISO(new Date());
    const exact = SESSIONS.find(function (s) { return s.date === today; });
    if (exact) return exact.date;
    const next = SESSIONS.find(function (s) { return s.date > today; });
    if (next) return next.date;
    return SESSIONS.length ? SESSIONS[SESSIONS.length - 1].date : null;
  }

  function getLog(state, date, athleteId) {
    return (state.logs && state.logs[date] && state.logs[date][athleteId]) || null;
  }

  function ensureLog(state, date, athleteId) {
    if (!state.logs) state.logs = {};
    if (!state.logs[date]) state.logs[date] = {};
    if (!state.logs[date][athleteId]) state.logs[date][athleteId] = { attend: false, sets: 0 };
    return state.logs[date][athleteId];
  }

  function setAttendance(state, date, athleteId, attend, maxSets) {
    const log = ensureLog(state, date, athleteId);
    log.attend = !!attend;
    if (attend) {
      if (!log.sets || log.sets <= 0) log.sets = Number(maxSets) || 0;
    } else {
      log.sets = 0;
    }
    return log;
  }

  function setSetsDone(state, date, athleteId, sets, maxSets) {
    const log = ensureLog(state, date, athleteId);
    let n = Number(sets);
    if (!Number.isFinite(n)) n = 0;
    n = Math.max(0, Math.min(Number(maxSets) || 0, n));
    log.sets = n;
    if (n > 0) log.attend = true;
    return log;
  }

  function markGroupComplete(state, date, groupId, maxSets) {
    const group = getGroup(state, groupId);
    if (!group) return;
    getGroupAthletes(state, groupId).forEach(function (athlete) {
      const log = ensureLog(state, date, athlete.id);
      log.attend = true;
      log.sets = Number(maxSets) || 0;
    });
  }

  function markGroupAbsent(state, date, groupId) {
    getGroupAthletes(state, groupId).forEach(function (athlete) {
      const log = ensureLog(state, date, athlete.id);
      log.attend = false;
      log.sets = 0;
    });
  }

  function sessionHasLog(state, date) {
    const day = state.logs && state.logs[date];
    if (!day) return false;
    return Object.keys(day).some(function (aid) { return day[aid] && day[aid].attend; });
  }

  function getAthleteStats(state, sessions, athleteId) {
    let presentCount = 0;
    let totalSets = 0;
    let plannedSets = 0;
    sessions.forEach(function (session) {
      const maxSets = getSessionTotalSets(state, session);
      plannedSets += maxSets;
      const log = getLog(state, session.date, athleteId);
      if (log) {
        if (log.attend) presentCount += 1;
        totalSets += Number(log.sets) || 0;
      }
    });
    return {
      presentCount: presentCount,
      totalSets: totalSets,
      plannedSets: plannedSets,
      completion: plannedSets ? totalSets / plannedSets : 0,
      attendance: sessions.length ? presentCount / sessions.length : 0
    };
  }

  function getTeamSummary(state, sessions) {
    const stats = state.roster.map(function (athlete) {
      return getAthleteStats(state, sessions, athlete.id);
    });
    const totalCompletion = stats.reduce(function (sum, s) { return sum + s.completion; }, 0);
    const totalAttendance = stats.reduce(function (sum, s) { return sum + s.attendance; }, 0);
    const logged = SESSIONS.filter(function (s) { return sessionHasLog(state, s.date); }).length;
    return {
      avgCompletion: stats.length ? totalCompletion / stats.length : 0,
      avgAttendance: stats.length ? totalAttendance / stats.length : 0,
      loggedSessions: logged,
      plannedSessions: sessions.length
    };
  }

  function getTestDates(state) {
    if (!state.tests || typeof state.tests !== 'object') return [];
    return Object.keys(state.tests).sort();
  }

  function getLatestTestDate(state) {
    const dates = getTestDates(state);
    return dates.length ? dates[dates.length - 1] : null;
  }

  function ensureTest(state, date) {
    if (!state.tests) state.tests = {};
    if (!state.tests[date]) state.tests[date] = { values: {} };
    if (!state.tests[date].values) state.tests[date].values = {};
    return state.tests[date];
  }

  function getTestValue(state, date, athleteId, metric) {
    const test = state.tests && state.tests[date];
    const row = test && test.values && test.values[athleteId];
    const value = row && row[metric];
    if (value === undefined || value === null || value === '') return null;
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }

  function cleanupTest(state, date) {
    const test = state.tests && state.tests[date];
    if (!test) return;
    const hasAny = Object.keys(test.values || {}).some(function (athleteId) {
      const row = test.values[athleteId] || {};
      return Object.keys(row).some(function (metric) {
        const value = row[metric];
        return value !== null && value !== undefined && value !== '';
      });
    });
    if (!hasAny) delete state.tests[date];
  }

  function setTestValue(state, date, athleteId, metric, value) {
    if (!date) return null;
    const n = numberOrNull(value);
    if (n === null) {
      if (state.tests && state.tests[date] && state.tests[date].values && state.tests[date].values[athleteId]) {
        delete state.tests[date].values[athleteId][metric];
        cleanupTest(state, date);
      }
      return null;
    }
    const test = ensureTest(state, date);
    if (!test.values[athleteId]) test.values[athleteId] = {};
    test.values[athleteId][metric] = n;
    return n;
  }

  function deleteTest(state, date) {
    if (state.tests) delete state.tests[date];
  }

  function getMetricHistory(state, athleteId, metric) {
    return getTestDates(state).map(function (date) {
      return { date: date, value: getTestValue(state, date, athleteId, metric) };
    }).filter(function (entry) {
      return entry.value !== null;
    });
  }

  function getGoal(state, athleteId, metric) {
    const row = state.goals && state.goals[athleteId];
    const value = row && row[metric];
    if (value === undefined || value === null || value === '') return null;
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }

  function setGoal(state, athleteId, metric, value) {
    if (!state.goals) state.goals = {};
    if (!state.goals[athleteId]) state.goals[athleteId] = {};
    if (value === '' || value === null || typeof value === 'undefined') {
      delete state.goals[athleteId][metric];
      return null;
    }
    const n = numberOrNull(value);
    if (n === null) {
      delete state.goals[athleteId][metric];
      return null;
    }
    state.goals[athleteId][metric] = n;
    return n;
  }

  function getMetricSummary(state, athleteId, metric) {
    const history = getMetricHistory(state, athleteId, metric);
    const baselineEntry = history.length ? history[0] : null;
    const latestEntry = history.length ? history[history.length - 1] : null;
    const baseline = baselineEntry ? baselineEntry.value : null;
    const latest = latestEntry ? latestEntry.value : null;
    const goal = getGoal(state, athleteId, metric);
    let change = null;
    let pctChange = null;
    let goalProgress = null;
    let met = false;
    if (baseline !== null && latest !== null) {
      change = Number((latest - baseline).toFixed(2));
      pctChange = baseline !== 0 ? change / baseline : null;
    }
    if (goal !== null && latest !== null) {
      met = latest >= goal;
      if (baseline !== null) {
        if (goal > baseline) goalProgress = Math.max(0, Math.min(1, (latest - baseline) / (goal - baseline)));
        else goalProgress = met ? 1 : 0;
      } else {
        goalProgress = met ? 1 : 0;
      }
    }
    return {
      metric: metric,
      history: history,
      baseline: baseline,
      latest: latest,
      baselineDate: baselineEntry ? baselineEntry.date : null,
      latestDate: latestEntry ? latestEntry.date : null,
      change: change,
      pctChange: pctChange,
      goal: goal,
      goalProgress: goalProgress,
      met: met,
      hasGoal: goal !== null,
      tested: latest !== null,
      hasChange: !!(baselineEntry && latestEntry && baselineEntry.date !== latestEntry.date)
    };
  }

  function fillDemo(state) {
    const next = createDefaultState();
    next.roster = clone(state.roster || next.roster);
    next.groups = clone(state.groups || next.groups);
    next.templates = state.templates ? clone(state.templates) : next.templates;
    if (state.templateAssignments) next.templateAssignments = clone(state.templateAssignments);
    if (state.macro) next.macro = clone(state.macro);
    const sample = {
      g1: { squat: 40, trapbar: 50, bench: 30, bulgarian: 8, ohp: 10, lateral: 5, twist: 8 },
      g2: { squat: 50, trapbar: 60, bench: 35, bulgarian: 10, ohp: 12, lateral: 5, twist: 10 },
      g3: { squat: 60, trapbar: 70, bench: 40, bulgarian: 12, ohp: 15, lateral: 8, twist: 10 },
      g4: { squat: 70, trapbar: 80, bench: 45, bulgarian: 15, ohp: 15, lateral: 8, twist: 12 }
    };
    const demoBodyWeights = [62, 66, 60, 70, 74, 68, 76, 80, 72, 82, 86, 78, 90];
    next.roster.forEach(function (athlete, index) {
      if (!(Number(athlete.bodyWeight) > 0)) {
        athlete.bodyWeight = demoBodyWeights[index % demoBodyWeights.length];
      }
    });
    // v0.5 weights are per athlete. Use the old group-tier samples as a demo
    // starting point, then let each athlete progress independently.
    next.groups.forEach(function (group, groupIndex) {
      const level = sample['g' + (Math.min(groupIndex, 3) + 1)] || sample.g1;
      next.roster.filter(function (athlete) { return athlete.group === group.id; }).forEach(function (athlete) {
        Object.keys(level).forEach(function (ex) {
          setStartWeight(next, athlete.id, ex, level[ex]);
        });
      });
    });
    const demoHoldAthlete = next.groups[1] && next.roster.find(function (athlete) { return athlete.group === next.groups[1].id; });
    if (demoHoldAthlete) setHold(next, demoHoldAthlete.id, 'squat', 1, true);

    // Demo outcome KPIs: a baseline and a later test for every athlete.
    const baseValues = {
      squat: [60, 65, 57.5, 70, 75, 67.5, 80, 85, 77.5, 90, 95, 87.5, 100],
      bench: [35, 37.5, 32.5, 40, 42.5, 37.5, 45, 47.5, 42.5, 50, 52.5, 47.5, 55],
      deadlift: [80, 85, 77.5, 90, 95, 87.5, 100, 105, 97.5, 110, 115, 107.5, 120],
      cmj: [35, 36, 34, 37, 38, 36, 39, 40, 37.5, 41, 42, 40, 43]
    };
    const baselineDate = '2026-12-27';
    const finalDate = '2027-02-18';
    next.roster.forEach(function (athlete, index) {
      const i = index % 13;
      const base = {
        squat: baseValues.squat[i],
        bench: baseValues.bench[i],
        deadlift: baseValues.deadlift[i],
        cmj: baseValues.cmj[i]
      };
      const final = {
        squat: base.squat + 2.5 + (i % 3) * 2.5,
        bench: base.bench + 1.25 + (i % 3) * 1.25,
        deadlift: base.deadlift + 5 + (i % 4) * 2.5,
        cmj: base.cmj + 1 + (i % 3) * 0.5
      };
      const goal = {
        squat: base.squat + 5,
        bench: base.bench + 2.5,
        deadlift: base.deadlift + 7.5,
        cmj: base.cmj + 2
      };
      KPI_METRICS.forEach(function (metric) {
        setTestValue(next, baselineDate, athlete.id, metric.key, base[metric.key]);
        setTestValue(next, finalDate, athlete.id, metric.key, final[metric.key]);
        setGoal(next, athlete.id, metric.key, goal[metric.key]);
      });
    });
    return next;
  }

  const api = {
    START_DATE: START_DATE,
    END_DATE: END_DATE,
    MACRO_START_DATE: MACRO_START_DATE,
    MACRO_END_DATE: MACRO_END_DATE,
    MACRO_WEEKS: MACRO_WEEKS,
    HOLIDAY_START: HOLIDAY_START,
    HOLIDAY_END: HOLIDAY_END,
    TRAINING_DAYS: TRAINING_DAYS,
    KETTLEBELL_SIZES: KETTLEBELL_SIZES,
    WEEKDAYS: WEEKDAYS,
    STATIONS: STATIONS,
    TEMPLATE_ORDER: TEMPLATE_ORDER,
    DEFAULT_TEMPLATE_ASSIGNMENTS: DEFAULT_TEMPLATE_ASSIGNMENTS,
    WEEK_NUMBERS: WEEK_NUMBERS,
    KPI_METRICS: KPI_METRICS,
    EXERCISES: EXERCISES,
    LOAD_TYPES: LOAD_TYPES,
    LOAD_LEVELS: LOAD_LEVELS,
    DEFAULT_MACRO_PHASES: DEFAULT_MACRO_PHASES,
    DEFAULT_MACRO_EVENTS: DEFAULT_MACRO_EVENTS,
    LOADED_ORDER: LOADED_ORDER,
    EXERCISE_ORDER: EXERCISE_ORDER,
    SESSIONS: SESSIONS,
    clone: clone,
    parseISO: parseISO,
    toISO: toISO,
    addDays: addDays,
    diffDays: diffDays,
    formatMD: formatMD,
    formatShort: formatShort,
    weekdayCN: weekdayCN,
    formatDateCN: formatDateCN,
    isHoliday: isHoliday,
    getSessions: getSessions,
    getWeeks: getWeeks,
    getPhaseForWeek: getPhaseForWeek,
    createDefaultWeeklyLoad: createDefaultWeeklyLoad,
    createDefaultMacro: createDefaultMacro,
    normalizeMacro: normalizeMacro,
    getMacroWeeks: getMacroWeeks,
    getMacroPhase: getMacroPhase,
    getWeeklyLoad: getWeeklyLoad,
    getMacroLoadIndex: getMacroLoadIndex,
    getLoadLevel: getLoadLevel,
    getEventsForWeek: getEventsForWeek,
    getDefaultTemplates: getDefaultTemplates,
    normalizeTemplates: normalizeTemplates,
    createDefaultState: createDefaultState,
    getGroupAthletes: getGroupAthletes,
    getGroup: getGroup,
    getTemplateOrder: getTemplateOrder,
    normalizeTemplateAssignments: normalizeTemplateAssignments,
    getTemplate: getTemplate,
    getSessionTemplate: getSessionTemplate,
    getTemplateLabel: getTemplateLabel,
    getSessionTotalSets: getSessionTotalSets,
    getGroupRotation: getGroupRotation,
    cycleLabel: cycleLabel,
    getExerciseDefinition: getExerciseDefinition,
    getExerciseName: getExerciseName,
    getExerciseLoadType: getExerciseLoadType,
    getUsedLoadedExercises: getUsedLoadedExercises,
    getExerciseReps: getExerciseReps,
    weightKey: weightKey,
    isLoaded: isLoaded,
    isLoadedType: isLoadedType,
    getWeightState: getWeightState,
    ensureWeightState: ensureWeightState,
    nextKettlebell: nextKettlebell,
    nearestKettlebell: nearestKettlebell,
    roundToPlate: roundToPlate,
    advanceWeight: advanceWeight,
    returnWeight: returnWeight,
    advanceWeightByDef: advanceWeightByDef,
    returnWeightByDef: returnWeightByDef,
    getWeight: getWeight,
    getWeightOrigin: getWeightOrigin,
    setStartWeight: setStartWeight,
    setWeekEdit: setWeekEdit,
    clearWeekEdit: clearWeekEdit,
    isHeld: isHeld,
    setHold: setHold,
    getSelectedWeekFromDate: getSelectedWeekFromDate,
    getInitialSession: getInitialSession,
    getLog: getLog,
    ensureLog: ensureLog,
    setAttendance: setAttendance,
    setSetsDone: setSetsDone,
    markGroupComplete: markGroupComplete,
    markGroupAbsent: markGroupAbsent,
    sessionHasLog: sessionHasLog,
    getAthleteStats: getAthleteStats,
    getTeamSummary: getTeamSummary,
    getTestDates: getTestDates,
    getLatestTestDate: getLatestTestDate,
    getTestValue: getTestValue,
    setTestValue: setTestValue,
    deleteTest: deleteTest,
    getMetricHistory: getMetricHistory,
    getGoal: getGoal,
    setGoal: setGoal,
    getMetricSummary: getMetricSummary,
    fillDemo: fillDemo
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.WLLogic = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
