/* Streak Duo — frontend */
'use strict';

const EMOJIS = [
  '📚', '📖', '🏃', '💪', '🧘', '🥗', '💧', '😴',
  '🧠', '✍️', '🎯', '💻', '🎸', '🌅', '🚭', '🧹',
  '🙏', '🎨', '🗣️', '🧑‍💻'
];

const USERS = ['me', 'friend'];
const POLL_MS = 3500;

const state = {
  data: null,
  selected: todayLocal(),
  loaded: false,
  editingId: null,
  deletingId: null,
  offline: false,
};

let writeChain = Promise.resolve();
let opSeq = 0;
const pendingMarks = new Map();

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

/* Send writes one at a time so two responses can't race each other. */
function enqueueWrite(fn) {
  const next = writeChain.then(fn, fn);
  writeChain = next.catch(() => {});
  return next;
}

/* Take fresh server data, then re-apply optimistic marks still waiting in the queue. */
function commitServerState(data) {
  state.data = data;
  for (const op of pendingMarks.values()) {
    if (state.data.tasks.some((task) => task.id === op.taskId)) {
      applyMarkLocal(op.taskId, op.user, op.day, op.status);
    }
  }
  render();
}

/* --------------------------------------------------------------------------
   Helpers
   -------------------------------------------------------------------------- */

const esc = (value = '') => String(value).replace(/[&<>"']/g, (ch) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[ch]));

function pad(n) { return String(n).padStart(2, '0'); }

function isoOf(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function dateFrom(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0);
}

function todayLocal() { return isoOf(new Date()); }

function isoAdd(iso, delta) {
  const d = dateFrom(iso);
  d.setDate(d.getDate() + delta);
  return isoOf(d);
}

function daysBetween(a, b) {
  return Math.round((dateFrom(b) - dateFrom(a)) / 86400000);
}

const fmtLong = (iso) => new Intl.DateTimeFormat('en-GB', {
  weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
}).format(dateFrom(iso));

const fmtMedium = (iso) => new Intl.DateTimeFormat('en-GB', {
  weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
}).format(dateFrom(iso));

const fmtShort = (iso) => new Intl.DateTimeFormat('en-GB', {
  day: 'numeric', month: 'short',
}).format(dateFrom(iso));

const fmtWeekday = (iso) => new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
}).format(dateFrom(iso));

function initialOf(name) {
  return (name || '?').trim().charAt(0).toUpperCase() || '?';
}

function shortName(name) {
  const clean = String(name || '').trim();
  return clean.length > 10 ? clean.slice(0, 9) + '…' : clean;
}

function lastNDays(n) {
  const end = state.data ? state.data.today : todayLocal();
  return Array.from({ length: n }, (_, i) => isoAdd(end, i - (n - 1)));
}

/* --------------------------------------------------------------------------
   API
   -------------------------------------------------------------------------- */

async function request(url, body) {
  const options = body
    ? {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }
    : {};
  const response = await fetch(url, options);
  let payload = null;
  try { payload = await response.json(); } catch (_) { /* ignore */ }
  if (!response.ok) {
    throw new Error(payload && payload.error ? payload.error : `Request fail (${response.status})`);
  }
  return payload;
}

const API = {
  data: () => request('/api/data'),
  mark: (payload) => request('/api/mark', payload),
  addTask: (payload) => request('/api/tasks', payload),
  updateTask: (payload) => request('/api/tasks/update', payload),
  deleteTask: (payload) => request('/api/tasks/delete', payload),
  names: (payload) => request('/api/names', payload),
};

/* --------------------------------------------------------------------------
   Data helpers
   -------------------------------------------------------------------------- */

function statusOf(taskId, user, day) {
  return state.data?.records?.[taskId]?.[user]?.[day] || null;
}

function applyMarkLocal(taskId, user, day, status) {
  const records = state.data.records;
  if (!records[taskId]) records[taskId] = {};
  if (!records[taskId][user]) records[taskId][user] = {};
  const rec = records[taskId][user];
  if (status) rec[day] = status;
  else delete rec[day];
  if (!Object.keys(rec).length) delete records[taskId][user];
  if (!Object.keys(records[taskId]).length) delete records[taskId];
}

