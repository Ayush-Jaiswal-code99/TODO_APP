// Global Active Tracking States
let currentUser = localStorage.getItem('nexus_user') || null;
let token = localStorage.getItem('nexus_token') || null;
let currentTheme = localStorage.getItem('nexus_theme') || 'dark';
let activeView = 'home-view';
let localTasks = [];

const API_BASE = 'http://localhost:5000/api';

// DOM Targets Extraction
const uiBody = document.documentElement;
const taskInput = document.querySelector('#taskInput');
const addTaskBtn = document.querySelector('#btn1');
const taskListUl = document.querySelector('.task-list');
const clearAllBtn = document.querySelector('#clearAllBtn');
const authBtn = document.getElementById('authBtn');
const authModal = document.getElementById('authModal');
const authForm = document.getElementById('authForm');
const welcomeUserText = document.getElementById('welcomeUser');

// --- THEME STATE MANAGER ---
function applyTheme(theme) {
    uiBody.setAttribute('data-theme', theme);
    localStorage.setItem('nexus_theme', theme);
}
document.getElementById('themeToggle').addEventListener('click', () => {
    currentTheme = currentTheme === 'dark' ? 'light' : 'dark';
    applyTheme(currentTheme);
});
applyTheme(currentTheme);

// --- NAVIGATION SWITCH ROUTER HUB ---
document.querySelectorAll('.nav-link').forEach(link => {
    link.addEventListener('click', (e) => {
        e.preventDefault();
        const targetView = link.getAttribute('data-target');
        
        if (link.classList.contains('protected-route') && !token) {
            alert('Authentication Required! Please initialize profile access.');
            toggleAuthModal();
            return;
        }
        
        document.querySelectorAll('.nav-link').forEach(l => l.classList.remove('active'));
        document.querySelectorAll('.view-panel').forEach(v => v.classList.remove('active'));
        
        link.classList.add('active');
        document.getElementById(targetView).classList.add('active');
        activeView = targetView;
        
        if(targetView === 'app-view' || targetView === 'activity-view') syncAndRender();
    });
});

// --- LOCAL STORAGE & BACKEND SYNC PROTOCOL ---
function loadTasksFromLocalStorage() {
    const key = currentUser ? `tasks_${currentUser}` : 'tasks_guest';
    localTasks = JSON.parse(localStorage.getItem(key)) || [];
}

function saveTasksToLocalStorage() {
    const key = currentUser ? `tasks_${currentUser}` : 'tasks_guest';
    localStorage.setItem(key, JSON.stringify(localTasks));
    updateMetrics();
}

async function syncAndRender() {
    loadTasksFromLocalStorage();
    
    if (token) {
        try {
            // Cloud Synchronization Handshake
            await fetch(`${API_BASE}/todos/sync`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify({ todos: localTasks })
            });
            
            // Cloud database updates retrieval
            const res = await fetch(`${API_BASE}/todos`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (res.ok) {
                const cloudTodos = await res.json();
                if(cloudTodos.length > 0 || localTasks.length > 0) {
                     // Sync merge strategy helper
                     localTasks = cloudTodos;
                     localStorage.setItem(`tasks_${currentUser}`, JSON.stringify(localTasks));
                }
            }
        } catch (err) {
            console.log("Working in dynamic offline localStorage container backup mode.");
        }
    }
    renderTasksLayout();
}

// --- DOM TASK RENDERING ENGINE (With Checkbox & Text Strike) ---
function renderTasksLayout() {
    taskListUl.innerHTML = "";
    
    localTasks.forEach(task => {
        const li = document.createElement('li');
        if (task.completed) li.classList.add('completed');
        
        li.innerHTML = `
            <div class="task-left-wrapper">
                <div class="custom-checkbox" onclick="toggleTaskStatus(${task.id})"></div>
                <span class="task-text">${task.text}</span>
            </div>
            <button class="del" onclick="deleteTask(${task.id})">Delete</button>
        `;
        taskListUl.appendChild(li);
    });
    updateMetrics();
}

