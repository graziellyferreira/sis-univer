"""Acesso aos três perfis somente para a dona do sistema."""
import os

from flask import Blueprint, jsonify, request, session

import db

bp = Blueprint("dona", __name__)


def usuario_dona():
    """Devolve a conta logada apenas se for a da dona."""
    email_dona = os.getenv("DONA_EMAIL", "").strip().lower()
    if not email_dona or not session.get("usuario_id"):
        return None
    u = db.consultar(
        "SELECT id, email, ativo FROM usuarios WHERE id = %s",
        (session["usuario_id"],), um=True)
    if u and u["ativo"] and u["email"].lower() == email_dona:
        return u
    return None


def cadastro(tabela, email):
    # "tabela" vem sempre deste arquivo, nunca do navegador
    return db.consultar(
        f"SELECT * FROM {tabela} WHERE email = %s", (email,), um=True)


@bp.get("/api/dona")
def sou_dona():
    return jsonify({"dona": usuario_dona() is not None})


@bp.post("/api/perfil")
def trocar_perfil():
    u = usuario_dona()
    if not u:
        return jsonify({"erro": "Você não tem permissão."}), 403

    perfil = (request.get_json(silent=True) or {}).get("perfil")
    if perfil not in ("aluno", "professor", "adm"):
        return jsonify({"erro": "Perfil inválido."}), 400

    pessoa = None
    if perfil != "adm":
        tabela = "alunos" if perfil == "aluno" else "professores"
        pessoa = cadastro(tabela, u["email"])
        if not pessoa:
            return jsonify({
                "erro": f"Seu e-mail ainda não está na tabela {tabela}."
            }), 404

    session.clear()
    session["usuario_id"] = u["id"]
    session["perfil"] = perfil
    if pessoa:
        session[f"{perfil}_id"] = pessoa["id"]
    return jsonify({"ok": True})


@bp.before_app_request
def meus_dados_da_dona():
    """Responde /api/eu conforme o perfil que a dona escolheu."""
    if request.path != "/api/eu":
        return None
    u = usuario_dona()
    if not u:
        return None

    perfil = session.get("perfil")
    dados = {"usuario_id": u["id"], "email": u["email"],
             "perfil": perfil, "nome": "Administrador"}
    if perfil in ("aluno", "professor"):
        tabela = "alunos" if perfil == "aluno" else "professores"
        pessoa = cadastro(tabela, u["email"])
        if pessoa:
            dados.update(id=pessoa["id"], nome=pessoa["nome"],
                         ra=pessoa.get("ra"))
    return jsonify(dados)


@bp.get("/api/professor/disciplinas")
def disciplinas_do_professor():
    if session.get("perfil") != "professor" or not session.get("professor_id"):
        return jsonify({"erro": "Acesso permitido somente para professores."}), 403
    return jsonify(db.consultar(
        """SELECT d.id, d.nome, d.semestre
           FROM professor_disciplinas pd
           JOIN disciplinas d ON d.id = pd.disciplina_id
           WHERE pd.professor_id = %s
           ORDER BY d.semestre, d.nome""",
        (session["professor_id"],)))


@bp.get("/api/minhas-candidaturas")
def status_das_minhas_candidaturas():
    if session.get("perfil") != "aluno" or not session.get("aluno_id"):
        return jsonify({"erro": "Acesso permitido somente para alunos."}), 403
    return jsonify(db.consultar(
        """SELECT e.titulo, e.empresa, c.status
           FROM candidaturas c JOIN estagios e ON e.id = c.estagio_id
           WHERE c.aluno_id = %s ORDER BY c.criado_em DESC""",
        (session["aluno_id"],)))


def professor_logado():
    return session.get("professor_id") if session.get("perfil") == "professor" else None


@bp.get("/api/professor/notas")
def professor_ver_notas():
    prof = professor_logado()
    if not prof:
        return jsonify({"erro": "Acesso permitido somente para professores."}), 403
    return jsonify({
        "disciplinas": db.consultar(
            """SELECT d.id, d.nome, d.semestre FROM professor_disciplinas pd
               JOIN disciplinas d ON d.id = pd.disciplina_id
               WHERE pd.professor_id = %s ORDER BY d.semestre, d.nome""", (prof,)),
        "alunos": db.consultar("SELECT id, nome, ra FROM alunos ORDER BY nome"),
        "notas": db.consultar(
            """SELECT n.aluno_id, n.disciplina_id, n.av1, n.av2, n.faltas FROM notas n
               JOIN professor_disciplinas pd ON pd.disciplina_id = n.disciplina_id
               WHERE pd.professor_id = %s""", (prof,)),
    })


@bp.post("/api/professor/notas")
def professor_salvar_nota():
    prof = professor_logado()
    if not prof:
        return jsonify({"erro": "Acesso permitido somente para professores."}), 403
    d = request.get_json(silent=True) or {}
    try:
        aluno, materia = int(d["aluno_id"]), int(d["disciplina_id"])
        av1 = float(str(d["av1"]).replace(",", "."))
        av2 = float(str(d["av2"]).replace(",", "."))
        faltas = int(d["faltas"])
    except (KeyError, TypeError, ValueError):
        return jsonify({"erro": "Preencha notas e faltas com números."}), 400
    if not (0 <= av1 <= 10 and 0 <= av2 <= 10 and 0 <= faltas <= 200):
        return jsonify({"erro": "Notas vão de 0 a 10 e faltas de 0 a 200."}), 400
    if not db.consultar("SELECT 1 AS x FROM professor_disciplinas "
                        "WHERE professor_id=%s AND disciplina_id=%s", (prof, materia), um=True):
        return jsonify({"erro": "Essa disciplina não é sua."}), 403
    if db.consultar("SELECT 1 AS x FROM notas WHERE aluno_id=%s AND disciplina_id=%s",
                    (aluno, materia), um=True):
        db.executar("UPDATE notas SET av1=%s, av2=%s, faltas=%s "
                    "WHERE aluno_id=%s AND disciplina_id=%s", (av1, av2, faltas, aluno, materia))
    else:
        db.executar("INSERT INTO notas (aluno_id, disciplina_id, av1, av2, faltas) "
                    "VALUES (%s, %s, %s, %s, %s)", (aluno, materia, av1, av2, faltas))
    return jsonify({"ok": True})
