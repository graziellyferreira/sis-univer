const $ = s => document.querySelector(s);
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const brl = n => n.toLocaleString('pt-BR', {style:'currency', currency:'BRL'});
const logo = 'Facul<b>Connect</b>';
let aluno = null, carrinho = {}, lanches = [];

async function api(url, corpo) {
  const o = {credentials: 'same-origin'};
  if (corpo !== undefined) { o.method = 'POST'; o.headers = {'Content-Type': 'application/json'}; o.body = JSON.stringify(corpo); }
  const r = await fetch(url, o);
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.erro || 'Algo deu errado. Tente novamente.');
  return d;
}
function aviso(msg, erro) {
  const a = $('#aviso'); a.textContent = msg; a.className = erro ? 'erro' : ''; a.hidden = false;
  clearTimeout(aviso.t); aviso.t = setTimeout(() => a.hidden = true, 3500);
}

/* ---------- login e cadastro ---------- */
function telaLogin() {
  $('#topo').hidden = true;
  let modo = 'entrar';
  $('#app').innerHTML = `<section class="card auth">
    <div class="logo" style="font-size:1.8rem">${logo}</div>
    <p class="sub">Grade, professores, estágios e cantina em um só lugar.</p>
    <div class="abas"><button class="on" data-m="entrar">Entrar</button><button data-m="cadastrar">Criar conta</button></div>
    <form id="f">
      <input id="nome" placeholder="Seu nome" autocomplete="name" hidden>
      <input id="email" type="email" placeholder="E-mail" autocomplete="email" required>
      <input id="senha" type="password" placeholder="Senha (mínimo 8 caracteres)" minlength="8" autocomplete="current-password" required>
      <button class="pri" id="ok">Entrar</button>
    </form></section>`;
  document.querySelectorAll('.abas button').forEach(b => b.onclick = () => {
    modo = b.dataset.m;
    document.querySelectorAll('.abas button').forEach(x => x.classList.toggle('on', x === b));
    $('#nome').hidden = modo === 'entrar'; $('#nome').required = modo === 'cadastrar';
    $('#ok').textContent = modo === 'entrar' ? 'Entrar' : 'Criar conta';
  });
  $('#f').onsubmit = async e => {
    e.preventDefault(); $('#ok').disabled = true;
    try {
      const corpo = {email: $('#email').value, senha: $('#senha').value};
      if (modo === 'cadastrar') corpo.nome = $('#nome').value;
      aluno = await api(modo === 'entrar' ? '/api/login' : '/api/cadastro', corpo);
      telaApp();
    } catch (err) { aviso(err.message, true); }
    $('#ok').disabled = false;
  };
}

/* ---------- área do aluno ---------- */
function telaApp() { $('#topo').hidden = false; ir('inicio'); }
function ir(v) {
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  telas[v]().catch(e => aviso(e.message, true));
}
document.querySelectorAll('nav button').forEach(b => b.onclick = () => ir(b.dataset.v));
$('#sair').onclick = async () => { await api('/api/logout', {}); aluno = null; carrinho = {}; telaLogin(); };

