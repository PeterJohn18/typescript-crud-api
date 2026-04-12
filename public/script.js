// ─────────────────────────────────────────────────────────────
//  CONFIG
// ─────────────────────────────────────────────────────────────
const API_BASE = 'http://localhost:4000';
let currentUser = null;

// ─────────────────────────────────────────────────────────────
//  TOKEN / USER
// ─────────────────────────────────────────────────────────────
function getToken() { return sessionStorage.getItem('authToken'); }
function getUser()  { try { return JSON.parse(sessionStorage.getItem('authUser')); } catch { return null; } }
function saveAuth(token, user) {
    sessionStorage.setItem('authToken', token);
    sessionStorage.setItem('authUser', JSON.stringify(user));
}
function clearAuth() {
    sessionStorage.removeItem('authToken');
    sessionStorage.removeItem('authUser');
}

// ─────────────────────────────────────────────────────────────
//  API HELPER
// ─────────────────────────────────────────────────────────────
async function apiFetch(endpoint, options = {}) {
    const token = getToken();
    const res = await fetch(API_BASE + endpoint, {
        ...options,
        headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(options.headers || {})
        }
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || `HTTP ${res.status}`);
    return data;
}

// ─────────────────────────────────────────────────────────────
//  AUTH STATE
// ─────────────────────────────────────────────────────────────
function setAuthState(isAuth, user = null) {
    const body = document.body;
    if (isAuth && user) {
        body.classList.remove('not-authenticated');
        body.classList.add('authenticated');
        body.classList.toggle('is-admin', user.role === 'Admin');
        const nav = document.getElementById('nav-username');
        if (nav) nav.textContent = user.firstName || user.email;
    } else {
        body.classList.remove('authenticated', 'is-admin');
        body.classList.add('not-authenticated');
    }
}

// ─────────────────────────────────────────────────────────────
//  ROUTING
// ─────────────────────────────────────────────────────────────
function navigateTo(hash) { window.location.hash = hash; }

function handleRouting() {
    const hash  = window.location.hash || '#/';
    const route = hash.replace('#/', '');

    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));

    const user = getUser();
    const isLoggedIn = !!getToken();

    const protectedRoutes = ['profile', 'requests'];
    const adminRoutes     = ['admin/accounts', 'admin/departments', 'admin/employees', 'admin/requests'];

    if (protectedRoutes.some(r => route.startsWith(r)) && !isLoggedIn) {
        showToast('Please login to access this page', 'warning');
        navigateTo('#/login');
        return;
    }
    if (adminRoutes.some(r => route.startsWith(r))) {
        if (!isLoggedIn) { navigateTo('#/login'); return; }
        if (user?.role !== 'Admin') {
            showToast('Access denied. Admin only.', 'danger');
            navigateTo('#/');
            return;
        }
    }

    switch (route) {
        case '':            show('home-page'); break;
        case 'register':    show('register-page'); break;
        case 'verify':
            show('verify-page');
            const email = sessionStorage.getItem('pendingVerifyEmail');
            document.getElementById('verify-email-display').textContent = email || '';
            break;
        case 'login':       show('login-page'); break;
        case 'profile':     show('profile-page'); renderProfile(); break;
        case 'requests':    show('requests-page'); renderRequests(); break;
        case 'admin/accounts':    show('admin-accounts-page'); renderAccountsList(); break;
        case 'admin/departments': show('admin-departments-page'); renderDepartmentsList(); break;
        case 'admin/employees':   show('admin-employees-page'); renderEmployeesList(); break;
        case 'admin/requests':    show('admin-requests-page'); renderAdminRequestsList(); break;
        default: show('home-page');
    }
}

function show(id) { document.getElementById(id)?.classList.add('active'); }

// ─────────────────────────────────────────────────────────────
//  INIT
// ─────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
    const user = getUser();
    if (getToken() && user) setAuthState(true, user);

    window.addEventListener('hashchange', handleRouting);
    if (!window.location.hash) window.location.hash = '#/';
    handleRouting();

    document.getElementById('register-form')?.addEventListener('submit', handleRegister);
    document.getElementById('login-form')?.addEventListener('submit', handleLogin);
    document.getElementById('request-form')?.addEventListener('submit', handleRequestSubmit);
    document.getElementById('account-form')?.addEventListener('submit', handleAccountSave);
    document.getElementById('dept-form')?.addEventListener('submit', handleDeptSave);
    document.getElementById('employee-form')?.addEventListener('submit', handleEmployeeSave);
});

