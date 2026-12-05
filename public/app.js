const $ = (s) => document.querySelector(s);
let festa = {};

// ================= SONS (gerados no navegador) =================
let audio = null;
let somLigado = localStorage.getItem('som') !== 'off';
function ctx() {
  if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
  if (audio.state === 'suspended') audio.resume();
  return audio;
}
function nota(freq, dur = 0.35, tipo = 'triangle', vol = 0.25, atraso = 0) {
  if (!somLigado) return;
  try {
    const a = ctx(), t = a.currentTime + atraso;
    const o = a.createOscillator(), g = a.createGain();
    o.type = tipo; o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(a.destination);
    o.start(t); o.stop(t + dur + 0.05);
  } catch (e) { /* sem som, tudo bem */ }
}
const sons = {
  magia: () => [1046, 1318, 1568, 2093].forEach((f, i) => nota(f, 0.4, 'sine', 0.15, i * 0.07)),
  mordida: () => { nota(180, 0.12, 'square', 0.12); nota(120, 0.1, 'square', 0.1, 0.06); },
  pio: () => { nota(2200, 0.08, 'sine', 0.15); nota(2700, 0.1, 'sine', 0.15, 0.09); nota(2400, 0.08, 'sine', 0.12, 0.2); },
  pulo: () => { if (!somLigado) return; try { const a = ctx(), o = a.createOscillator(), g = a.createGain(); o.frequency.setValueAtTime(300, a.currentTime); o.frequency.exponentialRampToValueAtTime(900, a.currentTime + 0.15); g.gain.setValueAtTime(0.15, a.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + 0.2); o.connect(g).connect(a.destination); o.start(); o.stop(a.currentTime + 0.25); } catch (e) {} },
  festa: () => [523, 659, 784, 1046, 784, 1046].forEach((f, i) => nota(f, 0.3, 'triangle', 0.2, i * 0.12)),
  triste: () => [523, 494, 440, 392].forEach((f, i) => nota(f, 0.4, 'sine', 0.15, i * 0.18)),
  clique: () => nota(880, 0.08, 'sine', 0.12),
};
const btnSom = $('#som');
function atualizaBtnSom() { btnSom.classList.toggle('mudo', !somLigado); btnSom.textContent = somLigado ? '🔔' : '🔕'; }
btnSom.onclick = () => { somLigado = !somLigado; localStorage.setItem('som', somLigado ? 'on' : 'off'); atualizaBtnSom(); sons.clique(); };
atualizaBtnSom();

