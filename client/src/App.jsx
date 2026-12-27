import { useEffect, useState, useCallback } from 'react';
import { api } from './api.js';

const PRIORITY_LABEL = { alta: 'Alta', media: 'Média', baixa: 'Baixa' };

function loadSession() {
  try { return JSON.parse(localStorage.getItem('minhas-tarefas-session')); } catch { return null; }
}

export default function App() {
  const [session, setSession] = useState(loadSession);
  const [dark, setDark] = useState(() => localStorage.getItem('minhas-tarefas-tema') === 'escuro');

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    localStorage.setItem('minhas-tarefas-tema', dark ? 'escuro' : 'claro');
  }, [dark]);

  const enter = data => {
    localStorage.setItem('minhas-tarefas-session', JSON.stringify(data));
    setSession(data);
  };
  const leave = () => {
    localStorage.removeItem('minhas-tarefas-session');
    setSession(null);
  };

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">✅ Minhas Tarefas</div>
        <div className="topbar-actions">
          <button className="ghost" onClick={() => setDark(!dark)} aria-label="Alternar tema">
            {dark ? '☀️ Claro' : '🌙 Escuro'}
          </button>
          {session && (
            <>
              <span className="hello">Olá, {session.user.name.split(' ')[0]}</span>
              <button className="ghost" onClick={leave}>Sair</button>
            </>
          )}
        </div>
      </header>
      {session
        ? <TaskBoard session={session} onSessionExpired={leave} />
        : <AuthScreen onEnter={enter} />}
      <footer className="footer">
        Projeto full-stack: React + Node/Express + SQLite · código aberto no GitHub
      </footer>
    </div>
  );
}

function AuthScreen({ onEnter }) {
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      const data = mode === 'login'
        ? await api.login(email, password)
        : await api.register(name, email, password);
      onEnter(data);
    } catch (err) { setError(err.message); }
    setBusy(false);
  }

  async function demo() {
    setError(''); setBusy(true);
    try { onEnter(await api.demo()); }
    catch (err) { setError(err.message); }
    setBusy(false);
  }

  return (
    <main className="auth">
      <section className="hero">
        <h1>Suas tarefas, em qualquer aparelho.</h1>
        <p>Crie sua conta, organize o dia com prioridade e prazo — e acesse de onde estiver. Seus dados ficam guardados na nuvem, só você vê.</p>
        <ul>
          <li>🔐 Conta própria com senha protegida</li>
          <li>🎯 Prioridade e data para cada tarefa</li>
          <li>🔎 Busca e filtro de pendentes/concluídas</li>
        </ul>
      </section>
      <section className="card auth-card">
        <div className="tabs">
          <button className={mode === 'login' ? 'tab active' : 'tab'} onClick={() => setMode('login')}>Entrar</button>
          <button className={mode === 'register' ? 'tab active' : 'tab'} onClick={() => setMode('register')}>Criar conta</button>
        </div>
        <form onSubmit={submit}>
          {mode === 'register' && (
            <label>Seu nome
              <input value={name} onChange={e => setName(e.target.value)} placeholder="Ex.: Maria Silva" required />
            </label>
          )}
          <label>E-mail
            <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="voce@email.com" required />
          </label>
          <label>Senha
            <input type="password" value={password} onChange={e => setPassword(e.target.value)}
              placeholder={mode === 'register' ? 'Mínimo 6 caracteres' : 'Sua senha'} required />
          </label>
          {error && <p className="error">{error}</p>}
          <button className="primary big" disabled={busy}>
            {busy ? 'Aguarde…' : mode === 'login' ? 'Entrar' : 'Criar minha conta'}
          </button>
        </form>
        <div className="divider"><span>ou</span></div>
        <button className="demo big" onClick={demo} disabled={busy}>
          👀 Entrar como demonstração (sem cadastrar)
        </button>
      </section>
    </main>
  );
}

