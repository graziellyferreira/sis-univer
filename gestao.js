/* Meus pedidos (aluno) e gestão (administrador) */
const btPedidos = document.createElement('button');
btPedidos.dataset.v = 'pedidos';
btPedidos.textContent = 'Meus pedidos';
btPedidos.onclick = () => ir('pedidos');
document.querySelector('header nav').appendChild(btPedidos);

telas.pedidos = async function () {
  const lista = await api('/api/pedidos');
  const data = d => new Date(d).toLocaleString('pt-BR', {timeZone: 'UTC', dateStyle: 'short', timeStyle: 'short'});
  $('#app').innerHTML = `<h2 id="meus-pedidos">Meus pedidos</h2>${lista.map((p, n) => `
    <article class="card" style="margin-bottom:.7rem">
      <strong>Retirada ${esc(p.numero_retirada)}</strong> <span class="selo ok">${esc(p.status)}</span>
      <p>${p.itens.map(i => `${i.quantidade}x ${esc(i.nome)}`).join(', ')}</p>
      <p class="vazio">${data(p.criado_em)} · ${brl(Number(p.total))}</p>
      <button class="pri peq" data-repetir="${n}">Pedir novamente</button></article>`).join('')
    || '<p class="vazio">Você ainda não fez pedidos.</p>'}`;

  document.querySelectorAll('[data-repetir]').forEach(b => b.onclick = async () => {
    lanches = await api('/api/lanches');
    carrinho = {};
    lista[b.dataset.repetir].itens.forEach(i => {
      const l = lanches.find(x => x.nome === i.nome);
      if (l) carrinho[l.id] = i.quantidade;
    });
    ir('cantina');
  });
};

// atualiza o status a cada 15 segundos enquanto a tela está aberta
setInterval(() => {
  if ($('#meus-pedidos') && !$('#topo').hidden) telas.pedidos().catch(() => {});
}, 15000);

const AREAS = {
  professores: ['nome', 'disciplina', 'telefone', 'email'],
  disciplinas: ['nome', 'semestre'],
  estagios: ['titulo', 'empresa', 'salario']
};
const painelCantina = painelAdm;

function menuAdm() {
  const m = document.createElement('div');
  m.className = 'atalhos';
  m.style.cssText = 'display:flex;margin-bottom:1rem';
  [['cantina', 'Cantina'], ['professores', 'Professores'], ['disciplinas', 'Disciplinas'],
   ['estagios', 'Estágios'], ['alunos', 'Alunos']].forEach(([id, nome]) => {
    const b = document.createElement('button');
    b.textContent = nome;
    b.onclick = () => (id === 'cantina' ? painelAdm() : id === 'alunos' ? telaAlunos() : telaCadastro(id))
      .catch(e => aviso(e.message, true));
    m.appendChild(b);
  });
  $('#app').prepend(m);
}

painelAdm = async function () { await painelCantina(); menuAdm(); };

async function telaCadastro(area) {
  const lista = await api('/api/adm/cadastro/' + area);
  const linha = r => `<form class="card" data-id="${r.id || ''}" style="margin-bottom:.7rem">
    ${AREAS[area].map(c => `<input name="${c}" placeholder="${c}" value="${esc(r[c])}" required>`).join('')}
    <button class="pri peq">${r.id ? 'Salvar' : 'Adicionar'}</button></form>`;
  $('#app').innerHTML = `<h2>Novo cadastro: ${area}</h2>${linha({})}
    <h2 style="margin-top:2rem">Já cadastrados</h2>${lista.map(linha).join('')}`;
  menuAdm();
  document.querySelectorAll('form[data-id]').forEach(f => f.onsubmit = async ev => {
    ev.preventDefault();
    try {
      await api('/api/adm/cadastro/' + area, {...Object.fromEntries(new FormData(f)), id: +f.dataset.id || null});
      await telaCadastro(area);
      aviso('Salvo.');
    } catch (e) { aviso(e.message, true); }
  });
}