// ================= EFEITOS =================
function brilhos(x, y, emojis = ['✨', '⭐', '💖'], qtd = 8) {
  for (let i = 0; i < qtd; i++) {
    const s = document.createElement('span');
    s.className = 'brilhinho';
    s.textContent = emojis[i % emojis.length];
    s.style.left = x + (Math.random() * 40 - 20) + 'px';
    s.style.top = y + (Math.random() * 20 - 10) + 'px';
    s.style.setProperty('--dx', (Math.random() * 120 - 60) + 'px');
    document.body.appendChild(s);
    setTimeout(() => s.remove(), 1000);
  }
}
function brilhosEm(el, emojis, qtd) {
  const r = el.getBoundingClientRect();
  brilhos(r.left + r.width / 2, r.top + r.height / 3, emojis, qtd);
}
function confete(emojis = ['🍎', '🌸', '⭐', '💖', '✨', '🎀', '🌼'], qtd = 70) {
  const caixa = $('#confete');
  for (let i = 0; i < qtd; i++) {
    const c = document.createElement('span');
    c.className = 'confete';
    c.textContent = emojis[Math.floor(Math.random() * emojis.length)];
    c.style.left = Math.random() * 100 + 'vw';
    c.style.fontSize = 16 + Math.random() * 22 + 'px';
    c.style.animationDuration = 2.5 + Math.random() * 2.5 + 's';
    c.style.animationDelay = Math.random() * 0.8 + 's';
    caixa.appendChild(c);
    setTimeout(() => c.remove(), 6000);
  }
}
function dizer(el, texto) {
  el.textContent = texto;
  el.animate([{ transform: 'scale(.6)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: 300, easing: 'ease-out' });
}

// ================= NEVE =================
(function neve() {
  const cv = $('#neve'), c = cv.getContext('2d');
  let flocos = [];
  function tamanho() {
    cv.width = innerWidth; cv.height = innerHeight;
    const n = Math.min(140, Math.floor(innerWidth / 8));
    flocos = Array.from({ length: n }, () => ({
      x: Math.random() * cv.width, y: Math.random() * cv.height,
      r: 1 + Math.random() * 3.5, v: 0.4 + Math.random() * 1.2, o: Math.random() * Math.PI * 2,
    }));
  }
  tamanho(); addEventListener('resize', tamanho);
  let pausada = false;
  (function loop() {
    if (window.cameraAtiva) {
      if (!pausada) { c.clearRect(0, 0, cv.width, cv.height); pausada = true; }
      return setTimeout(() => requestAnimationFrame(loop), 300);
    }
    pausada = false;
    c.clearRect(0, 0, cv.width, cv.height);
    c.fillStyle = 'rgba(255,255,255,.85)';
    for (const f of flocos) {
      f.y += f.v; f.o += 0.02; f.x += Math.sin(f.o) * 0.5;
      if (f.y > cv.height + 5) { f.y = -5; f.x = Math.random() * cv.width; }
      c.beginPath(); c.arc(f.x, f.y, f.r, 0, Math.PI * 2); c.fill();
    }
    requestAnimationFrame(loop);
  })();
})();

// ================= DADOS DA FESTA =================
async function carregarFesta() {
  festa = await fetch('/api/festa').then((r) => r.json());
  document.title = `Aniversário de ${festa.aniversariante} 🍎`;
  $('#nome').textContent = festa.aniversariante;
  $('#idade').textContent = festa.idade;
  $('#iData').textContent = festa.dataTexto;
  $('#iHora').textContent = festa.horario;
  $('#iLocal').textContent = festa.local;
  $('#iEnd').textContent = festa.endereco;
  $('#iMapa').href = festa.linkMapa;
  $('#prazo').textContent = festa.confirmarAte;
  $('#prazoCapa').textContent = festa.confirmarAte;
  if (festa.confirmarAteData) {
    // "faltam X dias" para o fim do prazo
    const dias = Math.ceil((new Date(festa.confirmarAteData) - Date.now()) / 864e5);
    $('#prazoFalta').textContent = dias > 1 ? `faltam ${dias} dias!` : dias === 1 ? 'é amanhã! 😱' : dias === 0 ? 'é hoje! Corre! 🏃' : '';
  }
  if (festa.fundo) {
    const img = new Image();
    img.onload = () => {
      document.body.style.setProperty('--fundo', `url("/api/fundo?v=${encodeURIComponent(festa.fundo)}")`);
      document.body.classList.add('com-fundo');
    };
    img.src = '/api/fundo?v=' + encodeURIComponent(festa.fundo);
  }
  contagem();
  setInterval(contagem, 1000);
}
function contagem() {
  let falta = Math.max(0, new Date(festa.dataHora) - Date.now());
  const d = Math.floor(falta / 864e5); falta -= d * 864e5;
  const h = Math.floor(falta / 36e5); falta -= h * 36e5;
  const m = Math.floor(falta / 6e4); falta -= m * 6e4;
  $('#cDias').textContent = d; $('#cHoras').textContent = h;
  $('#cMin').textContent = m; $('#cSeg').textContent = Math.floor(falta / 1000);
}
$('#idadeSelo').onclick = (e) => { sons.magia(); brilhos(e.clientX, e.clientY, ['🎂', '🎉', '✨'], 10); };

// Salvar na agenda (.ics)
$('#iAgenda').onclick = () => {
  sons.clique();
  const ini = new Date(festa.dataHora);
  const fim = new Date(ini.getTime() + 4 * 36e5);
  const f = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//niver//PT', 'BEGIN:VEVENT',
    `UID:${f(ini)}-niver@festa`, `DTSTAMP:${f(new Date())}`, `DTSTART:${f(ini)}`, `DTEND:${f(fim)}`,
    `SUMMARY:Aniversário de ${festa.aniversariante} 🍎`, `LOCATION:${festa.local} - ${festa.endereco}`,
    'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
  a.download = 'aniversario.ics';
  a.click();
};

// ================= PÁSSAROS =================
function soltarPassaro() {
  if (document.hidden || window.cameraAtiva) return;
  const p = document.createElement('span');
  p.className = 'passaro';
  p.innerHTML = '<i>' + (Math.random() < 0.5 ? '🐦' : '🕊️') + '</i>';
  p.style.top = 5 + Math.random() * 55 + 'vh';
  const dur = 9 + Math.random() * 6;
  p.style.animationDuration = dur + 's';
  p.onclick = (e) => { sons.pio(); brilhos(e.clientX, e.clientY, ['💖', '🎵'], 5); };
  $('#passaros').appendChild(p);
  setTimeout(() => p.remove(), dur * 1000 + 200);
}
setTimeout(soltarPassaro, 1500);
setInterval(soltarPassaro, 7000);

// ================= SELFIE NO ESPELHO =================
const ENFEITES = [
  { e: '👑', nome: 'Coroa', x: 0.5, y: 0.14, t: 0.32 },
  { e: '🎀', nome: 'Laço', x: 0.66, y: 0.15, t: 0.24 },
  { e: '🍎', nome: 'Maçã na boca', x: 0.5, y: 0.75, t: 0.2 },
  { e: '🐦', nome: 'Passarinho na cabeça', x: 0.64, y: 0.11, t: 0.22 },
  { e: '👓', nome: 'Óculos', x: 0.5, y: 0.45, t: 0.32 },
  { e: '🪄', nome: 'Varinha', x: 0.2, y: 0.74, t: 0.24 },
  { e: '', nome: 'Sem enfeite', x: 0, y: 0, t: 0 },
];
const VEREDITOS_SIM = [
  () => `Espelho, espelho meu… selfie APROVADA! ✅ (a mais bela ainda é a ${festa.aniversariante} 😜)`,
  () => 'O espelho analisou e deu nota 10 em fofura! 🍎',
  () => 'Hmm… o espelho te confundiu com um dos sete anões. Brincadeira! Aprovado! 😂',
  () => 'Cuidado! A bruxa ficou com inveja dessa foto! 🧙‍♀️',
  () => 'O espelho até embaçou de tanta beleza! ✨',
  () => 'Passaporte para o bosque encantado liberado! 🎟️',
  () => 'Os passarinhos aprovaram e já estão cantando! 🐦🎶',
];
const VEREDITOS_NAO = [
  () => 'Que carinha triste… o espelho até chorou! 😭',
  () => `${festa.aniversariante} vai guardar essa foto com carinho 💙`,
  () => 'O espelho entendeu… mas vai sentir saudade! 🥺',
];
let enfeite = ENFEITES[0];
let selfie = null;        // foto de quem responde (fotos.resp)
let stream = null;
const video = $('#video');
// Uma foto para cada pessoa: 'resp' (quem responde), 'a2','a3'… (outros adultos), 'c1','c2'… (crianças)
let fotos = {};
let slotAtual = 'resp';
let facing = 'user';      // 'user' = câmera da frente (selfie) · 'environment' = câmera de trás (foto normal)

function pessoasDaFoto() {
  const nomeResp = (form.nome.value || '').trim();
  const lista = [{ chave: 'resp', tipo: 'resp', nome: nomeResp, curto: 'Você', emoji: '🙋' }];
  if (vai !== false) {
    document.querySelectorAll('#listaAdultos input').forEach((inp, i) =>
      lista.push({ chave: 'a' + (i + 2), tipo: 'adulto', nome: inp.value.trim(), curto: `${i + 2}º adulto`, emoji: '👩' }));
    document.querySelectorAll('#listaCriancas input').forEach((inp, i) =>
      lista.push({ chave: 'c' + (i + 1), tipo: 'crianca', nome: inp.value.trim(), curto: `${i + 1}ª criança`, emoji: '🧒' }));
  }
  return lista;
}
const pessoaAtual = () => pessoasDaFoto().find((p) => p.chave === slotAtual) || pessoasDaFoto()[0];
const primeiroNome = (p) => (p.nome ? p.nome.split(' ')[0] : p.curto);
const faltando = () => pessoasDaFoto().filter((p) => !fotos[p.chave]);

// Faixa de "carinhas" (uma por pessoa) para escolher de quem é a foto
function desenharPessoas() {
  const lista = pessoasDaFoto();
  // pessoa removida no "−": a foto dela sai junto
  for (const k of Object.keys(fotos)) if (k !== 'resp' && !lista.some((p) => p.chave === k)) delete fotos[k];
  if (!lista.some((p) => p.chave === slotAtual)) selecionarSlot('resp');
  const faixa = $('#fotosPessoas');
  faixa.hidden = lista.length < 2;
  faixa.replaceChildren(...lista.map((p) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'pessoa' + (p.chave === slotAtual ? ' atual' : '') + (fotos[p.chave] ? ' feita' : '');
    b.setAttribute('aria-pressed', String(p.chave === slotAtual));
    const rosto = document.createElement(fotos[p.chave] ? 'img' : 'span');
    rosto.className = 'rosto';
    if (fotos[p.chave]) { rosto.src = fotos[p.chave]; rosto.alt = ''; } else rosto.textContent = p.emoji;
    const nome = document.createElement('small');
    nome.textContent = p.chave === 'resp' ? 'Você' : primeiroNome(p);
    b.append(rosto, nome);
    b.onclick = () => { sons.clique(); selecionarSlot(p.chave); };
    return b;
  }));
  const atual = pessoaAtual();
  $('#fotoDe').hidden = lista.length < 2;
  $('#fotoDe').textContent = atual.chave === 'resp' ? '📸 Agora: a sua selfie' : `📸 Agora: foto de ${atual.nome || 'o(a) ' + atual.curto}`;
  atualizarProxima();
}
function atualizarProxima() {
  const prox = faltando().find((p) => p.chave !== slotAtual);
  const b = $('#btnProxima');
  b.hidden = !fotos[slotAtual] || !prox || !!stream;
  if (prox) { b.textContent = `➡️ Agora a foto de ${primeiroNome(prox)}`; b.dataset.chave = prox.chave; }
}
function selecionarSlot(chave) {
  fecharCamera();
  slotAtual = chave;
  const f = fotos[chave];
  $('#fotoPrevia').hidden = !f;
  if (f) $('#fotoPrevia').src = f;
  $('#selfieVazio').hidden = !!f;
  $('#btnFoto').hidden = true;
  $('#btnOutra').hidden = !f;
  $('#enfeites').hidden = !f;
  document.querySelector('.selfie-bloco').classList.toggle('selfie-ok', !!f);
  $('#veredito').textContent = '';
  if (pessoasDaFoto().length > 1) desenharPessoas();
  else atualizarProxima();
}

ENFEITES.forEach((en, i) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = en.e || '🚫';
  b.title = en.nome;
  b.setAttribute('aria-label', en.nome);
  b.setAttribute('aria-pressed', String(i === 0));
  b.onclick = () => {
    enfeite = en;
    document.querySelectorAll('#enfeites button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    posicionarEnfeite();
    sons.clique();
  };
  $('#enfeites').appendChild(b);
});

function posicionarEnfeite() {
  const v = $('#enfeiteAoVivo');
  v.hidden = !enfeite.e || !stream;
  v.textContent = enfeite.e;
  v.style.left = enfeite.x * 100 + '%';
  v.style.top = enfeite.y * 100 + '%';
  v.style.fontSize = `calc(${enfeite.t} * min(300px, 100vw - 100px))`;
}
// Ajusta o tamanho do enfeite ao tamanho real da moldura
new ResizeObserver(() => {
  const w = $('#moldura').clientWidth;
  $('#enfeiteAoVivo').style.fontSize = enfeite.t * w + 'px';
}).observe($('#moldura'));

// Enquanto a câmera está aberta, neve/pássaros/rastro param para o celular não travar
window.cameraAtiva = false;

async function abrirCamera() {
  sons.clique();
  if (!navigator.mediaDevices?.getUserMedia) return semCameraAoVivo();
  const btn = $('#selfieVazio');
  btn.disabled = true;
  btn.innerHTML = '<span>⏳</span>Abrindo a câmera…';
  try {
    // resolução pequena: a foto final tem 480x480, não precisa de mais (bem mais leve em celular simples)
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: facing, width: { ideal: 480 }, height: { ideal: 480 }, frameRate: { ideal: 20, max: 30 } },
      audio: false,
    });
    video.srcObject = stream;
    await video.play();
    window.cameraAtiva = true;
    // descobre qual câmera abriu de verdade (alguns aparelhos ignoram o pedido)
    const real = stream.getVideoTracks()[0]?.getSettings?.().facingMode;
    if (real === 'user' || real === 'environment') facing = real;
    video.classList.toggle('traseira', facing === 'environment');
    video.hidden = false;
    $('#fotoPrevia').hidden = true;
    $('#selfieVazio').hidden = true;
    $('#guiaRosto').hidden = false;
    $('#enfeites').hidden = false;
    $('#btnFoto').hidden = false;
    $('#btnOutra').hidden = true;
    $('#btnProxima').hidden = true;
    mostrarVirar();
    posicionarEnfeite();
    $('#enfeiteAoVivo').style.fontSize = enfeite.t * $('#moldura').clientWidth + 'px';
    const p = pessoaAtual();
    dizer($('#veredito'), p.chave === 'resp'
      ? 'Escolha um enfeite e faça a sua melhor pose! 😁'
      : `Hora da foto de ${primeiroNome(p)}! Escolha um enfeite 😁`);
  } catch (e) {
    fecharCamera();
    if (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError')) {
      dizer($('#veredito'), 'O espelho precisa da sua câmera! Toque em "Permitir" quando o celular perguntar 📸');
    } else {
      return semCameraAoVivo();
    }
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<span>📸</span>Toque para abrir a câmera';
  }
}
// Navegadores sem câmera ao vivo (ex.: navegador dentro de alguns apps): abre a câmera do próprio celular
function semCameraAoVivo() {
  dizer($('#veredito'), 'Vamos usar a câmera do celular! Tire a foto 📸');
  $('#arquivoFoto').setAttribute('capture', facing === 'environment' ? 'environment' : 'user');
  $('#arquivoFoto').click();
}
function fecharCamera() {
  if (stream) stream.getTracks().forEach((t) => t.stop());
  stream = null;
  window.cameraAtiva = false;
  video.hidden = true;
  $('#guiaRosto').hidden = true;
  $('#enfeiteAoVivo').hidden = true;
  $('#btnVirar').hidden = true;
}
// Botão "Virar câmera": só aparece se o aparelho tiver mais de uma câmera
let temDuasCameras = null;
async function mostrarVirar() {
  if (temDuasCameras === null) {
    try {
      const d = await navigator.mediaDevices.enumerateDevices();
      temDuasCameras = d.filter((x) => x.kind === 'videoinput').length > 1;
    } catch (e) { temDuasCameras = true; }
  }
  $('#btnVirar').hidden = !stream || !temDuasCameras;
}
async function virarCamera() {
  facing = facing === 'user' ? 'environment' : 'user';
  sons.pulo();
  fecharCamera();
  await abrirCamera();
}

