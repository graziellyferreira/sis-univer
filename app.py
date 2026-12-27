import os
import random
import re
from functools import wraps

from dotenv import load_dotenv
from flask import Flask, jsonify, request, session
from werkzeug.security import check_password_hash, generate_password_hash

load_dotenv()

import db

app = Flask(__name__, static_folder="static", static_url_path="")
app.secret_key = os.getenv("SECRET_KEY") or os.urandom(32)
app.config.update(SESSION_COOKIE_HTTPONLY=True, SESSION_COOKIE_SAMESITE="Lax")
app.json.ensure_ascii = False

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


# ==================== UTILIDADES ====================

def erro(mensagem, codigo=400):
    return jsonify({"erro": mensagem}), codigo


def dados_json():
    return request.get_json(silent=True) or {}


def login_obrigatorio(funcao):
    """Permite acesso somente a alunos autenticados."""
    @wraps(funcao)
    def interna(*args, **kwargs):
        if session.get("perfil") != "aluno" or not session.get("aluno_id"):
            return erro("Acesso permitido somente para alunos.", 403)
        return funcao(*args, **kwargs)
    return interna


def perfil_obrigatorio(*perfis):
    """Restringe uma rota aos perfis informados."""
    def decorador(funcao):
        @wraps(funcao)
        def interna(*args, **kwargs):
            if not session.get("usuario_id"):
                return erro("Faça login para continuar.", 401)
            if session.get("perfil") not in perfis:
                return erro("Você não tem permissão para acessar este recurso.", 403)
            return funcao(*args, **kwargs)
        return interna
    return decorador


# ==================== PÁGINAS ====================

@app.get("/")
def inicio():
    if os.path.exists(os.path.join(app.static_folder, "index.html")):
        return app.send_static_file("index.html")
    return jsonify({"projeto": "FaculConnect", "status": "no ar"})


# ==================== CONTEÚDO PÚBLICO ====================

@app.get("/api/professores")
def listar_professores():
    return jsonify(db.consultar(
        "SELECT id, nome, disciplina, telefone, email FROM professores ORDER BY nome"))


@app.get("/api/disciplinas")
def listar_disciplinas():
    semestre = request.args.get("semestre", type=int)
    if semestre is None:
        return jsonify(db.consultar(
            "SELECT id, semestre, nome FROM disciplinas ORDER BY semestre, nome"))
    if not 1 <= semestre <= 5:
        return erro("O semestre deve ser de 1 a 5.")
    return jsonify(db.consultar(
        "SELECT id, semestre, nome FROM disciplinas WHERE semestre = %s ORDER BY nome",
        (semestre,)))


@app.get("/api/estagios")
def listar_estagios():
    estagios = db.consultar(
        "SELECT id, titulo, empresa, salario FROM estagios ORDER BY id")
    por_estagio = {}
    for b in db.consultar(
            "SELECT estagio_id, descricao FROM estagio_beneficios ORDER BY id"):
        por_estagio.setdefault(b["estagio_id"], []).append(b["descricao"])
    for e in estagios:
        e["beneficios"] = por_estagio.get(e["id"], [])
    return jsonify(estagios)


@app.get("/api/lanches")
def listar_lanches():
    return jsonify(db.consultar(
        "SELECT id, nome, preco, ingredientes FROM lanches ORDER BY id"))


@app.post("/api/mensalidade")
def calcular_mensalidade():
    d = dados_json()
    try:
        valor = float(d.get("valor"))
        bolsa = float(d.get("bolsa_percentual", 0))
    except (TypeError, ValueError):
        return erro("Informe 'valor' e 'bolsa_percentual' como números.")
    if valor <= 0 or not 0 <= bolsa <= 100:
        return erro("Valor deve ser positivo e a bolsa entre 0 e 100.")
    desconto = round(valor * bolsa / 100, 2)
    return jsonify({"valor": valor, "bolsa_percentual": bolsa,
                    "desconto": desconto, "total": round(valor - desconto, 2)})


# ==================== CADASTRO (SOMENTE ALUNO) ====================