async function telaAlunos() {
  const lista = await api('/api/adm/alunos');
  $('#app').innerHTML = `<h2>Alunos</h2><div class="card lista">${lista.map(a => `
    <div><div><strong>${esc(a.nome)}</strong><div class="d">${esc(a.ra)} · ${esc(a.email)}</div></div>
      <button class="pri peq" data-u="${a.id}" data-ativo="${a.ativo ? 0 : 1}">${a.ativo ? 'Bloquear' : 'Liberar'}</button></div>`).join('')}</div>`;
  menuAdm();
  document.querySelectorAll('[data-u]').forEach(b => b.onclick = async () => {
    try { await api('/api/adm/alunos/' + b.dataset.u, {ativo: +b.dataset.ativo}); await telaAlunos(); }
    catch (e) { aviso(e.message, true); }
  });
}

/* Disciplinas de cada professor */
const menuAdmBase = menuAdm;
menuAdm = function () {
  menuAdmBase();
  const b = document.createElement('button');
  b.textContent = 'Disciplinas do professor';
  b.onclick = () => telaVinculos().catch(e => aviso(e.message, true));
  $('#app').firstElementChild.appendChild(b);
};

async function telaVinculos(escolhido) {
  const d = await api('/api/adm/vinculos');
  $('#app').innerHTML = `<h2>Disciplinas do professor</h2>
    <select id="prof" aria-label="Professor">${d.professores.map(p =>
      `<option value="${p.id}" ${p.id == escolhido ? 'selected' : ''}>${esc(p.nome)}</option>`).join('')}</select>
    <div class="card" id="materias"></div><button class="pri" id="gravar" style="margin-top:1rem">Salvar</button>`;
  menuAdm();
  const marcar = () => {
    $('#materias').innerHTML = d.disciplinas.map(m => `<label style="display:block;padding:.3rem 0">
      <input type="checkbox" value="${m.id}" style="width:auto;margin:0 .5rem 0 0" ${d.vinculos.some(v =>
        v.professor_id == $('#prof').value && v.disciplina_id === m.id) ? 'checked' : ''}>
      ${esc(m.nome)} (${m.semestre}º semestre)</label>`).join('');
  };
  $('#prof').onchange = marcar;
  marcar();
  $('#gravar').onclick = async () => {
    const id = $('#prof').value;
    const disciplinas = [...document.querySelectorAll('#materias input:checked')].map(c => +c.value);
    try { await api('/api/adm/vinculos/' + id, {disciplinas}); await telaVinculos(id); aviso('Salvo.'); }
    catch (e) { aviso(e.message, true); }
  };
}

/* Status dos pedidos dentro da Cantina */
let pedidosCantina = null;

function pintarPedidos() {
  const naCantina = !$('#topo').hidden && aluno?.perfil === 'aluno'
    && $('nav button[data-v="cantina"]').classList.contains('on') && $('#app h2');
  if (!naCantina) return;
  let s = $('#status-cantina');
  const nova = !s;
  if (nova) { s = document.createElement('section'); s.id = 'status-cantina'; $('#app').appendChild(s); }
  s.innerHTML = `<h2 style="margin-top:2rem">Status dos meus pedidos</h2>` + (!pedidosCantina
    ? '<p class="vazio">Carregando...</p>'
    : `<div class="card lista">${pedidosCantina.map(p => `<div><div><strong>Retirada ${esc(p.numero_retirada)}</strong>
        <div class="d">${p.itens.map(i => `${i.quantidade}x ${esc(i.nome)}`).join(', ')}</div></div>
        <span class="selo ok">${esc(p.status)}</span></div>`).join('')
      || '<p class="vazio">Você ainda não fez pedidos.</p>'}</div>`);
  if (nova) buscarPedidos();
}