// Monta a foto final: rosto + enfeite + faixa "Convidado VIP"
// (fotos das outras pessoas saem um pouco menores, para o envio ficar leve)
function montarFoto(fonte, largura, altura, espelhar, T = 480, faixaTexto) {
  const k = T / 480, cv = document.createElement('canvas');
  cv.width = cv.height = T;
  const c = cv.getContext('2d');
  const s = Math.min(largura, altura);
  c.save();
  if (espelhar) { c.translate(T, 0); c.scale(-1, 1); }
  c.drawImage(fonte, (largura - s) / 2, (altura - s) / 2, s, s, 0, 0, T, T);
  c.restore();
  if (enfeite.e) {
    c.font = `${enfeite.t * T}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(enfeite.e, enfeite.x * T, enfeite.y * T);
  }
  // faixa
  c.fillStyle = vai === false ? 'rgba(80,110,220,.9)' : 'rgba(224,30,55,.9)';
  c.beginPath(); c.roundRect(30 * k, T - 70 * k, T - 60 * k, 50 * k, 25 * k); c.fill();
  c.fillStyle = '#fff'; c.font = `bold ${Math.round(22 * k)}px Fredoka, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(faixaTexto || (vai === false ? '💙 Vou sentir saudade!' : `👑 Convidado VIP · ${festa.aniversariante}`), T / 2, T - 45 * k, T - 80 * k);
  // moldura dourada
  c.lineWidth = 14 * k; c.strokeStyle = '#ffd23f';
  c.strokeRect(7 * k, 7 * k, T - 14 * k, T - 14 * k);
  return cv.toDataURL('image/jpeg', 0.8);
}
// Foto da pessoa atual, no tamanho e com a faixa certos
function fotoDaPessoa(fonte, largura, altura, espelhar) {
  const p = pessoaAtual();
  if (p.chave === 'resp') return montarFoto(fonte, largura, altura, espelhar);
  const faixa = p.tipo === 'crianca' ? `🧒 ${p.nome ? primeiroNome(p) + ' · ' : ''}Convidado VIP` : `👑 ${p.nome ? primeiroNome(p) + ' · ' : ''}Convidado VIP`;
  return montarFoto(fonte, largura, altura, espelhar, 360, faixa);
}

const VEREDITOS_CRIANCA = [
  () => 'Que fofura! O espelho aprovou na hora! 🧒✨',
  () => 'Os sete anões já querem brincar com essa criança! ⛏️😄',
  () => 'Princesa ou príncipe confirmado no bosque! 👑',
];
function mostrarSelfie(dataUrl) {
  fotos[slotAtual] = dataUrl;
  selfie = fotos.resp || null;
  $('#fotoPrevia').src = dataUrl;
  $('#fotoPrevia').hidden = false;
  $('#selfieVazio').hidden = true;
  $('#btnFoto').hidden = true;
  $('#btnOutra').hidden = false;
  $('#enfeites').hidden = false;
  document.querySelector('.selfie-bloco').classList.add('selfie-ok');
  const lista = vai === false ? VEREDITOS_NAO : pessoaAtual().tipo === 'crianca' ? VEREDITOS_CRIANCA : VEREDITOS_SIM;
  let fala = lista[Math.floor(Math.random() * lista.length)]();
  const resta = faltando().length;
  if (resta) fala += ` · Falta${resta > 1 ? 'm' : ''} ${resta} foto${resta > 1 ? 's' : ''}!`;
  else if (pessoasDaFoto().length > 1) fala += ' · Todas as fotos prontas! 🎉';
  dizer($('#veredito'), fala);
  sons.magia();
  brilhosEm($('#moldura'), ['✨', '⭐', '💖', '👑'], 12);
  $('#erro').textContent = '';
  desenharPessoas();
}

async function tirarFoto() {
  $('#btnFoto').disabled = true;
  const cont = $('#contagemFoto');
  cont.hidden = false;
  for (const n of ['3', '2', '1']) {
    cont.textContent = n;
    cont.classList.remove('pop'); void cont.offsetWidth; cont.classList.add('pop');
    nota(660, 0.15, 'sine', 0.2);
    await new Promise((r) => setTimeout(r, 800));
  }
  cont.innerHTML = 'Diga<small>MAÇÃÃÃ! 🍎</small>';
  nota(1046, 0.3, 'triangle', 0.25);
  await new Promise((r) => setTimeout(r, 700));
  const flash = $('#flash');
  flash.classList.remove('ativo'); void flash.offsetWidth; flash.classList.add('ativo');
  nota(2000, 0.05, 'square', 0.1);
  // câmera da frente sai espelhada (como no espelho); a de trás sai normal
  const foto = fotoDaPessoa(video, video.videoWidth, video.videoHeight, facing === 'user');
  cont.hidden = true;
  $('#btnFoto').disabled = false;
  fecharCamera();
  mostrarSelfie(foto);
}

$('#selfieVazio').onclick = abrirCamera;
$('#btnFoto').onclick = tirarFoto;
$('#btnVirar').onclick = virarCamera;
$('#btnOutra').onclick = () => {
  delete fotos[slotAtual];
  selfie = fotos.resp || null;
  document.querySelector('.selfie-bloco').classList.remove('selfie-ok');
  desenharPessoas();
  abrirCamera();
};
$('#btnProxima').onclick = () => {
  const chave = $('#btnProxima').dataset.chave;
  if (!chave) return;
  selecionarSlot(chave);
  abrirCamera();
};
$('#arquivoFoto').onchange = (e) => {
  const arq = e.target.files[0];
  if (!arq) return;
  fecharCamera();
  const img = new Image();
  img.onload = () => { mostrarSelfie(fotoDaPessoa(img, img.naturalWidth, img.naturalHeight, false)); URL.revokeObjectURL(img.src); };
  img.onerror = () => dizer($('#veredito'), 'Essa imagem não abriu. Tente outra 🙂');
  img.src = URL.createObjectURL(arq);
  e.target.value = '';
};

// ================= FORMULÁRIO =================
const form = $('#form');
let vai = null;
const qtd = { adultos: 1, criancas: 1 };

document.querySelectorAll('.opcao').forEach((op) => {
  op.onclick = () => {
    vai = op.dataset.vai === 'true';
    // já começa a baixar o vídeo dos anões, para tocar sem espera depois da confirmação
    if (vai && $('#videoAnoes').preload === 'none') { $('#videoAnoes').preload = 'auto'; $('#videoAnoes').load(); }
    document.querySelectorAll('.opcao').forEach((o) => o.setAttribute('aria-checked', String(o === op)));
    $('#blocoVai').classList.toggle('oculto', !vai);
    $('#selfieDica').textContent = vai
      ? 'O espelho só libera a entrada no bosque depois de ver seu rostinho! 📸'
      : 'Mesmo sem ir, o espelho quer uma selfie com sua cara mais triste! 🥺📸';
    if (vai) { sons.festa(); brilhosEm(op, ['🎉', '🥳', '✨'], 10); } else { sons.triste(); brilhosEm(op, ['💧', '💙'], 5); }
    $('#erro').textContent = '';
    desenharPessoas();
  };
});
document.querySelectorAll('.contador button').forEach((b) => {
  b.onclick = () => {
    const alvo = b.dataset.alvo;
    qtd[alvo] = Math.min(20, Math.max(0, qtd[alvo] + Number(b.dataset.d)));
    const out = $('#' + alvo);
    out.textContent = qtd[alvo];
    out.classList.remove('pop'); void out.offsetWidth; out.classList.add('pop');
    nota(Number(b.dataset.d) > 0 ? 880 : 660, 0.12, 'sine', 0.15);
    atualizarNomes();
  };
});

form.onsubmit = async (e) => {
  e.preventDefault();
  const erro = $('#erro');
  const dados = Object.fromEntries(new FormData(form));
  if (vai === null) { erro.textContent = 'Escolha primeiro: você vai ou não? 🙂'; return; }
  if ((dados.nome || '').trim().length < 2) { erro.textContent = 'Conta pra gente o seu nome 😊'; form.nome.focus(); return; }
  if (vai && qtd.adultos + qtd.criancas === 0) { erro.textContent = 'Quantas pessoas vêm? Use o + 🙂'; return; }
  const nomesAdultos = lerNomes('#listaAdultos'), nomesCriancas = lerNomes('#listaCriancas');
  if (vai) {
    const vazio = document.querySelector('.nomes-lista input:placeholder-shown');
    if (vazio) { erro.textContent = 'Preencha o nome de cada pessoa que vem 🙂'; vazio.focus(); return; }
  }
  const semFoto = faltando()[0];
  if (semFoto) {
    if (semFoto.chave !== slotAtual) selecionarSlot(semFoto.chave);
    erro.textContent = semFoto.chave === 'resp'
      ? 'Opa! Falta a sua selfie para o espelho mágico 📸'
      : `Opa! Falta a foto de ${semFoto.nome || 'o(a) ' + semFoto.curto} 📸`;
    document.querySelector('.selfie-bloco').scrollIntoView({ behavior: 'smooth', block: 'center' });
    const m = $('#moldura');
    m.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(-4deg)' }, { transform: 'rotate(4deg)' }, { transform: 'rotate(0)' }], { duration: 400, iterations: 2 });
    sons.mordida();
    return;
  }
  erro.textContent = '';
  const btn = $('#enviar');
  btn.disabled = true; btn.textContent = '🪄 Enviando…';
  if (vai) destravarMusica();
  const fotosExtras = pessoasDaFoto().filter((p) => p.chave !== 'resp').map((p) => ({ nome: p.nome, foto: fotos[p.chave] }));
  try {
    const r = await fetch('/api/confirmar', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...dados, vai, adultos: qtd.adultos, criancas: qtd.criancas, nomesAdultos, nomesCriancas, selfie, fotosExtras }),
    });
    const j = await r.json();
    if (!r.ok) throw new Error(j.erro || 'Erro ao enviar');
    localStorage.setItem('confirmacao', JSON.stringify({ nome: dados.nome.trim(), vai }));
    mostrarObrigado(dados.nome.trim(), vai);
  } catch (err) {
    erro.textContent = err.message || 'Sem conexão. Tente de novo.';
    pararMusica();
  } finally {
    btn.disabled = false; btn.textContent = '✨ Enviar confirmação';
  }
};