@app.post("/api/cadastro")
def cadastrar():
    d = dados_json()
    nome = (d.get("nome") or "").strip()
    email = (d.get("email") or "").strip().lower()
    senha = d.get("senha") or ""

    if not nome:
        return erro("Informe o nome.")
    if not EMAIL_RE.match(email):
        return erro("E-mail inválido.")
    if len(senha) < 8:
        return erro("A senha precisa ter pelo menos 8 caracteres.")

    senha_hash = generate_password_hash(senha)

    for _ in range(10):
        ra = random.randint(1_000_000, 9_999_999)
        try:
            # Aluno e conta de acesso são criados juntos
            with db.transacao() as cur:
                cur.execute(
                    "INSERT INTO alunos (ra, nome, email, senha_hash) VALUES (%s, %s, %s, %s)",
                    (ra, nome, email, senha_hash))
                aluno_id = cur.lastrowid
                cur.execute(
                    "INSERT INTO usuarios (email, senha_hash, perfil, aluno_id) "
                    "VALUES (%s, %s, 'aluno', %s)",
                    (email, senha_hash, aluno_id))
                usuario_id = cur.lastrowid

            session.clear()
            session.update(usuario_id=usuario_id, perfil="aluno", aluno_id=aluno_id)
            return jsonify({"id": aluno_id, "usuario_id": usuario_id, "ra": ra,
                            "nome": nome, "email": email, "perfil": "aluno"}), 201

        except db.IntegrityError as e:
            mensagem = str(e).lower()
            if "email" in mensagem:
                return erro("Este e-mail já está cadastrado.", 409)
            if "ra" in mensagem:
                continue
            return erro("Não foi possível concluir o cadastro.", 500)

    return erro("Não foi possível gerar a matrícula. Tente novamente.", 500)


# ==================== LOGIN E LOGOUT ====================

@app.post("/api/login")
def entrar():
    d = dados_json()
    email = (d.get("email") or "").strip().lower()
    senha = d.get("senha") or ""

    if not EMAIL_RE.match(email) or not senha:
        return erro("E-mail ou senha incorretos.", 401)

    usuario = db.consultar(
        """
        SELECT u.id AS usuario_id, u.email, u.senha_hash, u.perfil, u.ativo,
               u.aluno_id, u.professor_id,
               a.nome AS nome_aluno, p.nome AS nome_professor
        FROM usuarios u
        LEFT JOIN alunos a ON a.id = u.aluno_id
        LEFT JOIN professores p ON p.id = u.professor_id
        WHERE u.email = %s
        LIMIT 1
        """,
        (email,), um=True)

    if (not usuario or not usuario["ativo"] or not usuario["senha_hash"]
            or not check_password_hash(usuario["senha_hash"], senha)):
        return erro("E-mail ou senha incorretos.", 401)

    session.clear()
    perfil = usuario["perfil"]
    session["usuario_id"] = usuario["usuario_id"]
    session["perfil"] = perfil

    if perfil in ("aluno", "professor"):
        vinculo = usuario[f"{perfil}_id"]
        if not vinculo:
            session.clear()
            return erro(f"Conta de {perfil} sem vínculo cadastrado.", 403)
        session[f"{perfil}_id"] = vinculo
        nome = usuario[f"nome_{perfil}"]
    elif perfil == "adm":
        nome = "Administrador"
    else:
        session.clear()
        return erro("Perfil de usuário inválido.", 403)

    return jsonify({"id": usuario["usuario_id"], "nome": nome,
                    "email": usuario["email"], "perfil": perfil})


@app.post("/api/logout")
def sair():
    session.clear()
    return jsonify({"ok": True})


# ==================== USUÁRIO LOGADO ====================

@app.get("/api/eu")
def meus_dados():
    if not session.get("usuario_id"):
        return erro("Faça login para continuar.", 401)

    consultas = {
        "aluno": """SELECT u.id AS usuario_id, u.email, u.perfil, a.id, a.ra, a.nome
                    FROM usuarios u JOIN alunos a ON a.id = u.aluno_id
                    WHERE u.id = %s""",
        "professor": """SELECT u.id AS usuario_id, u.email, u.perfil,
                               p.id, p.nome, p.disciplina
                        FROM usuarios u JOIN professores p ON p.id = u.professor_id
                        WHERE u.id = %s""",
        "adm": """SELECT id AS usuario_id, email, perfil FROM usuarios
                  WHERE id = %s AND perfil = 'adm'""",
    }
    sql = consultas.get(session.get("perfil"))
    usuario = sql and db.consultar(sql, (session["usuario_id"],), um=True)

    if not usuario:
        session.clear()
        return erro("Sessão inválida.", 401)
    return jsonify(usuario)


# ==================== ESTÁGIOS (ALUNO) ====================

