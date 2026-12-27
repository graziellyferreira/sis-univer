
/* ==========================================
   FACUL CONNECT - PORTAL ACADÊMICO
========================================== */

const menuPortal = [
  { id: 'inicio', nome: 'Início' },
  { id: 'grade', nome: 'Grade horária' },
  { id: 'notas', nome: 'Notas' }
];

// Adiciona as opções acadêmicas ao menu existente
const navPortal = document.querySelector('header nav');

menuPortal.slice(1).forEach(item => {
  if (!document.querySelector(`nav [data-v="${item.id}"]`)) {
    const botao = document.createElement('button');
    botao.dataset.v = item.id;
    botao.textContent = item.nome;
    botao.onclick = () => ir(item.id);
    navPortal.insertBefore(botao, navPortal.children[1]);
  }
});

// Painel inicial
telas.inicio = async function () {
  const resumo = await api('/api/resumo');

  const aulas = resumo.aulas_hoje || [];

  $('#app').innerHTML = `
    <section class="boas-vindas">
      <div>
        <span>AMBIENTE ACADÊMICO</span>
        <h1>Olá, ${esc(aluno.nome)}! </h1>
        <p>Bem-vindo ao seu portal universitário.</p>
      </div>
      <div class="matricula">
        <small>MATRÍCULA</small>
        <strong>${esc(aluno.ra)}</strong>
      </div>
    </section>

    <section class="indicadores">
      <article class="indicador">
        <span>Média geral</span>
        <strong>${resumo.media_geral ?? '--'}</strong>
        <small>Desempenho acadêmico</small>
      </article>

      <article class="indicador">
        <span>Total de faltas</span>
        <strong>${resumo.faltas}</strong>
        <small>Faltas registradas</small>
      </article>

      <article class="indicador">
        <span>Candidaturas</span>
        <strong>${resumo.candidaturas}</strong>
        <small>Vagas de estágio</small>
      </article>

      <article class="indicador">
        <span>Pedidos</span>
        <strong>${resumo.pedidos}</strong>
        <small>Pedidos na cantina</small>
      </article>
    </section>

    <section class="painel-grid">
      <article class="card painel-card">
        <h2>Aulas de hoje</h2>
        ${
          aulas.length
            ? aulas.map(a => `
              <div class="aula">
                <div>
                  <strong>${esc(a.disciplina)}</strong>
                  <small>${a.inicio} até ${a.fim}</small>
                </div>
              </div>
            `).join('')
            : '<p class="vazio">Não há aulas programadas para hoje.</p>'
        }
      </article>

      <article class="card painel-card">
        <h2>Avisos da faculdade</h2>
        ${resumo.avisos.map(a => `
          <div class="aviso-portal">
            <span>●</span>
            <p>${esc(a)}</p>
          </div>
        `).join('')}
      </article>
    </section>

    <section class="atalhos">
      <h2>Acesso rápido</h2>
      <div class="atalhos-grid">
        <button onclick="ir('grade')">Grade horária</button>
        <button onclick="ir('notas')">Minhas notas</button>
        <button onclick="ir('professores')">Professores</button>
        <button onclick="ir('disciplinas')">Disciplinas</button>
        <button onclick="ir('estagios')">Estágios</button>
        <button onclick="ir('cantina')">Cantina</button>
      </div>
    </section>
  `;
};

// Grade horária
telas.grade = async function () {
  const grade = await api('/api/grade');

  $('#app').innerHTML = `
    <section class="titulo-pagina">
      <span>ORGANIZAÇÃO ACADÊMICA</span>
      <h1>Grade horária</h1>
      <p>Confira sua programação semanal de aulas.</p>
    </section>

    <div class="grade-semanal">
      ${grade.map(dia => `
        <article class="card dia-card">
          <h3>${esc(dia.dia)}</h3>
          ${dia.aulas.map(a => `
            <div class="horario-aula">
              <strong>${esc(a.disciplina)}</strong>
              <span>${a.inicio} – ${a.fim}</span>
            </div>
          `).join('')}
        </article>
      `).join('')}
    </div>
  `;
};

// Notas
telas.notas = async function () {
  const notas = await api('/api/notas');

  const media = notas.length
    ? (notas.reduce((s, n) => s + n.media, 0) / notas.length).toFixed(1)
    : '--';

  $('#app').innerHTML = `
    <section class="titulo-pagina">
      <span>DESEMPENHO ACADÊMICO</span>
      <h1>Minhas notas</h1>
      <p>Acompanhe suas avaliações e resultados.</p>
    </section>

    <div class="card media-geral">
      <span>Média geral</span>
      <strong>${media}</strong>
    </div>

    <div class="card tabela-notas">
      <div class="linha-nota cabecalho-nota">
        <strong>Disciplina</strong>
        <strong>AV1</strong>
        <strong>AV2</strong>
        <strong>Média</strong>
        <strong>Situação</strong>
      </div>

      ${notas.map(n => `
        <div class="linha-nota">
          <span>${esc(n.disciplina)}</span>
          <span>${n.av1.toFixed(1)}</span>
          <span>${n.av2.toFixed(1)}</span>
          <strong>${n.media.toFixed(1)}</strong>
          <span class="${n.situacao === 'Aprovado' ? 'aprovado' : 'recuperacao'}">
            ${esc(n.situacao)}
          </span>
        </div>
      `).join('')}

      ${notas.length ? '' : '<p class="vazio">Nenhuma nota cadastrada.</p>'}
    </div>
  `;
};