function currentStreak(taskId, user) {
  const rec = state.data?.records?.[taskId]?.[user] || {};
  const today = state.data.today;
  if (rec[today] === 'missed') return 0;
  let cursor = rec[today] === 'done' ? today : isoAdd(today, -1);
  let count = 0;
  while (rec[cursor] === 'done' && count < 4000) {
    count += 1;
    cursor = isoAdd(cursor, -1);
  }
  return count;
}

function bestCurrentStreak(user) {
  return state.data.tasks.reduce((best, task) => Math.max(best, currentStreak(task.id, user)), 0);
}

function taskDoneTotal(taskId, user) {
  const rec = state.data?.records?.[taskId]?.[user] || {};
  return Object.values(rec).filter((value) => value === 'done').length;
}

function totalDone(user) {
  return state.data.tasks.reduce((sum, task) => sum + taskDoneTotal(task.id, user), 0);
}

function weekCount(user) {
  const days = new Set(lastNDays(7));
  return state.data.tasks.reduce((sum, task) => {
    const rec = state.data?.records?.[task.id]?.[user] || {};
    return sum + Object.entries(rec).filter(([day, value]) => value === 'done' && days.has(day)).length;
  }, 0);
}

function statsFor(user, day) {
  const tasks = state.data.tasks;
  const done = tasks.filter((task) => statusOf(task.id, user, day) === 'done').length;
  const missed = tasks.filter((task) => statusOf(task.id, user, day) === 'missed').length;
  return { done, missed, total: tasks.length };
}

function allDone(user, day) {
  const tasks = state.data.tasks;
  return tasks.length > 0 && tasks.every((task) => statusOf(task.id, user, day) === 'done');
}

/* --------------------------------------------------------------------------
   Render
   -------------------------------------------------------------------------- */

function render() {
  if (!state.data) return;
  if (!state.selected || state.selected > state.data.today) state.selected = state.data.today;

  renderPlayers();
  renderDaybar();
  renderTable();
  renderWeek();
  renderFooter();
}

function renderPlayers() {
  const data = state.data;
  const day = state.selected;
  const isToday = day === data.today;
  const weekly = { me: weekCount('me'), friend: weekCount('friend') };
  const leader = weekly.me === weekly.friend ? null : (weekly.me > weekly.friend ? 'me' : 'friend');

  $('#players').innerHTML = USERS.map((user, index) => {
    const name = data.names[user];
    const stats = statsFor(user, day);
    const pct = stats.total ? Math.round((stats.done / stats.total) * 100) : 0;
    const best = bestCurrentStreak(user);
    const crown = leader === user ? '<span class="crown" title="Ahead this week">👑</span>' : '';
    return `
      ${index === 1 ? '<div class="vs" aria-hidden="true">VS</div>' : ''}
      <article class="player ${user}">
        <div class="avatar" aria-hidden="true">${esc(initialOf(name))}</div>
        <div class="player-main">
          <div class="player-top">
            <button class="player-name" type="button" data-edit-name="${user}" title="Edit names">
              <span>${esc(name)}</span><span class="pencil" aria-hidden="true">✎</span>
            </button>
            ${crown}
          </div>
          <div class="player-meta">
            <span title="Best current streak">🔥 ${best}-day streak</span>
            <span title="Total ticks so far">✅ ${totalDone(user)} total</span>
            <span title="Ticks in the last 7 days">📅 ${weekly[user]} this week</span>
          </div>
          <div class="progress"><span style="width:${pct}%"></span></div>
          <div class="player-foot">
            <span>${stats.done}/${stats.total} ${isToday ? 'today' : 'that day'}</span>
            <span>${pct}%</span>
          </div>
        </div>
      </article>
    `;
  }).join('');
}

function renderDaybar() {
  const data = state.data;
  const day = state.selected;
  const diff = daysBetween(data.today, day);
  const isToday = diff === 0;

  let prefix = '';
  if (diff === 0) prefix = 'Today · ';
  else if (diff === -1) prefix = 'Yesterday · ';

  const compactDate = window.matchMedia('(max-width: 760px)').matches;
  $('#dayLabel').textContent = `${prefix}${compactDate ? fmtMedium(day) : fmtLong(day)}`;
  $('#daySub').textContent = isToday
    ? "Mark today's progress"
    : (diff < 0 ? 'Past day — you can still fill in a missed tick' : '');

  const picker = $('#datePicker');
  picker.value = day;
  picker.max = data.today;
  $('#nextDay').disabled = day >= data.today;
  $('#todayBtn').disabled = isToday;
}

