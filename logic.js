(function (global) {
  'use strict';

  const START_DATE = '2026-12-27';
  const END_DATE = '2027-02-20';
  const HOLIDAY_START = '2027-02-05';
  const HOLIDAY_END = '2027-02-11';
  const TRAINING_DAYS = [0, 2, 4]; // Sunday, Tuesday, Thursday
  const KETTLEBELL_SIZES = [5, 8, 10, 15, 20];
  const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const STATIONS = ['A', 'B', 'C', 'D'];
  const TEMPLATE_ORDER = ['base', 'trapbar', 'pushup'];
  const WEEK_NUMBERS = [1, 2, 3, 4, 5, 6, 8];
  const KPI_METRICS = [
    { key: 'squat', label: '深蹲', shortLabel: '深蹲', unit: 'kg' },
    { key: 'bench', label: '卧推', shortLabel: '卧推', unit: 'kg' },
    { key: 'cmj', label: 'CMJ', shortLabel: 'CMJ', unit: 'cm' },
    { key: 'deadlift', label: '六角杠铃硬拉', shortLabel: '硬拉', unit: 'kg' }
  ];

  const EXERCISES = {
    squat: { name: '深蹲', loaded: true, loadType: 'barbell', increment: 5 },
    trapbar: { name: '六角杠铃硬拉', loaded: true, loadType: 'barbell', increment: 5 },
    bench: { name: '卧推', loaded: true, loadType: 'barbell', increment: 2.5 },
    bulgarian: { name: '保加利亚蹲', loaded: true, loadType: 'kettlebell' },
    ohp: { name: '推举', loaded: true, loadType: 'kettlebell' },
    lateral: { name: '侧平举', loaded: true, loadType: 'kettlebell' },
    twist: { name: '俄罗斯转体', loaded: true, loadType: 'kettlebell' },
    pullup: { name: '引体向上', loaded: false },
    pushup: { name: '俯卧撑', loaded: false },
    boxjump: { name: '跳箱', loaded: false },
    crunch: { name: '卷腹', loaded: false },
    vup: { name: '两头起', loaded: false },
    lungejump: { name: '弓步跳', loaded: false },
    plank: { name: '平板撑', loaded: false }
  };

  const LOADED_ORDER = ['squat', 'trapbar', 'bench', 'bulgarian', 'ohp', 'lateral', 'twist'];
  const EXERCISE_ORDER = Object.keys(EXERCISES);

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
    if (weekIndex === 8) return '回归 + 测试';
    return '';
  }

  function getDefaultTemplates() {
    return {
      base: {
        id: 'base',
        name: '原版',
        description: '周日 · 原版四循环',
        stations: {
          A: [
            { ex: 'squat', sets: 4, reps: '8–10' },
            { ex: 'boxjump', sets: 4, reps: '5' },
            { ex: 'crunch', sets: 4, reps: '12–15' }
          ],
          B: [
            { ex: 'bench', sets: 4, reps: '8–10' },
            { ex: 'pullup', sets: 4, reps: '6–10' },
            { ex: 'vup', sets: 4, reps: '12–15' }
          ],
          C: [
            { ex: 'bulgarian', sets: 4, reps: '8–10/腿' },
            { ex: 'lungejump', sets: 4, reps: '8/腿' },
            { ex: 'twist', sets: 4, reps: '12–15' }
          ],
          D: [
            { ex: 'ohp', sets: 4, reps: '8–10' },
            { ex: 'lateral', sets: 4, reps: '12–15' },
            { ex: 'plank', sets: 4, reps: '30–45秒' }
          ]
        }
      },
      trapbar: {
        id: 'trapbar',
        name: '六角杠铃硬拉版',
        description: '周二 · A站主项换六角杠铃硬拉',
        stations: {
          A: [
            { ex: 'trapbar', sets: 4, reps: '8–10' },
            { ex: 'boxjump', sets: 4, reps: '5' },
            { ex: 'crunch', sets: 4, reps: '12–15' }
          ],
          B: [
            { ex: 'bench', sets: 4, reps: '8–10' },
            { ex: 'pullup', sets: 4, reps: '6–10' },
            { ex: 'vup', sets: 4, reps: '12–15' }
          ],
          C: [
            { ex: 'bulgarian', sets: 4, reps: '8–10/腿' },
            { ex: 'lungejump', sets: 4, reps: '8/腿' },
            { ex: 'twist', sets: 4, reps: '12–15' }
          ],
          D: [
            { ex: 'ohp', sets: 4, reps: '8–10' },
            { ex: 'lateral', sets: 4, reps: '12–15' },
            { ex: 'plank', sets: 4, reps: '30–45秒' }
          ]
        }
      },
      pushup: {
        id: 'pushup',
        name: '俯卧撑版',
        description: '周四 · B站主项换俯卧撑',
        stations: {
          A: [
            { ex: 'squat', sets: 4, reps: '8–10' },
            { ex: 'boxjump', sets: 4, reps: '5' },
            { ex: 'crunch', sets: 4, reps: '12–15' }
          ],
          B: [
            { ex: 'pushup', sets: 4, reps: '10–15' },
            { ex: 'pullup', sets: 4, reps: '6–10' },
            { ex: 'vup', sets: 4, reps: '12–15' }
          ],
          C: [
            { ex: 'bulgarian', sets: 4, reps: '8–10/腿' },
            { ex: 'lungejump', sets: 4, reps: '8/腿' },
            { ex: 'twist', sets: 4, reps: '12–15' }
          ],
          D: [
            { ex: 'ohp', sets: 4, reps: '8–10' },
            { ex: 'lateral', sets: 4, reps: '12–15' },
            { ex: 'plank', sets: 4, reps: '30–45秒' }
          ]
        }
      }
    };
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
        group: groupId
      });
    }
    return {
      version: 1,
      roster: roster,
      groups: [
        { id: 'g1', name: '1组', startStation: 0 },
        { id: 'g2', name: '2组', startStation: 1 },
        { id: 'g3', name: '3组', startStation: 2 },
        { id: 'g4', name: '4组', startStation: 3 }
      ],
      templates: getDefaultTemplates(),
      weights: {},
      logs: {},
      tests: {},
      goals: {}
    };
  }

  function getGroupAthletes(state, groupId) {
    return state.roster.filter(function (a) { return a.group === groupId; });
  }

  function getGroup(state, groupId) {
    return state.groups.find(function (g) { return g.id === groupId; });
  }

  function getTemplate(state, templateId) {
    return state.templates[templateId] || state.templates.base;
  }

  function getSessionTemplate(state, session) {
    return getTemplate(state, session.templateId);
  }

  function getTemplateLabel(state, session) {
    const t = getSessionTemplate(state, session);
    return t.description || t.name || session.templateId;
  }

  function getSessionTotalSets(state, session) {
    const template = getSessionTemplate(state, session);
    let total = 0;
    STATIONS.forEach(function (station) {
      (template.stations[station] || []).forEach(function (entry) {
        total += Number(entry.sets) || 0;
      });
    });
    return total;
  }

  function getGroupRotation(state, groupId) {
    const group = getGroup(state, groupId);
    const start = group ? Number(group.startStation) || 0 : 0;
    return [0, 1, 2, 3].map(function (i) {
      return STATIONS[(start + i) % 4];
    });
  }

  function getUsedLoadedExercises(state) {
    const found = new Set();
    TEMPLATE_ORDER.forEach(function (tid) {
      const template = state.templates[tid];
      if (!template) return;
      STATIONS.forEach(function (station) {
        (template.stations[station] || []).forEach(function (entry) {
          if (EXERCISES[entry.ex] && EXERCISES[entry.ex].loaded) found.add(entry.ex);
        });
      });
    });
    return LOADED_ORDER.filter(function (ex) { return found.has(ex); });
  }

  function getExerciseReps(state, exId) {
    for (const tid of TEMPLATE_ORDER) {
      const template = state.templates[tid];
      if (!template) continue;
      for (const station of STATIONS) {
        const found = (template.stations[station] || []).find(function (entry) { return entry.ex === exId; });
        if (found) return found.sets + '组 × ' + found.reps;
      }
    }
    return '';
  }

  function weightKey(groupId, exId) {
    return groupId + '|' + exId;
  }

  function isLoaded(exId) {
    return !!(EXERCISES[exId] && EXERCISES[exId].loaded);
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

  function advanceWeight(exId, prev) {
    const ex = EXERCISES[exId];
    if (!ex || !ex.loaded || prev == null) return prev;
    if (ex.loadType === 'kettlebell') return nextKettlebell(prev);
    return Number((prev + (ex.increment || 2.5)).toFixed(2));
  }

  function returnWeight(exId, prev) {
    const ex = EXERCISES[exId];
    if (!ex || !ex.loaded || prev == null) return prev;
    const target = prev * 0.875;
    if (ex.loadType === 'kettlebell') return nearestKettlebell(target);
    return roundToPlate(target);
  }

  function getWeight(state, groupId, exId, week) {
    const ws = getWeightState(state, groupId, exId);
    if (!ws) return null;
    const w = Number(week);
    if (w === 1) return numberOrNull(ws.start);
    if (ws.edits && ws.edits[w] !== undefined && ws.edits[w] !== null && ws.edits[w] !== '') {
      return Number(ws.edits[w]);
    }
    if (w === 8) {
      const beforeBreak = getWeight(state, groupId, exId, 6);
      return beforeBreak == null ? null : returnWeight(exId, beforeBreak);
    }
    const prev = getWeight(state, groupId, exId, w - 1);
    if (prev == null) return null;
    if (ws.holds && ws.holds[w - 1]) return prev;
    return advanceWeight(exId, prev);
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
    const sample = {
      g1: { squat: 40, trapbar: 50, bench: 30, bulgarian: 8, ohp: 10, lateral: 5, twist: 8 },
      g2: { squat: 50, trapbar: 60, bench: 35, bulgarian: 10, ohp: 12, lateral: 5, twist: 10 },
      g3: { squat: 60, trapbar: 70, bench: 40, bulgarian: 12, ohp: 15, lateral: 8, twist: 10 },
      g4: { squat: 70, trapbar: 80, bench: 45, bulgarian: 15, ohp: 15, lateral: 8, twist: 12 }
    };
    Object.keys(sample).forEach(function (gid) {
      Object.keys(sample[gid]).forEach(function (ex) {
        setStartWeight(next, gid, ex, sample[gid][ex]);
      });
    });
    const demoDates = SESSIONS.slice(0, 2).map(function (s) { return s.date; });
    demoDates.forEach(function (date, index) {
      next.roster.forEach(function (athlete) {
        const log = ensureLog(next, date, athlete.id);
        log.attend = true;
        log.sets = index === 1 && athlete.id === 'p7' ? 40 : getSessionTotalSets(next, SESSIONS.find(function (s) { return s.date === date; }));
      });
    });
    setHold(next, 'g2', 'squat', 1, true);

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
    HOLIDAY_START: HOLIDAY_START,
    HOLIDAY_END: HOLIDAY_END,
    TRAINING_DAYS: TRAINING_DAYS,
    KETTLEBELL_SIZES: KETTLEBELL_SIZES,
    WEEKDAYS: WEEKDAYS,
    STATIONS: STATIONS,
    TEMPLATE_ORDER: TEMPLATE_ORDER,
    WEEK_NUMBERS: WEEK_NUMBERS,
    KPI_METRICS: KPI_METRICS,
    EXERCISES: EXERCISES,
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
    getDefaultTemplates: getDefaultTemplates,
    createDefaultState: createDefaultState,
    getGroupAthletes: getGroupAthletes,
    getGroup: getGroup,
    getTemplate: getTemplate,
    getSessionTemplate: getSessionTemplate,
    getTemplateLabel: getTemplateLabel,
    getSessionTotalSets: getSessionTotalSets,
    getGroupRotation: getGroupRotation,
    getUsedLoadedExercises: getUsedLoadedExercises,
    getExerciseReps: getExerciseReps,
    weightKey: weightKey,
    isLoaded: isLoaded,
    getWeightState: getWeightState,
    ensureWeightState: ensureWeightState,
    nextKettlebell: nextKettlebell,
    nearestKettlebell: nearestKettlebell,
    roundToPlate: roundToPlate,
    advanceWeight: advanceWeight,
    returnWeight: returnWeight,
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