async function buscarPedidos() {
  if (!$('#status-cantina')) return;
  try { pedidosCantina = await api('/api/pedidos'); pintarPedidos(); }
  catch (e) { aviso(e.message, true); }
}

new MutationObserver(() => { if (!$('#status-cantina')) pintarPedidos(); })
  .observe($('#app'), {childList: true});
setInterval(buscarPedidos, 10000);
$('#sair').addEventListener('click', () => pedidosCantina = null);

/* Notas, faltas e candidaturas */
const menuAdmVinculos = menuAdm;
menuAdm = function () {
  menuAdmVinculos();
  [['Notas e faltas', telaNotasAdm], ['Candidaturas', telaCandidaturasAdm]].forEach(([nome, tela]) => {
    const b = document.createElement('button');
    b.textContent = nome;
    b.onclick = () => tela().catch(e => aviso(e.message, true));
    $('#app').firstElementChild.appendChild(b);
  });
};

async function telaNotasAdm() {
  const d = await api('/api/adm/notas');
  const opcoes = (l, texto) => l.map(x => `<option value="${x.id}">${esc(texto(x))}</option>`).join('');
  $('#app').innerHTML = `<h2>Notas e faltas</h2><form class="card" id="fn">
    <label>Aluno<select name="aluno_id">${opcoes(d.alunos, a => `${a.nome} - ${a.ra}`)}</select></label>
    <label>Disciplina<select name="disciplina_id">${opcoes(d.disciplinas, m => `${m.nome} (${m.semestre}º)`)}</select></label>
    <label>AV1<input name="av1" inputmode="decimal" required></label>
    <label>AV2<input name="av2" inputmode="decimal" required></label>
    <label>Faltas<input name="faltas" type="number" min="0" required></label>
    <button class="pri">Salvar</button></form>`;
  menuAdm();
  const f = $('#fn');
  const preencher = () => {
    const n = d.notas.find(x => x.aluno_id == f.aluno_id.value && x.disciplina_id == f.disciplina_id.value);
    ['av1', 'av2', 'faltas'].forEach(c => f[c].value = n ? n[c] : '');
  };
  f.aluno_id.onchange = f.disciplina_id.onchange = preencher;
  preencher();
  f.onsubmit = async ev => {
    ev.preventDefault();
    const dados = Object.fromEntries(new FormData(f));
    try {
      await api('/api/adm/notas', dados);
      d.notas = (await api('/api/adm/notas')).notas;
      aviso('Salvo.');
    } catch (e) { aviso(e.message, true); }
  };
}

async function telaCandidaturasAdm() {
  const l = await api('/api/adm/candidaturas');
  $('#app').innerHTML = `<h2>Candidaturas</h2><div class="card lista">${l.map(c =>
    `<div><strong>${esc(c.aluno)}</strong><span class="d">${esc(c.titulo)} · ${esc(c.empresa)}</span></div>`).join('')
    || '<p class="vazio">Nenhuma candidatura.</p>'}</div>`;
  menuAdm();
}

/* Quadros da página inicial e status das candidaturas */
const inicioBase = telas.inicio;
telas.inicio = async function () {
  await inicioBase();
  document.querySelectorAll('.indicador').forEach(c => {
    const nome = c.querySelector('span').textContent.trim();
    const destino = {Pedidos: 'pedidos', Candidaturas: 'candidaturas'}[nome];
    if (!destino) return;
    c.style.cursor = 'pointer';
    c.tabIndex = 0;
    c.setAttribute('role', 'button');
    c.onclick = () => ir(destino);
    c.onkeydown = e => { if (e.key === 'Enter') ir(destino); };
  });
};

telas.candidaturas = async function () {
  const l = await api('/api/minhas-candidaturas');
  $('#app').innerHTML = `<h2>Minhas candidaturas</h2><div class="card lista">${l.map(c =>
    `<div><div><strong>${esc(c.titulo)}</strong><div class="d">${esc(c.empresa)}</div></div>
     <span class="selo ok">${esc(c.status)}</span></div>`).join('')
    || '<p class="vazio">Você ainda não se candidatou.</p>'}</div>`;
};