function renderTable() {
  const data = state.data;
  const tasks = data.tasks;
  const day = state.selected;
  const isToday = day === data.today;

  $('#colMe').textContent = data.names.me;
  $('#colFriend').textContent = data.names.friend;
  $('#tableTitle').textContent = isToday ? "Today's tasks" : `Tasks · ${fmtShort(day)}`;
  $('#tableSub').textContent = isToday
    ? 'Tick ✓ when done, cross ✗ when not.'
    : "Past day's record — you can still update ticks and crosses.";

  const table = $('#taskTable');
  const empty = $('#emptyState');
  table.hidden = tasks.length === 0;
  empty.hidden = tasks.length !== 0;

  if (!tasks.length) {
    $('#taskBody').innerHTML = '';
    return;
  }

  $('#taskBody').innerHTML = tasks.map((task) => {
    const mine = statusOf(task.id, 'me', day);
    const theirs = statusOf(task.id, 'friend', day);
    const myTotal = taskDoneTotal(task.id, 'me');
    const theirTotal = taskDoneTotal(task.id, 'friend');

    return `
      <tr data-task="${esc(task.id)}">
        <td class="task-cell" data-label="Task">
          <div class="task-emoji" aria-hidden="true">${esc(task.emoji)}</div>
          <div class="task-info">
            <div class="task-title">${esc(task.title)}</div>
            <div class="task-sub" title="Total ticks so far">
              ${esc(shortName(data.names.me))} ${myTotal} · ${esc(shortName(data.names.friend))} ${theirTotal} total
            </div>
          </div>
          <div class="task-actions">
            <button class="ghost-btn" type="button" data-action="edit-task" title="Edit task" aria-label="Edit task">✎</button>
            <button class="ghost-btn danger" type="button" data-action="delete-task" title="Delete task" aria-label="Delete task">🗑</button>
          </div>
        </td>
        ${markCell(task, 'me', mine)}
        ${markCell(task, 'friend', theirs)}
        <td class="week-cell" data-label="Last 7 days">
          ${weekDots(task)}
        </td>
      </tr>
    `;
  }).join('');
}

function markCell(task, user, status) {
  const name = state.data.names[user];
  const streak = currentStreak(task.id, user);
  return `
    <td class="mark-cell" data-label="${esc(name)}">
      <div class="mark-wrap">
        <button class="mark-btn done ${status === 'done' ? 'active' : ''}" type="button"
          data-action="mark" data-user="${user}" data-status="done"
          aria-pressed="${status === 'done'}"
          aria-label="${esc(task.title)} — ${esc(name)} — done"
          title="Done ✓">✓</button>
        <button class="mark-btn miss ${status === 'missed' ? 'active' : ''}" type="button"
          data-action="mark" data-user="${user}" data-status="missed"
          aria-pressed="${status === 'missed'}"
          aria-label="${esc(task.title)} — ${esc(name)} — missed"
          title="Missed ✗">✗</button>
        <span class="streak-chip ${streak > 0 ? 'hot' : ''}" title="${streak}-day current streak">🔥 ${streak}</span>
      </div>
    </td>
  `;
}

function weekDots(task) {
  const days = lastNDays(7);
  return `<div class="week">${USERS.map((user) => `
    <div class="week-row ${user}">
      <span class="week-label" title="${esc(state.data.names[user])}">${esc(initialOf(state.data.names[user]))}</span>
      <span class="dots">${days.map((day) => {
        const status = statusOf(task.id, user, day);
        const cls = status || 'none';
        const label = status === 'done' ? 'done' : (status === 'missed' ? 'missed' : 'none');
        return `<i class="dot ${cls}" title="${fmtShort(day)} — ${label}"></i>`;
      }).join('')}</span>
    </div>
  `).join('')}</div>`;
}