function TaskBoard({ session, onSessionExpired }) {
  const [tasks, setTasks] = useState([]);
  const [filter, setFilter] = useState('todas');
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null);
  const token = session.token;

  const load = useCallback(async () => {
    try {
      const data = await api.listTasks(token, { status: filter, search: search.trim() });
      setTasks(data.tasks);
      setError('');
    } catch (err) {
      if (/login|sessão/i.test(err.message)) onSessionExpired();
      else setError(err.message);
    }
    setLoading(false);
  }, [token, filter, search, onSessionExpired]);

  useEffect(() => {
    const t = setTimeout(load, search ? 300 : 0);
    return () => clearTimeout(t);
  }, [load, search]);

  async function act(fn) {
    try { await fn(); await load(); }
    catch (err) { setError(err.message); }
  }

  const pending = tasks.filter(t => !t.done).length;

  return (
    <main className="board">
      <TaskForm
        key={editing?.id ?? 'nova'}
        initial={editing}
        onCancel={() => setEditing(null)}
        onSubmit={async values => {
          if (editing) await act(() => api.updateTask(token, editing.id, values));
          else await act(() => api.createTask(token, values));
          setEditing(null);
        }}
      />
      <section className="card">
        <div className="list-head">
          <div className="tabs">
            {[['todas', 'Todas'], ['pendentes', 'Pendentes'], ['concluidas', 'Concluídas']].map(([value, label]) => (
              <button key={value} className={filter === value ? 'tab active' : 'tab'} onClick={() => setFilter(value)}>
                {label}
              </button>
            ))}
          </div>
          <input className="search" placeholder="🔎 Buscar tarefa…" value={search}
            onChange={e => setSearch(e.target.value)} />
        </div>
        <p className="counter">
          {loading ? 'Carregando…' : `${tasks.length} tarefa(s) · ${pending} pendente(s) nesta lista`}
        </p>
        {error && <p className="error">{error}</p>}
        {!loading && tasks.length === 0 && (
          <p className="empty">Nenhuma tarefa aqui. Que tal criar a primeira no formulário acima? 🌱</p>
        )}
        <ul className="tasks">
          {tasks.map(task => (
            <li key={task.id} className={task.done ? 'task done' : 'task'}>
              <input type="checkbox" checked={task.done} aria-label="Concluir tarefa"
                onChange={e => act(() => api.updateTask(token, task.id, { done: e.target.checked }))} />
              <div className="task-body">
                <span className="task-title">{task.title}</span>
                {task.description && <span className="task-desc">{task.description}</span>}
                <span className="task-meta">
                  <span className={`badge ${task.priority}`}>{PRIORITY_LABEL[task.priority]}</span>
                  {task.due_date && <span className="due">📅 {formatDate(task.due_date)}</span>}
                </span>
              </div>
              <div className="task-actions">
                <button className="ghost" onClick={() => setEditing(task)}>✏️ Editar</button>
                <button className="ghost danger" onClick={() => {
                  if (confirm(`Excluir "${task.title}"?`)) act(() => api.deleteTask(token, task.id));
                }}>🗑️</button>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}

function TaskForm({ initial, onSubmit, onCancel }) {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [priority, setPriority] = useState(initial?.priority ?? 'media');
  const [dueDate, setDueDate] = useState(initial?.due_date ?? '');

  return (
    <form className="card task-form" onSubmit={e => {
      e.preventDefault();
      onSubmit({ title, description, priority, due_date: dueDate || null });
      if (!initial) { setTitle(''); setDescription(''); setPriority('media'); setDueDate(''); }
    }}>
      <h2>{initial ? '✏️ Editar tarefa' : '➕ Nova tarefa'}</h2>
      <label>O que você precisa fazer?
        <input value={title} onChange={e => setTitle(e.target.value)}
          placeholder="Ex.: Enviar currículo para a vaga X" required maxLength={200} />
      </label>
      <label>Detalhes (opcional)
        <textarea value={description} onChange={e => setDescription(e.target.value)} rows={2}
          placeholder="Alguma observação importante?" />
      </label>
      <div className="row">
        <label>Prioridade
          <select value={priority} onChange={e => setPriority(e.target.value)}>
            <option value="baixa">Baixa</option>
            <option value="media">Média</option>
            <option value="alta">Alta</option>
          </select>
        </label>
        <label>Prazo (opcional)
          <input type="date" value={dueDate} onChange={e => setDueDate(e.target.value)} />
        </label>
      </div>
      <div className="row">
        <button className="primary">{initial ? 'Salvar alterações' : 'Adicionar tarefa'}</button>
        {initial && <button type="button" className="ghost" onClick={onCancel}>Cancelar</button>}
      </div>
    </form>
  );
}

function formatDate(iso) {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}
