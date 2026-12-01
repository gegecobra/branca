const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const config = require('./config');

const PORT = process.env.PORT || 3000;
const ADMIN_USER = process.env.ADMIN_USER || 'admin';
const ADMIN_PASS = process.env.ADMIN_PASS || 'espelho123';
const SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const PRODUCAO = process.env.NODE_ENV === 'production' || !!process.env.VERCEL;
// Vercel + Neon usam POSTGRES_URL / DATABASE_URL
const DB_URL = process.env.DATABASE_URL || process.env.POSTGRES_URL || '';
if (process.env.VERCEL && !process.env.SESSION_SECRET) console.warn('⚠️  Defina SESSION_SECRET no Vercel (senão o login cai).');

if (!process.env.ADMIN_PASS) console.warn('⚠️  Usando senha padrão do admin. Defina ADMIN_USER e ADMIN_PASS no servidor!');

// ---------------- Armazenamento ----------------
// Com DATABASE_URL usa Postgres (Supabase); sem ela, grava na pasta data/ (bom para testar).
function criarStore() {
  if (DB_URL) {
    const { Pool } = require('pg');
    const local = /localhost|127\.0\.0\.1/.test(DB_URL);
    const pool = new Pool({ connectionString: DB_URL, ssl: local ? false : { rejectUnauthorized: false }, max: process.env.VERCEL ? 2 : 10 });
    return {
      async init() {
        await pool.query(`CREATE TABLE IF NOT EXISTS confirmacoes (
          id SERIAL PRIMARY KEY,
          nome TEXT NOT NULL,
          telefone TEXT,
          vai BOOLEAN NOT NULL,
          adultos INT NOT NULL DEFAULT 0,
          criancas INT NOT NULL DEFAULT 0,
          nomes_criancas TEXT,
          mensagem TEXT,
          criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
        )`);
        await pool.query('ALTER TABLE confirmacoes ADD COLUMN IF NOT EXISTS selfie TEXT');
        await pool.query('ALTER TABLE confirmacoes ADD COLUMN IF NOT EXISTS nomes_adultos TEXT');
        await pool.query('CREATE TABLE IF NOT EXISTS ajustes (chave TEXT PRIMARY KEY, valor TEXT NOT NULL)');
      },
      async add(c) {
        const r = await pool.query(
          `INSERT INTO confirmacoes (nome, telefone, vai, adultos, criancas, nomes_adultos, nomes_criancas, mensagem, selfie)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
          [c.nome, c.telefone, c.vai, c.adultos, c.criancas, c.nomes_adultos, c.nomes_criancas, c.mensagem, c.selfie]);
        return r.rows[0].id;
      },
      async list() {
        const r = await pool.query(`SELECT id, nome, telefone, vai, adultos, criancas, nomes_adultos, nomes_criancas, mensagem, criado_em,
          (selfie IS NOT NULL) AS tem_selfie FROM confirmacoes ORDER BY criado_em DESC`);
        return r.rows;
      },
      async selfie(id) {
        const r = await pool.query('SELECT selfie FROM confirmacoes WHERE id = $1', [id]);
        return r.rows[0]?.selfie || null;
      },
      async remove(id) { await pool.query('DELETE FROM confirmacoes WHERE id = $1', [id]); },
      async getAjuste(k) {
        const r = await pool.query('SELECT valor FROM ajustes WHERE chave = $1', [k]);
        return r.rows[0]?.valor ?? null;
      },
      async setAjuste(k, v) {
        if (v == null) return pool.query('DELETE FROM ajustes WHERE chave = $1', [k]);
        await pool.query(`INSERT INTO ajustes (chave, valor) VALUES ($1,$2)
          ON CONFLICT (chave) DO UPDATE SET valor = EXCLUDED.valor`, [k, v]);
      },
    };
  }
  const pasta = path.join(__dirname, 'data');
  const arq = (n) => path.join(pasta, n);
  const ler = (n, padrao) => (fs.existsSync(arq(n)) ? JSON.parse(fs.readFileSync(arq(n), 'utf8')) : padrao);
  const gravar = (n, v) => fs.writeFileSync(arq(n), JSON.stringify(v));
  return {
    async init() { fs.mkdirSync(pasta, { recursive: true }); },
    async add(c) {
      const lista = ler('confirmacoes.json', []);
      const id = lista.reduce((m, x) => Math.max(m, x.id), 0) + 1;
      lista.push({ id, ...c, criado_em: new Date().toISOString() });
      gravar('confirmacoes.json', lista);
      return id;
    },
    async list() {
      return ler('confirmacoes.json', [])
        .sort((a, b) => b.criado_em.localeCompare(a.criado_em))
        .map(({ selfie, ...resto }) => ({ ...resto, tem_selfie: !!selfie }));
    },
    async selfie(id) { return ler('confirmacoes.json', []).find((x) => x.id === id)?.selfie || null; },
    async remove(id) { gravar('confirmacoes.json', ler('confirmacoes.json', []).filter((x) => x.id !== id)); },
    async getAjuste(k) { return ler('ajustes.json', {})[k] ?? null; },
    async setAjuste(k, v) {
      const a = ler('ajustes.json', {});
      if (v == null) delete a[k]; else a[k] = v;
      gravar('ajustes.json', a);
    },
  };
}
const store = criarStore();

// Converte "data:image/jpeg;base64,..." em imagem de verdade
function enviarImagem(res, dataUrl) {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(dataUrl || '');
  if (!m) return res.status(404).end();
  res.type(m[1]).send(Buffer.from(m[2], 'base64'));
}
const imagemValida = (v, max) => typeof v === 'string' && v.length <= max && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v);

// ---------------- Sessão do admin ----------------
const assinar = (v) => crypto.createHmac('sha256', SECRET).update(v).digest('hex');
const iguais = (a, b) => crypto.timingSafeEqual(
  crypto.createHash('sha256').update(String(a)).digest(),
  crypto.createHash('sha256').update(String(b)).digest());

function lerCookie(req, nome) {
  const c = (req.headers.cookie || '').split(';').map((s) => s.trim()).find((s) => s.startsWith(nome + '='));
  return c ? decodeURIComponent(c.slice(nome.length + 1)) : null;
}
function logado(req) {
  const t = lerCookie(req, 'adm');
  if (!t) return false;
  const [exp, sig] = t.split('.');
  return sig && iguais(sig, assinar(exp)) && Number(exp) > Date.now();
}
function exigeAdmin(req, res, next) {
  if (!logado(req)) return res.status(401).json({ erro: 'Faça login.' });
  next();
}

const tentativas = new Map();
function limiteLogin(req, res, next) {
  const agora = Date.now();
  const t = tentativas.get(req.ip) || { n: 0, desde: agora };
  if (agora - t.desde > 15 * 60e3) { t.n = 0; t.desde = agora; }
  if (t.n >= 10) return res.status(429).json({ erro: 'Muitas tentativas. Espere 15 minutos.' });
  t.n++;
  tentativas.set(req.ip, t);
  next();
}

// ---------------- App ----------------
const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '6mb' }));
app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('X-Frame-Options', 'DENY');
  res.set('Permissions-Policy', 'camera=(self)');
  next();
});
app.use(express.static(path.join(__dirname, 'public')));
// garante que o banco está pronto antes de qualquer pedido à API
let pronto = null;
app.use('/api', async (req, res, next) => {
  try { await (pronto ||= store.init()); next(); } catch (e) { pronto = null; console.error(e); res.status(503).json({ erro: 'Banco indisponível, tente de novo.' }); }
});
app.get('/admin', (req, res) => res.sendFile(path.join(__dirname, 'public', 'admin.html')));

app.get('/api/festa', async (req, res) => res.json({ ...config, fundo: await store.getAjuste('fundo_v') }));
app.get('/api/fundo', async (req, res) => {
  res.set('Cache-Control', 'public, max-age=86400');
  enviarImagem(res, await store.getAjuste('fundo'));
});

const texto = (v, max) => String(v ?? '').trim().slice(0, max);
// aceita lista de nomes (novo) ou texto (antigo)
const nomes = (v) => (Array.isArray(v) ? v.slice(0, 30).map((n) => texto(n, 60)).filter(Boolean).join(', ') : texto(v, 300));
const inteiro = (v) => Math.min(30, Math.max(0, parseInt(v, 10) || 0));

app.post('/api/confirmar', async (req, res) => {
  const b = req.body || {};
  if (b.site) return res.json({ ok: true }); // armadilha para robôs
  const nome = texto(b.nome, 80);
  if (nome.length < 2) return res.status(400).json({ erro: 'Conta pra gente o seu nome 😊' });
  if (typeof b.vai !== 'boolean') return res.status(400).json({ erro: 'Escolha se vai ou não à festa.' });
  if (!imagemValida(b.selfie, 400_000)) return res.status(400).json({ erro: 'O espelho mágico precisa da sua selfie! 📸' });
  const c = {
    nome,
    telefone: texto(b.telefone, 30),
    vai: b.vai,
    adultos: b.vai ? inteiro(b.adultos) : 0,
    criancas: b.vai ? inteiro(b.criancas) : 0,
    nomes_adultos: b.vai ? nomes(b.nomesAdultos) : '',
    nomes_criancas: b.vai ? nomes(b.nomesCriancas) : '',
    mensagem: texto(b.mensagem, 500),
    selfie: b.selfie,
  };
  if (c.vai && c.adultos + c.criancas === 0) return res.status(400).json({ erro: 'Diga quantas pessoas vêm 🙂' });
  try {
    const id = await store.add(c);
    res.json({ ok: true, id });
  } catch (e) {
    console.error(e);
    res.status(500).json({ erro: 'Ops! Não deu para salvar. Tente de novo.' });
  }
});

app.post('/api/login', limiteLogin, (req, res) => {
  const { usuario, senha } = req.body || {};
  const ok = iguais(usuario || '', ADMIN_USER) & iguais(senha || '', ADMIN_PASS);
  if (!ok) return res.status(401).json({ erro: 'Usuário ou senha incorretos.' });
  tentativas.delete(req.ip);
  const exp = String(Date.now() + 12 * 3600e3);
  res.cookie('adm', `${exp}.${assinar(exp)}`, { httpOnly: true, sameSite: 'strict', secure: PRODUCAO, maxAge: 12 * 3600e3 });
  res.json({ ok: true });
});
app.post('/api/logout', (req, res) => { res.clearCookie('adm'); res.json({ ok: true }); });
app.get('/api/admin/sessao', (req, res) => res.json({ logado: logado(req) }));

app.get('/api/admin/confirmacoes', exigeAdmin, async (req, res) => {
  res.json(await store.list());
});
app.get('/api/admin/selfie/:id', exigeAdmin, async (req, res) => {
  res.set('Cache-Control', 'private, max-age=3600');
  enviarImagem(res, await store.selfie(Number(req.params.id)));
});
app.delete('/api/admin/confirmacoes/:id', exigeAdmin, async (req, res) => {
  await store.remove(Number(req.params.id));
  res.json({ ok: true });
});
app.post('/api/admin/fundo', exigeAdmin, async (req, res) => {
  const img = req.body?.imagem;
  if (!imagemValida(img, 5_000_000)) return res.status(400).json({ erro: 'Imagem inválida ou grande demais.' });
  await store.setAjuste('fundo', img);
  await store.setAjuste('fundo_v', String(Date.now()));
  res.json({ ok: true });
});
app.delete('/api/admin/fundo', exigeAdmin, async (req, res) => {
  await store.setAjuste('fundo', null);
  await store.setAjuste('fundo_v', null);
  res.json({ ok: true });
});
app.get('/api/admin/planilha.csv', exigeAdmin, async (req, res) => {
  const cel = (v) => {
    let s = String(v ?? '');
    if (/^[=+\-@]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  };
  const linhas = [['Nome', 'Telefone', 'Vai?', 'Adultos', 'Crianças', 'Outros adultos', 'Nomes das crianças', 'Mensagem', 'Data']];
  for (const c of await store.list()) {
    linhas.push([c.nome, c.telefone, c.vai ? 'Sim' : 'Não', c.adultos, c.criancas, c.nomes_adultos, c.nomes_criancas, c.mensagem,
      new Date(c.criado_em).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })]);
  }
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', 'attachment; filename="confirmacoes.csv"');
  res.send('﻿' + linhas.map((l) => l.map(cel).join(';')).join('\r\n'));
});

module.exports = app;

// Rodando no computador (node server.js): liga o servidor normalmente
if (require.main === module) {
  (pronto = store.init()).then(() => {
    app.listen(PORT, () => console.log(`🍎 Festa no ar: http://localhost:${PORT}  |  Admin: http://localhost:${PORT}/admin`));
  }).catch((e) => { console.error('Erro ao iniciar o banco:', e); process.exit(1); });
}