const telas = {
  async inicio() {
    $('#app').innerHTML = `<div class="carteirinha"><small>Carteirinha do aluno</small>
      <div class="nome">${esc(aluno.nome)}</div><small>${esc(aluno.email)}</small>
      <div style="margin-top:1rem"><small>Matrícula</small></div><div class="ra">${esc(aluno.ra)}</div></div>
      <p class="vazio">Use o menu acima para ver professores, disciplinas, vagas de estágio e fazer o pedido na cantina.</p>`;
  },

  async professores() {
    const l = await api('/api/professores');
    $('#app').innerHTML = `<h2>Professores</h2><div class="card lista">${l.map(p =>
      `<div><div><strong>${esc(p.nome)}</strong><div class="d">${esc(p.disciplina)}</div></div>
       <div class="d" style="text-align:right">${esc(p.telefone)}<br>${esc(p.email)}</div></div>`).join('')}</div>`;
  },

  async disciplinas() {
    $('#app').innerHTML = `<h2>Disciplinas</h2><select id="sem" aria-label="Semestre">
      ${[1,2,3,4,5].map(n => `<option value="${n}">${n}º semestre</option>`).join('')}</select><div id="ds" class="card lista"></div>`;
    const carregar = async () => {
      const l = await api('/api/disciplinas?semestre=' + $('#sem').value);
      $('#ds').innerHTML = l.map(d => `<div>${esc(d.nome)}</div>`).join('');
    };
    $('#sem').onchange = () => carregar().catch(e => aviso(e.message, true));
    await carregar();
  },

  async estagios() {
    const l = await api('/api/estagios');
    $('#app').innerHTML = `<h2>Vagas de estágio</h2><div class="grade">${l.map(e => `<article class="card">
      <strong>${esc(e.empresa)}</strong><div class="d vazio">${esc(e.titulo)}</div>
      <p class="preco">${brl(e.salario)} por mês</p>
      <p class="vazio" style="font-size:.9rem">${e.beneficios.map(esc).join(', ')}</p>
      <button class="pri peq" data-id="${e.id}">Candidatar-se</button></article>`).join('')}</div>`;
    $('#app').onclick = async ev => {
      const b = ev.target.closest('button[data-id]'); if (!b) return;
      try { aviso((await api('/api/candidaturas', {estagio_id: +b.dataset.id})).mensagem); }
      catch (err) { aviso(err.message, true); }
    };
  },

  async cantina() {
    if (!lanches.length) lanches = await api('/api/lanches');
    const desenhar = () => {
      const itens = Object.entries(carrinho).filter(([, q]) => q > 0);
      const total = itens.reduce((s, [id, q]) => s + lanches.find(l => l.id == id).preco * q, 0);
      const qtd = itens.reduce((s, [, q]) => s + q, 0);
      $('#app').innerHTML = `<h2>Cantina</h2><div class="card lista">${lanches.map(l => `<div>
        <div><strong>${esc(l.nome)}</strong><div class="d">${esc(l.ingredientes)}</div></div>
        <div class="qtd"><span class="preco">${brl(l.preco)}</span>
          <button data-id="${l.id}" data-d="-1" aria-label="Tirar ${esc(l.nome)}">−</button>
          <span>${carrinho[l.id] || 0}</span>
          <button data-id="${l.id}" data-d="1" aria-label="Adicionar ${esc(l.nome)}">+</button></div></div>`).join('')}</div>
        <div class="resumo"><span>${qtd} ${qtd === 1 ? 'item' : 'itens'} · <strong>${brl(total)}</strong></span>
        <button class="pri" id="pedir" ${qtd ? '' : 'disabled'}>Fazer pedido</button></div>`;
    };
    desenhar();
    $('#app').onclick = async ev => {
      const b = ev.target.closest('button[data-d]');
      if (b) { const id = b.dataset.id; carrinho[id] = Math.min(20, Math.max(0, (carrinho[id] || 0) + +b.dataset.d)); const y = scrollY; desenhar(); scrollTo(0, y); return; }
      if (ev.target.id === 'pedir') {
        const itens = Object.entries(carrinho).filter(([, q]) => q > 0).map(([id, q]) => ({lanche_id: +id, quantidade: q}));
        try {
          const p = await api('/api/pedidos', {itens});
          carrinho = {};
          $('#app').innerHTML = `<div class="card sucesso"><h2>Pedido confirmado</h2>
            <p>Número para retirada: <strong style="font-size:1.8rem;color:var(--azul)">${p.numero_retirada}</strong></p>
            <p>Total: ${brl(p.total)}. Seu pedido está sendo preparado.</p>
            <button class="pri peq" onclick="ir('cantina')">Fazer outro pedido</button></div>`;
        } catch (err) { aviso(err.message, true); }
      }
    };
  }
};

(async () => { try { aluno = await api('/api/eu'); telaApp(); } catch { telaLogin(); } })();