function mostrarObrigado(nome, foi) {
  form.hidden = true;
  $('#jaConfirmou').hidden = true;
  $('#obrigado').hidden = false;
  const primeiro = nome.split(' ')[0];
  let foto = $('#obrigado img');
  if (!foto) { foto = document.createElement('img'); foto.alt = 'Sua selfie'; $('#obrigadoTexto').after(foto); }
  foto.src = selfie;
  // fotinhas da família logo abaixo
  let familia = $('#obrigado .fotos-familia');
  if (!familia) { familia = document.createElement('div'); familia.className = 'fotos-familia'; foto.after(familia); }
  familia.replaceChildren(...(foi ? pessoasDaFoto().filter((p) => p.chave !== 'resp' && fotos[p.chave]) : []).map((p) => {
    const i = document.createElement('img'); i.src = fotos[p.chave]; i.alt = 'Foto de ' + (p.nome || p.curto); return i;
  }));
  if (foi) {
    $('#obrigadoTitulo').textContent = `Oba, ${primeiro}!`;
    $('#obrigadoTexto').textContent = `Sua presença está confirmada! ${festa.aniversariante} vai ficar muito feliz. Te esperamos no bosque encantado! 🏰`;
    $('#obrigado .grande-emoji').textContent = '🍎';
    tocarMusica();
    mostrarAnoes();
    confete();
  } else {
    $('#obrigadoTitulo').textContent = `Obrigado por avisar, ${primeiro}!`;
    $('#obrigadoTexto').textContent = `Que pena! Vamos sentir sua falta. ${festa.aniversariante} agradece o carinho 💙`;
    $('#obrigado .grande-emoji').textContent = '💙';
    esconderAnoes();
    sons.magia();
    confete(['💙', '🌸', '✨'], 25);
  }
  $('#confirmar').scrollIntoView({ behavior: 'smooth' });
}
$('#outra').onclick = () => {
  pararMusica();
  form.reset();
  vai = null; qtd.adultos = 1; qtd.criancas = 1;
  $('#adultos').textContent = 1; $('#criancas').textContent = 1;
  $('#listaAdultos').replaceChildren(); $('#listaCriancas').replaceChildren();
  atualizarNomes();
  document.querySelectorAll('.opcao').forEach((o) => o.setAttribute('aria-checked', 'false'));
  $('#blocoVai').classList.remove('oculto');
  selfie = null;
  fotos = {}; slotAtual = 'resp';
  fecharCamera();
  desenharPessoas();
  $('#fotoPrevia').hidden = true;
  $('#selfieVazio').hidden = false;
  $('#btnOutra').hidden = true;
  $('#btnFoto').hidden = true;
  $('#enfeites').hidden = true;
  $('#veredito').textContent = '';
  document.querySelector('.selfie-bloco').classList.remove('selfie-ok');
  $('#obrigado').hidden = true;
  form.hidden = false;
};

