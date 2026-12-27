/* DEMONSTRAÇÃO: imita o servidor com dados de exemplo, só neste navegador */
const inicial = {
  logado: false, perfil: 'aluno',
  professores: [{id: 1, nome: 'Ana Souza', disciplina: 'Banco de Dados', telefone: '(11) 0000-0000', email: 'ana@exemplo.com'}],
  disciplinas: [{id: 1, nome: 'Banco de Dados', semestre: 1}, {id: 2, nome: 'Algoritmos', semestre: 1}],
  estagios: [{id: 1, titulo: 'Estágio em TI', empresa: 'Empresa Exemplo', salario: 1500, beneficios: ['Vale-transporte']}],
  lanches: [{id: 1, nome: 'Bolo', preco: 8, ingredientes: 'Chocolate'}, {id: 2, nome: 'Suco', preco: 6, ingredientes: 'Laranja'}],
  alunos: [{id: 1, nome: 'Maria Exemplo', ra: 2026001, email: 'demo@exemplo.com', ativo: 1}],
  notas: [{aluno_id: 1, disciplina_id: 1, av1: 8, av2: 9, faltas: 2}, {aluno_id: 1, disciplina_id: 2, av1: 5, av2: 6, faltas: 4}],
  vinculos: [{professor_id: 1, disciplina_id: 1}], pedidos: [], candidaturas: []
};
let banco;
try { banco = JSON.parse(localStorage.getItem('demo')) || structuredClone(inicial); }
catch { banco = structuredClone(inicial); }
const guardar = () => { try { localStorage.setItem('demo', JSON.stringify(banco)); } catch {} };
const eu = () => ({...banco.alunos[0], perfil: banco.perfil});
const achar = (lista, id) => lista.find(x => x.id == id);
const minhas = () => banco.disciplinas.filter(d => banco.vinculos.some(v => v.disciplina_id === d.id && v.professor_id === 1));
const notasAluno = () => banco.notas.filter(n => n.aluno_id === 1).map(n => {
  const media = (n.av1 + n.av2) / 2;
  return {...n, media, disciplina: achar(banco.disciplinas, n.disciplina_id).nome, situacao: media >= 6 ? 'Aprovado' : 'Recuperação'};
});
const candidaturas = () => banco.candidaturas.map(c => ({...achar(banco.estagios, c.estagio_id), ...c, aluno: banco.alunos[0].nome}));

function salvarItem(lista, d) {
  const atual = achar(lista, d.id);
  if (atual) Object.assign(atual, d, {id: atual.id});
  else lista.push({...d, id: Date.now()});
}
function salvarNota(d) {
  const n = {aluno_id: +d.aluno_id, disciplina_id: +d.disciplina_id, av1: +String(d.av1).replace(',', '.'),
    av2: +String(d.av2).replace(',', '.'), faltas: +d.faltas};
  if (![n.av1, n.av2].every(v => v >= 0 && v <= 10)) throw new Error('Notas vão de 0 a 10.');
  banco.notas = banco.notas.filter(x => !(x.aluno_id === n.aluno_id && x.disciplina_id === n.disciplina_id)).concat(n);
}