function renderWeek() {
  const data = state.data;
  const tasks = data.tasks;
  const days = lastNDays(7);

  const head = `
    <div class="heat-head" aria-hidden="true">
      <span></span>
      <div class="heat-days">
        ${days.map((day) => `
          <span class="${day === data.today ? 'is-today' : ''}">
            ${fmtWeekday(day)}<b>${dateFrom(day).getDate()}</b>
          </span>
        `).join('')}
      </div>
      <span class="heat-total-head">7d</span>
    </div>
  `;

  const rows = USERS.map((user) => {
    let total = 0;
    const cells = days.map((day) => {
      const done = tasks.filter((task) => statusOf(task.id, user, day) === 'done').length;
      total += done;
      const ratio = tasks.length ? done / tasks.length : 0;
      const alpha = tasks.length ? (0.08 + 0.72 * ratio) : 0.04;
      return `<div class="heat-cell ${day === data.today ? 'is-today' : ''}"
        style="--alpha:${alpha.toFixed(2)}"
        title="${fmtShort(day)}: ${done}/${tasks.length} done">${tasks.length ? `<span>${done}</span>` : ''}</div>`;
    }).join('');

    return `
      <div class="heat-row ${user}">
        <span class="heat-name" title="${esc(data.names[user])}">${esc(initialOf(data.names[user]))}</span>
        <div class="heat-cells">${cells}</div>
        <span class="heat-total" title="Total ticks in the last 7 days">${total}</span>
      </div>
    `;
  }).join('');

  $('#weekGrid').innerHTML = head + rows;
  $('#weekTotal').textContent = `🔥 ${shortName(data.names.me)} ${weekCount('me')} · ${shortName(data.names.friend)} ${weekCount('friend')}`;
}

function renderFooter() {
  const data = state.data;
  const origin = location.origin;
  const isLocalhost = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
  const share = isLocalhost ? (data.lanUrl || origin) : origin;
  $('#shareUrl').textContent = share;
  $('#shareUrl').title = share;
}

/* --------------------------------------------------------------------------
   Sync indicator, toasts, confetti
   -------------------------------------------------------------------------- */

function setSync(kind) {
  const el = $('#sync');
  el.classList.remove('ok', 'error');
  if (kind === 'ok') {
    el.classList.add('ok');
    $('#syncText').textContent = 'Live';
    el.title = "Auto-sync is on — your friend's updates appear automatically";
    state.offline = false;
  } else {
    el.classList.add('error');
    $('#syncText').textContent = 'Offline';
    el.title = "Can't connect to the server";
    state.offline = true;
  }
}

function toast(message, type = 'info') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  $('#toasts').appendChild(el);
  setTimeout(() => el.classList.add('out'), 2800);
  setTimeout(() => el.remove(), 3200);
}

function celebrate(big) {
  const colors = ['#ff9a4d', '#2dd4a7', '#a78bfa', '#ffd43b', '#ff8787', '#4dabf7'];
  const count = big ? 64 : 30;
  for (let i = 0; i < count; i += 1) {
    const piece = document.createElement('i');
    piece.className = 'confetti-piece';
    piece.style.left = `${Math.random() * 100}vw`;
    piece.style.background = colors[Math.floor(Math.random() * colors.length)];
    piece.style.width = `${6 + Math.random() * 6}px`;
    piece.style.height = `${8 + Math.random() * 10}px`;
    piece.style.setProperty('--dx', `${Math.random() * 220 - 110}px`);
    piece.style.setProperty('--rot', `${Math.random() * 720 - 360}deg`);
    piece.style.setProperty('--dur', `${1.6 + Math.random() * 1.4}s`);
    piece.style.animationDelay = `${Math.random() * 0.25}s`;
    document.body.appendChild(piece);
    setTimeout(() => piece.remove(), 3800);
  }
}

/* --------------------------------------------------------------------------
   Actions
   -------------------------------------------------------------------------- */