// --- CORE LOGIC OPERATIONS ---
addTaskBtn.addEventListener('click', () => {
    const text = taskInput.value.trim();
    if (!text) return;
    
    const newTask = { id: Date.now(), text, completed: false, timestamp: new Date() };
    localTasks.push(newTask);
    saveTasksToLocalStorage();
    syncAndRender();
    taskInput.value = "";
});

function toggleTaskStatus(id) {
    localTasks = localTasks.map(t => t.id === id ? { ...t, completed: !t.completed } : t);
    saveTasksToLocalStorage();
    renderTasksLayout();
    if(token) syncAndRender();
}

function deleteTask(id) {
    localTasks = localTasks.filter(t => t.id !== id);
    saveTasksToLocalStorage();
    renderTasksLayout();
    if(token) syncAndRender();
}

clearAllBtn.addEventListener('click', () => {
    if (confirm("Are you sure you want to clear your full workspace items?")) {
        localTasks = [];
        saveTasksToLocalStorage();
        renderTasksLayout();
        if(token) syncAndRender();
    }
});

function updateMetrics() {
    const pending = localTasks.filter(t => !t.completed).length;
    const completedCount = localTasks.filter(t => t.completed).length;
    
    if(document.getElementById('pendingCount')) document.getElementById('pendingCount').innerText = pending;
    if(document.getElementById('statTotal')) document.getElementById('statTotal').innerText = localTasks.length;
    if(document.getElementById('statDone')) document.getElementById('statDone').innerText = completedCount;
}

// --- AUTH MODAL SYSTEM HANDLERS ---
let isRegisterMode = false;
function toggleAuthModal() {
    authModal.classList.toggle('active');
}

document.getElementById('toggleRegMode').addEventListener('click', (e) => {
    e.preventDefault();
    isRegisterMode = !isRegisterMode;
    document.getElementById('modalTitle').innerText = isRegisterMode ? "Create Isolated Cloud Profile" : "Access Control Portal";
    document.getElementById('submitAuthFormBtn').innerText = isRegisterMode ? "Register & Setup" : "Authenticate Session";
    e.target.innerText = isRegisterMode ? "Back to Login" : "Register here";
});

authBtn.addEventListener('click', () => {
    if (token) {
        // Logout Execution Sequence
        localStorage.removeItem('nexus_token');
        localStorage.removeItem('nexus_user');
        token = null; currentUser = null;
        authBtn.innerText = "Login";
        welcomeUserText.innerText = "Please log in to track sync states";
        document.querySelector('[data-target="home-view"]').click();
        localTasks = [];
        renderTasksLayout();
    } else {
        toggleAuthModal();
    }
});

authForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const username = document.getElementById('usernameInput').value;
    const password = document.getElementById('passwordInput').value;
    const endpoint = isRegisterMode ? '/auth/register' : '/auth/login';

    try {
        const response = await fetch(`${API_BASE}${endpoint}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password })
        });
        const data = await response.json();

        if (!response.ok) throw new Error(data.message || 'Operation aborted.');

        if (isRegisterMode) {
            alert('Registration complete! Proceeding to log in.');
            isRegisterMode = false;
            document.getElementById('toggleRegMode').click();
        } else {
            localStorage.setItem('nexus_token', data.token);
            localStorage.setItem('nexus_user', data.username);
            token = data.token;
            currentUser = data.username;
            authBtn.innerText = "Logout";
            welcomeUserText.innerText = `Workspace locked to session profile: ${currentUser}`;
            toggleAuthModal();
            document.querySelector('[data-target="app-view"]').click();
        }
    } catch (err) {
        alert(err.message);
    }
});

// Bootstrap Setup Checklist Runtime Initialization
if (token && currentUser) {
    authBtn.innerText = "Logout";
    welcomeUserText.innerText = `Workspace locked to session profile: ${currentUser}`;
}
loadTasksFromLocalStorage();
updateMetrics();
