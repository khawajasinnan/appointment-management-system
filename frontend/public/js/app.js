/* Appointment Management System - single page frontend (presentation tier).
 * Talks to the backend through the same-origin /api reverse proxy (Nginx). */
(function () {
  'use strict';

  const TOKEN_KEY = 'ams_token';
  const USER_KEY = 'ams_user';
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  const state = {
    token: localStorage.getItem(TOKEN_KEY),
    user: JSON.parse(localStorage.getItem(USER_KEY) || 'null'),
    booking: { date: null, time: null },
  };

  // ------------------------------------------------------------------ helpers
  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
  }

  function formatDate(dateStr, opts) {
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(undefined, opts || {
      weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
    });
  }

  function toast(message, type = 'success') {
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.setAttribute('data-testid', `toast-${type}`);
    el.textContent = message;
    $('#toast-container').appendChild(el);
    setTimeout(() => el.remove(), 4000);
  }

  function setLoading(button, loading, label) {
    if (!button) return;
    if (loading) {
      button.dataset.label = button.textContent;
      button.textContent = label || 'Please wait...';
      button.disabled = true;
    } else {
      button.textContent = button.dataset.label || button.textContent;
      button.disabled = false;
    }
  }

  async function api(path, { method = 'GET', body } = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (state.token) headers.Authorization = `Bearer ${state.token}`;
    let res;
    try {
      res = await fetch(`/api${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
    } catch {
      throw new Error('Cannot reach the server. Please check your connection.');
    }
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && state.token && !path.startsWith('/auth/')) {
      clearSession();
      showAuth();
      throw new Error(data.error || 'Your session has expired, please log in again');
    }
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
  }

  // ------------------------------------------------------------------ session
  function saveSession(token, user) {
    state.token = token;
    state.user = user;
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  }

  function clearSession() {
    state.token = null;
    state.user = null;
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  }

  // ------------------------------------------------------------------ auth view
  function showAuth() {
    $('#app-view').classList.add('hidden');
    $('#auth-view').classList.remove('hidden');
    if (location.hash) history.replaceState(null, '', location.pathname);
  }

  function showAuthMessage(message, type = 'error') {
    const el = $('#auth-message');
    el.textContent = message;
    el.className = `form-message ${type}`;
  }

  function switchTab(tab) {
    $$('.tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === tab));
    $('#login-form').classList.toggle('hidden', tab !== 'login');
    $('#register-form').classList.toggle('hidden', tab !== 'register');
    $('#auth-message').className = 'form-message hidden';
  }

  async function onLogin(event) {
    event.preventDefault();
    const email = $('#login-email').value.trim();
    const password = $('#login-password').value;
    if (!email || !password) return showAuthMessage('Please enter your email and password');
    const btn = $('#login-submit');
    setLoading(btn, true, 'Logging in...');
    try {
      const data = await api('/auth/login', { method: 'POST', body: { email, password } });
      saveSession(data.token, data.user);
      $('#login-form').reset();
      enterApp();
      toast(`Welcome back, ${data.user.name}!`);
    } catch (err) {
      showAuthMessage(err.message);
    } finally {
      setLoading(btn, false);
    }
    return undefined;
  }

  async function onRegister(event) {
    event.preventDefault();
    const body = {
      name: $('#register-name').value.trim(),
      email: $('#register-email').value.trim(),
      phone: $('#register-phone').value.trim(),
      password: $('#register-password').value,
    };
    if (!body.name || !body.email || !body.password) {
      return showAuthMessage('Please fill in your name, email and password');
    }
    const btn = $('#register-submit');
    setLoading(btn, true, 'Creating account...');
    try {
      const data = await api('/auth/register', { method: 'POST', body });
      saveSession(data.token, data.user);
      $('#register-form').reset();
      enterApp();
      toast('Account created successfully!');
    } catch (err) {
      showAuthMessage(err.message);
    } finally {
      setLoading(btn, false);
    }
    return undefined;
  }

  async function onLogout() {
    try {
      await api('/auth/logout', { method: 'POST' });
    } catch {
      /* the local session is cleared anyway */
    }
    clearSession();
    switchTab('login');
    showAuth();
    showAuthMessage('You have been logged out.', 'success');
  }

  // ------------------------------------------------------------------ router
  const ROUTES = {
    dashboard: renderDashboard,
    book: renderBook,
    appointments: renderAppointments,
    profile: renderProfile,
  };

  function enterApp() {
    $('#auth-view').classList.add('hidden');
    $('#app-view').classList.remove('hidden');
    $('#nav-user').textContent = state.user ? state.user.name : '';
    if (!location.hash || location.hash === '#/') location.hash = '#/dashboard';
    else route();
  }

  function route() {
    if (!state.token) return showAuth();
    const name = (location.hash.replace('#/', '') || 'dashboard').split('?')[0];
    const page = ROUTES[name] ? name : 'dashboard';
    $$('.page').forEach((p) => p.classList.add('hidden'));
    $(`#page-${page}`).classList.remove('hidden');
    $$('.nav a').forEach((a) => a.classList.toggle('active', a.dataset.route === page));
    $('#main-nav').classList.remove('open');
    ROUTES[page]();
    return undefined;
  }

  // ------------------------------------------------------------------ rendering
  function statusBadge(status) {
    return `<span class="status-badge status-${escapeHtml(status)}" data-testid="status">${escapeHtml(status)}</span>`;
  }

  function appointmentCard(a, withActions = true) {
    const actions = withActions ? `
      <div class="actions">
        <button class="btn btn-ghost btn-sm btn-view" data-id="${escapeHtml(a.id)}">Details</button>
        ${a.canConfirm ? `<button class="btn btn-success btn-sm btn-confirm" data-id="${escapeHtml(a.id)}">Approve</button>` : ''}
        ${a.canReschedule ? `<button class="btn btn-ghost btn-sm btn-reschedule" data-id="${escapeHtml(a.id)}">Reschedule</button>` : ''}
        ${a.canCancel ? `<button class="btn btn-danger btn-sm btn-cancel" data-id="${escapeHtml(a.id)}">Cancel</button>` : ''}
      </div>` : '';
    return `
      <article class="appointment-card" data-id="${escapeHtml(a.id)}">
        <div class="meta">
          <span class="code">${escapeHtml(a.id)}</span>
          <span class="when">${escapeHtml(formatDate(a.date))} · ${escapeHtml(a.time)}</span>
          <span class="muted">${escapeHtml(a.reason)}</span>
          ${statusBadge(a.status)}
        </div>
        ${actions}
      </article>`;
  }

  async function renderDashboard() {
    $('#welcome').textContent = `Welcome, ${state.user ? state.user.name : ''}`;
    try {
      const { appointments } = await api('/appointments');
      const now = new Date();
      const upcoming = appointments
        .filter((a) => a.status !== 'cancelled')
        .filter((a) => {
          const [y, m, d] = a.date.split('-').map(Number);
          const [hh, mm] = a.time.split(':').map(Number);
          return new Date(y, m - 1, d, hh, mm) > now;
        })
        .sort((x, y) => `${x.date} ${x.time}`.localeCompare(`${y.date} ${y.time}`));
      $('#stat-upcoming').textContent = upcoming.length;
      $('#stat-pending').textContent = appointments.filter((a) => a.status === 'pending').length;
      $('#stat-approved').textContent = appointments.filter((a) => a.status === 'approved').length;
      $('#stat-cancelled').textContent = appointments.filter((a) => a.status === 'cancelled').length;
      $('#upcoming-list').innerHTML = upcoming.length
        ? upcoming.slice(0, 3).map((a) => appointmentCard(a, false)).join('')
        : '<div class="empty">No upcoming appointments. <a href="#/book">Book one now</a>.</div>';
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  // ---- booking
  function updateBookingSummary() {
    const { date, time } = state.booking;
    const reason = $('#reason').value.trim();
    $('#booking-summary').textContent = date && time
      ? `Selected: ${formatDate(date)} at ${time}`
      : 'No slot selected yet.';
    $('#book-submit').disabled = !(date && time && reason.length >= 3);
  }

  async function loadDates(container, onSelect) {
    container.innerHTML = '<p class="muted">Loading dates...</p>';
    const { dates } = await api('/slots/dates');
    if (!dates.length) {
      container.innerHTML = '<div class="empty">No dates are open for booking.</div>';
      return;
    }
    container.innerHTML = dates.map((d) => `
      <button type="button" class="date-btn" data-date="${d.date}" ${d.available ? '' : 'disabled'}>
        <span class="day">${escapeHtml(d.weekday.slice(0, 3))}</span>
        <span class="date">${escapeHtml(formatDate(d.date, { day: 'numeric', month: 'short' }))}</span>
        <span class="free">${d.available} free</span>
      </button>`).join('');
    container.querySelectorAll('.date-btn').forEach((btn) => btn.addEventListener('click', () => {
      container.querySelectorAll('.date-btn').forEach((b) => b.classList.remove('selected'));
      btn.classList.add('selected');
      onSelect(btn.dataset.date);
    }));
  }

  async function loadSlots(date, container, onSelect) {
    container.innerHTML = '<p class="muted">Loading time slots...</p>';
    const { slots } = await api(`/slots?date=${encodeURIComponent(date)}`);
    if (!slots.length) {
      container.innerHTML = '<p class="muted">No time slots for this date.</p>';
      return;
    }
    container.innerHTML = slots.map((s) => `
      <button type="button" class="slot-btn" data-time="${s.time}" ${s.available ? '' : 'disabled'}
        title="${s.available ? 'Available' : escapeHtml(s.status)}">${s.time}</button>`).join('');
    container.querySelectorAll('.slot-btn').forEach((btn) => btn.addEventListener('click', () => {
      container.querySelectorAll('.slot-btn').forEach((b) => b.classList.remove('selected'));
      btn.classList.add('selected');
      onSelect(btn.dataset.time);
    }));
  }

  async function renderBook() {
    state.booking = { date: null, time: null };
    $('#booking-result').classList.add('hidden');
    $('#booking-form-area').classList.remove('hidden');
    $('#booking-form').reset();
    $('#selected-date-label').textContent = '';
    $('#slot-list').innerHTML = '<p class="muted">Select a date to see available time slots.</p>';
    updateBookingSummary();
    try {
      await loadDates($('#date-list'), selectBookingDate);
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  async function selectBookingDate(date) {
    state.booking = { date, time: null };
    $('#selected-date-label').textContent = `(${formatDate(date)})`;
    updateBookingSummary();
    try {
      await loadSlots(date, $('#slot-list'), (time) => {
        state.booking.time = time;
        updateBookingSummary();
      });
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  async function onBook(event) {
    event.preventDefault();
    const { date, time } = state.booking;
    const reason = $('#reason').value.trim();
    const btn = $('#book-submit');
    setLoading(btn, true, 'Booking...');
    try {
      const { appointment } = await api('/appointments', { method: 'POST', body: { date, time, reason } });
      $('#booking-id').textContent = appointment.id;
      $('#booking-when').textContent = `${formatDate(appointment.date)} at ${appointment.time} · status: ${appointment.status}`;
      $('#booking-form-area').classList.add('hidden');
      $('#booking-result').classList.remove('hidden');
      toast('Appointment booked successfully!');
    } catch (err) {
      toast(err.message, 'error');
      // Slot may have just been taken by someone else: refresh the slots.
      if (date) selectBookingDate(date);
    } finally {
      setLoading(btn, false);
      updateBookingSummary();
    }
  }

  // ---- appointment list
  async function renderAppointments() {
    const list = $('#appointment-list');
    list.innerHTML = '<p class="muted">Loading appointments...</p>';
    try {
      const status = $('#status-filter').value;
      const { appointments } = await api(`/appointments${status ? `?status=${status}` : ''}`);
      list.innerHTML = appointments.length
        ? appointments.map((a) => appointmentCard(a)).join('')
        : '<div class="empty">No appointments found. <a href="#/book">Book an appointment</a>.</div>';
    } catch (err) {
      list.innerHTML = '';
      toast(err.message, 'error');
    }
  }

  function openModal(html) {
    $('#modal-body').innerHTML = html;
    $('#modal').classList.remove('hidden');
  }

  function closeModal() {
    $('#modal').classList.add('hidden');
    $('#modal-body').innerHTML = '';
  }

  async function showDetails(id) {
    try {
      const { appointment: a } = await api(`/appointments/${encodeURIComponent(id)}`);
      openModal(`
        <h2>Appointment details</h2>
        <dl class="details" id="appointment-details">
          <dt>Appointment ID</dt><dd>${escapeHtml(a.id)}</dd>
          <dt>Date</dt><dd>${escapeHtml(formatDate(a.date))}</dd>
          <dt>Time</dt><dd>${escapeHtml(a.time)}</dd>
          <dt>Status</dt><dd>${statusBadge(a.status)}</dd>
          <dt>Reason</dt><dd>${escapeHtml(a.reason)}</dd>
          <dt>Booked on</dt><dd>${escapeHtml(new Date(a.createdAt).toLocaleString())}</dd>
          <dt>Last update</dt><dd>${escapeHtml(new Date(a.updatedAt).toLocaleString())}</dd>
        </dl>`);
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  function confirmCancel(id) {
    openModal(`
      <h2>Cancel appointment?</h2>
      <p>Appointment <strong>${escapeHtml(id)}</strong> will be cancelled and the time slot released.</p>
      <div class="actions">
        <button class="btn btn-ghost" id="confirm-no">Keep it</button>
        <button class="btn btn-danger" id="confirm-yes">Yes, cancel</button>
      </div>`);
    $('#confirm-no').addEventListener('click', closeModal);
    $('#confirm-yes').addEventListener('click', async (e) => {
      setLoading(e.currentTarget, true);
      try {
        await api(`/appointments/${encodeURIComponent(id)}/cancel`, { method: 'PATCH' });
        closeModal();
        toast('Appointment cancelled successfully');
        renderAppointments();
      } catch (err) {
        setLoading(e.currentTarget, false);
        toast(err.message, 'error');
      }
    });
  }

  async function approve(id) {
    try {
      await api(`/appointments/${encodeURIComponent(id)}/confirm`, { method: 'PATCH' });
      toast('Appointment approved successfully');
      renderAppointments();
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  async function openReschedule(id) {
    const choice = { date: null, time: null };
    openModal(`
      <h2>Reschedule ${escapeHtml(id)}</h2>
      <p class="muted">Choose a new date and time.</p>
      <div id="reschedule-dates" class="date-grid"></div>
      <h2>Time</h2>
      <div id="reschedule-slots" class="slot-grid"><p class="muted">Select a date first.</p></div>
      <div class="actions">
        <button class="btn btn-primary" id="reschedule-submit" disabled>Confirm new time</button>
      </div>`);
    const submit = $('#reschedule-submit');
    try {
      await loadDates($('#reschedule-dates'), async (date) => {
        choice.date = date;
        choice.time = null;
        submit.disabled = true;
        await loadSlots(date, $('#reschedule-slots'), (time) => {
          choice.time = time;
          submit.disabled = false;
        });
      });
    } catch (err) {
      toast(err.message, 'error');
    }
    submit.addEventListener('click', async () => {
      setLoading(submit, true, 'Saving...');
      try {
        await api(`/appointments/${encodeURIComponent(id)}/reschedule`, { method: 'PATCH', body: choice });
        closeModal();
        toast('Appointment rescheduled successfully');
        renderAppointments();
      } catch (err) {
        setLoading(submit, false);
        toast(err.message, 'error');
      }
    });
  }

  // ---- profile
  async function renderProfile() {
    try {
      const { user } = await api('/users/me');
      $('#profile-name').value = user.name;
      $('#profile-email').value = user.email;
      $('#profile-phone').value = user.phone || '';
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  async function onSaveProfile(event) {
    event.preventDefault();
    const btn = $('#profile-save');
    setLoading(btn, true, 'Saving...');
    try {
      const { user } = await api('/users/me', {
        method: 'PUT',
        body: { name: $('#profile-name').value.trim(), phone: $('#profile-phone').value.trim() },
      });
      saveSession(state.token, user);
      $('#nav-user').textContent = user.name;
      toast('Profile updated successfully');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setLoading(btn, false);
    }
  }

  async function onChangePassword(event) {
    event.preventDefault();
    const btn = $('#password-save');
    setLoading(btn, true, 'Updating...');
    try {
      await api('/users/me', {
        method: 'PUT',
        body: { currentPassword: $('#current-password').value, newPassword: $('#new-password').value },
      });
      $('#password-form').reset();
      toast('Password updated successfully');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setLoading(btn, false);
    }
  }

  // ------------------------------------------------------------------ wiring
  function init() {
    $$('.tab').forEach((t) => t.addEventListener('click', () => switchTab(t.dataset.tab)));
    $('#login-form').addEventListener('submit', onLogin);
    $('#register-form').addEventListener('submit', onRegister);
    $('#logout-btn').addEventListener('click', onLogout);
    $('#booking-form').addEventListener('submit', onBook);
    $('#reason').addEventListener('input', updateBookingSummary);
    $('#book-another').addEventListener('click', renderBook);
    $('#status-filter').addEventListener('change', renderAppointments);
    $('#profile-form').addEventListener('submit', onSaveProfile);
    $('#password-form').addEventListener('submit', onChangePassword);
    $('#modal-close').addEventListener('click', closeModal);
    $('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') closeModal(); });
    $('#menu-toggle').addEventListener('click', () => {
      const open = $('#main-nav').classList.toggle('open');
      $('#menu-toggle').setAttribute('aria-expanded', String(open));
    });
    $('#appointment-list').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-id]');
      if (!btn) return;
      const { id } = btn.dataset;
      if (btn.classList.contains('btn-view')) showDetails(id);
      else if (btn.classList.contains('btn-cancel')) confirmCancel(id);
      else if (btn.classList.contains('btn-reschedule')) openReschedule(id);
      else if (btn.classList.contains('btn-confirm')) approve(id);
    });
    window.addEventListener('hashchange', route);

    if (state.token) enterApp();
    else showAuth();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