async function setMark(taskId, user, day, status) {
  if (!state.data) return;

  const previous = statusOf(taskId, user, day);
  const before = { me: allDone('me', day), friend: allDone('friend', day) };

  const opId = ++opSeq;
  pendingMarks.set(opId, { taskId, user, day, status });
  applyMarkLocal(taskId, user, day, status);
  render();

  try {
    const data = await enqueueWrite(() => API.mark({ taskId, user, date: day, status }));
    pendingMarks.delete(opId);
    commitServerState(data);
    setSync('ok');

    if (status === 'done') {
      const after = { me: allDone('me', day), friend: allDone('friend', day) };
      const newlyMe = !before.me && after.me;
      const newlyFriend = !before.friend && after.friend;
      if (newlyMe || newlyFriend) {
        const both = after.me && after.friend;
        celebrate(both);
        if (both) toast('Nice! You both completed every task 🎉', 'success');
        else toast(`${state.data.names[newlyMe ? 'me' : 'friend']} completed every task 🔥`, 'success');
      }
    }
  } catch (error) {
    pendingMarks.delete(opId);
    applyMarkLocal(taskId, user, day, previous);
    for (const op of pendingMarks.values()) {
      if (state.data.tasks.some((task) => task.id === op.taskId)) {
        applyMarkLocal(op.taskId, op.user, op.day, op.status);
      }
    }
    render();
    setSync('error');
    toast(error.message, 'error');
  }
}

async function poll() {
  if (!state.loaded || document.hidden || pendingMarks.size > 0) return;
  try {
    const data = await API.data();
    const pick = (d) => JSON.stringify({ names: d.names, tasks: d.tasks, records: d.records, today: d.today, lanUrl: d.lanUrl });
    if (pick(data) !== pick(state.data)) {
      state.data = data;
      if (!state.selected || state.selected > data.today) state.selected = data.today;
      render();
    }
    if (state.offline) setSync('ok');
  } catch (_) {
    if (!state.offline) setSync('error');
  }
}

/* --------------------------------------------------------------------------
   Dialogs
   -------------------------------------------------------------------------- */

function openDialog(dialog) {
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else dialog.setAttribute('open', '');
}

function fillEmojiSelect(select) {
  select.innerHTML = EMOJIS.map((emoji) => `<option value="${emoji}">${emoji}</option>`).join('');
}

function setEmojiValue(select, emoji) {
  if (!Array.from(select.options).some((option) => option.value === emoji)) {
    const option = document.createElement('option');
    option.value = emoji;
    option.textContent = emoji;
    select.appendChild(option);
  }
  select.value = emoji;
}

function openNameDialog() {
  if (!state.data) return;
  $('#nameMe').value = state.data.names.me;
  $('#nameFriend').value = state.data.names.friend;
  openDialog($('#nameDialog'));
}

function openEditTask(taskId) {
  const task = state.data?.tasks.find((item) => item.id === taskId);
  if (!task) return;
  state.editingId = taskId;
  setEmojiValue($('#editEmoji'), task.emoji);
  $('#editTitle').value = task.title;
  openDialog($('#editDialog'));
  setTimeout(() => $('#editTitle').select(), 40);
}

function openDeleteTask(taskId) {
  const task = state.data?.tasks.find((item) => item.id === taskId);
  if (!task) return;
  state.deletingId = taskId;
  $('#confirmText').textContent = `"${task.title}" and its entire history will be deleted. This can't be undone.`;
  openDialog($('#confirmDialog'));
}

/* --------------------------------------------------------------------------
   Events
   -------------------------------------------------------------------------- */

