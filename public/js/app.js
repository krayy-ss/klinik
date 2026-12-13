'use strict';

/* ============================================================
   Smart Clinic — Blade shell + REST API client
   ============================================================ */

const API = '/api/v1';
const TZ = 'Asia/Jakarta';
const appEl = document.getElementById('app');
const toastsEl = document.getElementById('toasts');

const ACTIVE_STATUSES = ['pending', 'confirmed', 'checked_in', 'in_progress'];
const TERMINAL_STATUSES = ['cancelled', 'completed', 'no_show'];

const STATUS = {
    pending: { label: 'Menunggu', cls: 'warning', icon: 'bi-hourglass-split' },
    confirmed: { label: 'Terkonfirmasi', cls: 'info', icon: 'bi-check2-circle' },
    checked_in: { label: 'Check-in', cls: 'primary', icon: 'bi-person-check' },
    in_progress: { label: 'Dilayani', cls: 'primary', icon: 'bi-activity' },
    completed: { label: 'Selesai', cls: 'success', icon: 'bi-check2-all' },
    cancelled: { label: 'Dibatalkan', cls: 'danger', icon: 'bi-x-circle' },
    no_show: { label: 'Tidak hadir', cls: 'secondary', icon: 'bi-slash-circle' },
    waiting: { label: 'Menunggu', cls: 'warning', icon: 'bi-hourglass' },
    called: { label: 'Dipanggil', cls: 'info', icon: 'bi-megaphone' },
    skipped: { label: 'Dilewati', cls: 'secondary', icon: 'bi-skip-forward' },
};

const NAV = {
    patient: [
        { path: '/dashboard', label: 'Dashboard', icon: 'bi-grid-1x2' },
        { path: '/schedules', label: 'Buat Reservasi', icon: 'bi-calendar2-plus' },
        { path: '/doctors', label: 'Jadwal Dokter', icon: 'bi-person-badge' },
        { path: '/reservations', label: 'Reservasi Saya', icon: 'bi-clipboard2-check' },
        { path: '/medical-history', label: 'Riwayat Pemeriksaan', icon: 'bi-journal-medical' },
        { path: '/profile', label: 'Profil Saya', icon: 'bi-person-gear' },
    ],
    receptionist: [
        { path: '/dashboard', label: 'Dashboard', icon: 'bi-grid-1x2' },
        { path: '/patients/new', label: 'Pendaftaran Pasien', icon: 'bi-person-plus' },
        { path: '/patients', label: 'Data Pasien', icon: 'bi-person-vcard' },
        { path: '/doctors', label: 'Data Dokter', icon: 'bi-person-badge' },
        { path: '/schedules', label: 'Jadwal Praktik', icon: 'bi-calendar2-week' },
        { path: '/reservations', label: 'Reservasi', icon: 'bi-clipboard2-check' },
        { path: '/queues', label: 'Antrean Hari Ini', icon: 'bi-people' },
        { path: '/medical-records', label: 'Rekam Medis', icon: 'bi-journal-medical' },
        { path: '/services', label: 'Layanan', icon: 'bi-clipboard2-pulse' },
        { path: '/reports', label: 'Laporan', icon: 'bi-bar-chart' },
    ],
};

const state = {
    token: localStorage.getItem('sc_token'),
    user: null,
    patient: null,
    preselectPatient: null,
    chart: null,
    currentRoute: '/dashboard',
};

let hashListenerBound = false;

class ApiError extends Error {
    constructor(message, status, error) {
        super(message);
        this.status = status;
        this.error = error || {};
    }
}

/* ---------------- Utilities ---------------- */

function e(value) {
    if (value === null || value === undefined) return '';
    return String(value)
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#039;');
}

function initials(name) {
    return (name || '?')
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0])
        .join('')
        .toUpperCase();
}

function statusBadge(status) {
    const meta = STATUS[status] || { label: status, cls: 'secondary', icon: 'bi-circle' };
    return `<span class="badge-status ${meta.cls}"><i class="bi ${meta.icon}"></i>${e(meta.label)}</span>`;
}

function fmtDateTime(iso) {
    if (!iso) return '—';
    return new Intl.DateTimeFormat('id-ID', {
        timeZone: TZ, dateStyle: 'medium', timeStyle: 'short',
    }).format(new Date(iso)) + ' WIB';
}

function fmtDate(iso) {
    if (!iso) return '—';
    return new Intl.DateTimeFormat('id-ID', {
        timeZone: TZ, dateStyle: 'medium',
    }).format(new Date(iso));
}

function fmtTime(iso) {
    if (!iso) return '—';
    return new Intl.DateTimeFormat('id-ID', {
        timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false,
    }).format(new Date(iso));
}

function todayISO() {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
    }).formatToParts(new Date());
    const get = (type) => parts.find((part) => part.type === type).value;
    return `${get('year')}-${get('month')}-${get('day')}`;
}

function nowStamp() {
    return new Intl.DateTimeFormat('id-ID', {
        timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
    }).format(new Date());
}

function roleLabel(role) {
    return role === 'receptionist' ? 'Resepsionis' : 'Pasien';
}

function escapeAttr(value) {
    return e(value).replaceAll('`', '&#096;');
}

function uuid() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
        return window.crypto.randomUUID();
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        const v = c === 'x' ? r : (r & 0x3) | 0x8;
        return v.toString(16);
    });
}

function toast(message, type = 'success') {
    const icon = { success: 'bi-check-circle-fill', danger: 'bi-x-circle-fill', warning: 'bi-exclamation-triangle-fill', info: 'bi-info-circle-fill' }[type] || 'bi-info-circle-fill';
    const el = document.createElement('div');
    el.className = 'toast align-items-center border-0';
    el.setAttribute('role', 'alert');
    el.innerHTML = `
        <div class="d-flex bg-white shadow-sm rounded-3 overflow-hidden border">
            <div class="p-3 text-${type}"><i class="bi ${icon} fs-5"></i></div>
            <div class="toast-body flex-grow-1">${e(message)}</div>
            <button type="button" class="btn-close me-2 m-auto" data-bs-dismiss="toast" aria-label="Tutup"></button>
        </div>`;
    toastsEl.appendChild(el);
    const instance = new bootstrap.Toast(el, { delay: 4000 });
    el.addEventListener('hidden.bs.toast', () => el.remove());
    instance.show();
}

function loadingHtml(text = 'Memuat data…') {
    return `<div class="text-center text-muted py-5"><div class="spinner-border spinner-border-sm me-2"></div>${e(text)}</div>`;
}

function emptyHtml(icon, title, desc = '') {
    return `<div class="empty-state"><i class="bi ${icon}"></i><div class="fw-semibold text-dark">${e(title)}</div>${desc ? `<div class="small mt-1">${e(desc)}</div>` : ''}</div>`;
}

function errorHtml(error) {
    return `<div class="alert alert-danger"><i class="bi bi-exclamation-triangle me-1"></i>${e(error.message || 'Terjadi kesalahan.')}</div>`;
}

/* ---------------- API ---------------- */

async function api(path, options = {}) {
    const headers = { Accept: 'application/json' };
    if (options.body !== undefined) headers['Content-Type'] = 'application/json';
    if (state.token) headers.Authorization = `Bearer ${state.token}`;

    let response;
    try {
        response = await fetch(API + path, {
            method: options.method || 'GET',
            headers,
            body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        });
    } catch (networkError) {
        throw new ApiError('Tidak dapat terhubung ke server. Periksa koneksi Anda.', 0, {});
    }

    let json = null;
    try {
        json = await response.json();
    } catch (parseError) {
        json = null;
    }

    if (response.status === 401 && !path.startsWith('/login') && !path.startsWith('/register')) {
        clearSession();
        renderAuth();
        toast('Sesi berakhir. Silakan masuk kembali.', 'warning');
        throw new ApiError('Sesi berakhir.', 401, {});
    }

    if (!response.ok) {
        const error = (json && json.error) || {};
        throw new ApiError(error.message || `Permintaan gagal (${response.status}).`, response.status, error);
    }

    return json;
}

function saveSession(token, user, patient) {
    state.token = token;
    state.user = user;
    state.patient = patient || null;
    localStorage.setItem('sc_token', token);
}

function clearSession() {
    state.token = null;
    state.user = null;
    state.patient = null;
    localStorage.removeItem('sc_token');
}

async function loadMe() {
    const response = await api('/me');
    state.user = response.data.user;
    state.patient = response.data.patient;
}

async function logout() {
    try {
        await api('/logout', { method: 'POST' });
    } catch (error) {
        // Token mungkin sudah kedaluwarsa; tetap bersihkan sesi lokal.
    }
    clearSession();
    renderAuth();
    location.hash = '#/login';
    toast('Anda telah keluar.', 'info');
}

/* ---------------- Auth screen ---------------- */