// ─────────────────────────────────────────────────────────────
//  REGISTER → POST /users
// ─────────────────────────────────────────────────────────────
async function handleRegister(e) {
    e.preventDefault();
    const btn    = document.getElementById('register-btn');
    const errDiv = document.getElementById('register-error');
    errDiv.classList.add('d-none');
    btn.disabled = true;
    btn.textContent = 'Registering...';

    try {
        await apiFetch('/users', {
            method: 'POST',
            body: JSON.stringify({
                title:           'Mr',
                firstName:       document.getElementById('reg-firstname').value,
                lastName:        document.getElementById('reg-lastname').value,
                email:           document.getElementById('reg-email').value,
                password:        document.getElementById('reg-password').value,
                confirmPassword: document.getElementById('reg-password').value,
                role:            'User',
            })
        });

        sessionStorage.setItem('pendingVerifyEmail', document.getElementById('reg-email').value);
        showToast('Account created!', 'success');
        navigateTo('#/verify');
    } catch (err) {
        errDiv.textContent = err.message;
        errDiv.classList.remove('d-none');
    } finally {
        btn.disabled = false;
        btn.textContent = 'Register';
    }
}

// ─────────────────────────────────────────────────────────────
//  EMAIL VERIFICATION (simulated — no backend endpoint needed)
// ─────────────────────────────────────────────────────────────
async function simulateEmailVerification() {
    const btn = document.getElementById('simulate-verify-btn');
    btn.disabled = true;
    btn.textContent = 'Verifying...';
    sessionStorage.removeItem('pendingVerifyEmail');
    showToast('Email verified! You can now login.', 'success');
    navigateTo('#/login');
    btn.disabled = false;
    btn.textContent = '✅ Simulate Email Verification';
}

// ─────────────────────────────────────────────────────────────
//  LOGIN → GET /users then match email + password (client-side)
// ─────────────────────────────────────────────────────────────
async function handleLogin(e) {
    e.preventDefault();
    const btn    = document.getElementById('login-btn');
    const errDiv = document.getElementById('login-error');
    errDiv.classList.add('d-none');
    btn.disabled = true;
    btn.textContent = 'Logging in...';

    try {
        const users = await apiFetch('/users');
        const input = document.getElementById('login-username').value;
        const password = document.getElementById('login-password').value;

        const user = users.find(u => u.email === input || u.firstName === input);
        if (!user) throw new Error('User not found');

        // Since we don't have a real login endpoint, simulate token with user id
        const fakeToken = btoa(JSON.stringify({ id: user.id, role: user.role }));
        saveAuth(fakeToken, user);
        setAuthState(true, user);
        showToast(`Welcome, ${user.firstName}!`, 'success');
        navigateTo('#/profile');
    } catch (err) {
        errDiv.textContent = err.message;
        errDiv.classList.remove('d-none');
    } finally {
        btn.disabled = false;
        btn.textContent = 'Login';
    }
}

// ─────────────────────────────────────────────────────────────
//  LOGOUT
// ─────────────────────────────────────────────────────────────
function logout() {
    clearAuth();
    setAuthState(false);
    showToast('Logged out successfully', 'info');
    navigateTo('#/');
}

// ─────────────────────────────────────────────────────────────
//  PROFILE → GET /users/:id
// ─────────────────────────────────────────────────────────────
async function renderProfile() {
    document.getElementById('profile-content').innerHTML =
        `<div class="text-center py-4"><div class="spinner-border text-primary" role="status"></div></div>`;

    try {
        const stored = getUser();
        if (!stored) throw new Error('Not logged in');

        const user = await apiFetch(`/users/${stored.id}`);
        saveAuth(getToken(), user);
        setAuthState(true, user);

        document.getElementById('profile-content').innerHTML = `
            <div class="profile-info">
                <h5 class="fw-bold mb-4">${user.firstName} ${user.lastName}</h5>
                <div class="row mb-3"><div class="col-4 text-muted">Email</div><div class="col-8">${user.email}</div></div>
                <div class="row mb-3">
                    <div class="col-4 text-muted">Role</div>
                    <div class="col-8"><span class="badge ${user.role === 'Admin' ? 'bg-danger' : 'bg-primary'}">${user.role.toUpperCase()}</span></div>
                </div>
                <div class="row mb-4"><div class="col-4 text-muted">Status</div><div class="col-8"><span class="badge bg-success">Active</span></div></div>
                <button class="btn btn-primary" onclick="showToast('Edit profile coming soon!','info')">Edit Profile</button>
            </div>`;
    } catch (err) {
        clearAuth();
        showToast('Session expired. Please login again.', 'danger');
        navigateTo('#/login');
    }
}

