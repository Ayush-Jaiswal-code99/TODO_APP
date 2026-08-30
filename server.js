const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static('public')); // Serve frontend files from public folder

const JWT_SECRET = 'super_secret_god_level_key_1337';

// Global In-Memory Database (Real production ke liye isme MongoDB Mongoose integrate karein)
let users = []; 
let todos = [
    { id: 1, userId: "demo", text: "Premium design architecture ready", completed: false, timestamp: new Date() },
    { id: 2, userId: "demo", text: "Implement secure JWT session rules", completed: true, timestamp: new Date() }
];

// 1. REGISTER AUTH API
app.post('/api/auth/register', async (req, res) => {
    try {
        const { username, password } = req.body;
        if (users.find(u => u.username === username)) {
            return res.status(400).json({ message: 'User already exists!' });
        }
        const hashedPassword = await bcrypt.hash(password, 10);
        const newUser = { id: Date.now().toString(), username, password: hashedPassword };
        users.push(newUser);
        res.status(201).json({ message: 'Registration highly successful' });
    } catch (err) {
        res.status(500).json({ message: 'Server configuration error' });
    }
});

// 2. LOGIN AUTH API
app.post('/api/auth/login', async (req, res) => {
    const { username, password } = req.body;
    // Demo backup access rule for instant testing
    if(username === 'demo' && password === 'demo2') {
        const token = jwt.sign({ userId: 'demo', username: 'demo' }, JWT_SECRET, { expiresIn: '2h' });
        return res.json({ token, username });
    }
    const user = users.find(u => u.username === username);
    if (!user || !(await bcrypt.compare(password, user.password))) {
        return res.status(400).json({ message: 'Invalid server credentials' });
    }
    const token = jwt.sign({ userId: user.id, username: user.username }, JWT_SECRET, { expiresIn: '2h' });
    res.json({ token, username: user.username });
});

// Middleware for Route Protection
const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    if (!token) return res.status(401).json({ message: 'Access token tracking lost' });

    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) return res.status(403).json({ message: 'Session validation expired' });
        req.user = user;
        next();
    });
};

// 3. GET TODOS API
app.get('/api/todos', authenticateToken, (req, res) => {
    const userTodos = todos.filter(t => t.userId === req.user.userId);
    res.json(userTodos);
});

// 4. SYNC LOCAL DATA TO BACKEND
app.post('/api/todos/sync', authenticateToken, (req, res) => {
    const incomingTodos = req.body.todos; // Array of items from LocalStorage
    // Clear old user entries and replace with pristine system payload
    todos = todos.filter(t => t.userId !== req.user.userId);
    incomingTodos.forEach(todo => {
        todos.push({
            id: todo.id,
            userId: req.user.userId,
            text: todo.text,
            completed: todo.completed,
            timestamp: todo.timestamp || new Date()
        });
    });
    res.json({ message: 'Cloud database synchronization complete' });
});

app.listen(5000, () => console.log('SaaS engine initialized on port 5000'));