// Lembra quem já confirmou neste celular
(function () {
  try {
    const c = JSON.parse(localStorage.getItem('confirmacao'));
    if (c) {
      const a = $('#jaConfirmou');
      a.hidden = false;
      a.textContent = c.vai
        ? `✅ ${c.nome}, você já confirmou presença por este aparelho. Se quiser, pode confirmar outra família abaixo.`
        : `💙 ${c.nome}, você já avisou que não vai. Mudou de ideia? É só responder de novo!`;
    }
  } catch (e) {}
})();

carregarFesta();


// ================= MÚSICA "EU VOU" =================
const musica = $('#musica');
// iPhone/Safari só deixa tocar som e vídeo no MOMENTO do toque. Por isso a música e o vídeo
// começam já no toque em "Enviar" (antes da resposta do servidor), e não depois.
function destravarMusica() {
  musica.muted = false;
  musica.volume = 1;
  try { musica.currentTime = 0; } catch (e) {}
  musica.play().catch(() => {});
  // o vídeo fica "presente mas recolhido" (Safari não inicia vídeo escondido)
  const v = $('#videoAnoes'), caixa = $('#caixaAnoes');
  caixa.classList.add('recolhido');
  caixa.hidden = false;
  v.muted = true;
  v.play().catch(() => {});
}
function tocarMusica() {
  // se o toque já iniciou a música, só continua; senão tenta tocar agora
  if (musica.paused) { musica.muted = false; musica.play().catch(() => {}); }
  $('#pararMusica').hidden = false;
}
function pararMusica() {
  musica.pause();
  esconderAnoes();
  musica.muted = false;
  $('#pararMusica').hidden = true;
}
musica.addEventListener('ended', () => { $('#pararMusica').hidden = true; });
$('#pararMusica').onclick = pararMusica;

