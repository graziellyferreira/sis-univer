"""Painel do administrador: pedidos e cardápio."""
import re

from flask import Blueprint, jsonify, request, session

import db

bp = Blueprint("admin", __name__, url_prefix="/api/adm")


def falha(mensagem, codigo=400):
    return jsonify({"erro": mensagem}), codigo


@bp.before_request
def somente_adm():
    if not session.get("usuario_id") or session.get("perfil") != "adm":
        return falha("Acesso permitido somente ao administrador.", 403)


def opcoes_status():
    coluna = db.consultar("SHOW COLUMNS FROM pedidos LIKE 'status'", um=True)
    tipo = coluna["Type"]
    tipo = tipo.decode() if isinstance(tipo, bytes) else tipo
    if tipo.startswith("enum"):
        return re.findall(r"'([^']*)'", tipo)
    return ["preparando", "pronto", "entregue"]


@bp.get("/pedidos")
def pedidos():
    lista = db.consultar(
        """SELECT p.id, p.numero_retirada, p.total, p.status, a.nome AS aluno
           FROM pedidos p JOIN alunos a ON a.id = p.aluno_id
           ORDER BY p.id DESC LIMIT 50""")
    # busca os itens de todos os pedidos em uma consulta só
    itens = {}
    if lista:
        marcas = ", ".join(["%s"] * len(lista))
        for i in db.consultar(
                f"""SELECT i.pedido_id, l.nome, i.quantidade FROM pedido_itens i
                    JOIN lanches l ON l.id = i.lanche_id
                    WHERE i.pedido_id IN ({marcas})""",
                tuple(p["id"] for p in lista)):
            itens.setdefault(i["pedido_id"], []).append(i)
    for p in lista:
        p["itens"] = itens.get(p["id"], [])
    return jsonify({"pedidos": lista, "status": opcoes_status()})


@bp.post("/pedidos/<int:pedido_id>")
def mudar_status(pedido_id):
    status = (request.get_json(silent=True) or {}).get("status")
    if status not in opcoes_status():
        return falha("Status inválido.")
    db.executar("UPDATE pedidos SET status = %s WHERE id = %s", (status, pedido_id))
    return jsonify({"ok": True})


@bp.post("/lanches")
def salvar_lanche():
    d = request.get_json(silent=True) or {}
    nome = str(d.get("nome") or "").strip()
    ingredientes = str(d.get("ingredientes") or "").strip()
    try:
        preco = round(float(str(d.get("preco")).replace(",", ".")), 2)
    except ValueError:
        return falha("Preço inválido.")
    if not nome or not 0 < preco <= 1000:
        return falha("Informe o nome e um preço entre 0 e 1000.")
    if d.get("id"):
        db.executar("UPDATE lanches SET nome=%s, preco=%s, ingredientes=%s WHERE id=%s",
                    (nome, preco, ingredientes, d["id"]))
    else:
        db.executar("INSERT INTO lanches (nome, preco, ingredientes) VALUES (%s, %s, %s)",
                    (nome, preco, ingredientes))
    return jsonify({"ok": True})
