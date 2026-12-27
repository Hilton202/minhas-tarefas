import { test, before, after } from 'node:test';
import assert from 'node:assert';
import { createDb, createApp, seedDemo } from './index.js';

let server, base;
before(async () => {
  const db = createDb(':memory:');
  await seedDemo(db);
  server = createApp(db).listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const call = async (method, path, body, token) => {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: res.status === 204 ? null : await res.json() };
};

test('health, cadastro, login e CRUD completo', async () => {
  assert.equal((await call('GET', '/api/health')).data.ok, true);

  const reg = await call('POST', '/api/auth/register', { name: 'Ana', email: 'ana@teste.com', password: 'senha123' });
  assert.equal(reg.status, 201);
  const token = reg.data.token;
  assert.ok(token);

  assert.equal((await call('POST', '/api/auth/register', { name: 'Ana', email: 'ana@teste.com', password: 'senha123' })).status, 409);
  assert.equal((await call('POST', '/api/auth/login', { email: 'ana@teste.com', password: 'errada' })).status, 401);
  assert.equal((await call('POST', '/api/auth/login', { email: 'ana@teste.com', password: 'senha123' })).status, 200);
  assert.equal((await call('GET', '/api/tasks')).status, 401);

  const created = await call('POST', '/api/tasks', { title: 'Estudar React', priority: 'alta', due_date: '2027-01-10' }, token);
  assert.equal(created.status, 201);
  const id = created.data.task.id;

  const edited = await call('PUT', `/api/tasks/${id}`, { title: 'Estudar React e Node', done: true }, token);
  assert.equal(edited.data.task.title, 'Estudar React e Node');
  assert.equal(edited.data.task.done, true);

  assert.equal((await call('GET', '/api/tasks?status=concluidas', null, token)).data.tasks.length, 1);
  assert.equal((await call('GET', '/api/tasks?status=pendentes', null, token)).data.tasks.length, 0);
  assert.equal((await call('GET', '/api/tasks?search=Node', null, token)).data.tasks.length, 1);

  assert.equal((await call('DELETE', `/api/tasks/${id}`, null, token)).status, 204);
  assert.equal((await call('GET', '/api/tasks', null, token)).data.tasks.length, 0);
});

test('isolamento: usuário não vê nem altera tarefa de outro', async () => {
  const a = await call('POST', '/api/auth/register', { name: 'Bia', email: 'bia@teste.com', password: 'senha123' });
  const b = await call('POST', '/api/auth/register', { name: 'Caio', email: 'caio@teste.com', password: 'senha123' });
  const t = await call('POST', '/api/tasks', { title: 'Segredo da Bia' }, a.data.token);
  assert.equal((await call('GET', '/api/tasks', null, b.data.token)).data.tasks.length, 0);
  assert.equal((await call('PUT', `/api/tasks/${t.data.task.id}`, { done: true }, b.data.token)).status, 404);
  assert.equal((await call('DELETE', `/api/tasks/${t.data.task.id}`, null, b.data.token)).status, 404);
});

test('conta demo entra sem cadastro e já tem tarefas', async () => {
  const demo = await call('POST', '/api/auth/demo');
  assert.equal(demo.status, 200);
  const tasks = await call('GET', '/api/tasks', null, demo.data.token);
  assert.ok(tasks.data.tasks.length >= 3);
});

test('validação de entrada', async () => {
  assert.equal((await call('POST', '/api/auth/register', { name: 'X', email: 'invalido', password: '123456' })).status, 400);
  const u = await call('POST', '/api/auth/register', { name: 'Duda', email: 'duda@teste.com', password: 'senha123' });
  assert.equal((await call('POST', '/api/tasks', { title: '' }, u.data.token)).status, 400);
  assert.equal((await call('POST', '/api/tasks', { title: 'Ok', priority: 'urgentissima' }, u.data.token)).status, 400);
});