function bindEvents() {
  fillEmojiSelect($('#taskEmoji'));
  fillEmojiSelect($('#editEmoji'));
  $('#taskEmoji').value = '📚';
  $('#editEmoji').value = '🎯';

  $('#settingsBtn').addEventListener('click', openNameDialog);
  $('#players').addEventListener('click', (event) => {
    if (event.target.closest('[data-edit-name]')) openNameDialog();
  });

  $('#prevDay').addEventListener('click', () => setSelected(isoAdd(state.selected, -1)));
  $('#nextDay').addEventListener('click', () => setSelected(isoAdd(state.selected, 1)));
  $('#todayBtn').addEventListener('click', () => setSelected(state.data.today));
  $('#datePicker').addEventListener('change', (event) => {
    if (event.target.value) setSelected(event.target.value);
  });

  $('#taskBody').addEventListener('click', (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    const row = button.closest('tr[data-task]');
    if (!row) return;
    const taskId = row.dataset.task;

    if (button.dataset.action === 'mark') {
      const user = button.dataset.user;
      const target = button.dataset.status;
      const current = statusOf(taskId, user, state.selected);
      const next = current === target ? null : target;
      setMark(taskId, user, state.selected, next);
    } else if (button.dataset.action === 'edit-task') {
      openEditTask(taskId);
    } else if (button.dataset.action === 'delete-task') {
      openDeleteTask(taskId);
    }
  });

  $('#addForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const input = $('#taskTitle');
    const title = input.value.trim();
    if (!title) {
      input.focus();
      return;
    }
    const button = $('#addBtn');
    button.disabled = true;
    try {
      const data = await enqueueWrite(() => API.addTask({ title, emoji: $('#taskEmoji').value }));
      commitServerState(data);
      input.value = '';
      setSync('ok');
      toast(`"${title}" added — keep the streak alive 😎`, 'success');
      input.focus();
    } catch (error) {
      toast(error.message, 'error');
    } finally {
      button.disabled = false;
    }
  });

  $('#nameForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const me = $('#nameMe').value.trim();
    const friend = $('#nameFriend').value.trim();
    if (!me || !friend) {
      toast('Enter both names.', 'error');
      return;
    }
    try {
      const data = await enqueueWrite(() => API.names({ me, friend }));
      commitServerState(data);
      setSync('ok');
      $('#nameDialog').close();
      toast('Names saved ✅', 'success');
    } catch (error) {
      toast(error.message, 'error');
    }
  });

  $('#editForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const title = $('#editTitle').value.trim();
    if (!title) return;
    try {
      const data = await enqueueWrite(() => API.updateTask({
        taskId: state.editingId,
        title,
        emoji: $('#editEmoji').value,
      }));
      commitServerState(data);
      setSync('ok');
      $('#editDialog').close();
      toast('Task updated ✅', 'success');
    } catch (error) {
      toast(error.message, 'error');
    }
  });

  $('#confirmDelete').addEventListener('click', async () => {
    if (!state.deletingId) return;
    try {
      const data = await enqueueWrite(() => API.deleteTask({ taskId: state.deletingId }));
      commitServerState(data);
      setSync('ok');
      $('#confirmDialog').close();
      toast('Task deleted.', 'success');
    } catch (error) {
      toast(error.message, 'error');
    }
  });

  $('#copyBtn').addEventListener('click', async () => {
    const text = $('#shareUrl').textContent;
    try {
      await navigator.clipboard.writeText(text);
      toast('Link copied — send it to your friend 📋', 'success');
    } catch (_) {
      const range = document.createRange();
      range.selectNodeContents($('#shareUrl'));
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      toast('Link selected — press Ctrl+C.', 'info');
    }
  });

  $$('dialog').forEach((dialog) => {
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) dialog.close();
      if (event.target.closest('[data-close]')) dialog.close();
    });
  });

  document.addEventListener('keydown', (event) => {
    const typing = event.target.matches('input, select, textarea');
    const dialogOpen = $$('dialog[open]').length > 0;
    if (typing || dialogOpen) return;

    if (event.key === 'ArrowLeft') setSelected(isoAdd(state.selected, -1));
    else if (event.key === 'ArrowRight') setSelected(isoAdd(state.selected, 1));
    else if (event.key === '/') {
      event.preventDefault();
      $('#taskTitle').focus();
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) poll();
  });

  let resizeTimer = null;
  window.addEventListener('resize', () => {
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (state.data) render();
    }, 150);
  });
}

function setSelected(iso) {
  if (!state.data || !iso) return;
  let next = iso;
  if (next > state.data.today) next = state.data.today;
  if (next < '2000-01-01') next = '2000-01-01';
  state.selected = next;
  render();
}

/* --------------------------------------------------------------------------
   Boot
   -------------------------------------------------------------------------- */

async function loadInitial() {
  try {
    const data = await API.data();
    state.data = data;
    state.selected = data.today;
    state.loaded = true;
    setSync('ok');
    render();
  } catch (_) {
    setSync('error');
    if (!state.offline) toast("Couldn't connect to the server. Is it running?", 'error');
    setTimeout(loadInitial, 2500);
  }
}

async function boot() {
  bindEvents();
  await loadInitial();
  setInterval(poll, POLL_MS);
}

document.addEventListener('DOMContentLoaded', boot);