function responder(url, d) {
  const [caminho, query] = url.replace('/api/', '').split('?');
  const partes = caminho.split('/'), id = +partes.at(-1);
  if (caminho === 'eu') return eu();
  if (caminho === 'login' || caminho === 'cadastro') {
    banco.logado = true; banco.perfil = 'aluno';
    if (d.nome) banco.alunos[0].nome = d.nome;
    return eu();
  }
  if (caminho === 'logout') { banco.logado = false; return {}; }
  if (caminho === 'dona') return {dona: true};
  if (caminho === 'perfil') { banco.perfil = d.perfil; return {}; }
  if (caminho === 'disciplinas') return banco.disciplinas.filter(x => x.semestre == query.split('=')[1]);
  if (['professores', 'estagios', 'lanches'].includes(caminho)) return banco[caminho];
  if (caminho === 'grade') return ['Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira']
    .map(dia => ({dia, aulas: banco.disciplinas.slice(0, 2).map((m, i) => ({disciplina: m.nome, inicio: ['18:00', '19:30'][i], fim: ['19:30', '21:00'][i]}))}));
  if (caminho === 'notas') return notasAluno();
  if (caminho === 'resumo') {
    const n = notasAluno();
    return {media_geral: n.length ? +(n.reduce((s, x) => s + x.media, 0) / n.length).toFixed(1) : null,
      faltas: n.reduce((s, x) => s + x.faltas, 0), aulas_hoje: [], candidaturas: banco.candidaturas.length,
      pedidos: banco.pedidos.length, avisos: ['Esta é uma demonstração com dados de exemplo.']};
  }
  if (caminho === 'candidaturas') {
    if (banco.candidaturas.some(c => c.estagio_id === d.estagio_id)) throw new Error('Você já se candidatou a esta vaga.');
    banco.candidaturas.push({id: Date.now(), estagio_id: d.estagio_id, status: 'Em análise'});
    return {mensagem: 'Candidatura enviada!'};
  }
  if (caminho === 'minhas-candidaturas' || caminho === 'adm/candidaturas-status') return candidaturas();
  if (partes[1] === 'candidaturas-status') { achar(banco.candidaturas, id).status = d.status; return {}; }
  if (caminho === 'pedidos') {
    if (!d) return banco.pedidos;
    const itens = d.itens.map(i => ({nome: achar(banco.lanches, i.lanche_id).nome, quantidade: i.quantidade}));
    const total = d.itens.reduce((s, i) => s + achar(banco.lanches, i.lanche_id).preco * i.quantidade, 0);
    const p = {id: Date.now(), numero_retirada: 1000 + banco.pedidos.length, total, status: 'preparando', criado_em: new Date().toISOString(), itens};
    banco.pedidos.unshift(p);
    return p;
  }
  if (caminho === 'adm/pedidos') return {pedidos: banco.pedidos.map(p => ({...p, aluno: banco.alunos[0].nome})), status: ['preparando', 'pronto', 'entregue']};
  if (partes[1] === 'pedidos') { achar(banco.pedidos, id).status = d.status; return {}; }
  if (caminho === 'adm/lanches') { salvarItem(banco.lanches, {...d, preco: +String(d.preco).replace(',', '.') || 0}); return {}; }
  if (partes[1] === 'cadastro') {
    if (!d) return banco[partes[2]];
    const item = {...d};
    if (item.semestre) item.semestre = +item.semestre;
    if (item.salario) item.salario = +String(item.salario).replace(',', '.') || 0;
    if (partes[2] === 'estagios') item.beneficios = achar(banco.estagios, d.id)?.beneficios || [];
    salvarItem(banco[partes[2]], item);
    return {};
  }
  if (caminho === 'adm/alunos') return banco.alunos;
  if (partes[1] === 'alunos') { achar(banco.alunos, id).ativo = d.ativo; return {}; }
  if (caminho === 'adm/vinculos') return {professores: banco.professores, disciplinas: banco.disciplinas, vinculos: banco.vinculos};
  if (partes[1] === 'vinculos') {
    banco.vinculos = banco.vinculos.filter(v => v.professor_id !== id)
      .concat(d.disciplinas.map(m => ({professor_id: id, disciplina_id: m})));
    return {};
  }
  if (caminho === 'professor/disciplinas') return minhas();
  if (caminho === 'professor/notas' || caminho === 'adm/notas') {
    if (d) { salvarNota(d); return {}; }
    return {disciplinas: caminho === 'adm/notas' ? banco.disciplinas : minhas(), alunos: banco.alunos, notas: banco.notas};
  }
  throw new Error('Função não disponível na demonstração.');
}

api = async (url, corpo) => {
  const r = responder(url, corpo);
  guardar();
  return structuredClone(r);
};

const loginReal = telaLogin;
telaLogin = function () {
  if (banco.logado) { aluno = eu(); return telaApp(); }
  loginReal();
  $('#email').value = 'demo@exemplo.com';
  $('#senha').value = 'demo1234';
  $('.auth .sub').textContent = 'Demonstração: clique em Entrar. Não digite senhas reais.';
};
telaLogin();
