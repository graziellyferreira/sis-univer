/* Telas por perfil e seletor exclusivo da dona */
const telaAppAluno = telaApp;

telaApp = async function () {
  // o login não devolve a matrícula, então busca os dados completos
  if (aluno.perfil === 'aluno' && !aluno.ra) aluno = await api('/api/eu');
  const perfil = aluno.perfil;
  document.querySelector('#seletor-perfil')?.remove();
  document.querySelectorAll('header nav button')
    .forEach(b => b.hidden = perfil !== 'aluno');

  try {
    if ((await api('/api/dona')).dona) criarSeletor(perfil);

    if (perfil === 'aluno') return telaAppAluno();

    $('#topo').hidden = false;
    if (perfil === 'professor') {
      const l = await api('/api/professor/disciplinas');
      $('#app').innerHTML = `<h2>Área do professor</h2><div class="card lista">
        ${l.map(d => `<div>${esc(d.nome)}<span class="d">${d.semestre}º semestre</span></div>`).join('')
          || '<p class="vazio">Nenhuma disciplina vinculada.</p>'}</div>`;
    } else {
      $('#app').innerHTML = `<h2>Administração</h2>
        <div class="card">O painel de pedidos e cardápio é o próximo passo.</div>`;
    }
  } catch (e) { aviso(e.message, true); }
};

function criarSeletor(atual) {
  const s = document.createElement('select');
  s.id = 'seletor-perfil';
  s.setAttribute('aria-label', 'Trocar perfil');
  s.style.cssText = 'width:auto;margin:0';
  s.innerHTML = [['aluno', 'Aluno'], ['professor', 'Professor'], ['adm', 'Administrador']]
    .map(([v, n]) => `<option value="${v}" ${v === atual ? 'selected' : ''}>${n}</option>`).join('');
  s.onchange = async () => {
    try { await api('/api/perfil', {perfil: s.value}); location.reload(); }
    catch (e) { aviso(e.message, true); s.value = atual; }
  };
  $('#topo').insertBefore(s, $('#sair'));
}