@app.post("/api/candidaturas")
@login_obrigatorio
def candidatar():
    estagio_id = dados_json().get("estagio_id")
    if not isinstance(estagio_id, int):
        return erro("Informe 'estagio_id' (número).")
    if not db.consultar("SELECT id FROM estagios WHERE id = %s", (estagio_id,), um=True):
        return erro("Vaga não encontrada.", 404)
    try:
        db.executar("INSERT INTO candidaturas (aluno_id, estagio_id) VALUES (%s, %s)",
                    (session["aluno_id"], estagio_id))
    except db.IntegrityError:
        return erro("Você já se candidatou a esta vaga.", 409)
    return jsonify({"mensagem": "Candidatura enviada! Boa sorte!"}), 201


@app.get("/api/candidaturas")
@login_obrigatorio
def minhas_candidaturas():
    return jsonify(db.consultar(
        """SELECT c.id, e.empresa, e.titulo, c.criado_em
           FROM candidaturas c JOIN estagios e ON e.id = c.estagio_id
           WHERE c.aluno_id = %s ORDER BY c.criado_em DESC""",
        (session["aluno_id"],)))


# ==================== CANTINA (ALUNO) ====================

@app.post("/api/pedidos")
@login_obrigatorio
def fazer_pedido():
    itens = dados_json().get("itens")
    if not isinstance(itens, list) or not itens:
        return erro("Envie 'itens': [{'lanche_id': 1, 'quantidade': 2}, ...].")

    quantidades = {}
    for item in itens:
        lanche_id = item.get("lanche_id") if isinstance(item, dict) else None
        qtd = item.get("quantidade") if isinstance(item, dict) else None
        if (not isinstance(lanche_id, int) or not isinstance(qtd, int)
                or not 1 <= qtd <= 20):
            return erro("Cada item precisa de 'lanche_id' e 'quantidade' (1 a 20).")
        quantidades[lanche_id] = quantidades.get(lanche_id, 0) + qtd

    if any(q > 20 for q in quantidades.values()):
        return erro("Máximo de 20 unidades por lanche.")

    marcadores = ", ".join(["%s"] * len(quantidades))
    lanches = {l["id"]: l for l in db.consultar(
        f"SELECT id, nome, preco FROM lanches WHERE id IN ({marcadores})",
        tuple(quantidades))}
    if len(lanches) != len(quantidades):
        return erro("Algum lanche do pedido não existe.", 404)

    total = round(sum(lanches[i]["preco"] * q for i, q in quantidades.items()), 2)
    numero_retirada = random.randint(1000, 9999)

    with db.transacao() as cur:
        cur.execute(
            "INSERT INTO pedidos (aluno_id, numero_retirada, total) VALUES (%s, %s, %s)",
            (session["aluno_id"], numero_retirada, total))
        pedido_id = cur.lastrowid
        for lanche_id, qtd in quantidades.items():
            cur.execute(
                "INSERT INTO pedido_itens (pedido_id, lanche_id, quantidade, preco_unitario) "
                "VALUES (%s, %s, %s, %s)",
                (pedido_id, lanche_id, qtd, lanches[lanche_id]["preco"]))

    return jsonify({"pedido_id": pedido_id, "numero_retirada": numero_retirada,
                    "total": total, "status": "preparando"}), 201


@app.get("/api/pedidos")
@login_obrigatorio
def meus_pedidos():
    pedidos = db.consultar(
        """SELECT id, numero_retirada, total, status, criado_em FROM pedidos
           WHERE aluno_id = %s ORDER BY criado_em DESC""",
        (session["aluno_id"],))
    for p in pedidos:
        p["itens"] = db.consultar(
            """SELECT l.nome, i.quantidade, i.preco_unitario
               FROM pedido_itens i JOIN lanches l ON l.id = i.lanche_id
               WHERE i.pedido_id = %s""",
            (p["id"],))
    return jsonify(pedidos)


# ==================== PORTAL E PERFIS ====================
# Futuras rotas de administrador: @perfil_obrigatorio("adm")

from portal import bp as portal_bp
from dona import bp as dona_bp

app.register_blueprint(portal_bp)
app.register_blueprint(dona_bp)
from admin import bp as admin_bp
app.register_blueprint(admin_bp)
from gestao import bp as gestao_bp
app.register_blueprint(gestao_bp)


# ==================== EXECUÇÃO ====================

if __name__ == "__main__":
    app.run(debug=True)
