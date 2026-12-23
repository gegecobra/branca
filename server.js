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
        // fotos das outras pessoas da família: JSON [{ nome, foto }]
        await pool.query('ALTER TABLE confirmacoes ADD COLUMN IF NOT EXISTS fotos_extras TEXT');
        // confirmações feitas à mão na pré-lista do painel (sem foto): guarda de qual pessoa da lista veio
        await pool.query('ALTER TABLE confirmacoes ADD COLUMN IF NOT EXISTS prelista_id TEXT');
        await pool.query('CREATE TABLE IF NOT EXISTS ajustes (chave TEXT PRIMARY KEY, valor TEXT NOT NULL)');
      },
      async add(c) {
        const r = await pool.query(
          `INSERT INTO confirmacoes (nome, telefone, vai, adultos, criancas, nomes_adultos, nomes_criancas, mensagem, selfie, fotos_extras, prelista_id)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
          [c.nome, c.telefone, c.vai, c.adultos, c.criancas, c.nomes_adultos, c.nomes_criancas, c.mensagem, c.selfie,
            c.fotos_extras?.length ? JSON.stringify(c.fotos_extras) : null, c.prelista_id || null]);
        return r.rows[0].id;
      },
      async atualizar(id, c) {
        await pool.query(`UPDATE confirmacoes SET nome = $2, adultos = $3, criancas = $4, nomes_adultos = $5, nomes_criancas = $6 WHERE id = $1`,
          [id, c.nome, c.adultos, c.criancas, c.nomes_adultos, c.nomes_criancas]);
      },
      async list() {
        const r = await pool.query(`SELECT id, nome, telefone, vai, adultos, criancas, nomes_adultos, nomes_criancas, mensagem, criado_em, prelista_id,
          (selfie IS NOT NULL) AS tem_selfie,
          COALESCE(length(selfie), 0) + COALESCE(length(fotos_extras), 0) AS peso,
          COALESCE((SELECT json_agg(e->>'nome') FROM json_array_elements(NULLIF(fotos_extras, '')::json) e), '[]'::json) AS extras
          FROM confirmacoes ORDER BY criado_em DESC`);
        return r.rows;
      },
      async fotoExtra(id, n) {
        const r = await pool.query(`SELECT (NULLIF(fotos_extras, '')::json -> $2::int) ->> 'foto' AS foto FROM confirmacoes WHERE id = $1`, [id, n]);
        return r.rows[0]?.foto || null;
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
        .map(({ selfie, fotos_extras, ...resto }) => ({ ...resto, tem_selfie: !!selfie,
          peso: (selfie || '').length + (fotos_extras || []).reduce((s, f) => s + (f.foto || '').length, 0), extras: (fotos_extras || []).map((f) => f.nome) }));
    },
    async fotoExtra(id, n) { return ler('confirmacoes.json', []).find((x) => x.id === id)?.fotos_extras?.[n]?.foto || null; },
    async atualizar(id, c) {
      const lista = ler('confirmacoes.json', []);
      const x = lista.find((y) => y.id === id);
      if (x) Object.assign(x, { nome: c.nome, adultos: c.adultos, criancas: c.criancas, nomes_adultos: c.nomes_adultos, nomes_criancas: c.nomes_criancas });
      gravar('confirmacoes.json', lista);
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
  const extras = b.vai && Array.isArray(b.fotosExtras) ? b.fotosExtras.slice(0, 60) : [];
  if (extras.some((f) => !f || !imagemValida(f.foto, 300_000))) return res.status(400).json({ erro: 'Falta a foto de alguém da família 📸' });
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
    fotos_extras: extras.map((f) => ({ nome: texto(f.nome, 60), foto: f.foto })),
  };
  if (c.vai && c.adultos + c.criancas === 0) return res.status(400).json({ erro: 'Diga quantas pessoas vêm 🙂' });
  // uma foto para cada pessoa além de quem responde
  if (c.vai && extras.length !== Math.max(0, c.adultos - 1) + c.criancas) return res.status(400).json({ erro: 'Falta a foto de alguém da família 📸' });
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
app.get('/api/admin/foto/:id/:n', exigeAdmin, async (req, res) => {
  res.set('Cache-Control', 'private, max-age=3600');
  enviarImagem(res, await store.fotoExtra(Number(req.params.id), Number(req.params.n) || 0));
});
app.delete('/api/admin/confirmacoes/:id', exigeAdmin, async (req, res) => {
  const id = Number(req.params.id);
  const c = (await store.list()).find((x) => x.id === id);
  await store.remove(id);
  // apagou uma confirmação feita à mão: a pessoa volta a "automático" na pré-lista
  if (c?.prelista_id) {
    const lista = await lerPrelista();
    const p = lista.find((x) => x.id === c.prelista_id);
    if (p) { p.status = 'auto'; await store.setAjuste('prelista', JSON.stringify(lista)); }
  }
  res.json({ ok: true });
});
// ---------------- Pré-lista de convidados (só o admin vê) ----------------
// Guardada como JSON em "ajustes": [{ id, nome, idade, status }] — uma pessoa por linha
// idade: '' (sem idade) | 'adulto' | 0..17
// status: 'auto' (o painel descobre pelas confirmações) ou 'sim' / 'nao' / 'pendente' (marcado à mão)
async function lerPrelista() {
  try { return JSON.parse((await store.getAjuste('prelista')) || '[]'); } catch (e) { return []; }
}
// Quem foi confirmado à mão na pré-lista vira uma confirmação de verdade (sem foto), para aparecer
// na lista de confirmações, nos totais, no PDF e na planilha. "Mãe de X" (em automático) vem junto com X.
const PARENTE = /^(m[aã]e|pai|irm[aã]o?|marido|esposa|esposo|av[oóô]|vov[oóô])\s+(de|da|do)\s+(.+)$/i;
const normNome = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
async function sincronizarManuais(lista) {
  const desejados = new Map();
  for (const p of lista) if (p.status === 'sim') desejados.set(p.id, { p, acomp: [] });
  lista.forEach((p, i) => {
    const m = PARENTE.exec(p.nome);
    if (!m || p.status !== 'auto') return;
    const ehAlvo = (x) => !PARENTE.test(x.nome) && normNome(x.nome) === normNome(m[3]);
    const alvo = [...lista.slice(0, i)].reverse().find(ehAlvo) || lista.find(ehAlvo);
    if (alvo && desejados.has(alvo.id)) desejados.get(alvo.id).acomp.push(p);
  });
  const ehCrianca = (x) => typeof x.idade === 'number';
  const existentes = (await store.list()).filter((c) => c.prelista_id);
  for (const c of existentes) if (!desejados.has(c.prelista_id)) await store.remove(c.id);
  for (const [id, { p, acomp }] of desejados) {
    const dados = {
      nome: p.nome,
      adultos: (ehCrianca(p) ? 0 : 1) + acomp.filter((a) => !ehCrianca(a)).length,
      criancas: (ehCrianca(p) ? 1 : 0) + acomp.filter(ehCrianca).length,
      nomes_adultos: acomp.filter((a) => !ehCrianca(a)).map((a) => a.nome).join(', '),
      nomes_criancas: acomp.filter(ehCrianca).map((a) => a.nome).join(', '),
    };
    const ja = existentes.find((c) => c.prelista_id === id);
    if (!ja) await store.add({ ...dados, telefone: '', vai: true, mensagem: '', selfie: null, fotos_extras: [], prelista_id: id });
    else if (['nome', 'adultos', 'criancas', 'nomes_adultos', 'nomes_criancas'].some((k) => String(ja[k] ?? '') !== String(dados[k] ?? ''))) await store.atualizar(ja.id, dados);
  }
}
app.get('/api/admin/prelista', exigeAdmin, async (req, res) => {
  const lista = await lerPrelista();
  try { await sincronizarManuais(lista); } catch (e) { console.error('Erro ao sincronizar pré-lista:', e); }
  res.json(lista);
});
app.put('/api/admin/prelista', exigeAdmin, async (req, res) => {
  const lista = Array.isArray(req.body?.lista) ? req.body.lista.slice(0, 2000) : null;
  if (!lista) return res.status(400).json({ erro: 'Lista inválida.' });
  const STATUS = ['auto', 'sim', 'nao', 'pendente'];
  const limpa = lista.map((p) => ({
    id: texto(p?.id, 40) || crypto.randomUUID(),
    nome: texto(p?.nome, 80),
    idade: p?.idade === 'adulto' ? 'adulto' : (Number.isInteger(p?.idade) && p.idade >= 0 && p.idade <= 17 ? p.idade : ''),
    status: STATUS.includes(p?.status) ? p.status : 'auto',
  })).filter((p) => p.nome.length >= 1);
  await store.setAjuste('prelista', JSON.stringify(limpa));
  await sincronizarManuais(limpa);
  res.json({ ok: true, lista: limpa });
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
// ---------------- Relatório em PDF com as selfies ----------------
// O Vercel só entrega arquivos de até 4,5 MB. Por isso o PDF é dividido em partes
// pelo "peso" das fotos: cada parte leva no máximo ~2,5 MB de fotos.
const PESO_MAX_PARTE = Number(process.env.PDF_PESO_MAX) || 3_400_000; // em caracteres base64 (~2,5 MB de imagem)
// tira emojis (as fontes do PDF não têm)
const semEmoji = (t) => String(t ?? '').replace(/[^\x20-\xFF–—‘’“”•…]/g, '').replace(/\s+/g, ' ').trim();
async function listaDoPdf() {
  // ordem alfabética facilita conferir na porta; primeiro quem vai, depois quem não vai
  const lista = (await store.list())
    .map((c) => ({ ...c, extras: (c.extras || []).map(semEmoji), nome: semEmoji(c.nome), nomes_adultos: semEmoji(c.nomes_adultos), nomes_criancas: semEmoji(c.nomes_criancas),
      telefone: semEmoji(c.telefone), mensagem: semEmoji(c.mensagem) }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const vao = lista.filter((c) => c.vai), naoVao = lista.filter((c) => !c.vai);
  const partes = [];
  let atual = [], peso = 0;
  for (const c of [...vao, ...naoVao]) {
    const p = Number(c.peso) || 0;
    if (atual.length && peso + p > PESO_MAX_PARTE) { partes.push(atual); atual = []; peso = 0; }
    atual.push(c); peso += p;
  }
  if (atual.length || !partes.length) partes.push(atual);
  return { vao, naoVao, partes };
}
app.get('/api/admin/relatorio/partes', exigeAdmin, async (req, res) => {
  const { partes } = await listaDoPdf();
  res.json(partes.map((p, i) => ({ parte: i + 1, familias: p.length, primeiro: p[0]?.nome || '', ultimo: p[p.length - 1]?.nome || '' })));
});
app.get('/api/admin/relatorio.pdf', exigeAdmin, async (req, res) => {
  // pdfkit usa módulos modernos (ESM): no Vercel precisa de import(), não de require().
  // As fontes também são carregadas de forma explícita, senão o Vercel não as inclui.
  const { default: PDFDocument, registerStdFonts } = await import('pdfkit');
  const [h, hb, ho] = await Promise.all([
    import('pdfkit/standard-fonts/Helvetica'),
    import('pdfkit/standard-fonts/HelveticaBold'),
    import('pdfkit/standard-fonts/HelveticaOblique'),
  ]);
  registerStdFonts(h.default, hb.default, ho.default);
  const { vao, naoVao, partes } = await listaDoPdf();
  const nParte = Math.min(partes.length, Math.max(1, parseInt(req.query.parte, 10) || 1));
  const daParte = new Set(partes[nParte - 1].map((c) => c.id));
  const primeiraParteComVao = partes.findIndex((p) => p.some((c) => c.vai)) + 1;
  const primeiraParteComNao = partes.findIndex((p) => p.some((c) => !c.vai)) + 1;
  const soma = (k) => vao.reduce((s, c) => s + Number(c[k] || 0), 0);
  const quando = (d) => new Date(d).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' });
  const foto = async (c) => {
    if (!c.tem_selfie) return null;
    const m = /^data:image\/(?:jpeg|png);base64,(.+)$/.exec((await store.selfie(c.id)) || '');
    return m ? Buffer.from(m[1], 'base64') : null;
  };

  const AZUL = '#1e2a78', VERMELHO = '#e01e37', ROSA = '#c2185b', CINZA = '#5a5080', DOURADO = '#e0a800';
  const doc = new PDFDocument({ size: 'A4', margin: 40, info: { Title: `Confirmações - ${config.aniversariante}` } });
  res.set('Content-Type', 'application/pdf');
  res.set('Content-Disposition', `attachment; filename="confirmacoes-${config.aniversariante.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w]+/g, '-').toLowerCase()}${partes.length > 1 ? `-parte-${nParte}-de-${partes.length}` : ''}.pdf"`);
  doc.pipe(res);

  const L = doc.page.margins.left, W = doc.page.width - L - doc.page.margins.right;
  const fimPagina = () => doc.page.height - doc.page.margins.bottom;

  // Cabeçalho
  doc.rect(0, 0, doc.page.width, 92).fill(AZUL);
  doc.fillColor('#ffd23f').font('Helvetica-Bold').fontSize(22).text(`Aniversário de ${config.aniversariante} - ${config.idade} anos`, L, 24, { width: W, align: 'center' });
  doc.fillColor('#ffffff').font('Helvetica').fontSize(11)
    .text(`${config.dataTexto}, ${config.horario} · ${config.local}`, L, 54, { width: W, align: 'center' })
    .text(`Lista de confirmações gerada em ${quando(new Date())}${partes.length > 1 ? ` · PARTE ${nParte} DE ${partes.length}` : ''}`, { width: W, align: 'center' });

  // Resumo
  const caixas = [['Famílias vão', vao.length, '#3fbf5f'], ['Adultos', soma('adultos'), '#2440a8'], ['Crianças', soma('criancas'), '#9b6bff'],
    ['Total de pessoas', soma('adultos') + soma('criancas'), VERMELHO], ['Não vão', naoVao.length, '#ff7eb6']];
  const cw = (W - 4 * 8) / 5;
  caixas.forEach(([rot, n, cor], i) => {
    const x = L + i * (cw + 8);
    doc.roundedRect(x, 108, cw, 58, 10).fill(cor);
    doc.fillColor('#fff').font('Helvetica-Bold').fontSize(22).text(String(n), x, 116, { width: cw, align: 'center' });
    doc.font('Helvetica').fontSize(9).text(rot, x, 144, { width: cw, align: 'center' });
  });
  doc.y = 186;

  async function secao(titulo, cor, itens, total) {
    if (doc.y + 60 > fimPagina()) doc.addPage();
    doc.fillColor(cor).font('Helvetica-Bold').fontSize(15).text(`${titulo} (${total})`, L, doc.y);
    doc.moveTo(L, doc.y + 2).lineTo(L + W, doc.y + 2).lineWidth(2).strokeColor(cor).stroke();
    doc.y += 10;
    if (!itens.length) { doc.fillColor(CINZA).font('Helvetica-Oblique').fontSize(10).text('Ninguém por enquanto.', L, doc.y); doc.y += 14; return; }

    const F = 86, TX = L + F + 14, TW = W - F - 26;
    for (const c of itens) {
      const linhas = [];
      if (c.vai) linhas.push(['Pessoas', `${c.adultos} adulto(s) e ${c.criancas} criança(s)`]);
      if (c.nomes_adultos) linhas.push(['Também vêm', c.nomes_adultos]);
      if (c.nomes_criancas) linhas.push(['Crianças', c.nomes_criancas]);
      if (c.telefone) linhas.push(['WhatsApp', c.telefone]);
      if (c.mensagem) linhas.push(['Recado', `"${c.mensagem}"`]);
      if (c.prelista_id) linhas.push(['Confirmado', 'à mão, pela pré-lista (sem foto)']);
      else linhas.push(['Respondeu em', quando(c.criado_em)]);

      doc.font('Helvetica').fontSize(10);
      const altTexto = 20 + linhas.reduce((h, [r, v]) => h + doc.heightOfString(`${r}: ${v}`, { width: TW }) + 3, 0);
      // fotos da família: fileira de fotinhas embaixo
      const MF = 58, PASSO = MF + 10, porLinha = Math.max(1, Math.floor((W - 16) / PASSO));
      const nExtras = c.extras.length, linhasFotos = Math.ceil(nExtras / porLinha);
      const altFotos = nExtras ? 8 + linhasFotos * (MF + 18) : 0;
      const alt = Math.max(F + 16, altTexto + 16) + altFotos;
      if (doc.y + alt > fimPagina()) doc.addPage();
      const y = doc.y;

      doc.roundedRect(L, y, W, alt, 12).lineWidth(1.2).fillAndStroke('#fffaf0', c.vai ? '#3fbf5f' : '#ff7eb6');
      const img = await foto(c);
      if (img) {
        doc.save().roundedRect(L + 8, y + 8, F, F, 10).clip();
        try { doc.image(img, L + 8, y + 8, { width: F, height: F, cover: [F, F] }); } catch (e) { /* imagem inválida */ }
        doc.restore();
        doc.roundedRect(L + 8, y + 8, F, F, 10).lineWidth(2).strokeColor(DOURADO).stroke();
      } else {
        doc.roundedRect(L + 8, y + 8, F, F, 10).fill('#f0e6ff');
        doc.fillColor(CINZA).font('Helvetica').fontSize(9).text('sem foto', L + 8, y + 8 + F / 2 - 5, { width: F, align: 'center' });
      }

      doc.fillColor(AZUL).font('Helvetica-Bold').fontSize(13).text(c.nome, TX, y + 10, { width: TW });
      let ty = doc.y + 3;
      for (const [r, v] of linhas) {
        doc.fillColor(r === 'Recado' ? ROSA : CINZA).font('Helvetica-Bold').fontSize(10).text(`${r}: `, TX, ty, { width: TW, continued: true })
          .font(r === 'Recado' ? 'Helvetica-Oblique' : 'Helvetica').fillColor('#2b2350').text(v);
        ty = doc.y + 3;
      }
      if (nExtras) {
        const y0 = y + alt - altFotos;
        for (let i = 0; i < nExtras; i++) {
          const fx = L + 8 + (i % porLinha) * PASSO, fy = y0 + Math.floor(i / porLinha) * (MF + 18);
          const m = /^data:image\/(?:jpeg|png);base64,(.+)$/.exec((await store.fotoExtra(c.id, i)) || '');
          if (m) {
            doc.save().roundedRect(fx, fy, MF, MF, 8).clip();
            try { doc.image(Buffer.from(m[1], 'base64'), fx, fy, { width: MF, height: MF, cover: [MF, MF] }); } catch (e) { /* imagem inválida */ }
            doc.restore();
            doc.roundedRect(fx, fy, MF, MF, 8).lineWidth(1.5).strokeColor(DOURADO).stroke();
          }
          doc.fillColor(CINZA).font('Helvetica').fontSize(7.5).text(c.extras[i] || '-', fx - 4, fy + MF + 3, { width: MF + 8, align: 'center', lineBreak: false, ellipsis: true });
        }
      }
      doc.y = y + alt + 8;
    }
    doc.y += 6;
  }

  try {
    // cada parte mostra só as suas famílias; o resumo de cima é sempre o total da festa
    const so = (l) => l.filter((c) => daParte.has(c.id));
    const cont = (primeira) => (nParte > primeira ? ' - continuação' : '');
    if (so(vao).length || (!vao.length && nParte === 1)) await secao('Vão à festa' + cont(primeiraParteComVao), '#1e7a37', so(vao), vao.length);
    if (so(naoVao).length || (!naoVao.length && nParte === partes.length)) await secao('Não vão poder ir' + cont(primeiraParteComNao), ROSA, so(naoVao), naoVao.length);
  } catch (e) {
    console.error('Erro no PDF:', e);
  }
  doc.end();
});

app.get('/api/admin/planilha.csv', exigeAdmin, async (req, res) => {
  const cel = (v) => {
    let s = String(v ?? '');
    if (/^[=+\-@]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  };
  const linhas = [['Nome', 'Telefone', 'Vai?', 'Adultos', 'Crianças', 'Outros adultos', 'Nomes das crianças', 'Mensagem', 'Como confirmou', 'Data']];
  for (const c of await store.list()) {
    linhas.push([c.nome, c.telefone, c.vai ? 'Sim' : 'Não', c.adultos, c.criancas, c.nomes_adultos, c.nomes_criancas, c.mensagem,
      c.prelista_id ? 'À mão (pré-lista)' : 'Pelo site',
      new Date(c.criado_em).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })]);
  }
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', 'attachment; filename="confirmacoes.csv"');
  res.send('﻿' + linhas.map((l) => l.map(cel).join(';')).join('\r\n'));
});

// Erros inesperados: registra no log e, na área do admin, mostra o motivo
app.use((err, req, res, next) => {
  console.error('Erro em', req.method, req.path, err);
  if (res.headersSent) return res.end();
  const motivo = req.path.startsWith('/api/admin') ? ` (${err.message})` : '';
  res.status(500).json({ erro: 'Algo deu errado. Tente de novo.' + motivo });
});

module.exports = app;

// Rodando no computador (node server.js): liga o servidor normalmente
if (require.main === module) {
  (pronto = store.init()).then(() => {
    app.listen(PORT, () => console.log(`🍎 Festa no ar: http://localhost:${PORT}  |  Admin: http://localhost:${PORT}/admin`));
  }).catch((e) => { console.error('Erro ao iniciar o banco:', e); process.exit(1); });
}
