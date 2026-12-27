"""Gestão de professores, disciplinas, estágios e contas de alunos."""
import os

from flask import Blueprint, jsonify, request, session

import db

bp = Blueprint("gestao", __name__, url_prefix="/api/adm")

# Só estas tabelas e colunas podem ser alteradas
CADASTROS = {
    "professores": ["nome", "disciplina", "telefone", "email"],
    "disciplinas": ["nome", "semestre"],
    "estagios": ["titulo", "empresa", "salario"],
}


def falha(mensagem, codigo=400):
    return jsonify({"erro": mensagem}), codigo


@bp.before_request
def somente_adm():
    if not session.get("usuario_id") or session.get("perfil") != "adm":
        return falha("Acesso permitido somente ao administrador.", 403)


@bp.get("/cadastro/<tabela>")
def listar(tabela):
    if tabela not in CADASTROS:
        return falha("Área inexistente.", 404)
    colunas = ", ".join(CADASTROS[tabela])
    return jsonify(db.consultar(f"SELECT id, {colunas} FROM {tabela} ORDER BY id"))


@bp.post("/cadastro/<tabela>")
def salvar(tabela):
    if tabela not in CADASTROS:
        return falha("Área inexistente.", 404)
    d = request.get_json(silent=True) or {}
    colunas = CADASTROS[tabela]
    valores = [str(d.get(c) or "").strip() for c in colunas]
    if not all(valores):
        return falha("Preencha todos os campos.")
    try:
        if tabela == "disciplinas" and not 1 <= int(valores[1]) <= 5:
            return falha("O semestre deve ser de 1 a 5.")
        if tabela == "estagios":
            valores[2] = float(valores[2].replace(",", "."))
    except ValueError:
        return falha("Número inválido.")
    if d.get("id"):
        campos = ", ".join(f"{c} = %s" for c in colunas)
        db.executar(f"UPDATE {tabela} SET {campos} WHERE id = %s", (*valores, d["id"]))
    else:
        marcas = ", ".join(["%s"] * len(colunas))
        db.executar(f"INSERT INTO {tabela} ({', '.join(colunas)}) VALUES ({marcas})",
                    tuple(valores))
    return jsonify({"ok": True})


@bp.get("/alunos")
def alunos():
    return jsonify(db.consultar(
        """SELECT u.id, a.nome, a.ra, u.email, u.ativo FROM usuarios u
           JOIN alunos a ON a.id = u.aluno_id ORDER BY a.nome"""))


@bp.post("/alunos/<int:usuario_id>")
def ativar(usuario_id):
    ativo = 1 if (request.get_json(silent=True) or {}).get("ativo") else 0
    dona = os.getenv("DONA_EMAIL", "")
    db.executar("UPDATE usuarios SET ativo = %s WHERE id = %s AND email <> %s",
                (ativo, usuario_id, dona))
    return jsonify({"ok": True})


@bp.get("/vinculos")
def vinculos():
    return jsonify({
        "professores": db.consultar("SELECT id, CONCAT(nome, ' - ', email) AS nome FROM professores ORDER BY nome"),
        "disciplinas": db.consultar(
            "SELECT id, nome, semestre FROM disciplinas ORDER BY semestre, nome"),
        "vinculos": db.consultar(
            "SELECT professor_id, disciplina_id FROM professor_disciplinas"),
    })


@bp.post("/vinculos/<int:professor_id>")
def salvar_vinculos(professor_id):
    ids = (request.get_json(silent=True) or {}).get("disciplinas")
    if not isinstance(ids, list) or not all(isinstance(i, int) for i in ids):
        return falha("Lista de disciplinas inválida.")
    with db.transacao() as cur:
        cur.execute("DELETE FROM professor_disciplinas WHERE professor_id = %s",
                    (professor_id,))
        for i in set(ids):
            cur.execute(
                "INSERT INTO professor_disciplinas (professor_id, disciplina_id) VALUES (%s, %s)",
                (professor_id, i))
    return jsonify({"ok": True})


@bp.get("/notas")
def notas_dados():
    return jsonify({
        "alunos": db.consultar("SELECT id, nome, ra FROM alunos ORDER BY nome"),
        "disciplinas": db.consultar(
            "SELECT id, nome, semestre FROM disciplinas ORDER BY semestre, nome"),
        "notas": db.consultar(
            "SELECT aluno_id, disciplina_id, av1, av2, faltas FROM notas"),
    })


@bp.post("/notas")
def notas_salvar():
    d = request.get_json(silent=True) or {}
    try:
        aluno, materia = int(d["aluno_id"]), int(d["disciplina_id"])
        av1 = float(str(d["av1"]).replace(",", "."))
        av2 = float(str(d["av2"]).replace(",", "."))
        faltas = int(d["faltas"])
    except (KeyError, TypeError, ValueError):
        return falha("Preencha notas e faltas com números.")
    if not (0 <= av1 <= 10 and 0 <= av2 <= 10 and 0 <= faltas <= 200):
        return falha("Notas vão de 0 a 10 e faltas de 0 a 200.")
    chave = (aluno, materia)
    if db.consultar("SELECT 1 AS x FROM notas WHERE aluno_id=%s AND disciplina_id=%s",
                    chave, um=True):
        db.executar("UPDATE notas SET av1=%s, av2=%s, faltas=%s "
                    "WHERE aluno_id=%s AND disciplina_id=%s", (av1, av2, faltas, *chave))
    else:
        db.executar("INSERT INTO notas (aluno_id, disciplina_id, av1, av2, faltas) "
                    "VALUES (%s, %s, %s, %s, %s)", (*chave, av1, av2, faltas))
    return jsonify({"ok": True})


@bp.get("/candidaturas")
def candidaturas_todas():
    return jsonify(db.consultar(
        """SELECT a.nome AS aluno, e.titulo, e.empresa
           FROM candidaturas c
           JOIN alunos a ON a.id = c.aluno_id
           JOIN estagios e ON e.id = c.estagio_id
           ORDER BY c.criado_em DESC"""))


@bp.get("/candidaturas-status")
def candidaturas_status():
    return jsonify(db.consultar(
        """SELECT c.id, c.status, a.nome AS aluno, e.titulo, e.empresa
           FROM candidaturas c
           JOIN alunos a ON a.id = c.aluno_id
           JOIN estagios e ON e.id = c.estagio_id
           ORDER BY c.criado_em DESC"""))


@bp.post("/candidaturas-status/<int:candidatura_id>")
def mudar_candidatura(candidatura_id):
    status = (request.get_json(silent=True) or {}).get("status")
    if status not in ("Em análise", "Aprovada", "Recusada"):
        return falha("Status inválido.")
    db.executar("UPDATE candidaturas SET status = %s WHERE id = %s",
                (status, candidatura_id))
    return jsonify({"ok": True})