telaCandidaturasAdm = async function () {
  const l = await api('/api/adm/candidaturas-status');
  $('#app').innerHTML = `<h2>Candidaturas</h2><div class="card lista">${l.map(c =>
    `<div><div><strong>${esc(c.aluno)}</strong><div class="d">${esc(c.titulo)} · ${esc(c.empresa)}</div></div>
     <select data-c="${c.id}" style="width:auto;margin:0">${['Em análise', 'Aprovada', 'Recusada'].map(s =>
       `<option ${s === c.status ? 'selected' : ''}>${s}</option>`).join('')}</select></div>`).join('')
    || '<p class="vazio">Nenhuma candidatura.</p>'}</div>`;
  menuAdm();
  document.querySelectorAll('[data-c]').forEach(s => s.onchange = async () => {
    try { await api('/api/adm/candidaturas-status/' + s.dataset.c, {status: s.value}); aviso('Salvo.'); }
    catch (e) { aviso(e.message, true); }
  });
};

/* Cores por situação */
function colorirSituacoes() {
  const cores = {aprovado: 'verde', aprovada: 'verde', entregue: 'verde', pronto: 'azul',
    preparando: 'amarelo', 'em análise': 'amarelo', 'recuperação': 'amarelo',
    reprovado: 'vermelho', recusada: 'vermelho', cancelado: 'vermelho'};
  document.querySelectorAll('.selo, .aprovado, .recuperacao').forEach(e => {
    const cor = cores[e.textContent.trim().toLowerCase()];
    if (cor) e.dataset.cor = cor;
  });
}
new MutationObserver(colorirSituacoes).observe(document.querySelector('#app'), {childList: true, subtree: true});

/* Área do professor: notas e faltas */
const telaAppSemProfessor = telaApp;
telaApp = async function () {
  await telaAppSemProfessor();
  if (aluno.perfil === 'professor') telaProfessor().catch(e => aviso(e.message, true));
};

async function telaProfessor() {
  const d = await api('/api/professor/notas');
  if (!d.disciplinas.length) {
    $('#app').innerHTML = `<h2>Área do professor</h2>
      <div class="card">Nenhuma disciplina vinculada. O administrador faz essa ligação.</div>`;
    return;
  }
  const opcoes = (l, texto) => l.map(x => `<option value="${x.id}">${esc(texto(x))}</option>`).join('');
  $('#app').innerHTML = `<h2>Área do professor</h2><form class="card" id="fp">
    <label>Disciplina<select name="disciplina_id">${opcoes(d.disciplinas, m => `${m.nome} (${m.semestre}º)`)}</select></label>
    <label>Aluno<select name="aluno_id">${opcoes(d.alunos, a => `${a.nome} - ${a.ra}`)}</select></label>
    <label>AV1<input name="av1" inputmode="decimal" required></label>
    <label>AV2<input name="av2" inputmode="decimal" required></label>
    <label>Faltas<input name="faltas" type="number" min="0" required></label>
    <button class="pri">Salvar</button></form>`;
  const f = $('#fp');
  const preencher = () => {
    const n = d.notas.find(x => x.aluno_id == f.aluno_id.value && x.disciplina_id == f.disciplina_id.value);
    ['av1', 'av2', 'faltas'].forEach(c => f[c].value = n ? n[c] : '');
  };
  f.aluno_id.onchange = f.disciplina_id.onchange = preencher;
  preencher();
  f.onsubmit = async ev => {
    ev.preventDefault();
    try {
      await api('/api/professor/notas', Object.fromEntries(new FormData(f)));
      d.notas = (await api('/api/professor/notas')).notas;
      aviso('Salvo.');
    } catch (e) { aviso(e.message, true); }
  };
}
