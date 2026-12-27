# ✅ Minhas Tarefas

Lista de tarefas **com conta e nuvem**: cada pessoa cria sua conta, organiza o dia com prioridade e prazo, e acessa as próprias tarefas de qualquer aparelho. Projeto **full-stack** — front-end, API própria, banco de dados e autenticação.

**▶️ Demo:** _em breve_ · conta de demonstração com um clique, sem cadastrar
**👀 Testar sem conta:** botão **"Entrar como demonstração"** na tela inicial

## Funcionalidades

- 🔐 **Conta de usuário** — cadastro e login com e-mail e senha (hash bcrypt), sessão com JWT
- 🛡️ **Isolamento total** — cada usuário só vê, edita e exclui as próprias tarefas (testado)
- ➕ **Tarefas completas** — criar, editar, concluir, excluir, descrição, prioridade (baixa/média/alta) e prazo
- 🔎 **Filtro e busca** — todas / pendentes / concluídas + busca por texto
- 🌙 **Modo escuro** e layout responsivo (celular e computador)
- 👀 **Conta demo** pré-criada para recrutador testar em 5 segundos

## Stack

| Camada | Tecnologia |
|---|---|
| Front-end | React + Vite |
| API | Node.js + Express (REST) |
| Banco de dados | SQLite (embutido no Node, zero instalação) |
| Autenticação | JWT + bcrypt |
| Hospedagem | Netlify (front) + Render free (API) |

## Arquitetura

```
┌─────────────────┐   HTTPS/JSON    ┌──────────────────┐   SQL    ┌────────────┐
│  React (Vite)   │ ──────────────▶ │  API Express     │ ───────▶ │  SQLite    │
│  Netlify        │ ◀────────────── │  Render (free)   │ ◀─────── │  users     │
│                 │   token JWT     │  auth + tarefas  │          │  tasks     │
└─────────────────┘                 └──────────────────┘          └────────────┘
```

O front nunca fala direto com o banco: tudo passa pela API, que valida o token, confere o dono de cada tarefa e só então lê/grava. Senha nunca é guardada em texto puro — só o hash bcrypt.

## Como rodar local

Pré-requisito: Node.js 22+ (o SQLite vem embutido nele).

```bash
# 1. Instalar e subir a API (porta 3333)
npm install
npm start

# 2. Em outro terminal, subir o front (porta 5173, com proxy para a API)
cd client
npm install
npm run dev
```

Abra http://localhost:5173 e clique em **"Entrar como demonstração"** — ou crie sua conta.
A conta demo também existe direto: `demo@minhastarefas.app` / `demo1234`.

Testes automatizados da API (cadastro, login, CRUD, isolamento entre usuários, demo, validação):

```bash
npm test
```

## API REST

Base: `/api` · Autenticação: header `Authorization: Bearer <token>` nas rotas marcadas com 🔐

| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/health` | Saúde do serviço |
| POST | `/api/auth/register` | Criar conta `{ name, email, password }` → `{ user, token }` |
| POST | `/api/auth/login` | Entrar `{ email, password }` → `{ user, token }` |
| POST | `/api/auth/demo` | Entrar na conta de demonstração → `{ user, token }` |
| GET | `/api/auth/me` 🔐 | Dados do usuário logado |
| GET | `/api/tasks` 🔐 | Listar tarefas (`?status=pendentes\|concluidas&search=texto`) |
| POST | `/api/tasks` 🔐 | Criar `{ title, description?, priority?, due_date? }` |
| PUT | `/api/tasks/:id` 🔐 | Editar qualquer campo (incl. `done`) |
| DELETE | `/api/tasks/:id` 🔐 | Excluir |

Exemplo:

```bash
# Criar conta e guardar o token
TOKEN=$(curl -s -X POST localhost:3333/api/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"name":"Maria","email":"maria@email.com","password":"senha123"}' | jq -r .token)

# Criar uma tarefa
curl -X POST localhost:3333/api/tasks \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"title":"Enviar currículo","priority":"alta","due_date":"2027-01-10"}'
```

## Decisões técnicas

- **API própria em vez de BaaS** (Supabase/Firebase): o objetivo do projeto é demonstrar backend — rotas, validação, autenticação e regra de dono escritas à mão.
- **SQLite embutido no Node** (`node:sqlite`): banco relacional de verdade sem instalar nada e sem custo; as tabelas são criadas na primeira execução e a conta demo é semeada automaticamente. Trade-off honesto: no plano free do Render o disco é temporário, então os dados reiniciam a cada novo deploy — aceitável para demo; em produção real, o próximo passo é Postgres gerenciado (a camada de dados está isolada em `server/index.js` para facilitar a troca).
- **JWT de 7 dias** guardado no navegador; a API é stateless (sem sessão no servidor).
- **Validação no servidor** de tudo que entra (e-mail, senha mínima, prioridade, formato de data) — o front ajuda, mas quem manda é a API.
- **Segredos só em variável de ambiente** (`JWT_SECRET`, `CORS_ORIGIN`); veja `.env.example`.

## Estrutura

```
minhas-tarefas/
├── server/
│   ├── index.js      # API completa: banco, auth, rotas de tarefas
│   └── api.test.js   # testes automatizados (node --test)
├── client/           # front React + Vite
│   └── src/          # App.jsx, api.js, styles.css
├── render.yaml       # deploy da API no Render (free)
└── netlify.toml      # deploy do front no Netlify
```

---

Terceiro projeto de portfólio de [Hilton Geraldo](https://github.com/Hilton202) — depois do [Controle de Gastos](https://github.com/Hilton202/controle_de_gasto) e do [Aprenda a Programar do Zero](https://github.com/Hilton202/aprenda-a-programar), este fecha o ciclo full-stack.
