
from datetime import date, datetime, time, timedelta
from functools import wraps

from flask import Blueprint, jsonify, session

import db

bp = Blueprint("portal", __name__)

DIAS = [
    "Segunda-feira",
    "Terça-feira",
    "Quarta-feira",
    "Quinta-feira",
    "Sexta-feira"
]

HORARIOS = [
    time(18, 0),
    time(19, 30),
    time(21, 0)
]

DISCIPLINAS_GRADE = [
    "Algoritmos e Programação I",
    "Banco de Dados",
    "Conceitos de Computação",
    "Fundamentos de Administração",
    "Projeto Integrador",
    "Usabilidade, Interface e UX",
]

AVISOS = [
    "Matrículas do próximo semestre abrem em breve. Fique de olho no portal.",
    "Biblioteca com horário estendido na semana de provas.",
    "A cantina ganhou novos lanches e bebidas no cardápio.",
]


# ==========================================================
# AUTENTICAÇÃO
# ==========================================================

def precisa_login(funcao):
    @wraps(funcao)
    def interna(*args, **kwargs):

        if "aluno_id" not in session:
            return jsonify({
                "erro": "Faça login para continuar."
            }), 401

        return funcao(*args, **kwargs)

    return interna


# ==========================================================
# GRADE HORÁRIA
# ==========================================================

def montar_grade():

    total = len(DISCIPLINAS_GRADE)
    saida = []

    for i, dia in enumerate(DIAS):

        aulas = []

        for j, hora in enumerate(HORARIOS):

            inicio = datetime.combine(date.today(), hora)
            fim = inicio + timedelta(minutes=90)

            aulas.append({
                "disciplina": DISCIPLINAS_GRADE[(i + j) % total],
                "inicio": f"{inicio:%H:%M}",
                "fim": f"{fim:%H:%M}"
            })

        saida.append({
            "dia": dia,
            "aulas": aulas
        })

    return saida


# ==========================================================
# NOTAS
# ==========================================================

def buscar_notas(aluno_id):
    """
    Busca somente as notas cadastradas no banco.
    Não cria notas automáticas ou aleatórias.
    """

    linhas = db.consultar(
        """
        SELECT
            d.nome AS disciplina,
            n.av1,
            n.av2,
            n.faltas
        FROM notas n
        INNER JOIN disciplinas d
            ON d.id = n.disciplina_id
        WHERE n.aluno_id = %s
        ORDER BY d.nome
        """,
        (aluno_id,)
    )

    for linha in linhas:

        linha["media"] = round(
            (linha["av1"] + linha["av2"]) / 2,
            1
        )

        linha["situacao"] = (
            "Aprovado"
            if linha["media"] >= 6
            else "Recuperação"
        )

    return linhas


# ==========================================================
# ROTA: GRADE
# ==========================================================

@bp.get("/api/grade")
@precisa_login
def grade():

    return jsonify(montar_grade())


# ==========================================================
# ROTA: NOTAS
# ==========================================================

@bp.get("/api/notas")
@precisa_login
def notas():

    aluno_id = session["aluno_id"]

    return jsonify(buscar_notas(aluno_id))


# ==========================================================
# ROTA: RESUMO DO ALUNO
# ==========================================================

@bp.get("/api/resumo")
@precisa_login
def resumo():

    aluno_id = session["aluno_id"]

    linhas = buscar_notas(aluno_id)

    media = (
        round(
            sum(linha["media"] for linha in linhas) / len(linhas),
            1
        )
        if linhas
        else None
    )

    hoje = date.today().weekday()

    def contar(tabela):

        resultado = db.consultar(
            f"""
            SELECT COUNT(*) AS n
            FROM {tabela}
            WHERE aluno_id = %s
            """,
            (aluno_id,),
            um=True
        )

        return resultado["n"]

    return jsonify({

        "media_geral": media,

        "faltas": sum(
            linha["faltas"]
            for linha in linhas
        ),

        "aulas_hoje": (
            montar_grade()[hoje]["aulas"]
            if hoje < 5
            else []
        ),

        "candidaturas": contar("candidaturas"),

        "pedidos": contar("pedidos"),

        "avisos": AVISOS,

    })