// ================= ABERTURA COM VÍDEO =================
const abertura = $('#abertura'), vAb = $('#videoAbertura');
function sairTelaCheia() {
  try { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); } catch (e) {}
}
function entrarTelaCheia() {
  // Android/computador: tela cheia de verdade e celular deitado. iPhone não deixa; lá o vídeo já ocupa a tela toda.
  try {
    const p = abertura.requestFullscreen?.({ navigationUI: 'hide' });
    p?.then(() => screen.orientation?.lock?.('landscape').catch(() => {})).catch(() => {});
  } catch (e) {}
}
// Depois do vídeo: se o celular estiver deitado, pede para virar de volta (em pé) para confirmar
const deitado = matchMedia('(orientation: landscape) and (pointer: coarse)');
function avisarVirar() { $('#avisoVirar').hidden = !deitado.matches; }
deitado.addEventListener?.('change', () => { if (!deitado.matches) $('#avisoVirar').hidden = true; });
$('#okVirar').onclick = () => { $('#avisoVirar').hidden = true; };
function fecharAbertura() {
  vAb.pause();
  $('#btnLigarSom').hidden = true;
  sairTelaCheia();
  try { screen.orientation?.unlock?.(); } catch (e) {}
  setTimeout(avisarVirar, 600);
  abertura.classList.add('saindo');
  document.body.classList.remove('abrindo');
  setTimeout(() => { abertura.hidden = true; abertura.classList.remove('saindo'); }, 800);
  confete(['✨', '⭐', '🍎', '👑'], 40);
}
// O botão "Pular" só aparece para quem já assistiu o convite inteiro uma vez neste aparelho
const jaViuConvite = () => localStorage.getItem('viuConvite') === '1';
// Com toque (comSom): começa do início, com som e em tela cheia
function tocarAbertura(comSom = true) {
  abertura.hidden = false;
  document.body.classList.add('abrindo');
  $('#aberturaConvite').hidden = true;
  vAb.hidden = false;
  $('#btnPular').hidden = !jaViuConvite();
  vAb.currentTime = 0;
  vAb.muted = !comSom;
  $('#btnLigarSom').hidden = comSom;
  if (comSom) entrarTelaCheia();
  return vAb.play().catch(() => {
    if (!comSom) throw new Error('sem autoplay');
    vAb.muted = true; $('#btnLigarSom').hidden = false;
    return vAb.play();
  }).catch((e) => { if (comSom) fecharAbertura(); else throw e; });
}
// vídeo começou sem som (regra dos navegadores): um toque liga o som e recomeça do início
function ligarSom() {
  if (!vAb.muted) return;
  tocarAbertura(true);
}
$('#btnLigarSom').onclick = (e) => { e.stopPropagation(); ligarSom(); };
vAb.addEventListener('click', ligarSom);
$('#btnAbrir').onclick = () => { sons.magia(); tocarAbertura(true); };
$('#btnPular').onclick = fecharAbertura;
vAb.addEventListener('ended', () => { localStorage.setItem('viuConvite', '1'); fecharAbertura(); });
vAb.addEventListener('error', () => { if (!abertura.hidden && !vAb.hidden) fecharAbertura(); });
$('#reverVideo').onclick = () => tocarAbertura(true);
// Link com ?direto pula a abertura (útil para quem já viu o vídeo)
if (new URLSearchParams(location.search).has('direto')) { abertura.hidden = true; document.body.classList.remove('abrindo'); }
else {
  // Assim que o link abre, o convite já começa a tocar (sem som até o primeiro toque).
  // Se o celular bloquear até isso (ex.: modo economia de bateria), fica a tela "Abrir o convite".
  tocarAbertura(false).catch(() => {
    vAb.hidden = true; $('#btnLigarSom').hidden = true; $('#btnPular').hidden = true;
    $('#aberturaConvite').hidden = false;
  });
}