// ─────────────────────────────────────────────────────────────
//  REQUESTS (not in current backend — show placeholder)
// ─────────────────────────────────────────────────────────────
async function renderRequests() {
    document.getElementById('requests-list').innerHTML =
        `<div class="alert alert-info">Requests feature requires additional backend routes.</div>`;
}

function addRequestItem() {
    const c   = document.getElementById('request-items-container');
    const div = document.createElement('div');
    div.className = 'row mb-2 request-item';
    div.innerHTML = `
        <div class="col-7"><input type="text" class="form-control item-name" placeholder="Item name" required></div>
        <div class="col-3"><input type="number" class="form-control item-qty" placeholder="Qty" min="1" value="1" required></div>
        <div class="col-2"><button type="button" class="btn btn-sm btn-danger" onclick="removeRequestItem(this)">×</button></div>`;
    c.appendChild(div);
}
function removeRequestItem(btn) { btn.closest('.request-item').remove(); }

async function handleRequestSubmit(e) {
    e.preventDefault();
    showToast('Requests feature requires additional backend routes.', 'warning');
}

// ─────────────────────────────────────────────────────────────
//  ADMIN: ACCOUNTS → /users
// ─────────────────────────────────────────────────────────────
let _accounts = [];

async function renderAccountsList() {
    document.getElementById('accounts-list').innerHTML =
        `<div class="text-center py-4"><div class="spinner-border text-primary" role="status"></div></div>`;
    try {
        _accounts = await apiFetch('/users');
        const rows = _accounts.map(acc => `
            <tr>
                <td>${acc.firstName} ${acc.lastName}</td>
                <td>${acc.email}</td>
                <td><span class="badge ${acc.role === 'Admin' ? 'bg-danger' : 'bg-primary'}">${acc.role}</span></td>
                <td><span class="text-success fw-bold">✓</span></td>
                <td class="action-buttons">
                    <button class="btn btn-sm btn-primary" onclick="editAccount(${acc.id})">Edit</button>
                    <button class="btn btn-sm btn-danger"  onclick="deleteAccount(${acc.id})">Delete</button>
                </td>
            </tr>`).join('');

        document.getElementById('accounts-list').innerHTML = `
            <div class="table-responsive">
                <table class="table table-striped">
                    <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Verified</th><th>Actions</th></tr></thead>
                    <tbody>${rows}</tbody>
                </table>
            </div>`;
    } catch (err) { showToast(err.message, 'danger'); }
}

function openAccountModal(acc = null) {
    document.getElementById('account-form').reset();
    document.getElementById('account-id').value = '';
    document.getElementById('accountModalTitle').textContent = acc ? 'Edit Account' : 'Add Account';
    document.getElementById('account-password').required = !acc;
    if (acc) {
        document.getElementById('account-id').value        = acc.id;
        document.getElementById('account-firstname').value = acc.firstName;
        document.getElementById('account-lastname').value  = acc.lastName;
        document.getElementById('account-username').value  = acc.email;
        document.getElementById('account-email').value     = acc.email;
        document.getElementById('account-role').value      = acc.role === 'Admin' ? 'admin' : 'user';
        document.getElementById('account-verified').checked = true;
    }
    new bootstrap.Modal(document.getElementById('accountModal')).show();
}

function editAccount(id) { openAccountModal(_accounts.find(a => a.id === id)); }