function renderAuth() {
    const wantRegister = (location.hash || '').includes('register');
    const currentStep = wantRegister ? 1 : 0;
    
    appEl.innerHTML = `
    <div class="auth-wrap">
        <div class="auth-side">
            <i class="bi bi-heart-pulse medical-decor medical-decor-1"></i>
            <i class="bi bi-capsule medical-decor medical-decor-2"></i>
            <i class="bi bi-bandaid medical-decor medical-decor-3"></i>
            <i class="bi bi-activity medical-decor medical-decor-4"></i>
            <i class="bi bi-file-medical medical-decor medical-decor-5"></i>
            <i class="bi bi-clipboard2-pulse medical-decor medical-decor-6"></i>
            <div>
                <div class="d-flex align-items-center gap-2 mb-5">
                    <span class="brand-mark"><i class="bi bi-heart-pulse"></i></span>
                    <span class="fw-bold fs-5">Smart Clinic</span>
                </div>
                <h2>Reservasi klinik yang tenang, tanpa antre berantakan.</h2>
                <p class="mt-3">Masuk untuk mengelola jadwal, reservasi, antrean, dan rekam medis dasar dalam satu tempat.</p>
            </div>
            <div class="auth-points">
                <div><i class="bi bi-shield-check"></i><span>Autentikasi token dengan masa berlaku 60 menit dan pembatasan percobaan login.</span></div>
                <div><i class="bi bi-lock"></i><span>Pasien hanya dapat melihat data miliknya; petugas memiliki kewenangan terbatas.</span></div>
                <div><i class="bi bi-lightning-charge"></i><span>Kuota dihitung ulang di server saat reservasi dibuat.</span></div>
            </div>
        </div>
        <div class="auth-form-side">
            <div class="auth-card">
                <div class="auth-card-header">
                    <div class="clinic-logo"><i class="bi bi-heart-pulse"></i></div>
                    <h1 class="h4 fw-bold mb-1">Smart Clinic System</h1>
                    <div class="text-muted small">${nowStamp()}</div>
                </div>
                <div class="auth-card-body">
                    <div class="reservation-stepper mb-4">
                        <div class="step-item ${!wantRegister ? 'active' : 'completed'}">
                            <div class="step-circle"><i class="bi ${wantRegister ? 'bi-check' : 'bi-person'}"></i></div>
                            <div class="step-label">Data Masukan</div>
                            <div class="step-connector"></div>
                        </div>
                        <div class="step-item ${wantRegister ? 'active' : ''}">
                            <div class="step-circle"><i class="bi bi-calendar2-check"></i></div>
                            <div class="step-label">Pilih Jadwal</div>
                            <div class="step-connector"></div>
                        </div>
                        <div class="step-item">
                            <div class="step-circle"><i class="bi bi-check2-all"></i></div>
                            <div class="step-label">Selesai</div>
                        </div>
                    </div>
                    <ul class="nav nav-pills nav-justified mb-4" role="tablist">
                        <li class="nav-item"><button class="nav-link ${wantRegister ? '' : 'active'}" data-auth-tab="login" type="button">Masuk</button></li>
                        <li class="nav-item"><button class="nav-link ${wantRegister ? 'active' : ''}" data-auth-tab="register" type="button">Daftar Pasien</button></li>
                    </ul>
                    <div id="auth-error"></div>
                    <div id="auth-panel-login" class="${wantRegister ? 'd-none' : ''}">
                        <form id="login-form" novalidate>
                            <div class="mb-3">
                                <label class="form-label" for="login-email">Email</label>
                                <input class="form-control" id="login-email" type="email" autocomplete="email" required placeholder="nama@email.com">
                            </div>
                            <div class="mb-3">
                                <label class="form-label" for="login-password">Kata sandi</label>
                                <input class="form-control" id="login-password" type="password" autocomplete="current-password" required placeholder="Kata sandi akun">
                            </div>
                            <button class="btn btn-brand w-100 py-2" type="submit"><i class="bi bi-box-arrow-in-right me-1"></i> Masuk</button>
                            <div class="text-muted small text-center mt-3">Akun resepsionis dibuat melalui proses internal, bukan registrasi publik.</div>
                        </form>
                    </div>
                    <div id="auth-panel-register" class="${wantRegister ? '' : 'd-none'}">
                        <form id="register-form" novalidate>
                            <div class="row g-3">
                                <div class="col-12">
                                    <label class="form-label" for="reg-name">Nama akun</label>
                                    <input class="form-control" id="reg-name" required maxlength="255">
                                </div>
                                <div class="col-12">
                                    <label class="form-label" for="reg-email">Email akun</label>
                                    <input class="form-control" id="reg-email" type="email" required autocomplete="email">
                                </div>
                                <div class="col-md-6">
                                    <label class="form-label" for="reg-password">Kata sandi (min. 12)</label>
                                    <input class="form-control" id="reg-password" type="password" minlength="12" required autocomplete="new-password">
                                </div>
                                <div class="col-md-6">
                                    <label class="form-label" for="reg-password2">Ulangi kata sandi</label>
                                    <input class="form-control" id="reg-password2" type="password" minlength="12" required autocomplete="new-password">
                                </div>
                                <div class="col-md-6">
                                    <label class="form-label" for="reg-nik">NIK (16 digit)</label>
                                    <input class="form-control" id="reg-nik" inputmode="numeric" pattern="[0-9]{16}" maxlength="16" required>
                                </div>
                                <div class="col-md-6">
                                    <label class="form-label" for="reg-fullname">Nama lengkap pasien</label>
                                    <input class="form-control" id="reg-fullname" required maxlength="255">
                                </div>
                                <div class="col-md-6">
                                    <label class="form-label" for="reg-gender">Jenis kelamin</label>
                                    <select class="form-select" id="reg-gender" required>
                                        <option value="">Pilih…</option>
                                        <option value="female">Perempuan</option>
                                        <option value="male">Laki-laki</option>
                                    </select>
                                </div>
                                <div class="col-md-6">
                                    <label class="form-label" for="reg-phone">Telepon</label>
                                    <input class="form-control" id="reg-phone" required placeholder="+62812…">
                                </div>
                                <div class="col-md-6">
                                    <label class="form-label" for="reg-birthplace">Tempat lahir</label>
                                    <input class="form-control" id="reg-birthplace" maxlength="120">
                                </div>
                                <div class="col-md-6">
                                    <label class="form-label" for="reg-birthdate">Tanggal lahir</label>
                                    <input class="form-control" id="reg-birthdate" type="date" required>
                                </div>
                                <div class="col-12">
                                    <label class="form-label" for="reg-address">Alamat</label>
                                    <textarea class="form-control" id="reg-address" rows="2" required maxlength="2000"></textarea>
                                </div>
                            </div>
                            <button class="btn btn-brand w-100 py-2 mt-3" type="submit"><i class="bi bi-person-plus me-1"></i> Daftar & Masuk</button>
                        </form>
                    </div>
                </div>
            </div>
        </div>
    </div>`;

    document.querySelectorAll('[data-auth-tab]').forEach((button) => {
        button.addEventListener('click', () => {
            const tab = button.dataset.authTab;
            document.querySelectorAll('[data-auth-tab]').forEach((item) => item.classList.toggle('active', item === button));
            document.getElementById('auth-panel-login').classList.toggle('d-none', tab !== 'login');
            document.getElementById('auth-panel-register').classList.toggle('d-none', tab !== 'register');
            document.getElementById('auth-error').innerHTML = '';
        });
    });

    document.getElementById('login-form').addEventListener('submit', async (event) => {
        event.preventDefault();
        const button = event.target.querySelector('button[type="submit"]');
        button.disabled = true;
        button.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span> Memproses…';
        try {
            const response = await api('/login', {
                method: 'POST',
                body: {
                    email: document.getElementById('login-email').value.trim(),
                    password: document.getElementById('login-password').value,
                },
            });
            saveSession(response.data.token, response.data.user, null);
            await loadMe();
            await afterLogin();
        } catch (error) {
            document.getElementById('auth-error').innerHTML = authErrorHtml(error);
        } finally {
            button.disabled = false;
            button.innerHTML = '<i class="bi bi-box-arrow-in-right me-1"></i> Masuk';
        }
    });

    document.getElementById('register-form').addEventListener('submit', async (event) => {
        event.preventDefault();
        const button = event.target.querySelector('button[type="submit"]');
        button.disabled = true;
        button.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span> Mendaftar…';
        const email = document.getElementById('reg-email').value.trim();
        const password = document.getElementById('reg-password').value;
        try {
            await api('/register', {
                method: 'POST',
                body: {
                    name: document.getElementById('reg-name').value.trim(),
                    email,
                    password,
                    password_confirmation: document.getElementById('reg-password2').value,
                    nik: document.getElementById('reg-nik').value.trim(),
                    full_name: document.getElementById('reg-fullname').value.trim(),
                    gender: document.getElementById('reg-gender').value,
                    birth_place: document.getElementById('reg-birthplace').value.trim() || null,
                    birth_date: document.getElementById('reg-birthdate').value,
                    phone: document.getElementById('reg-phone').value.trim(),
                    address: document.getElementById('reg-address').value.trim(),
                },
            });
            const login = await api('/login', { method: 'POST', body: { email, password } });
            saveSession(login.data.token, login.data.user, null);
            await loadMe();
            toast('Pendaftaran berhasil. Selamat datang!', 'success');
            await afterLogin();
        } catch (error) {
            document.getElementById('auth-error').innerHTML = authErrorHtml(error);
        } finally {
            button.disabled = false;
            button.innerHTML = '<i class="bi bi-person-plus me-1"></i> Daftar & Masuk';
        }
    });
}

function authErrorHtml(error) {
    let html = `<div class="alert alert-danger py-2 small"><i class="bi bi-exclamation-triangle me-1"></i>${e(error.message)}</div>`;
    if (error.error && error.error.details) {
        const items = Object.entries(error.error.details)
            .flatMap(([field, messages]) => messages.map((message) => `<li><strong>${e(field)}</strong>: ${e(message)}</li>`))
            .join('');
        if (items) html += `<ul class="small text-danger ps-3">${items}</ul>`;
    }
    return html;
}

async function afterLogin() {
    const hash = location.hash || '';
    if (!hash || hash === '#/login' || hash === '#/register') {
        history.replaceState(null, '', `${location.pathname}#/dashboard`);
    }
    renderShell();
}

/* ---------------- App shell ---------------- */

function renderShell() {
    const nav = NAV[state.user.role] || [];
    const role = roleLabel(state.user.role);
    appEl.innerHTML = `
    <div class="layout">
        <div id="sidebar-backdrop" class="sidebar-backdrop d-none"></div>
        <aside class="sidebar" id="sidebar">
            <div class="brand">
                <span class="brand-mark"><i class="bi bi-heart-pulse"></i></span>
                <span>Smart Clinic<small>${role}</small></span>
            </div>
            <div class="nav-label">Menu</div>
            <nav class="flex-grow-1">
                ${nav.map((item) => `
                    <a href="#${item.path}" class="side-link" data-path="${item.path}">
                        <i class="bi ${item.icon}"></i><span>${e(item.label)}</span>
                    </a>`).join('')}
            </nav>
            <div class="sidebar-footer">
                <div class="user-chip">
                    <div class="avatar">${e(initials(state.user.name))}</div>
                    <div class="overflow-hidden">
                        <div class="name text-truncate">${e(state.user.name)}</div>
                        <div class="role">${e(role)}</div>
                    </div>
                </div>
                <button class="btn-logout" id="logout-btn"><i class="bi bi-box-arrow-right me-1"></i> Keluar</button>
            </div>
        </aside>
        <div class="main-wrap">
            <header class="topbar">
                <div class="d-flex align-items-center gap-2">
                    <button class="icon-btn sidebar-toggle" id="sidebar-toggle" aria-label="Buka menu"><i class="bi bi-list"></i></button>
                    <div>
                        <h1 id="page-title">Dashboard</h1>
                        <div class="subtitle" id="page-subtitle">${nowStamp()}</div>
                    </div>
                </div>
                <div class="d-flex align-items-center gap-2">
                    <span class="badge rounded-pill text-bg-light border px-3 py-2 d-none d-sm-inline">${e(role)}</span>
                    <div class="avatar" title="${escapeAttr(state.user.email)}">${e(initials(state.user.name))}</div>
                </div>
            </header>
            <main class="view" id="view"></main>
        </div>
    </div>`;

    document.getElementById('logout-btn').addEventListener('click', logout);
    document.getElementById('sidebar-toggle').addEventListener('click', () => {
        document.getElementById('sidebar').classList.add('show');
        document.getElementById('sidebar-backdrop').classList.remove('d-none');
    });
    document.getElementById('sidebar-backdrop').addEventListener('click', closeSidebar);
    if (!hashListenerBound) {
        window.addEventListener('hashchange', renderRoute);
        hashListenerBound = true;
    }
    renderRoute();
}

function closeSidebar() {
    document.getElementById('sidebar')?.classList.remove('show');
    document.getElementById('sidebar-backdrop')?.classList.add('d-none');
}

/* ---------------- Routing ---------------- */

