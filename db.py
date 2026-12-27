
import os
from contextlib import contextmanager
from decimal import Decimal

from dotenv import load_dotenv

load_dotenv(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".env"))

# Usa o conector que já estiver instalado no computador
try:
    import pymysql
    from pymysql.cursors import DictCursor
    IntegrityError = pymysql.IntegrityError
except ImportError:
    pymysql = None
    import mysql.connector
    IntegrityError = mysql.connector.IntegrityError


def _env(*nomes, padrao=""):
    """Devolve a primeira configuração do .env que existir."""
    for nome in nomes:
        valor = os.getenv(nome)
        if valor is not None:
            return valor
    return padrao


def _conectar():
    config = {
        "host": _env("DB_HOST", "MYSQL_HOST", padrao="localhost"),
        "port": int(_env("DB_PORT", "MYSQL_PORT", padrao="3306")),
        "user": _env("DB_USER", "MYSQL_USER", padrao="root"),
        "password": _env("DB_PASSWORD", "DB_PASS", "DB_SENHA",
                         "MYSQL_PASSWORD"),
        "database": _env("DB_NAME", "DB_DATABASE", "MYSQL_DATABASE",
                         "MYSQL_DB", padrao="faculconnect"),
        "charset": "utf8mb4",
    }
    if pymysql:
        return pymysql.connect(cursorclass=DictCursor, **config)
    return mysql.connector.connect(**config)


@contextmanager
def transacao():
    """Entrega um cursor; grava se der certo e desfaz se der erro."""
    conexao = _conectar()
    try:
        cur = conexao.cursor() if pymysql else conexao.cursor(dictionary=True)
        try:
            yield cur
            conexao.commit()
        except Exception:
            conexao.rollback()
            raise
        finally:
            cur.close()
    finally:
        conexao.close()


def _ajustar(linha):
    """Converte preços e salários (Decimal) em números comuns."""
    return {k: float(v) if isinstance(v, Decimal) else v
            for k, v in linha.items()}


def consultar(sql, parametros=(), um=False):
    with transacao() as cur:
        cur.execute(sql, parametros)
        linhas = [_ajustar(linha) for linha in cur.fetchall()]
    if um:
        return linhas[0] if linhas else None
    return linhas


def executar(sql, parametros=()):
    with transacao() as cur:
        cur.execute(sql, parametros)
        return cur.lastrowid