// ================= MAGIA DA ABERTURA =================
(function () {
  const titulo = $('#aberturaTitulo'), magia = $('#magia');
  // separa as letras para cada uma entrar e dançar
  let i = 0;
  titulo.innerHTML = titulo.textContent.split(' ').map((p) =>
    '<span class="palavra">' + [...p].map((l) => {
      const d = (0.5 + i * 0.07).toFixed(2), o = (i++ * 0.12).toFixed(2);
      return `<span class="letra" style="animation-delay:${d}s,${(+d + 1 + +o).toFixed(2)}s,${o}s">${l}</span>`;
    }).join('') + '</span>').join(' ');

  const ativa = () => !abertura.hidden && !$('#aberturaConvite').hidden;
  const EMO = ['✨', '⭐', '💫', '🌟', '✨'];
  setInterval(() => {
    if (!ativa()) return;
    const f = document.createElement('span');
    f.className = 'faisca';
    f.textContent = EMO[Math.floor(Math.random() * EMO.length)];
    f.style.left = Math.random() * 96 + '%';
    f.style.top = Math.random() * 92 + '%';
    f.style.fontSize = 14 + Math.random() * 26 + 'px';
    magia.appendChild(f);
    setTimeout(() => f.remove(), 1700);
  }, 160);
  setInterval(() => {
    if (!ativa()) return;
    const p = document.createElement('span');
    p.className = 'poeira';
    const t = 4 + Math.random() * 9;
    p.style.width = p.style.height = t + 'px';
    p.style.left = Math.random() * 100 + '%';
    p.style.setProperty('--dx', (Math.random() * 120 - 60) + 'px');
    const dur = 4 + Math.random() * 4;
    p.style.animationDuration = dur + 's';
    magia.appendChild(p);
    setTimeout(() => p.remove(), dur * 1000);
  }, 110);
  // toque em qualquer lugar = explosão de brilhos
  abertura.addEventListener('pointerdown', (e) => {
    if (!ativa()) return;
    const r = abertura.getBoundingClientRect();
    for (let k = 0; k < 12; k++) {
      const s = document.createElement('span');
      s.className = 'explosao';
      s.textContent = EMO[k % EMO.length];
      s.style.left = e.clientX - r.left - 12 + 'px';
      s.style.top = e.clientY - r.top - 12 + 'px';
      const ang = (k / 12) * Math.PI * 2, dist = 60 + Math.random() * 60;
      s.style.setProperty('--dx', Math.cos(ang) * dist + 'px');
      s.style.setProperty('--dy', Math.sin(ang) * dist + 'px');
      magia.appendChild(s);
      setTimeout(() => s.remove(), 950);
    }
    nota(1568 + Math.random() * 600, 0.25, 'sine', 0.12);
  });
})();

// ================= NOMES DE CADA ADULTO E CRIANÇA =================
// Adultos: o 1º é quem responde ("Seu nome"); a partir do 2º aparece um campo para cada.
// Crianças: um campo para cada criança.
function ajustarCampos(caixa, total, inicio, rotulo, emoji, exemplo) {
  const atuais = caixa.querySelectorAll('.nome-pessoa');
  for (let i = atuais.length; i < total; i++) {
    const l = document.createElement('label');
    l.className = 'nome-pessoa';
    l.innerHTML = `<span>${emoji} ${rotulo(i + inicio)}</span>`;
    const inp = document.createElement('input');
    inp.maxlength = 60; inp.setAttribute('maxlength', '60');
    inp.placeholder = exemplo[i % exemplo.length];
    inp.autocomplete = 'off';
    l.appendChild(inp);
    caixa.appendChild(l);
    l.animate([{ opacity: 0, transform: 'translateY(-10px) scale(.95)' }, { opacity: 1, transform: 'none' }], { duration: 300, easing: 'ease-out' });
  }
  for (let i = atuais.length - 1; i >= total; i--) atuais[i].remove();
}
function atualizarNomes() {
  atualizarCampos();
  desenharPessoas();
}
function atualizarCampos() {
  ajustarCampos($('#listaAdultos'), Math.max(0, qtd.adultos - 1), 2,
    (n) => `Nome do ${n}º adulto`, '👩', ['Ex.: João Souza', 'Ex.: Ana Lima', 'Ex.: Carla Dias']);
  ajustarCampos($('#listaCriancas'), qtd.criancas, 1,
    (n) => `Nome da ${n}ª criança`, '🧒', ['Ex.: Pedro', 'Ex.: Lia', 'Ex.: Theo', 'Ex.: Sofia']);
}
function lerNomes(sel) {
  return [...document.querySelectorAll(sel + ' input')].map((i) => i.value.trim());
}
atualizarNomes();
// nome digitado aparece na faixa de fotos
form.addEventListener('input', (e) => {
  if (e.target.name === 'nome' || e.target.closest('.nomes-lista')) desenharPessoas();
});