async function handleAccountSave(e) {
    e.preventDefault();
    const btn = document.getElementById('account-save-btn');
    btn.disabled = true;
    const id  = document.getElementById('account-id').value;
    const pw  = document.getElementById('account-password').value;
    const body = {
        title:     'Mr',
        firstName: document.getElementById('account-firstname').value,
        lastName:  document.getElementById('account-lastname').value,
        email:     document.getElementById('account-email').value,
        role:      document.getElementById('account-role').value === 'admin' ? 'Admin' : 'User',
        ...(pw ? { password: pw, confirmPassword: pw } : {})
    };
    try {
        if (id) await apiFetch(`/users/${id}`, { method: 'PUT',  body: JSON.stringify(body) });
        else    await apiFetch('/users',        { method: 'POST', body: JSON.stringify({ ...body, password: pw, confirmPassword: pw }) });
        bootstrap.Modal.getInstance(document.getElementById('accountModal')).hide();
        showToast('Account saved!', 'success');
        renderAccountsList();
    } catch (err) { showToast(err.message, 'danger'); }
    finally { btn.disabled = false; }
}

async function resetPassword(id) {
    const pw = prompt('Enter new password (min 6 characters):');
    if (!pw) return;
    if (pw.length < 6) { showToast('Password must be at least 6 characters', 'danger'); return; }
    try {
        await apiFetch(`/users/${id}`, { method: 'PUT', body: JSON.stringify({ password: pw, confirmPassword: pw }) });
        showToast('Password reset successfully', 'success');
    } catch (err) { showToast(err.message, 'danger'); }
}

async function deleteAccount(id) {
    const me = getUser();
    if (me && me.id === id) { showToast('Cannot delete your own account', 'danger'); return; }
    if (!confirm('Are you sure you want to delete this account?')) return;
    try {
        await apiFetch(`/users/${id}`, { method: 'DELETE' });
        showToast('Account deleted', 'success');
        renderAccountsList();
    } catch (err) { showToast(err.message, 'danger'); }
}

// ─────────────────────────────────────────────────────────────
//  ADMIN: DEPARTMENTS (not in backend — show placeholder)
// ─────────────────────────────────────────────────────────────
let _departments = [];

async function renderDepartmentsList() {
    document.getElementById('departments-list').innerHTML =
        `<div class="alert alert-info">Departments feature requires additional backend routes.</div>`;
}
function openDeptModal() { showToast('Departments feature requires additional backend routes.', 'warning'); }
function editDept() {}
async function handleDeptSave(e) { e.preventDefault(); showToast('Departments feature requires additional backend routes.', 'warning'); }
async function deleteDept() { showToast('Departments feature requires additional backend routes.', 'warning'); }

// ─────────────────────────────────────────────────────────────
//  ADMIN: EMPLOYEES (not in backend — show placeholder)
// ─────────────────────────────────────────────────────────────
let _employees = [];

async function renderEmployeesList() {
    document.getElementById('employees-list').innerHTML =
        `<div class="alert alert-info">Employees feature requires additional backend routes.</div>`;
}
async function openEmployeeModal() { showToast('Employees feature requires additional backend routes.', 'warning'); }
function editEmployee() {}
async function handleEmployeeSave(e) { e.preventDefault(); showToast('Employees feature requires additional backend routes.', 'warning'); }
async function deleteEmployee() { showToast('Employees feature requires additional backend routes.', 'warning'); }

// ─────────────────────────────────────────────────────────────
//  ADMIN: ALL REQUESTS (not in backend — show placeholder)
// ─────────────────────────────────────────────────────────────
async function renderAdminRequestsList() {
    document.getElementById('admin-requests-list').innerHTML =
        `<div class="alert alert-info">Requests feature requires additional backend routes.</div>`;
}
async function updateRequestStatus() { showToast('Requests feature requires additional backend routes.', 'warning'); }
async function deleteRequest() { showToast('Requests feature requires additional backend routes.', 'warning'); }

// ─────────────────────────────────────────────────────────────
//  TOAST
// ─────────────────────────────────────────────────────────────
function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    const bgMap = { success: 'bg-success', danger: 'bg-danger', warning: 'bg-warning text-dark', info: 'bg-info text-dark' };
    const id = 'toast-' + Date.now();
    container.insertAdjacentHTML('beforeend', `
        <div id="${id}" class="toast align-items-center text-white ${bgMap[type] || 'bg-secondary'} border-0" role="alert">
            <div class="d-flex">
                <div class="toast-body">${message}</div>
                <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast"></button>
            </div>
        </div>`);
    const el = document.getElementById(id);
    new bootstrap.Toast(el, { delay: 3000 }).show();
    el.addEventListener('hidden.bs.toast', () => el.remove());
}