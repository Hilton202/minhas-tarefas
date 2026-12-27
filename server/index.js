// Minhas Tarefas — API REST (Node + Express + SQLite)
// Autenticação com JWT, senhas com hash bcrypt, cada usuário só vê as próprias tarefas.
import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3333;
const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-troque-em-producao';
const DB_PATH = process.env.DB_PATH || path.join(__dirname, '..', 'data.sqlite');

// ---------- Banco de dados ----------
export function createDb(dbPath = DB_PATH) {
  const db = new DatabaseSync(dbPath);
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      priority TEXT NOT NULL DEFAULT 'media' CHECK (priority IN ('baixa','media','alta')),
      due_date TEXT,
      done INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_tasks_user ON tasks(user_id);
  `);
  return db;
}

// Conta de demonstração para recrutador testar sem cadastrar.
export async function seedDemo(db) {
  const email = 'demo@minhastarefas.app';
  const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (exists) return exists.id;
  const hash = await bcrypt.hash('demo1234', 10);
  const info = db.prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)')
    .run('Visitante Demo', email, hash);
  const uid = Number(info.lastInsertRowid);
  const insert = db.prepare(
    'INSERT INTO tasks (user_id, title, description, priority, due_date, done) VALUES (?, ?, ?, ?, ?, ?)');
  const hoje = new Date(); const fmt = d => d.toISOString().slice(0, 10);
  const amanha = new Date(hoje); amanha.setDate(hoje.getDate() + 1);
  insert.run(uid, 'Bem-vindo ao Minhas Tarefas 👋', 'Esta é uma conta de demonstração. Crie, edite e conclua tarefas à vontade.', 'alta', fmt(hoje), 0);
  insert.run(uid, 'Testar o filtro de pendentes', 'Use as abas Todas / Pendentes / Concluídas no topo da lista.', 'media', fmt(amanha), 0);
  insert.run(uid, 'Criar minha conta de verdade', 'Saia da demo e cadastre-se com seu e-mail para ter suas próprias tarefas.', 'baixa', null, 0);
  insert.run(uid, 'Conhecer o projeto no GitHub', 'Código aberto, API documentada no README.', 'media', null, 1);
  return uid;
}

// ---------- App ----------
export function createApp(db) {
  const app = express();
  app.use(cors({ origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : true }));
  app.use(express.json({ limit: '100kb' }));

  const sign = user => jwt.sign({ sub: user.id, name: user.name, email: user.email }, JWT_SECRET, { expiresIn: '7d' });
  const publicUser = u => ({ id: u.id, name: u.name, email: u.email });

  function auth(req, res, next) {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return res.status(401).json({ error: 'Token não enviado. Faça login.' });
    try {
      req.user = jwt.verify(token, JWT_SECRET);
      next();
    } catch {
      return res.status(401).json({ error: 'Sessão expirada ou inválida. Faça login de novo.' });
    }
  }

  const isEmail = s => typeof s === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
  const PRIORITIES = ['baixa', 'media', 'alta'];
  const taskOut = t => ({ ...t, done: Boolean(t.done) });

  app.get('/api/health', (req, res) => res.json({ ok: true, service: 'minhas-tarefas-api' }));

  // ----- Auth -----
  app.post('/api/auth/register', async (req, res) => {
    const { name, email, password } = req.body || {};
    if (!name?.trim() || name.trim().length < 2) return res.status(400).json({ error: 'Informe seu nome.' });
    if (!isEmail(email)) return res.status(400).json({ error: 'Informe um e-mail válido.' });
    if (!password || password.length < 6) return res.status(400).json({ error: 'A senha precisa de pelo menos 6 caracteres.' });
    const cleanEmail = email.trim().toLowerCase();
    if (db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail)) {
      return res.status(409).json({ error: 'Este e-mail já tem conta. Tente entrar.' });
    }
    const hash = await bcrypt.hash(password, 10);
    const info = db.prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)')
      .run(name.trim(), cleanEmail, hash);
    const user = { id: Number(info.lastInsertRowid), name: name.trim(), email: cleanEmail };
    res.status(201).json({ user, token: sign(user) });
  });

  app.post('/api/auth/login', async (req, res) => {
    const { email, password } = req.body || {};
    if (!isEmail(email) || !password) return res.status(400).json({ error: 'Informe e-mail e senha.' });
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email.trim().toLowerCase());
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ error: 'E-mail ou senha incorretos.' });
    }
    res.json({ user: publicUser(user), token: sign(user) });
  });

  app.post('/api/auth/demo', async (req, res) => {
    await seedDemo(db);
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get('demo@minhastarefas.app');
    res.json({ user: publicUser(user), token: sign(user) });
  });

  app.get('/api/auth/me', auth, (req, res) => {
    const user = db.prepare('SELECT id, name, email FROM users WHERE id = ?').get(req.user.sub);
    if (!user) return res.status(404).json({ error: 'Usuário não encontrado.' });
    res.json({ user });
  });

  // ----- Tarefas (sempre filtradas pelo dono) -----
  app.get('/api/tasks', auth, (req, res) => {
    const { status, search } = req.query;
    let sql = 'SELECT * FROM tasks WHERE user_id = ?';
    const params = [req.user.sub];
    if (status === 'pendentes') sql += ' AND done = 0';
    if (status === 'concluidas') sql += ' AND done = 1';
    if (search) { sql += ' AND (title LIKE ? OR description LIKE ?)'; params.push(`%${search}%`, `%${search}%`); }
    sql += " ORDER BY done ASC, CASE priority WHEN 'alta' THEN 0 WHEN 'media' THEN 1 ELSE 2 END, due_date IS NULL, due_date ASC, id DESC";
    res.json({ tasks: db.prepare(sql).all(...params).map(taskOut) });
  });

  function validateTask(body, partial = false) {
    const out = {};
    if (!partial || body.title !== undefined) {
      if (!body.title?.trim()) return { error: 'A tarefa precisa de um título.' };
      if (body.title.trim().length > 200) return { error: 'Título muito longo (máx. 200 caracteres).' };
      out.title = body.title.trim();
    }
    if (body.description !== undefined) out.description = String(body.description).slice(0, 2000);
    if (body.priority !== undefined) {
      if (!PRIORITIES.includes(body.priority)) return { error: 'Prioridade deve ser baixa, media ou alta.' };
      out.priority = body.priority;
    }
    if (body.due_date !== undefined) {
      if (body.due_date && !/^\d{4}-\d{2}-\d{2}$/.test(body.due_date)) return { error: 'Data deve estar no formato AAAA-MM-DD.' };
      out.due_date = body.due_date || null;
    }
    if (body.done !== undefined) out.done = body.done ? 1 : 0;
    return { data: out };
  }

  app.post('/api/tasks', auth, (req, res) => {
    const { data, error } = validateTask(req.body || {});
    if (error) return res.status(400).json({ error });
    const info = db.prepare(
      'INSERT INTO tasks (user_id, title, description, priority, due_date) VALUES (?, ?, ?, ?, ?)')
      .run(req.user.sub, data.title, data.description ?? '', data.priority ?? 'media', data.due_date ?? null);
    const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(Number(info.lastInsertRowid));
    res.status(201).json({ task: taskOut(task) });
  });

  app.put('/api/tasks/:id', auth, (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM tasks WHERE id = ? AND user_id = ?').get(id, req.user.sub);
    if (!existing) return res.status(404).json({ error: 'Tarefa não encontrada.' });
    const { data, error } = validateTask(req.body || {}, true);
    if (error) return res.status(400).json({ error });
    const fields = Object.keys(data);
    if (!fields.length) return res.json({ task: taskOut(existing) });
    const sets = fields.map(f => `${f} = ?`).join(', ');
    db.prepare(`UPDATE tasks SET ${sets}, updated_at = datetime('now') WHERE id = ? AND user_id = ?`)
      .run(...fields.map(f => data[f]), id, req.user.sub);
    const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id);
    res.json({ task: taskOut(task) });
  });

  app.delete('/api/tasks/:id', auth, (req, res) => {
    const info = db.prepare('DELETE FROM tasks WHERE id = ? AND user_id = ?')
      .run(Number(req.params.id), req.user.sub);
    if (!info.changes) return res.status(404).json({ error: 'Tarefa não encontrada.' });
    res.status(204).end();
  });

  // Front-end compilado (quando servido pelo mesmo servidor)
  const dist = path.join(__dirname, '..', 'client', 'dist');
  if (fs.existsSync(dist)) {
    app.use(express.static(dist));
    app.get(/^(?!\/api).*/, (req, res) => res.sendFile(path.join(dist, 'index.html')));
  }

  app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).json({ error: 'Erro interno do servidor.' });
  });
  return app;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const db = createDb();
  seedDemo(db).then(() => {
    createApp(db).listen(PORT, () => console.log(`Minhas Tarefas API em http://localhost:${PORT}`));
  });
}