// ================= RASTRO MÁGICO DO CURSOR =================
(function () {
  const cv = document.createElement('canvas');
  cv.className = 'rastro-magico';
  cv.setAttribute('aria-hidden', 'true');
  document.body.appendChild(cv);
  const c = cv.getContext('2d');
  // celular: menos partículas e sem brilho (sombra é pesada em aparelho simples)
  const toque = matchMedia('(pointer: coarse)').matches;
  const dpr = toque ? 1 : Math.min(2, window.devicePixelRatio || 1);
  function tamanho() { cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; c.setTransform(dpr, 0, 0, dpr, 0, 0); }
  tamanho(); addEventListener('resize', tamanho);

  const CORES = ['#ffd23f', '#fff3b0', '#ff7eb6', '#ffffff', '#c9a7ff', '#7fd6ff'];
  const parts = [];
  let ultimo = null, rodando = false;

  function estrela(x, y, r, rot) {
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const raio = i % 2 ? r * 0.42 : r, a = rot + (i * Math.PI) / 5;
      c.lineTo(x + Math.cos(a) * raio, y + Math.sin(a) * raio);
    }
    c.closePath(); c.fill();
  }
  function soltar(x, y, forca) {
    if (window.cameraAtiva) return;
    const n = Math.min(toque ? 3 : 6, 1 + Math.floor(forca / 6));
    for (let i = 0; i < n; i++) {
      parts.push({
        x: x + (Math.random() - 0.5) * 8, y: y + (Math.random() - 0.5) * 8,
        vx: (Math.random() - 0.5) * 1.6, vy: Math.random() * -1.2 - 0.2,
        r: 2 + Math.random() * (Math.random() < 0.3 ? 7 : 3),
        cor: CORES[Math.floor(Math.random() * CORES.length)],
        vida: 1, dec: 0.012 + Math.random() * 0.02,
        rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.2,
        tipo: Math.random() < 0.45 ? 'estrela' : 'ponto',
      });
    }
    if (parts.length > 450) parts.splice(0, parts.length - 450);
    if (!rodando) { rodando = true; requestAnimationFrame(desenhar); }
  }
  function desenhar() {
    c.clearRect(0, 0, innerWidth, innerHeight);
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.x += p.vx; p.y += p.vy; p.vy += 0.05; p.vx *= 0.98; p.rot += p.vr; p.vida -= p.dec;
      if (p.vida <= 0) { parts.splice(i, 1); continue; }
      c.globalAlpha = p.vida;
      c.fillStyle = p.cor;
      if (!toque) { c.shadowColor = p.cor; c.shadowBlur = 10; }
      if (p.tipo === 'estrela') estrela(p.x, p.y, p.r * (0.6 + p.vida * 0.6), p.rot);
      else { c.beginPath(); c.arc(p.x, p.y, p.r * 0.5 * p.vida + 0.6, 0, Math.PI * 2); c.fill(); }
    }
    c.globalAlpha = 1; c.shadowBlur = 0;
    if (parts.length) requestAnimationFrame(desenhar); else { rodando = false; c.clearRect(0, 0, innerWidth, innerHeight); }
  }
  addEventListener('pointermove', (e) => {
    const d = ultimo ? Math.hypot(e.clientX - ultimo.x, e.clientY - ultimo.y) : 10;
    // preenche o caminho quando o mouse anda rápido
    const passos = Math.min(5, Math.floor(d / 14));
    for (let k = 1; k <= passos && ultimo; k++) {
      soltar(ultimo.x + ((e.clientX - ultimo.x) * k) / (passos + 1), ultimo.y + ((e.clientY - ultimo.y) * k) / (passos + 1), 4);
    }
    soltar(e.clientX, e.clientY, d);
    ultimo = { x: e.clientX, y: e.clientY };
  }, { passive: true });
  addEventListener('pointerleave', () => { ultimo = null; });
  addEventListener('pointerdown', (e) => { for (let k = 0; k < 4; k++) soltar(e.clientX, e.clientY, 40); }, { passive: true });
})();

// ================= VÍDEO DOS ANÕES (junto com a música "Eu vou") =================
function mostrarAnoes() {
  const v = $('#videoAnoes');
  $('#obrigado .grande-emoji').hidden = true;
  $('#caixaAnoes').hidden = false;
  $('#caixaAnoes').classList.remove('recolhido');
  try { v.currentTime = 0; } catch (e) {}
  if (v.paused) v.play().catch(() => {});
}
function esconderAnoes() {
  $('#videoAnoes').pause();
  $('#caixaAnoes').hidden = true;
  $('#caixaAnoes').classList.remove('recolhido');
  $('#obrigado .grande-emoji').hidden = false;
}
// quando a música termina, o vídeo para junto
musica.addEventListener('ended', esconderAnoes);

// ================= MÚSICA DE FUNDO (o tempo todo) =================
// Toca baixinho em repetição. Dá uma pausa durante o vídeo da abertura e durante a música "Eu vou",
// e volta sozinha depois. O sininho 🔔 liga/desliga junto com os outros sons.
// Navegadores só deixam tocar som depois do primeiro toque na tela.
const fundoMus = $('#musicaFundo');
fundoMus.volume = 0.5;
let fundoLiberado = false;
function atualizarFundo() {
  const videoTocando = !vAb.hidden && !vAb.paused;
  const pode = fundoLiberado && somLigado && !document.hidden && musica.paused && !videoTocando;
  if (pode && fundoMus.paused) fundoMus.play().catch(() => {});
  else if (!pode && !fundoMus.paused) fundoMus.pause();
}
function liberarFundo() {
  if (fundoLiberado) return;
  fundoLiberado = true;
  // iPhone: o áudio precisa "tocar" uma vez dentro do toque para poder tocar depois sozinho
  if (fundoMus.paused) {
    fundoMus.muted = true;
    fundoMus.play().then(() => { fundoMus.pause(); fundoMus.muted = false; atualizarFundo(); })
      .catch(() => { fundoMus.muted = false; });
  }
  atualizarFundo();
}
addEventListener('pointerdown', liberarFundo, { capture: true });
addEventListener('keydown', liberarFundo, { capture: true });
['play', 'pause', 'ended'].forEach((ev) => { vAb.addEventListener(ev, atualizarFundo); musica.addEventListener(ev, atualizarFundo); });
document.addEventListener('visibilitychange', atualizarFundo);
btnSom.addEventListener('click', atualizarFundo);
