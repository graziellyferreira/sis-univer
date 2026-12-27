/* Painel do administrador */
const telaAppPerfis = telaApp;

telaApp = async function () {
  await telaAppPerfis();
  if (aluno.perfil === 'adm') painelAdm().catch(e => aviso(e.message, true));
};

async function painelAdm() {
  const [dados, cardapio] = await Promise.all([api('/api/adm/pedidos'), api('/api/lanches')]);
  const linha = l => `<form class="card lanche" data-id="${l.id || ''}" style="margin-bottom:.7rem">
    <input name="nome" value="${esc(l.nome)}" placeholder="Nome do lanche" required>
    <input name="preco" value="${esc(l.preco)}" placeholder="Preço" inputmode="decimal" required>
    <input name="ingredientes" value="${esc(l.ingredientes)}" placeholder="Ingredientes">
    <button class="pri peq">${l.id ? 'Salvar' : 'Adicionar'}</button></form>`;

  $('#app').innerHTML = `<h2>Pedidos da cantina</h2><div class="card lista">${dados.pedidos.map(p => `
    <div><div><strong>${esc(p.numero_retirada)} · ${esc(p.aluno)}</strong>
      <div class="d">${p.itens.map(i => `${i.quantidade}x ${esc(i.nome)}`).join(', ')} · ${brl(Number(p.total))}</div></div>
      <select data-pedido="${p.id}" style="width:auto;margin:0">${dados.status.map(s =>
        `<option ${s === p.status ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></div>`).join('')
    || '<p class="vazio">Nenhum pedido ainda.</p>'}</div>
    <h2 style="margin-top:2rem">Novo lanche</h2>${linha({})}
    <h2 style="margin-top:2rem">Cardápio</h2>${cardapio.map(linha).join('')}`;

  document.querySelectorAll('select[data-pedido]').forEach(s => s.onchange = async () => {
    try { await api('/api/adm/pedidos/' + s.dataset.pedido, {status: s.value}); aviso('Status atualizado.'); }
    catch (e) { aviso(e.message, true); }
  });
  document.querySelectorAll('form.lanche').forEach(f => f.onsubmit = async ev => {
    ev.preventDefault();
    try {
      await api('/api/adm/lanches', {...Object.fromEntries(new FormData(f)), id: +f.dataset.id || null});
      lanches = [];
      await painelAdm();
      aviso('Cardápio salvo.');
    } catch (e) { aviso(e.message, true); }
  });
}