function currentRoute() {
    const raw = (location.hash || '').replace(/^#/, '') || '/dashboard';
    const [path, query] = raw.split('?');
    return { path: path || '/dashboard', params: new URLSearchParams(query || '') };
}

async function renderRoute() {
    if (!state.user) return;
    const { path, params } = currentRoute();
    const allowed = (NAV[state.user.role] || []).map((item) => item.path);
    let route = path;
    if (!allowed.includes(route)) route = '/dashboard';

    closeSidebar();
    state.currentRoute = route;

    document.querySelectorAll('.side-link').forEach((link) => {
        link.classList.toggle('active', link.dataset.path === route);
    });

    const navItem = (NAV[state.user.role] || []).find((item) => item.path === route);
    document.getElementById('page-title').textContent = navItem ? navItem.label : 'Dashboard';
    document.getElementById('page-subtitle').textContent = nowStamp();

    const view = document.getElementById('view');
    view.innerHTML = loadingHtml();

    try {
        if (route === '/dashboard') {
            if (state.user.role === 'receptionist') await pageReceptionistDashboard(view);
            else await pagePatientDashboard(view);
        } else if (route === '/doctors') await pageDoctors(view, params);
        else if (route === '/schedules') await pageSchedules(view, params);
        else if (route === '/reservations') await pageReservations(view, params);
        else if (route === '/queues') await pageQueues(view, params);
        else if (route === '/patients') await pagePatients(view, params);
        else if (route === '/patients/new') await pagePatientNew(view);
        else if (route === '/services') await pageServices(view);
        else if (route === '/medical-records') await pageMedicalRecords(view, params);
        else if (route === '/medical-history') await pageMedicalHistory(view);
        else if (route === '/reports') await pageReports(view, params);
        else if (route === '/profile') await pageProfile(view);
        else await pagePatientDashboard(view);
    } catch (error) {
        if (error.status === 401) return;
        if (error.status === 403) {
            view.innerHTML = emptyHtml('bi-shield-lock', 'Akses ditolak', 'Peran akun Anda tidak berhak membuka halaman ini.');
            return;
        }
        view.innerHTML = errorHtml(error);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function go(path) {
    if (location.hash === `#${path}`) {
        renderRoute();
    } else {
        location.hash = `#${path}`;
    }
}

/* ---------------- Dashboard: patient ---------------- */

async function pagePatientDashboard(view) {
    const [reservationResponse, doctorResponse] = await Promise.all([
        api('/reservations'),
        api('/doctors?is_active=1'),
    ]);
    const reservations = reservationResponse.data || [];
    const active = reservations.filter((item) => ACTIVE_STATUSES.includes(item.status));
    const upcoming = active
        .filter((item) => item.slot && new Date(item.slot.starts_at) > new Date())
        .sort((a, b) => new Date(a.slot.starts_at) - new Date(b.slot.starts_at));
    const history = reservations.filter((item) => TERMINAL_STATUSES.includes(item.status));
    const recentHistory = history.slice(0, 3);
    const next = upcoming[0];

    view.innerHTML = `
    <div class="page-head hero-band">
        <div>
            <h2>Halo, ${e(state.patient?.full_name || state.user.name)}</h2>
            <p>Ringkasan reservasi dan akses cepat layanan klinik.</p>
        </div>
        <a class="btn btn-brand" href="#/schedules"><i class="bi bi-plus-lg me-1"></i> Buat Reservasi</a>
    </div>

    <div class="stat-grid">
        <div class="stat-card"><div class="stat-icon"><i class="bi bi-calendar2-check"></i></div><div><div class="stat-value">${upcoming.length}</div><div class="stat-label">Reservasi mendatang</div></div></div>
        <div class="stat-card"><div class="stat-icon blue"><i class="bi bi-clock-history"></i></div><div><div class="stat-value">${history.length}</div><div class="stat-label">Riwayat selesai/batal</div></div></div>
        <div class="stat-card"><div class="stat-icon amber"><i class="bi bi-person-badge"></i></div><div><div class="stat-value">${(doctorResponse.data || []).length}</div><div class="stat-label">Dokter aktif</div></div></div>
        <div class="stat-card"><div class="stat-icon rose"><i class="bi bi-ticket-perforated"></i></div><div><div class="stat-value">${active.length}</div><div class="stat-label">Reservasi aktif</div></div></div>
    </div>

    <div class="row g-3">
        <div class="col-lg-8">
            <div class="card h-100">
                <div class="card-body">
                    <h3 class="section-title"><i class="bi bi-calendar-event me-1 text-success"></i> Jadwal terdekat</h3>
                    ${next ? `
                        <div class="p-3 rounded-4 border" style="background:#f0fdfa">
                            <div class="d-flex justify-content-between align-items-start flex-wrap gap-2">
                                <div>
                                    <div class="fw-bold">${e(next.slot?.schedule?.doctor?.name || 'Dokter')}</div>
                                    <div class="text-muted small">${e(fmtDateTime(next.slot?.starts_at))}</div>
                                    <div class="mt-2">${statusBadge(next.status)}</div>
                                </div>
                                <div class="text-end">
                                    <div class="text-muted small">Nomor antrean</div>
                                    <div class="fs-2 fw-bold text-success">${e(next.queue?.number ?? '—')}</div>
                                    <div class="small text-muted">${e(next.code)}</div>
                                </div>
                            </div>
                            <div class="d-flex gap-2 mt-3 flex-wrap">
                                <button class="btn btn-brand btn-sm" data-detail="${next.id}"><i class="bi bi-eye me-1"></i> Lihat bukti</button>
                                <a class="btn btn-soft btn-sm" href="#/reservations"><i class="bi bi-list-ul me-1"></i> Semua reservasi</a>
                            </div>
                        </div>` : emptyHtml('bi-calendar-x', 'Belum ada jadwal mendatang', 'Pilih dokter dan slot untuk membuat reservasi.')}
                    <div class="mt-4">
                        <h3 class="section-title">Riwayat reservasi terbaru</h3>
                        ${recentHistory.length ? recentHistory.map((item) => `
                            <div class="border rounded-3 p-3 mb-2">
                                <div class="d-flex justify-content-between align-items-start gap-2">
                                    <div>
                                        <div class="fw-semibold small">${e(item.slot?.schedule?.doctor?.name || 'Dokter')}</div>
                                        <div class="text-muted small">${e(fmtDateTime(item.slot?.starts_at))}</div>
                                    </div>
                                    <div>${statusBadge(item.status)}</div>
                                </div>
                            </div>`).join('') : '<div class="text-muted small">Belum ada riwayat.</div>'}
                        ${recentHistory.length ? '<div class="mt-2"><a class="btn btn-soft btn-sm" href="#/reservations"><i class="bi bi-list-ul me-1"></i> Lihat semua riwayat</a></div>' : ''}
                    </div>
                    <div class="mt-4">
                        <h3 class="section-title">Akses cepat</h3>
                        <div class="quick-grid">
                            <a class="quick-link" href="#/doctors"><i class="bi bi-person-badge"></i> Cari dokter</a>
                            <a class="quick-link" href="#/schedules"><i class="bi bi-calendar2-plus"></i> Pilih jadwal</a>
                            <a class="quick-link" href="#/reservations"><i class="bi bi-clipboard2-check"></i> Riwayat reservasi</a>
                            <a class="quick-link" href="#/profile"><i class="bi bi-person-gear"></i> Lengkapi profil</a>
                        </div>
                    </div>
                </div>
            </div>
        </div>
        <div class="col-lg-4">
            <div class="card h-100">
                <div class="card-body">
                    <h3 class="section-title">Reservasi aktif</h3>
                    ${upcoming.length ? upcoming.map((item) => `
                        <div class="border rounded-3 p-3 mb-2">
                            <div class="d-flex justify-content-between align-items-center gap-2">
                                <div>
                                    <div class="fw-semibold small">${e(item.slot?.schedule?.doctor?.name || 'Dokter')}</div>
                                    <div class="text-muted small">${e(fmtDateTime(item.slot?.starts_at))}</div>
                                </div>
                                <div class="text-end">
                                    <div class="badge rounded-pill bg-success-subtle text-success-emphasis">#${e(item.queue?.number ?? '—')}</div>
                                </div>
                            </div>
                        </div>`).join('') : `<div class="text-muted small">Tidak ada reservasi aktif saat ini.</div>`}
                    <div class="alert alert-light border small mt-3 mb-0">
                        <i class="bi bi-info-circle me-1"></i> Pembatalan mandiri mengikuti batas waktu kebijakan klinik.
                    </div>
                </div>
            </div>
        </div>
    </div>`;

    view.querySelectorAll('[data-detail]').forEach((button) => {
        button.addEventListener('click', () => openReservationDetail(button.dataset.detail));
    });
}

/* ---------------- Dashboard: receptionist ---------------- */

async function pageReceptionistDashboard(view) {
    const summaryResponse = await api('/reports/summary');
    const summary = summaryResponse.data;
    const reservations = summary.reservations || {};
    const queues = summary.queues || {};
    const waiting = (queues.waiting || 0) + (queues.called || 0);
    const completed = queues.completed || 0;

    view.innerHTML = `
    <div class="page-head hero-band">
        <div><h2>Dashboard operasional</h2><p>Ringkasan layanan tanggal ${e(fmtDate(summary.date))}.</p></div>
        <div class="d-flex gap-2">
            <a class="btn btn-soft" href="#/queues"><i class="bi bi-people me-1"></i> Antrean</a>
            <a class="btn btn-brand" href="#/reservations"><i class="bi bi-clipboard2-check me-1"></i> Reservasi</a>
        </div>
    </div>
    <div class="stat-grid">
        <div class="stat-card"><div class="stat-icon"><i class="bi bi-ticket-perforated"></i></div><div><div class="stat-value">${summary.capacity.booked_active}</div><div class="stat-label">Kuota terpakai hari ini</div></div></div>
        <div class="stat-card"><div class="stat-icon blue"><i class="bi bi-people"></i></div><div><div class="stat-value">${waiting}</div><div class="stat-label">Antrean menunggu/dipanggil</div></div></div>
        <div class="stat-card"><div class="stat-icon amber"><i class="bi bi-person-vcard"></i></div><div><div class="stat-value">${summary.totals.patients}</div><div class="stat-label">Total pasien terdaftar</div></div></div>
        <div class="stat-card"><div class="stat-icon rose"><i class="bi bi-check2"></i></div><div><div class="stat-value">${completed}</div><div class="stat-label">Pemeriksaan selesai</div></div></div>
    </div>
    <div class="row g-3">
        <div class="col-lg-6">
            <div class="card h-100"><div class="card-body">
                <h3 class="section-title"><i class="bi bi-exclamation-circle me-1 text-warning"></i> Reservasi menunggu verifikasi</h3>
                <div id="pending-reservations">${loadingHtml('Memuat...')}</div>
            </div></div>
        </div>
        <div class="col-lg-6">
            <div class="card h-100"><div class="card-body">
                <h3 class="section-title">Status reservasi hari ini</h3>
                ${Object.keys(reservations).length ? `<div class="table-responsive"><table class="table align-middle mb-0"><thead><tr><th>Status</th><th class="text-end">Jumlah</th></tr></thead><tbody>
                    ${Object.entries(reservations).map(([status, total]) => `<tr><td>${statusBadge(status)}</td><td class="text-end fw-bold">${total}</td></tr>`).join('')}
                </tbody></table></div>` : emptyHtml('bi-inbox', 'Belum ada reservasi hari ini')}
            </div></div>
        </div>
        <div class="col-12">
            <div class="card"><div class="card-body">
                <h3 class="section-title">Jadwal dokter hari ini</h3>
                <div id="today-schedules">${loadingHtml('Memuat...')}</div>
            </div></div>
        </div>
        <div class="col-12">
            <div class="card"><div class="card-body">
                <h3 class="section-title">Daftar reservasi terbaru</h3>
                <div id="recent-reservations">${loadingHtml('Memuat...')}</div>
            </div></div>
        </div>
    </div>`;

    // Load data asynchronously after initial render
    Promise.all([
        api('/reservations?status=pending&per_page=5'),
        api('/schedules?date=' + todayISO() + '&per_page=6'),
        api('/reservations?per_page=5'),
    ]).then(([pendingRes, schedulesRes, reservationsRes]) => {
        const pendingReservations = Array.isArray(pendingRes.data) ? pendingRes.data : pendingRes.data.data || [];
        const todaySchedules = Array.isArray(schedulesRes.data) ? schedulesRes.data : schedulesRes.data.data || [];
        const allReservations = Array.isArray(reservationsRes.data) ? reservationsRes.data : reservationsRes.data.data || [];

        // Render pending
        const pendingHtml = pendingReservations.length ? `<div class="table-responsive"><table class="table align-middle mb-0"><thead><tr><th>Pasien</th><th>Jadwal</th><th class="text-end">Aksi</th></tr></thead><tbody>
                    ${pendingReservations.map((r) => `<tr>
                        <td><div class="fw-semibold small">${e(r.patient?.full_name || '—')}</div><div class="text-muted small">${e(r.code)}</div></td>
                        <td class="small">${e(fmtDateTime(r.slot?.starts_at))}</td>
                        <td class="text-end"><button class="btn btn-brand btn-sm" data-confirm-res="${r.id}" title="Verifikasi"><i class="bi bi-check2"></i></button></td>
                    </tr>`).join('')}</tbody>
                </table></div>` : emptyHtml('bi-inbox', 'Tidak ada reservasi pending');
        document.getElementById('pending-reservations').innerHTML = pendingHtml;

        // Render schedules
        const schedulesHtml = todaySchedules.length ? `<div class="row g-3">
                    ${todaySchedules.slice(0, 6).map((schedule) => `
                        <div class="col-md-4">
                            <div class="border rounded-3 p-3">
                                <div class="fw-semibold">${e(schedule.doctor?.name || 'Dokter')}</div>
                                <div class="small text-muted mt-1">${e(fmtTime(schedule.starts_at))} – ${e(fmtTime(schedule.ends_at))}</div>
                                <div class="small mt-2">${e(schedule.service?.name || 'Umum')}</div>
                                <div class="mt-2">${schedule.is_active ? '<span class="badge-status success">Aktif</span>' : '<span class="badge-status secondary">Nonaktif</span>'}</div>
                            </div>
                        </div>
                    `).join('')}
                </div>` : emptyHtml('bi-calendar-x', 'Tidak ada jadwal hari ini');
        document.getElementById('today-schedules').innerHTML = schedulesHtml;

        // Render reservations
        const recentHtml = allReservations.length ? `<div class="table-responsive"><table class="table align-middle mb-0"><thead><tr><th>Pasien</th><th>Dokter</th><th>Jadwal</th><th>Status</th></tr></thead><tbody>
                    ${allReservations.map((r) => `<tr>
                        <td><div class="fw-semibold">${e(r.patient?.full_name || '—')}</div><div class="small text-muted">${e(r.code)}</div></td>
                        <td>${e(r.slot?.schedule?.doctor?.name || '—')}</td>
                        <td class="small">${e(fmtDateTime(r.slot?.starts_at))}</td>
                        <td>${statusBadge(r.status)}</td>
                    </tr>`).join('')}</tbody>
                </table></div>` : emptyHtml('bi-inbox', 'Belum ada reservasi');
        document.getElementById('recent-reservations').innerHTML = recentHtml;

        // Attach event listeners
        document.querySelectorAll('[data-confirm-res]').forEach((button) => {
            button.addEventListener('click', () => confirmReservation(button.dataset.confirmRes));
        });
    }).catch((error) => {
        document.getElementById('pending-reservations').innerHTML = errorHtml(error);
        document.getElementById('today-schedules').innerHTML = errorHtml(error);
        document.getElementById('recent-reservations').innerHTML = errorHtml(error);
    });
}

/* ---------------- Doctors ---------------- */

async function pageDoctors(view, params) {
    const canManage = state.user.role === 'receptionist';
    const response = await api('/doctors');
    const doctors = response.data || [];
    const search = params.get('q') || '';

    view.innerHTML = `
    <div class="page-head">
        <div><h2>Dokter</h2><p>Daftar dokter dan ketersediaan praktik.</p></div>
        ${canManage ? '<button class="btn btn-brand" id="add-doctor"><i class="bi bi-plus-lg me-1"></i> Tambah Dokter</button>' : ''}
    </div>
    <div class="filters">
        <div style="min-width:260px;flex:1">
            <label class="form-label" for="doctor-search">Cari</label>
            <input class="form-control" id="doctor-search" value="${escapeAttr(search)}" placeholder="Nama atau spesialisasi…">
        </div>
    </div>
    <div id="doctor-list"></div>`;

    const renderList = (keyword) => {
        const filtered = doctors.filter((doctor) => {
            const haystack = `${doctor.name} ${doctor.specialty}`.toLowerCase();
            return haystack.includes(keyword.toLowerCase());
        });
        const container = document.getElementById('doctor-list');
        container.innerHTML = filtered.length ? `<div class="doctor-grid">${filtered.map((doctor) => `
            <div class="doctor-card">
                <div class="d-flex justify-content-between align-items-start">
                    <div class="avatar" style="border-radius:14px">${e(initials(doctor.name))}</div>
                    ${doctor.is_active ? '<span class="badge-status success">Aktif</span>' : '<span class="badge-status secondary">Nonaktif</span>'}
                </div>
                <div>
                    <h3>${e(doctor.name)}</h3>
                    <div class="specialty">${e(doctor.specialty)}</div>
                </div>
                <div class="meta"><i class="bi bi-card-text"></i> SIP ${e(doctor.sip)}</div>
                <div class="meta"><i class="bi bi-telephone"></i> ${e(doctor.phone || '—')}</div>
                <div class="mt-auto d-flex gap-2 pt-2 flex-wrap">
                    <a class="btn btn-brand btn-sm" href="#/schedules?doctor=${doctor.id}"><i class="bi bi-calendar2-week me-1"></i> Lihat jadwal</a>
                    ${canManage ? `<button class="btn btn-soft btn-sm" data-edit-doctor="${doctor.id}"><i class="bi bi-pencil"></i></button>` : ''}
                </div>
            </div>`).join('')}</div>` : emptyHtml('bi-person-x', 'Dokter tidak ditemukan');
    };

    renderList(search);
    document.getElementById('doctor-search').addEventListener('input', (event) => renderList(event.target.value));

    if (canManage) {
        document.getElementById('add-doctor').addEventListener('click', () => openDoctorForm());
        view.querySelectorAll('[data-edit-doctor]').forEach((button) => {
            button.addEventListener('click', () => {
                const doctor = doctors.find((item) => item.id === Number(button.dataset.editDoctor));
                openDoctorForm(doctor);
            });
        });
    }
}

function openDoctorForm(doctor = null) {
    const isEdit = Boolean(doctor);
    const modal = openModal(isEdit ? 'Ubah dokter' : 'Tambah dokter', `
        <div id="modal-error"></div>
        <form id="doctor-form" class="row g-3">
            <div class="col-12"><label class="form-label">Nama dokter</label><input class="form-control" name="name" required maxlength="255" value="${escapeAttr(doctor?.name || '')}"></div>
            <div class="col-md-6"><label class="form-label">SIP</label><input class="form-control" name="sip" required maxlength="64" value="${escapeAttr(doctor?.sip || '')}"></div>
            <div class="col-md-6"><label class="form-label">Spesialisasi</label><input class="form-control" name="specialty" required maxlength="255" value="${escapeAttr(doctor?.specialty || '')}"></div>
            <div class="col-md-6"><label class="form-label">Telepon</label><input class="form-control" name="phone" maxlength="16" value="${escapeAttr(doctor?.phone || '')}" placeholder="+62812…"></div>
            <div class="col-md-6"><label class="form-label">Status</label>
                <select class="form-select" name="is_active">
                    <option value="1" ${!doctor || doctor.is_active ? 'selected' : ''}>Aktif</option>
                    <option value="0" ${doctor && !doctor.is_active ? 'selected' : ''}>Nonaktif</option>
                </select>
            </div>
        </form>`, `
        <button class="btn btn-soft" data-bs-dismiss="modal">Batal</button>
        <button class="btn btn-brand" id="save-doctor">Simpan</button>`);

    modal.el.querySelector('#save-doctor').addEventListener('click', async () => {
        const form = modal.el.querySelector('#doctor-form');
        if (!form.reportValidity()) return;
        const data = new FormData(form);
        const payload = {
            name: data.get('name').trim(),
            sip: data.get('sip').trim(),
            specialty: data.get('specialty').trim(),
            phone: data.get('phone').trim() || null,
            is_active: data.get('is_active') === '1',
        };
        try {
            await api(isEdit ? `/doctors/${doctor.id}` : '/doctors', {
                method: isEdit ? 'PUT' : 'POST',
                body: payload,
            });
            modal.hide();
            toast(isEdit ? 'Data dokter diperbarui.' : 'Dokter ditambahkan.');
            renderRoute();
        } catch (error) {
            showModalError(modal, error);
        }
    });
}

/* ---------------- Services ---------------- */

async function pageServices(view) {
    const response = await api('/services');
    const services = response.data || [];

    view.innerHTML = `
    <div class="page-head">
        <div><h2>Layanan</h2><p>Katalog layanan yang dapat ditautkan ke jadwal dokter.</p></div>
        <button class="btn btn-brand" id="add-service"><i class="bi bi-plus-lg me-1"></i> Tambah Layanan</button>
    </div>
    <div class="card"><div class="card-body p-0">
        ${services.length ? `<div class="table-responsive"><table class="table align-middle mb-0">
            <thead><tr><th>Nama</th><th>Kode</th><th>Deskripsi</th><th>Status</th><th class="text-end">Aksi</th></tr></thead>
            <tbody>${services.map((service) => `<tr>
                <td class="fw-semibold">${e(service.name)}</td>
                <td><code>${e(service.code)}</code></td>
                <td class="text-muted small">${e(service.description || '—')}</td>
                <td>${service.is_active ? '<span class="badge-status success">Aktif</span>' : '<span class="badge-status secondary">Nonaktif</span>'}</td>
                <td class="text-end"><button class="btn btn-soft btn-sm" data-edit-service="${service.id}"><i class="bi bi-pencil"></i></button></td>
            </tr>`).join('')}</tbody>
        </table></div>` : emptyHtml('bi-clipboard2-pulse', 'Belum ada layanan')}
    </div></div>`;

    document.getElementById('add-service').addEventListener('click', () => openServiceForm());
    view.querySelectorAll('[data-edit-service]').forEach((button) => {
        button.addEventListener('click', () => {
            const service = services.find((item) => item.id === Number(button.dataset.editService));
            openServiceForm(service);
        });
    });
}

function openServiceForm(service = null) {
    const isEdit = Boolean(service);
    const modal = openModal(isEdit ? 'Ubah layanan' : 'Tambah layanan', `
        <div id="modal-error"></div>
        <form id="service-form" class="row g-3">
            <div class="col-md-7"><label class="form-label">Nama layanan</label><input class="form-control" name="name" required maxlength="255" value="${escapeAttr(service?.name || '')}"></div>
            <div class="col-md-5"><label class="form-label">Kode</label><input class="form-control" name="code" required maxlength="32" value="${escapeAttr(service?.code || '')}"></div>
            <div class="col-12"><label class="form-label">Deskripsi</label><textarea class="form-control" name="description" rows="3" maxlength="2000">${e(service?.description || '')}</textarea></div>
            <div class="col-12"><label class="form-label">Status</label>
                <select class="form-select" name="is_active">
                    <option value="1" ${!service || service.is_active ? 'selected' : ''}>Aktif</option>
                    <option value="0" ${service && !service.is_active ? 'selected' : ''}>Nonaktif</option>
                </select>
            </div>
        </form>`, `
        <button class="btn btn-soft" data-bs-dismiss="modal">Batal</button>
        <button class="btn btn-brand" id="save-service">Simpan</button>`);

    modal.el.querySelector('#save-service').addEventListener('click', async () => {
        const form = modal.el.querySelector('#service-form');
        if (!form.reportValidity()) return;
        const data = new FormData(form);
        const payload = {
            name: data.get('name').trim(),
            code: data.get('code').trim(),
            description: data.get('description').trim() || null,
            is_active: data.get('is_active') === '1',
        };
        try {
            await api(isEdit ? `/services/${service.id}` : '/services', {
                method: isEdit ? 'PUT' : 'POST',
                body: payload,
            });
            modal.hide();
            toast(isEdit ? 'Layanan diperbarui.' : 'Layanan ditambahkan.');
            renderRoute();
        } catch (error) {
            showModalError(modal, error);
        }
    });
}

/* ---------------- Schedules ---------------- */

async function pageSchedules(view, params) {
    const canManage = state.user.role === 'receptionist';
    const doctorResponse = await api('/doctors?is_active=1');
    const doctors = doctorResponse.data || [];
    const selectedDoctor = Number(params.get('doctor')) || (doctors[0]?.id ?? null);
    const date = params.get('date') || todayISO();

    if (!selectedDoctor) {
        view.innerHTML = emptyHtml('bi-person-x', 'Belum ada dokter aktif', canManage ? 'Tambahkan dokter terlebih dahulu.' : 'Silakan coba lagi nanti.');
        if (canManage) {
            view.innerHTML += '<div class="text-center"><a class="btn btn-brand" href="#/doctors">Kelola dokter</a></div>';
        }
        return;
    }

    const [scheduleResponse, availabilityResponse] = await Promise.all([
        api(`/doctors/${selectedDoctor}/schedules?date=${encodeURIComponent(date)}`),
        api(`/available-slots?doctor_id=${selectedDoctor}&date=${encodeURIComponent(date)}`),
    ]);
    const schedules = scheduleResponse.data || [];
    const availability = availabilityResponse.data || [];
    const availabilityMap = new Map(availability.map((slot) => [slot.id, slot]));
    const doctor = doctors.find((item) => item.id === selectedDoctor);
    const preselect = state.preselectPatient;
    state.preselectPatient = null;

    view.innerHTML = `
    <div class="page-head">
        <div><h2>Jadwal & Reservasi</h2><p>Pilih dokter dan tanggal, lalu pilih slot yang tersedia.</p></div>
        ${canManage ? '<button class="btn btn-brand" id="add-schedule"><i class="bi bi-plus-lg me-1"></i> Tambah Jadwal</button>' : ''}
    </div>
    <div class="filters">
        <div style="min-width:230px">
            <label class="form-label" for="schedule-doctor">Dokter</label>
            <select class="form-select" id="schedule-doctor">
                ${doctors.map((item) => `<option value="${item.id}" ${item.id === selectedDoctor ? 'selected' : ''}>${e(item.name)} — ${e(item.specialty)}</option>`).join('')}
            </select>
        </div>
        <div style="min-width:190px">
            <label class="form-label" for="schedule-date">Tanggal</label>
            <input class="form-control" id="schedule-date" type="date" value="${escapeAttr(date)}">
        </div>
        <div class="ms-auto d-flex gap-2">
            <button class="btn btn-soft" id="reload-schedules"><i class="bi bi-arrow-repeat"></i></button>
        </div>
    </div>
    <div id="schedule-list"></div>`;

    const renderSchedules = () => {
        const list = document.getElementById('schedule-list');
        if (!schedules.length) {
            list.innerHTML = emptyHtml('bi-calendar-x', 'Tidak ada jadwal pada tanggal ini', 'Coba pilih tanggal atau dokter lain.');
            return;
        }
        list.innerHTML = schedules.map((schedule) => `
            <div class="schedule-card">
                <div class="schedule-head">
                    <div>
                        <h3>${e(schedule.doctor?.name || doctor?.name || 'Dokter')}</h3>
                        <div class="time">
                            ${e(fmtDate(schedule.starts_at))} · ${e(fmtTime(schedule.starts_at))}–${e(fmtTime(schedule.ends_at))}
                            ${schedule.service ? ` · ${e(schedule.service.name)}` : ''}
                        </div>
                    </div>
                    <div class="d-flex align-items-center gap-2">
                        ${schedule.is_active ? '<span class="badge-status success">Aktif</span>' : '<span class="badge-status secondary">Nonaktif</span>'}
                        ${canManage ? `<button class="btn btn-soft btn-sm" data-toggle-schedule="${schedule.id}" data-active="${schedule.is_active ? '1' : '0'}">${schedule.is_active ? 'Nonaktifkan' : 'Aktifkan'}</button>` : ''}
                    </div>
                </div>
                <div class="schedule-body">
                    <div class="slot-grid">
                        ${(schedule.slots || []).map((slot) => {
                            const info = availabilityMap.get(slot.id);
                            const remaining = info ? info.remaining : null;
                            const full = remaining === 0;
                            const past = new Date(slot.starts_at) <= new Date() || !schedule.is_active || !slot.is_active;
                            const canBook = info && !full && !past;
                            return `<button class="slot-btn" ${canBook ? `data-book-slot="${slot.id}" data-schedule="${schedule.id}"` : 'disabled'} title="${escapeAttr(full ? 'Kuota penuh' : past ? 'Tidak tersedia' : 'Pilih slot')}">
                                <span>${e(fmtTime(slot.starts_at))}–${e(fmtTime(slot.ends_at))}</span>
                                <small>${remaining === null ? 'Tidak tersedia' : full ? 'Penuh' : `Sisa ${remaining}/${info.capacity}`}</small>
                            </button>`;
                        }).join('')}
                    </div>
                    ${!schedule.is_active ? '<div class="small text-muted mt-3"><i class="bi bi-info-circle me-1"></i> Jadwal nonaktif tidak menerima reservasi baru.</div>' : ''}
                </div>
            </div>`).join('');

        list.querySelectorAll('[data-book-slot]').forEach((button) => {
            button.addEventListener('click', () => {
                const slotId = Number(button.dataset.bookSlot);
                const slot = availabilityMap.get(slotId);
                const parentSchedule = schedules.find((item) => item.id === Number(button.dataset.schedule));
                if (slot && parentSchedule) openBookingModal(slot, parentSchedule, preselect);
            });
        });

        list.querySelectorAll('[data-toggle-schedule]').forEach((button) => {
            button.addEventListener('click', async () => {
                const active = button.dataset.active === '1';
                try {
                    await api(`/schedules/${button.dataset.toggleSchedule}`, {
                        method: 'PUT',
                        body: { is_active: !active },
                    });
                    toast(active ? 'Jadwal dinonaktifkan.' : 'Jadwal diaktifkan.');
                    renderRoute();
                } catch (error) {
                    toast(error.message, 'danger');
                }
            });
        });
    };

    renderSchedules();

    const navigate = () => {
        const doctorId = document.getElementById('schedule-doctor').value;
        const selectedDate = document.getElementById('schedule-date').value;
        go(`/schedules?doctor=${doctorId}&date=${selectedDate}`);
    };
    document.getElementById('schedule-doctor').addEventListener('change', navigate);
    document.getElementById('schedule-date').addEventListener('change', navigate);
    document.getElementById('reload-schedules').addEventListener('click', renderRoute);

    if (canManage) {
        document.getElementById('add-schedule').addEventListener('click', () => openScheduleForm(doctors, selectedDoctor));
    }
}

function openScheduleForm(doctors, selectedDoctor) {
    api('/services').then((serviceResponse) => {
        const services = serviceResponse.data || [];
        const modal = openModal('Tambah jadwal', `
            <div id="modal-error"></div>
            <form id="schedule-form" class="row g-3">
                <div class="col-md-6"><label class="form-label">Dokter</label>
                    <select class="form-select" name="doctor_id" required>
                        ${doctors.map((doctor) => `<option value="${doctor.id}" ${doctor.id === selectedDoctor ? 'selected' : ''}>${e(doctor.name)}</option>`).join('')}
                    </select>
                </div>
                <div class="col-md-6"><label class="form-label">Layanan</label>
                    <select class="form-select" name="service_id">
                        <option value="">— Tanpa layanan —</option>
                        ${services.map((service) => `<option value="${service.id}">${e(service.name)}</option>`).join('')}
                    </select>
                </div>
                <div class="col-md-6"><label class="form-label">Mulai</label><input class="form-control" type="datetime-local" name="starts_at" required></div>
                <div class="col-md-6"><label class="form-label">Selesai</label><input class="form-control" type="datetime-local" name="ends_at" required></div>
                <div class="col-md-4"><label class="form-label">Durasi slot (menit)</label><input class="form-control" type="number" name="slot_duration_minutes" min="5" max="240" value="30" required></div>
                <div class="col-md-4"><label class="form-label">Kapasitas per slot</label><input class="form-control" type="number" name="capacity" min="1" max="100" value="1" required></div>
                <div class="col-md-4"><label class="form-label">Status</label><select class="form-select" name="is_active"><option value="1">Aktif</option><option value="0">Nonaktif</option></select></div>
                <div class="col-12"><div class="small text-muted"><i class="bi bi-info-circle me-1"></i> Slot dibuat otomatis dari rentang waktu. Jadwal dokter yang tumpang tindih akan ditolak.</div></div>
            </form>`, `
            <button class="btn btn-soft" data-bs-dismiss="modal">Batal</button>
            <button class="btn btn-brand" id="save-schedule">Simpan</button>`);

        modal.el.querySelector('#save-schedule').addEventListener('click', async () => {
            const form = modal.el.querySelector('#schedule-form');
            if (!form.reportValidity()) return;
            const data = new FormData(form);
            const payload = {
                doctor_id: Number(data.get('doctor_id')),
                service_id: data.get('service_id') ? Number(data.get('service_id')) : null,
                starts_at: data.get('starts_at').replace('T', ' '),
                ends_at: data.get('ends_at').replace('T', ' '),
                slot_duration_minutes: Number(data.get('slot_duration_minutes')),
                capacity: Number(data.get('capacity')),
                is_active: data.get('is_active') === '1',
            };
            try {
                await api('/schedules', { method: 'POST', body: payload });
                modal.hide();
                toast('Jadwal dibuat dan slot dihasilkan.');
                renderRoute();
            } catch (error) {
                showModalError(modal, error);
            }
        });
    }).catch((error) => toast(error.message, 'danger'));
}

/* ---------------- Booking ---------------- */

function openBookingModal(slot, schedule, preselectPatient = null) {
    const isReceptionist = state.user.role === 'receptionist';
    let selectedPatient = preselectPatient;

    const patientSection = isReceptionist ? `
        <div class="mb-3">
            <label class="form-label">Pasien</label>
            <div id="selected-patient" class="${selectedPatient ? '' : 'd-none'} alert alert-success py-2 small mb-2">
                <i class="bi bi-person-check me-1"></i><span id="selected-patient-name">${e(selectedPatient?.full_name || '')}</span>
            </div>
            <input class="form-control" id="patient-search" placeholder="Cari nama, NIK, atau telepon pasien…" autocomplete="off">
            <div id="patient-results" class="list-group mt-2" style="max-height:200px;overflow:auto"></div>
        </div>` : '';

    const modal = openModal('Buat reservasi', `
        <div class="p-3 rounded-4 border mb-3" style="background:#f0fdfa">
            <div class="fw-bold">${e(schedule.doctor?.name || 'Dokter')}</div>
            <div class="small text-muted">${e(slot.starts_at ? fmtDateTime(slot.starts_at) : '')}</div>
            <div class="small text-muted mt-1">Sisa kuota: <strong>${e(slot.remaining)}/${e(slot.capacity)}</strong></div>
        </div>
        <div id="modal-error"></div>
        ${patientSection}
        <div class="mb-2">
            <label class="form-label" for="complaint">Keluhan awal</label>
            <textarea class="form-control" id="complaint" rows="3" maxlength="2000" placeholder="Contoh: demam sejak kemarin"></textarea>
        </div>
        <div class="small text-muted"><i class="bi bi-info-circle me-1"></i> Ketersediaan dapat berubah. Sistem akan memvalidasi dan mengunci kuota saat Anda menyimpan.</div>`, `
        <button class="btn btn-soft" data-bs-dismiss="modal">Batal</button>
        <button class="btn btn-brand" id="submit-booking">Buat Reservasi</button>`);

    const errorBox = modal.el.querySelector('#modal-error');

    if (isReceptionist) {
        const searchInput = modal.el.querySelector('#patient-search');
        const results = modal.el.querySelector('#patient-results');
        let timer = null;

        const selectPatient = (patient) => {
            selectedPatient = patient;
            modal.el.querySelector('#selected-patient').classList.remove('d-none');
            modal.el.querySelector('#selected-patient-name').textContent = `${patient.full_name} · ${patient.nik_masked}`;
            results.innerHTML = '';
            searchInput.value = '';
            errorBox.innerHTML = '';
        };

        searchInput.addEventListener('input', () => {
            clearTimeout(timer);
            const keyword = searchInput.value.trim();
            if (keyword.length < 2) {
                results.innerHTML = '';
                return;
            }
            timer = setTimeout(async () => {
                try {
                    const response = await api(`/patients?q=${encodeURIComponent(keyword)}`);
                    const patients = response.data || [];
                    results.innerHTML = patients.length ? patients.map((patient) => `
                        <button type="button" class="list-group-item list-group-item-action" data-patient='${escapeAttr(JSON.stringify({ id: patient.id, full_name: patient.full_name, nik_masked: patient.nik_masked }))}'>
                            <div class="fw-semibold">${e(patient.full_name)}</div>
                            <div class="small text-muted">${e(patient.nik_masked)} · ${e(patient.phone)}</div>
                        </button>`).join('') : '<div class="text-muted small p-2">Pasien tidak ditemukan.</div>';
                    results.querySelectorAll('[data-patient]').forEach((button) => {
                        button.addEventListener('click', () => selectPatient(JSON.parse(button.dataset.patient)));
                    });
                } catch (error) {
                    results.innerHTML = `<div class="text-danger small p-2">${e(error.message)}</div>`;
                }
            }, 300);
        });
    }

    modal.el.querySelector('#submit-booking').addEventListener('click', async () => {
        if (isReceptionist && !selectedPatient) {
            errorBox.innerHTML = '<div class="alert alert-danger py-2 small">Pilih pasien terlebih dahulu.</div>';
            return;
        }
        const button = modal.el.querySelector('#submit-booking');
        button.disabled = true;
        button.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span> Menyimpan…';
        try {
            const payload = {
                schedule_slot_id: slot.id,
                complaint: modal.el.querySelector('#complaint').value.trim() || null,
                idempotency_key: uuid(),
            };
            if (isReceptionist) payload.patient_id = selectedPatient.id;
            const response = await api('/reservations', { method: 'POST', body: payload });
            modal.hide();
            showProof(response.data, isReceptionist);
            go('/reservations');
        } catch (error) {
            if (error.status === 409) {
                errorBox.innerHTML = `<div class="alert alert-warning py-2 small"><i class="bi bi-exclamation-triangle me-1"></i>${e(error.message)}</div>`;
            } else {
                showModalError(modal, error);
            }
        } finally {
            button.disabled = false;
            button.innerHTML = 'Buat Reservasi';
        }
    });
}

function showProof(reservation, forReceptionist = false) {
    Swal.fire({
        icon: 'success',
        title: 'Reservasi berhasil',
        html: `
            <div class="text-start">
                <div class="mb-2 text-muted small">Kode reservasi</div>
                <div class="fs-4 fw-bold mb-3">${e(reservation.code)}</div>
                <div class="row g-2">
                    <div class="col-6"><div class="text-muted small">Nomor antrean</div><div class="fs-3 fw-bold text-success">#${e(reservation.queue?.number ?? '—')}</div></div>
                    <div class="col-6"><div class="text-muted small">Status</div><div>${statusBadge(reservation.status)}</div></div>
                    <div class="col-12"><div class="text-muted small mt-2">Dokter</div><div class="fw-semibold">${e(reservation.slot?.schedule?.doctor?.name || '—')}</div></div>
                    <div class="col-12"><div class="text-muted small">Jadwal</div><div class="fw-semibold">${e(fmtDateTime(reservation.slot?.starts_at))}</div></div>
                </div>
                ${forReceptionist ? '<div class="alert alert-light border small mt-3 mb-0">Verifikasi reservasi melalui halaman Reservasi.</div>' : '<div class="alert alert-light border small mt-3 mb-0">Tunjukkan kode ini saat tiba di klinik.</div>'}
            </div>`,
        confirmButtonText: 'Lihat reservasi',
        confirmButtonColor: '#0f766e',
    });
}

/* ---------------- Reservations ---------------- */

async function pageReservations(view, params) {
    const isReceptionist = state.user.role === 'receptionist';
    const status = params.get('status') || '';
    const date = params.get('date') || '';
    const doctorId = params.get('doctor') || '';

    let query = new URLSearchParams();
    if (status) query.set('status', status);
    if (date) query.set('date', date);
    if (doctorId) query.set('doctor_id', doctorId);

    const requests = [api(`/reservations?${query.toString()}`)];
    if (isReceptionist) requests.push(api('/doctors?is_active=1'));
    const [response, doctorResponse] = await Promise.all(requests);
    const reservations = response.data || [];
    const doctors = doctorResponse?.data || [];

    view.innerHTML = `
    <div class="page-head">
        <div><h2>${isReceptionist ? 'Reservasi' : 'Reservasi Saya'}</h2><p>${isReceptionist ? 'Verifikasi reservasi dan catat rekam medis.' : 'Riwayat dan status reservasi Anda.'}</p></div>
        ${isReceptionist ? '<a class="btn btn-brand" href="#/schedules"><i class="bi bi-plus-lg me-1"></i> Buat Reservasi</a>' : '<a class="btn btn-brand" href="#/schedules"><i class="bi bi-plus-lg me-1"></i> Reservasi Baru</a>'}
    </div>
    <div class="filters">
        ${isReceptionist ? `<div style="min-width:180px"><label class="form-label">Tanggal</label><input class="form-control" type="date" id="filter-date" value="${escapeAttr(date)}"></div>
        <div style="min-width:180px"><label class="form-label">Dokter</label><select class="form-select" id="filter-doctor"><option value="">Semua dokter</option>${doctors.map((doctor) => `<option value="${doctor.id}" ${String(doctor.id) === String(doctorId) ? 'selected' : ''}>${e(doctor.name)}</option>`).join('')}</select></div>` : ''}
        <div style="min-width:170px"><label class="form-label">Status</label>
            <select class="form-select" id="filter-status">
                <option value="">Semua status</option>
                ${Object.entries(STATUS).filter(([key]) => ['pending','confirmed','checked_in','in_progress','completed','cancelled','no_show'].includes(key)).map(([key, meta]) => `<option value="${key}" ${key === status ? 'selected' : ''}>${e(meta.label)}</option>`).join('')}
            </select>
        </div>
    </div>
    <div class="card"><div class="card-body p-0">
        ${reservations.length ? `<div class="table-responsive"><table class="table align-middle mb-0">
            <thead><tr>
                ${isReceptionist ? '<th>Pasien</th>' : ''}
                <th>Kode</th><th>Dokter & jadwal</th><th>Antrean</th><th>Status</th><th class="text-end">Aksi</th>
            </tr></thead>
            <tbody>${reservations.map((reservation) => `<tr>
                ${isReceptionist ? `<td><div class="fw-semibold">${e(reservation.patient?.full_name || '—')}</div><div class="small text-muted">${e(reservation.patient?.phone || '')}</div></td>` : ''}
                <td><code>${e(reservation.code)}</code></td>
                <td><div class="fw-semibold">${e(reservation.slot?.schedule?.doctor?.name || '—')}</div><div class="small text-muted">${e(fmtDateTime(reservation.slot?.starts_at))}</div></td>
                <td>${reservation.queue ? `<span class="fw-bold text-success">#${e(reservation.queue.number)}</span>` : '—'}</td>
                <td>${statusBadge(reservation.status)}</td>
                <td class="text-end">
                    <div class="d-inline-flex gap-1 flex-wrap justify-content-end">
                        <button class="btn btn-soft btn-sm" data-detail="${reservation.id}"><i class="bi bi-eye"></i></button>
                        ${isReceptionist && reservation.status === 'pending' ? `<button class="btn btn-brand btn-sm" data-confirm="${reservation.id}" title="Verifikasi"><i class="bi bi-check2"></i></button>` : ''}
                        ${isReceptionist && ['checked_in', 'in_progress', 'completed'].includes(reservation.status) ? `<button class="btn btn-soft btn-sm" data-record="${reservation.id}" data-has-record="${reservation.has_medical_record ? '1' : '0'}" title="Rekam medis"><i class="bi bi-journal-medical"></i></button>` : ''}
                        ${ACTIVE_STATUSES.includes(reservation.status) ? `<button class="btn btn-outline-danger btn-sm" data-cancel="${reservation.id}" title="Batalkan"><i class="bi bi-x-lg"></i></button>` : ''}
                    </div>
                </td>
            </tr>`).join('')}</tbody>
        </table></div>` : emptyHtml('bi-inbox', 'Belum ada reservasi', isReceptionist ? 'Reservasi baru akan muncul di sini.' : 'Buat reservasi pertama Anda melalui menu Jadwal.')}
    </div></div>`;

    if (isReceptionist) {
        const navigate = () => {
            const q = new URLSearchParams();
            const dateValue = document.getElementById('filter-date').value;
            const doctorValue = document.getElementById('filter-doctor').value;
            const statusValue = document.getElementById('filter-status').value;
            if (dateValue) q.set('date', dateValue);
            if (doctorValue) q.set('doctor', doctorValue);
            if (statusValue) q.set('status', statusValue);
            go(`/reservations${q.toString() ? `?${q.toString()}` : ''}`);
        };
        document.getElementById('filter-date').addEventListener('change', navigate);
        document.getElementById('filter-doctor').addEventListener('change', navigate);
        document.getElementById('filter-status').addEventListener('change', navigate);
    } else {
        document.getElementById('filter-status').addEventListener('change', (event) => {
            go(event.target.value ? `/reservations?status=${event.target.value}` : '/reservations');
        });
    }

    view.querySelectorAll('[data-detail]').forEach((button) => button.addEventListener('click', () => openReservationDetail(button.dataset.detail)));
    view.querySelectorAll('[data-cancel]').forEach((button) => button.addEventListener('click', () => cancelReservation(button.dataset.cancel)));
    view.querySelectorAll('[data-confirm]').forEach((button) => button.addEventListener('click', () => confirmReservation(button.dataset.confirm)));
    view.querySelectorAll('[data-record]').forEach((button) => button.addEventListener('click', () => openMedicalRecordForReservation(button.dataset.record, button.dataset.hasRecord === '1')));
}

async function openReservationDetail(id) {
    try {
        const response = await api(`/reservations/${id}`);
        const reservation = response.data;
        const isReceptionist = state.user.role === 'receptionist';
        const canCreateRecord = isReceptionist && ['checked_in', 'in_progress', 'completed'].includes(reservation.status) && !reservation.medical_record;

        const modal = openModal('Bukti reservasi', `
            <div class="text-center mb-4">
                <div class="text-muted small">Kode reservasi</div>
                <div class="fs-3 fw-bold">${e(reservation.code)}</div>
                <div class="mt-2">${statusBadge(reservation.status)}</div>
            </div>
            <dl class="detail-list">
                <div><dt>Pasien</dt><dd>${e(reservation.patient?.full_name || '—')}</dd></div>
                <div><dt>Dokter</dt><dd>${e(reservation.slot?.schedule?.doctor?.name || '—')}</dd></div>
                <div><dt>Spesialisasi</dt><dd>${e(reservation.slot?.schedule?.doctor?.specialty || '—')}</dd></div>
                <div><dt>Layanan</dt><dd>${e(reservation.slot?.schedule?.service?.name || '—')}</dd></div>
                <div><dt>Jadwal</dt><dd>${e(fmtDateTime(reservation.slot?.starts_at))}</dd></div>
                <div><dt>Nomor antrean</dt><dd class="text-success fs-5">#${e(reservation.queue?.number ?? '—')}</dd></div>
                <div><dt>Keluhan awal</dt><dd>${e(reservation.complaint || '—')}</dd></div>
                <div><dt>Dibuat</dt><dd>${e(fmtDateTime(reservation.created_at))}</dd></div>
            </dl>
            ${reservation.medical_record ? `
                <div class="mt-4">
                    <h4 class="section-title"><i class="bi bi-journal-medical me-1 text-success"></i> Rekam medis</h4>
                    <dl class="detail-list">
                        <div><dt>Anamnesis</dt><dd>${e(reservation.medical_record.anamnesis || '—')}</dd></div>
                        <div><dt>Diagnosis</dt><dd>${e(reservation.medical_record.diagnosis || '—')}</dd></div>
                        <div><dt>Tindakan</dt><dd>${e(reservation.medical_record.treatment || '—')}</dd></div>
                        <div><dt>Catatan</dt><dd>${e(reservation.medical_record.notes || '—')}</dd></div>
                    </dl>
                </div>` : ''}
            ${canCreateRecord ? '<div class="alert alert-light border small mt-3 mb-0">Rekam medis belum dicatat untuk reservasi ini.</div>' : ''}
        `, `
            <button class="btn btn-soft" data-bs-dismiss="modal">Tutup</button>
            ${canCreateRecord ? `<button class="btn btn-brand" id="detail-record"><i class="bi bi-journal-plus me-1"></i> Catat Rekam Medis</button>` : ''}
            ${ACTIVE_STATUSES.includes(reservation.status) ? `<button class="btn btn-outline-danger" id="detail-cancel"><i class="bi bi-x-lg me-1"></i> Batalkan</button>` : ''}
            ${isReceptionist && reservation.status === 'pending' ? `<button class="btn btn-brand" id="detail-confirm"><i class="bi bi-check2 me-1"></i> Verifikasi</button>` : ''}
        `);

        const recordButton = modal.el.querySelector('#detail-record');
        if (recordButton) recordButton.addEventListener('click', () => { modal.hide(); openMedicalRecordForReservation(reservation.id); });
        const cancelButton = modal.el.querySelector('#detail-cancel');
        if (cancelButton) cancelButton.addEventListener('click', () => { modal.hide(); cancelReservation(reservation.id); });
        const confirmButton = modal.el.querySelector('#detail-confirm');
        if (confirmButton) confirmButton.addEventListener('click', () => { modal.hide(); confirmReservation(reservation.id); });
    } catch (error) {
        toast(error.message, 'danger');
    }
}

async function cancelReservation(id) {
    const isReceptionist = state.user.role === 'receptionist';
    const result = await Swal.fire({
        icon: 'warning',
        title: 'Batalkan reservasi?',
        text: isReceptionist ? 'Tindakan ini dicatat pada audit reservasi.' : 'Pembatalan mengikuti batas waktu kebijakan klinik.',
        input: 'textarea',
        inputLabel: 'Alasan (opsional)',
        inputPlaceholder: 'Tulis alasan pembatalan…',
        showCancelButton: true,
        confirmButtonText: 'Ya, batalkan',
        cancelButtonText: 'Kembali',
        confirmButtonColor: '#dc2626',
    });
    if (!result.isConfirmed) return;
    try {
        await api(`/reservations/${id}/cancel`, {
            method: 'PATCH',
            body: { reason: result.value || null },
        });
        toast('Reservasi dibatalkan.');
        renderRoute();
    } catch (error) {
        Swal.fire({ icon: 'error', title: 'Tidak dapat membatalkan', text: error.message, confirmButtonColor: '#0f766e' });
    }
}

async function confirmReservation(id) {
    const result = await Swal.fire({
        icon: 'question',
        title: 'Verifikasi reservasi?',
        text: 'Reservasi akan berstatus confirmed dan tetap mengonsumsi kuota.',
        showCancelButton: true,
        confirmButtonText: 'Verifikasi',
        cancelButtonText: 'Batal',
        confirmButtonColor: '#0f766e',
    });
    if (!result.isConfirmed) return;
    try {
        await api(`/reservations/${id}/confirm`, { method: 'PATCH' });
        toast('Reservasi terverifikasi.');
        renderRoute();
    } catch (error) {
        toast(error.message, 'danger');
    }
}

/* ---------------- Medical records ---------------- */

async function pageMedicalRecords(view, params) {
    const query = new URLSearchParams();
    if (params.get('q')) query.set('q', params.get('q'));
    if (params.get('date')) query.set('date', params.get('date'));
    const response = await api(`/medical-records?${query.toString()}`);
    const records = response.data || [];

    view.innerHTML = `
    <div class="page-head"><div><h2>Rekam Medis</h2><p>Catatan pemeriksaan terkait reservasi. Akses dibatasi untuk petugas berwenang.</p></div></div>
    <div class="filters">
        <div style="min-width:240px;flex:1"><label class="form-label">Cari pasien</label><input class="form-control" id="record-q" value="${escapeAttr(params.get('q') || '')}" placeholder="Nama pasien…"></div>
        <div style="min-width:180px"><label class="form-label">Tanggal</label><input class="form-control" type="date" id="record-date" value="${escapeAttr(params.get('date') || '')}"></div>
    </div>
    <div class="card"><div class="card-body p-0">
        ${records.length ? `<div class="table-responsive"><table class="table align-middle mb-0">
            <thead><tr><th>Tanggal</th><th>Pasien</th><th>Dokter</th><th>Diagnosis</th><th class="text-end">Aksi</th></tr></thead>
            <tbody>${records.map((record) => `<tr>
                <td>${e(fmtDate(record.created_at))}</td>
                <td class="fw-semibold">${e(record.patient?.full_name || '—')}</td>
                <td>${e(record.doctor?.name || '—')}</td>
                <td class="text-muted small">${e((record.diagnosis || '—').slice(0, 70))}</td>
                <td class="text-end"><button class="btn btn-soft btn-sm" data-record-detail="${record.id}"><i class="bi bi-eye"></i></button></td>
            </tr>`).join('')}</tbody>
        </table></div>` : emptyHtml('bi-journal-medical', 'Belum ada rekam medis', 'Rekam medis dibuat dari reservasi yang sedang dilayani atau selesai.')}
    </div></div>`;

    const search = () => {
        const q = document.getElementById('record-q').value.trim();
        const date = document.getElementById('record-date').value;
        const next = new URLSearchParams();
        if (q) next.set('q', q);
        if (date) next.set('date', date);
        go(`/medical-records${next.toString() ? `?${next.toString()}` : ''}`);
    };
    document.getElementById('record-q').addEventListener('change', search);
    document.getElementById('record-date').addEventListener('change', search);
    view.querySelectorAll('[data-record-detail]').forEach((button) => {
        button.addEventListener('click', () => showMedicalRecord(button.dataset.recordDetail));
    });
}

async function showMedicalRecord(id) {
    try {
        const response = await api(`/medical-records/${id}`);
        renderMedicalRecordModal(response.data, false);
    } catch (error) {
        toast(error.message, 'danger');
    }
}

function renderMedicalRecordModal(record, canEdit = false) {
    const modal = openModal('Rekam medis', `
        <dl class="detail-list">
            <div><dt>Pasien</dt><dd>${e(record.patient?.full_name || '—')}</dd></div>
            <div><dt>Dokter</dt><dd>${e(record.doctor?.name || '—')}</dd></div>
            <div><dt>Waktu</dt><dd>${e(fmtDateTime(record.created_at))}</dd></div>
            <div><dt>Anamnesis</dt><dd>${e(record.anamnesis || '—')}</dd></div>
            <div><dt>Diagnosis</dt><dd>${e(record.diagnosis || '—')}</dd></div>
            <div><dt>Tindakan</dt><dd>${e(record.treatment || '—')}</dd></div>
            <div><dt>Catatan</dt><dd>${e(record.notes || '—')}</dd></div>
        </dl>`, '<button class="btn btn-soft" data-bs-dismiss="modal">Tutup</button>');
    return modal;
}

async function openMedicalRecordForReservation(reservationId, hasRecord = true) {
    if (!hasRecord) {
        openMedicalRecordForm(reservationId);
        return;
    }
    try {
        const response = await api(`/reservations/${reservationId}/medical-record`);
        renderMedicalRecordModal(response.data, true);
    } catch (error) {
        if (error.status === 404) {
            openMedicalRecordForm(reservationId);
            return;
        }
        toast(error.message, 'danger');
    }
}

function openMedicalRecordForm(reservationId) {
    const modal = openModal('Catat rekam medis', `
        <div id="modal-error"></div>
        <form id="record-form" class="row g-3">
            <div class="col-12"><label class="form-label">Anamnesis</label><textarea class="form-control" name="anamnesis" rows="2" maxlength="5000"></textarea></div>
            <div class="col-12"><label class="form-label">Diagnosis</label><textarea class="form-control" name="diagnosis" rows="2" maxlength="5000"></textarea></div>
            <div class="col-12"><label class="form-label">Tindakan</label><textarea class="form-control" name="treatment" rows="2" maxlength="5000"></textarea></div>
            <div class="col-12"><label class="form-label">Catatan</label><textarea class="form-control" name="notes" rows="2" maxlength="5000"></textarea></div>
            <div class="col-12"><div class="small text-muted"><i class="bi bi-shield-lock me-1"></i> Isi medis tidak dicatat ke log umum. Perubahan penting diaudit.</div></div>
        </form>`, `
        <button class="btn btn-soft" data-bs-dismiss="modal">Batal</button>
        <button class="btn btn-brand" id="save-record">Simpan</button>`);

    modal.el.querySelector('#save-record').addEventListener('click', async () => {
        const form = modal.el.querySelector('#record-form');
        if (!form.reportValidity()) return;
        const data = new FormData(form);
        const payload = { reservation_id: Number(reservationId) };
        ['anamnesis', 'diagnosis', 'treatment', 'notes'].forEach((field) => {
            payload[field] = (data.get(field) || '').trim() || null;
        });
        try {
            await api('/medical-records', { method: 'POST', body: payload });
            modal.hide();
            toast('Rekam medis disimpan.');
            renderRoute();
        } catch (error) {
            showModalError(modal, error);
        }
    });
}

/* ---------------- Queues ---------------- */

async function pageQueues(view, params) {
    const date = params.get('date') || todayISO();
    const doctorId = params.get('doctor') || '';
    const status = params.get('status') || '';

    const doctorResponse = await api('/doctors?is_active=1');
    const doctors = doctorResponse.data || [];
    const query = new URLSearchParams({ date });
    if (doctorId) query.set('doctor_id', doctorId);
    if (status) query.set('status', status);
    const response = await api(`/queues?${query.toString()}`);
    const queues = response.data || [];

    view.innerHTML = `
    <div class="page-head">
        <div><h2>Antrean</h2><p>Kelola panggilan dan status layanan pasien.</p></div>
        <button class="btn btn-soft" id="reload-queues"><i class="bi bi-arrow-repeat me-1"></i> Muat ulang</button>
    </div>
    <div class="filters">
        <div style="min-width:180px"><label class="form-label">Tanggal</label><input class="form-control" type="date" id="queue-date" value="${escapeAttr(date)}"></div>
        <div style="min-width:200px"><label class="form-label">Dokter</label><select class="form-select" id="queue-doctor"><option value="">Semua dokter</option>${doctors.map((doctor) => `<option value="${doctor.id}" ${String(doctor.id) === String(doctorId) ? 'selected' : ''}>${e(doctor.name)}</option>`).join('')}</select></div>
        <div style="min-width:170px"><label class="form-label">Status</label><select class="form-select" id="queue-status">
            <option value="">Semua status</option>
            ${['waiting','called','in_progress','completed','cancelled','skipped'].map((key) => `<option value="${key}" ${key === status ? 'selected' : ''}>${e(STATUS[key].label)}</option>`).join('')}
        </select></div>
    </div>
    <div class="card"><div class="card-body p-0">
        ${queues.length ? `<div class="table-responsive"><table class="table align-middle mb-0">
            <thead><tr><th>No.</th><th>Pasien</th><th>Dokter</th><th>Status</th><th class="text-end">Aksi</th></tr></thead>
            <tbody>${queues.map((queue) => `<tr>
                <td><div class="fs-5 fw-bold text-success">#${e(queue.number)}</div><div class="small text-muted">${e(queue.queue_date)}</div></td>
                <td><div class="fw-semibold">${e(queue.reservation?.patient?.full_name || '—')}</div><div class="small text-muted">${e(queue.reservation?.code || '')}</div></td>
                <td>${e(queue.doctor?.name || '—')}</td>
                <td>${statusBadge(queue.status)}</td>
                <td class="text-end"><div class="d-inline-flex gap-1 flex-wrap justify-content-end">
                    ${queue.status === 'waiting' ? `<button class="btn btn-brand btn-sm" data-queue="${queue.id}" data-to="called"><i class="bi bi-megaphone me-1"></i> Panggil</button>` : ''}
                    ${queue.status === 'called' ? `<button class="btn btn-brand btn-sm" data-queue="${queue.id}" data-to="in_progress"><i class="bi bi-play me-1"></i> Mulai</button>` : ''}
                    ${queue.status === 'in_progress' ? `<button class="btn btn-brand btn-sm" data-queue="${queue.id}" data-to="completed"><i class="bi bi-check2 me-1"></i> Selesai</button>` : ''}
                    ${['waiting', 'called'].includes(queue.status) ? `<button class="btn btn-soft btn-sm" data-queue="${queue.id}" data-to="skipped">Lewati</button>` : ''}
                    ${['waiting', 'called', 'in_progress'].includes(queue.status) ? `<button class="btn btn-outline-danger btn-sm" data-queue="${queue.id}" data-to="cancelled"><i class="bi bi-x-lg"></i></button>` : ''}
                </div></td>
            </tr>`).join('')}</tbody>
        </table></div>` : emptyHtml('bi-people', 'Tidak ada antrean', 'Antrean muncul setelah reservasi dibuat untuk tanggal ini.')}
    </div></div>`;

    const navigate = () => {
        const q = new URLSearchParams();
        q.set('date', document.getElementById('queue-date').value || todayISO());
        if (document.getElementById('queue-doctor').value) q.set('doctor', document.getElementById('queue-doctor').value);
        if (document.getElementById('queue-status').value) q.set('status', document.getElementById('queue-status').value);
        go(`/queues?${q.toString()}`);
    };
    document.getElementById('queue-date').addEventListener('change', navigate);
    document.getElementById('queue-doctor').addEventListener('change', navigate);
    document.getElementById('queue-status').addEventListener('change', navigate);
    document.getElementById('reload-queues').addEventListener('click', renderRoute);

    view.querySelectorAll('[data-queue]').forEach((button) => {
        button.addEventListener('click', async () => {
            button.disabled = true;
            try {
                await api(`/queues/${button.dataset.queue}/status`, {
                    method: 'PATCH',
                    body: { status: button.dataset.to },
                });
                toast(`Status antrean diubah menjadi ${STATUS[button.dataset.to].label.toLowerCase()}.`);
                renderRoute();
            } catch (error) {
                toast(error.message, 'danger');
                button.disabled = false;
            }
        });
    });
}

/* ---------------- Patients ---------------- */

async function pagePatients(view, params) {
    const search = params.get('q') || '';
    const response = await api(`/patients?q=${encodeURIComponent(search)}`);
    const patients = response.data || [];

    view.innerHTML = `
    <div class="page-head">
        <div><h2>Pasien</h2><p>Cari, daftarkan, dan perbarui identitas pasien.</p></div>
        <button class="btn btn-brand" id="add-patient"><i class="bi bi-person-plus me-1"></i> Tambah Pasien</button>
    </div>
    <div class="filters">
        <div style="min-width:280px;flex:1"><label class="form-label">Cari</label><input class="form-control" id="patient-search" value="${escapeAttr(search)}" placeholder="Nama, NIK, atau telepon…"></div>
    </div>
    <div class="card"><div class="card-body p-0">
        ${patients.length ? `<div class="table-responsive"><table class="table align-middle mb-0">
            <thead><tr><th>Nama</th><th>NIK</th><th>Jenis kelamin</th><th>Telepon</th><th class="text-end">Aksi</th></tr></thead>
            <tbody>${patients.map((patient) => `<tr>
                <td><div class="fw-semibold">${e(patient.full_name)}</div><div class="small text-muted">Lahir ${e(patient.birth_date ? fmtDate(patient.birth_date) : '—')}</div></td>
                <td><code>${e(patient.nik_masked)}</code></td>
                <td>${patient.gender === 'female' ? 'Perempuan' : 'Laki-laki'}</td>
                <td>${e(patient.phone)}</td>
                <td class="text-end"><div class="d-inline-flex gap-1 flex-wrap justify-content-end">
                    <button class="btn btn-soft btn-sm" data-edit-patient="${patient.id}"><i class="bi bi-pencil"></i></button>
                    <button class="btn btn-brand btn-sm" data-book-patient="${patient.id}"><i class="bi bi-calendar2-plus me-1"></i> Reservasi</button>
                </div></td>
            </tr>`).join('')}</tbody>
        </table></div>` : emptyHtml('bi-person-x', 'Pasien tidak ditemukan', 'Ubah kata kunci atau tambahkan pasien baru.')}
    </div></div>`;

    const performSearch = () => {
        const value = document.getElementById('patient-search').value.trim();
        go(value ? `/patients?q=${encodeURIComponent(value)}` : '/patients');
    };
    document.getElementById('patient-search').addEventListener('change', performSearch);
    document.getElementById('add-patient').addEventListener('click', () => openPatientForm());
    view.querySelectorAll('[data-edit-patient]').forEach((button) => {
        button.addEventListener('click', () => openPatientForm(null, Number(button.dataset.editPatient)));
    });
    view.querySelectorAll('[data-book-patient]').forEach((button) => {
        button.addEventListener('click', async () => {
            try {
                const detail = await api(`/patients/${button.dataset.bookPatient}`);
                state.preselectPatient = {
                    id: detail.data.id,
                    full_name: detail.data.full_name,
                    nik_masked: (detail.data.nik || '').slice(-4).padStart(10, '*'),
                };
                go('/schedules');
            } catch (error) {
                toast(error.message, 'danger');
            }
        });
    });
}

async function pagePatientNew(view) {
    view.innerHTML = `
    <div class="page-head"><div><h2>Pendaftaran Pasien</h2><p>Daftarkan pasien baru ke dalam sistem.</p></div></div>
    <div class="row g-3">
        <div class="col-lg-8">
            <div class="card">
                <div class="card-body">
                    <div id="new-patient-error"></div>
                    <form id="new-patient-form" class="row g-3">
                        <div class="col-md-7"><label class="form-label">Nama lengkap</label><input class="form-control" name="full_name" required maxlength="255"></div>
                        <div class="col-md-5"><label class="form-label">NIK (16 digit)</label><input class="form-control" name="nik" required pattern="[0-9]{16}" maxlength="16"></div>
                        <div class="col-md-4"><label class="form-label">Jenis kelamin</label><select class="form-select" name="gender" required><option value="">Pilih…</option><option value="female">Perempuan</option><option value="male">Laki-laki</option></select></div>
                        <div class="col-md-4"><label class="form-label">Tanggal lahir</label><input class="form-control" type="date" name="birth_date" required></div>
                        <div class="col-md-4"><label class="form-label">Tempat lahir</label><input class="form-control" name="birth_place" maxlength="120"></div>
                        <div class="col-md-6"><label class="form-label">Telepon</label><input class="form-control" name="phone" required maxlength="16" placeholder="+62812…"></div>
                        <div class="col-md-6"><label class="form-label">Email (opsional)</label><input class="form-control" type="email" name="email" maxlength="255"></div>
                        <div class="col-12"><label class="form-label">Alamat</label><textarea class="form-control" name="address" rows="2" required maxlength="2000"></textarea></div>
                        <div class="col-12"><button class="btn btn-brand" type="submit"><i class="bi bi-person-plus me-1"></i> Daftarkan pasien</button></div>
                    </form>
                </div>
            </div>
        </div>
        <div class="col-lg-4">
            <div class="card"><div class="card-body">
                <h3 class="section-title">Info pendaftaran</h3>
                <div class="small text-muted">
                    <p><strong>Langkah berikutnya:</strong></p>
                    <ol class="ps-3">
                        <li>Isi data pribadi pasien dengan lengkap</li>
                        <li>Klik tombol Daftarkan pasien</li>
                        <li>Pasien siap untuk membuat reservasi</li>
                    </ol>
                </div>
            </div></div>
        </div>
    </div>`;

    document.getElementById('new-patient-form').addEventListener('submit', async (event) => {
        event.preventDefault();
        const form = event.target;
        const button = form.querySelector('button[type="submit"]');
        button.disabled = true;
        const data = new FormData(form);
        const payload = {
            full_name: data.get('full_name').trim(),
            nik: data.get('nik').trim(),
            gender: data.get('gender'),
            birth_date: data.get('birth_date'),
            birth_place: data.get('birth_place').trim() || null,
            phone: data.get('phone').trim(),
            email: data.get('email').trim() || null,
            address: data.get('address').trim(),
        };
        try {
            await api('/patients', { method: 'POST', body: payload });
            toast('Pasien berhasil didaftarkan.');
            go('/patients');
        } catch (error) {
            const box = document.getElementById('new-patient-error');
            box.innerHTML = authErrorHtml(error);
        } finally {
            button.disabled = false;
        }
    });
}

async function pageMedicalHistory(view) {
    const response = await api('/reservations?status=completed,no_show');
    const reservations = response.data || [];
    const withRecords = reservations.filter((r) => r.has_medical_record);

    view.innerHTML = `
    <div class="page-head"><div><h2>Riwayat Pemeriksaan</h2><p>Daftar riwayat pemeriksaan dan rekam medis Anda.</p></div></div>
    <div class="card"><div class="card-body p-0">
        ${withRecords.length ? `<div class="table-responsive"><table class="table align-middle mb-0">
            <thead><tr><th>Tanggal</th><th>Dokter</th><th>Diagnosis</th><th class="text-end">Aksi</th></tr></thead>
            <tbody>${withRecords.map((reservation) => `<tr>
                <td>${e(fmtDate(reservation.slot?.starts_at))}</td>
                <td class="fw-semibold">${e(reservation.slot?.schedule?.doctor?.name || '—')}</td>
                <td class="text-muted small">${e((reservation.medical_record?.diagnosis || '—').slice(0, 70))}</td>
                <td class="text-end"><button class="btn btn-soft btn-sm" data-history-record="${reservation.id}"><i class="bi bi-eye"></i></button></td>
            </tr>`).join('')}</tbody>
        </table></div>` : emptyHtml('bi-journal-medical', 'Belum ada riwayat pemeriksaan', 'Riwayat akan muncul setelah pemeriksaan selesai.')}
    </div></div>`;

    view.querySelectorAll('[data-history-record]').forEach((button) => {
        button.addEventListener('click', async () => {
            try {
                const response = await api(`/reservations/${button.dataset.historyRecord}/medical-record`);
                renderMedicalRecordModal(response.data, false);
            } catch (error) {
                toast(error.message, 'danger');
            }
        });
    });
}

async function openPatientForm(patient = null, patientId = null) {
    if (!patient && patientId) {
        try {
            const response = await api(`/patients/${patientId}`);
            patient = response.data;
        } catch (error) {
            toast(error.message, 'danger');
            return;
        }
    }
    const isEdit = Boolean(patient);
    const modal = openModal(isEdit ? 'Ubah data pasien' : 'Tambah pasien', `
        <div id="modal-error"></div>
        <form id="patient-form" class="row g-3">
            <div class="col-md-7"><label class="form-label">Nama lengkap</label><input class="form-control" name="full_name" required maxlength="255" value="${escapeAttr(patient?.full_name || '')}"></div>
            <div class="col-md-5"><label class="form-label">NIK (16 digit)</label><input class="form-control" name="nik" required pattern="[0-9]{16}" maxlength="16" value="${escapeAttr(patient?.nik || '')}"></div>
            <div class="col-md-4"><label class="form-label">Jenis kelamin</label><select class="form-select" name="gender" required>
                <option value="female" ${patient?.gender === 'female' ? 'selected' : ''}>Perempuan</option>
                <option value="male" ${patient?.gender === 'male' ? 'selected' : ''}>Laki-laki</option>
            </select></div>
            <div class="col-md-4"><label class="form-label">Tanggal lahir</label><input class="form-control" type="date" name="birth_date" required value="${escapeAttr(patient?.birth_date || '')}"></div>
            <div class="col-md-4"><label class="form-label">Tempat lahir</label><input class="form-control" name="birth_place" maxlength="120" value="${escapeAttr(patient?.birth_place || '')}"></div>
            <div class="col-md-6"><label class="form-label">Telepon</label><input class="form-control" name="phone" required maxlength="16" value="${escapeAttr(patient?.phone || '')}" placeholder="+62812…"></div>
            <div class="col-md-6"><label class="form-label">Email (opsional)</label><input class="form-control" type="email" name="email" maxlength="255" value="${escapeAttr(patient?.email || '')}"></div>
            <div class="col-12"><label class="form-label">Alamat</label><textarea class="form-control" name="address" rows="2" required maxlength="2000">${e(patient?.address || '')}</textarea></div>
        </form>`, `
        <button class="btn btn-soft" data-bs-dismiss="modal">Batal</button>
        <button class="btn btn-brand" id="save-patient">Simpan</button>`);

    modal.el.querySelector('#save-patient').addEventListener('click', async () => {
        const form = modal.el.querySelector('#patient-form');
        if (!form.reportValidity()) return;
        const data = new FormData(form);
        const payload = {
            full_name: data.get('full_name').trim(),
            nik: data.get('nik').trim(),
            gender: data.get('gender'),
            birth_date: data.get('birth_date'),
            birth_place: data.get('birth_place').trim() || null,
            phone: data.get('phone').trim(),
            email: data.get('email').trim() || null,
            address: data.get('address').trim(),
        };
        try {
            await api(isEdit ? `/patients/${patient.id}` : '/patients', {
                method: isEdit ? 'PUT' : 'POST',
                body: payload,
            });
            modal.hide();
            toast(isEdit ? 'Data pasien diperbarui.' : 'Pasien ditambahkan.');
            renderRoute();
        } catch (error) {
            showModalError(modal, error);
        }
    });
}

/* ---------------- Reports ---------------- */

async function pageReports(view, params) {
    const date = params.get('date') || todayISO();
    const response = await api(`/reports/summary?date=${encodeURIComponent(date)}`);
    const summary = response.data;
    const reservations = summary.reservations || {};
    const queues = summary.queues || {};

    view.innerHTML = `
    <div class="page-head">
        <div><h2>Laporan ringkas</h2><p>Ringkasan operasional tanggal ${e(fmtDate(summary.date))}.</p></div>
        <div style="min-width:190px"><input class="form-control" type="date" id="report-date" value="${escapeAttr(date)}"></div>
    </div>
    <div class="stat-grid">
        <div class="stat-card"><div class="stat-icon"><i class="bi bi-ticket-perforated"></i></div><div><div class="stat-value">${summary.capacity.booked_active}</div><div class="stat-label">Kuota terpakai</div></div></div>
        <div class="stat-card"><div class="stat-icon blue"><i class="bi bi-unlock"></i></div><div><div class="stat-value">${summary.capacity.remaining}</div><div class="stat-label">Sisa kuota</div></div></div>
        <div class="stat-card"><div class="stat-icon amber"><i class="bi bi-calendar2-week"></i></div><div><div class="stat-value">${summary.totals.active_schedules}</div><div class="stat-label">Jadwal aktif</div></div></div>
        <div class="stat-card"><div class="stat-icon rose"><i class="bi bi-person-vcard"></i></div><div><div class="stat-value">${summary.totals.patients}</div><div class="stat-label">Total pasien</div></div></div>
    </div>
    <div class="row g-3">
        <div class="col-lg-6"><div class="card h-100"><div class="card-body">
            <h3 class="section-title">Status reservasi</h3>
            <div class="chart-box"><canvas id="reservation-chart"></canvas></div>
        </div></div></div>
        <div class="col-lg-6"><div class="card h-100"><div class="card-body">
            <h3 class="section-title">Status antrean</h3>
            <div class="chart-box"><canvas id="queue-chart"></canvas></div>
        </div></div></div>
        <div class="col-12"><div class="card"><div class="card-body">
            <h3 class="section-title">Ringkasan angka</h3>
            <div class="row g-3">
                <div class="col-md-4"><div class="border rounded-3 p-3"><div class="text-muted small">Reservasi aktif 7 hari</div><div class="fs-4 fw-bold">${summary.totals.upcoming_reservations}</div></div></div>
                <div class="col-md-4"><div class="border rounded-3 p-3"><div class="text-muted small">Dokter aktif</div><div class="fs-4 fw-bold">${summary.totals.active_doctors}</div></div></div>
                <div class="col-md-4"><div class="border rounded-3 p-3"><div class="text-muted small">Slot hari ini</div><div class="fs-4 fw-bold">${summary.capacity.slots}</div></div></div>
            </div>
        </div></div></div>
    </div>`;

    document.getElementById('report-date').addEventListener('change', (event) => {
        go(`/reports?date=${event.target.value}`);
    });

    if (state.chart) {
        Object.values(state.chart).forEach((chart) => chart && chart.destroy && chart.destroy());
        state.chart = null;
    }

    if (!window.Chart) {
        return;
    }

    const colors = ['#0d9488', '#3b82f6', '#f59e0b', '#10b981', '#ef4444', '#64748b'];
    const resLabels = Object.keys(reservations);
    const queueLabels = Object.keys(queues);

    state.chart = {
        reservations: new Chart(document.getElementById('reservation-chart'), {
            type: 'doughnut',
            data: {
                labels: resLabels.map((status) => STATUS[status]?.label || status),
                datasets: [{ data: resLabels.map((status) => reservations[status]), backgroundColor: colors, borderWidth: 0 }],
            },
            options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } }, cutout: '62%' },
        }),
        queues: new Chart(document.getElementById('queue-chart'), {
            type: 'bar',
            data: {
                labels: queueLabels.map((status) => STATUS[status]?.label || status),
                datasets: [{ label: 'Jumlah', data: queueLabels.map((status) => queues[status]), backgroundColor: '#0d9488', borderRadius: 8 }],
            },
            options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } },
        }),
    };
}

/* ---------------- Profile ---------------- */

async function pageProfile(view) {
    await loadMe();
    const patient = state.patient;
    const isPatient = state.user.role === 'patient';

    view.innerHTML = `
    <div class="page-head"><div><h2>Profil</h2><p>Informasi akun dan identitas pasien.</p></div></div>
    <div class="row g-3">
        <div class="col-lg-4">
            <div class="card"><div class="card-body text-center">
                <div class="avatar mx-auto mb-3" style="width:72px;height:72px;font-size:1.5rem">${e(initials(state.user.name))}</div>
                <div class="fw-bold">${e(state.user.name)}</div>
                <div class="text-muted small">${e(state.user.email)}</div>
                <span class="badge rounded-pill text-bg-light border mt-2">${e(roleLabel(state.user.role))}</span>
                <div class="alert alert-light border small mt-3 mb-0 text-start"><i class="bi bi-shield-check me-1"></i> Token sesi berlaku 60 menit. Keluar untuk mengakhiri sesi.</div>
            </div></div>
        </div>
        <div class="col-lg-8">
            <div class="card"><div class="card-body">
                ${isPatient && patient ? `
                <h3 class="section-title">Identitas pasien</h3>
                <div id="profile-error"></div>
                <form id="profile-form" class="row g-3">
                    <div class="col-md-7"><label class="form-label">Nama lengkap</label><input class="form-control" name="full_name" required maxlength="255" value="${escapeAttr(patient.full_name)}"></div>
                    <div class="col-md-5"><label class="form-label">NIK</label><input class="form-control" name="nik" required pattern="[0-9]{16}" maxlength="16" value="${escapeAttr(patient.nik)}"></div>
                    <div class="col-md-4"><label class="form-label">Jenis kelamin</label><select class="form-select" name="gender" required><option value="female" ${patient.gender === 'female' ? 'selected' : ''}>Perempuan</option><option value="male" ${patient.gender === 'male' ? 'selected' : ''}>Laki-laki</option></select></div>
                    <div class="col-md-4"><label class="form-label">Tanggal lahir</label><input class="form-control" type="date" name="birth_date" required value="${escapeAttr(patient.birth_date || '')}"></div>
                    <div class="col-md-4"><label class="form-label">Tempat lahir</label><input class="form-control" name="birth_place" maxlength="120" value="${escapeAttr(patient.birth_place || '')}"></div>
                    <div class="col-md-6"><label class="form-label">Telepon</label><input class="form-control" name="phone" required maxlength="16" value="${escapeAttr(patient.phone)}"></div>
                    <div class="col-md-6"><label class="form-label">Email pasien</label><input class="form-control" type="email" name="email" maxlength="255" value="${escapeAttr(patient.email || '')}"></div>
                    <div class="col-12"><label class="form-label">Alamat</label><textarea class="form-control" name="address" rows="2" required maxlength="2000">${e(patient.address)}</textarea></div>
                    <div class="col-12"><button class="btn btn-brand" type="submit"><i class="bi bi-save me-1"></i> Simpan profil</button></div>
                </form>` : `
                <h3 class="section-title">Akun petugas</h3>
                <dl class="detail-list">
                    <div><dt>Nama</dt><dd>${e(state.user.name)}</dd></div>
                    <div><dt>Email</dt><dd>${e(state.user.email)}</dd></div>
                    <div><dt>Peran</dt><dd>${e(roleLabel(state.user.role))}</dd></div>
                </dl>
                <div class="alert alert-light border small mt-3 mb-0"><i class="bi bi-info-circle me-1"></i> Perubahan akun petugas dilakukan melalui jalur internal administrator sistem.</div>`}
            </div></div>
        </div>
    </div>`;

    const form = document.getElementById('profile-form');
    if (!form) return;

    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        const button = form.querySelector('button[type="submit"]');
        button.disabled = true;
        const data = new FormData(form);
        const payload = {
            full_name: data.get('full_name').trim(),
            nik: data.get('nik').trim(),
            gender: data.get('gender'),
            birth_date: data.get('birth_date'),
            birth_place: data.get('birth_place').trim() || null,
            phone: data.get('phone').trim(),
            email: data.get('email').trim() || null,
            address: data.get('address').trim(),
        };
        try {
            await api(`/patients/${patient.id}`, { method: 'PUT', body: payload });
            toast('Profil diperbarui.');
            await loadMe();
            renderRoute();
        } catch (error) {
            const box = document.getElementById('profile-error');
            box.innerHTML = authErrorHtml(error);
        } finally {
            button.disabled = false;
        }
    });
}

/* ---------------- Modal helpers ---------------- */

function openModal(title, bodyHtml, footerHtml = '', size = '') {
    const id = `dynamic-modal-${Date.now()}`;
    const wrapper = document.createElement('div');
    wrapper.innerHTML = `
        <div class="modal fade" id="${id}" tabindex="-1" aria-hidden="true">
            <div class="modal-dialog modal-dialog-centered ${size}">
                <div class="modal-content">
                    <div class="modal-header">
                        <h5 class="modal-title">${e(title)}</h5>
                        <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Tutup"></button>
                    </div>
                    <div class="modal-body">${bodyHtml}</div>
                    ${footerHtml ? `<div class="modal-footer">${footerHtml}</div>` : ''}
                </div>
            </div>
        </div>`;
    document.body.appendChild(wrapper);
    const el = document.getElementById(id);
    const instance = new bootstrap.Modal(el);
    el.addEventListener('hidden.bs.modal', () => wrapper.remove());
    instance.show();
    return { el, hide: () => instance.hide() };
}

function showModalError(modal, error) {
    const box = modal.el.querySelector('#modal-error');
    const html = authErrorHtml(error);
    if (box) {
        box.innerHTML = html;
    } else {
        toast(error.message, 'danger');
    }
}

/* ---------------- Boot ---------------- */

(async function boot() {
    if (!state.token) {
        renderAuth();
        return;
    }
    try {
        await loadMe();
        renderShell();
    } catch (error) {
        if (error.status !== 401) {
            appEl.innerHTML = `<div class="p-4">${errorHtml(error)}<button class="btn btn-brand mt-2" onclick="location.reload()">Muat ulang</button></div>`;
        }
    }
})();
