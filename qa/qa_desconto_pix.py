#!/usr/bin/env python3
"""
QA do desconto por peça no pedido e do Pix parcelado.

  DC — Desconto por peça: preço final (effectivePrice) = preço - desconto, total
       do pedido, recusas (negativo / maior que o preço), edição de pedido
       pendente, DRE (receita líquida + descontos + receita bruta) e pagamento
       do valor já com desconto.
  PP — Pix parcelado: uma liquidação por parcela (data + valor informados),
       fluxo de caixa nas datas certas, validações do cronograma, composição com
       outras formas e remoção do pagamento.

Uso (HOMOLOG, 8081):
    QA_BASE=http://localhost:8081 QA_ADMIN_EMAIL=admin@homolog.com \\
    QA_ADMIN_PASS=homolog123 python3 qa/qa_desconto_pix.py
Reaproveita o harness do qa_financeiro/qa_homolog. Tudo que cria é removido no fim.
"""
import os
import sys
import time
import uuid
from datetime import date, timedelta

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import qa_financeiro as F
from qa_financeiro import R, TOKEN, request, dstr, today


def new_product(sale, cost=None, stock=20):
    st, p = request("POST", "/api/admin/products", token=TOKEN, body={
        "sku": f"DPQA-{uuid.uuid4().hex[:8]}", "name": "Produto Desc QA",
        "category": F.ensure_category_name(),
        "costPrice": cost if cost is not None else round(sale * 0.2, 2),
        "salePrice": sale, "stockQuantity": stock,
    })
    if isinstance(p, dict) and p.get("id"):
        F.CREATED_PRODUCTS.add(p["id"])
        return p["id"]
    return None


def direct_order(items, confirm=False):
    """items: lista de dicts {productId, quantity, effectivePrice?, discountAmount?}."""
    st, o = request("POST", "/api/admin/orders", token=TOKEN, body={
        "items": items, "customerName": "Cliente Desc QA", "customerPhone": "51999990000",
        "confirm": confirm,
    })
    if isinstance(o, dict) and o.get("id"):
        F.CREATED_ORDERS.add(o["id"])
    return st, o


def fnum(v):
    return float(v) if v is not None else None


def dre_now():
    t = today()
    st, b = request("GET", f"/api/admin/finance/income-statement?year={t.year}&month={t.month}", token=TOKEN)
    return b if isinstance(b, dict) else {}


# ===========================================================================
# SUÍTE DC — Desconto por peça
# ===========================================================================
def suite_dc():
    print("== SUÍTE DC: Desconto por peça no pedido ==")
    pid = new_product(100.00, cost=20.00)
    R.check("DC.setup.produto", pid is not None, "id", pid)
    if not pid:
        return

    # DC1. Desconto de R$ 12,50 por peça, 2 peças
    st, o = direct_order([{"productId": pid, "quantity": 2, "discountAmount": 12.50}])
    R.check("DC.criar.201", st == 201, 201, st)
    it = o["items"][0] if isinstance(o, dict) and o.get("items") else {}
    R.check("DC.item.discountAmount", fnum(it.get("discountAmount")) == 12.50, 12.50, it.get("discountAmount"))
    R.check("DC.item.effectivePrice_final", fnum(it.get("effectivePrice")) == 87.50, 87.50, it.get("effectivePrice"))
    R.check("DC.item.unitPrice_cheio", fnum(it.get("unitPrice")) == 100.00, 100.00, it.get("unitPrice"))
    R.check("DC.item.subtotal", fnum(it.get("subtotal")) == 175.00, 175.00, it.get("subtotal"))
    R.check("DC.item.custo_inalterado", fnum(it.get("costPrice")) == 20.00, 20.00, it.get("costPrice"))
    R.check("DC.pedido.total", isinstance(o, dict) and fnum(o.get("totalAmount")) == 175.00, 175.00,
            o.get("totalAmount") if isinstance(o, dict) else None)

    # DC2. Sem desconto: campo = 0 e preço cheio
    st, o2 = direct_order([{"productId": pid, "quantity": 1}])
    it2 = o2["items"][0] if isinstance(o2, dict) and o2.get("items") else {}
    R.check("DC.sem_desconto.zero", fnum(it2.get("discountAmount")) == 0.0, 0.0, it2.get("discountAmount"))
    R.check("DC.sem_desconto.preco_cheio", fnum(it2.get("effectivePrice")) == 100.00, 100.00, it2.get("effectivePrice"))

    # DC3. Desconto sobre preço negociado (effectivePrice = base)
    st, o3 = direct_order([{"productId": pid, "quantity": 1, "effectivePrice": 90.00, "discountAmount": 10.00}])
    it3 = o3["items"][0] if isinstance(o3, dict) and o3.get("items") else {}
    R.check("DC.sobre_negociado.final80", fnum(it3.get("effectivePrice")) == 80.00, 80.00, it3.get("effectivePrice"))

    # DC4. Recusas
    st, _ = direct_order([{"productId": pid, "quantity": 1, "discountAmount": 100.01}])
    R.check("DC.recusa.maior_que_preco.400", st == 400, 400, st)
    st, _ = direct_order([{"productId": pid, "quantity": 1, "discountAmount": -1}])
    R.check("DC.recusa.negativo.400", st == 400, 400, st)
    st, _ = direct_order([{"productId": pid, "quantity": 1, "effectivePrice": 50.00, "discountAmount": 50.01}])
    R.check("DC.recusa.maior_que_negociado.400", st == 400, 400, st)

    # DC5. Cortesia: desconto = preço -> total 0
    st, o5 = direct_order([{"productId": pid, "quantity": 1, "discountAmount": 100.00}])
    R.check("DC.cortesia.201", st == 201, 201, st)
    R.check("DC.cortesia.total0", isinstance(o5, dict) and fnum(o5.get("totalAmount")) == 0.0, 0.0,
            o5.get("totalAmount") if isinstance(o5, dict) else None)

    # DC6. Arredondamento: 0,005 -> 0,01 (HALF_UP)
    st, o6 = direct_order([{"productId": pid, "quantity": 1, "discountAmount": 0.005}])
    it6 = o6["items"][0] if isinstance(o6, dict) and o6.get("items") else {}
    R.check("DC.arredonda.2casas", fnum(it6.get("discountAmount")) == 0.01, 0.01, it6.get("discountAmount"))

    # DC7. Editar pedido PENDENTE: aplicar, trocar e remover o desconto
    st, op = direct_order([{"productId": pid, "quantity": 1}])
    oid = op["id"]
    st, up = request("PUT", f"/api/admin/orders/{oid}", token=TOKEN, body={
        "items": [{"productId": pid, "quantity": 3, "effectivePrice": 100.00, "discountAmount": 20.00}],
        "customerName": "Cliente Desc QA", "customerPhone": "51999990000"})
    R.check("DC.editar.200", st == 200, 200, st)
    R.check("DC.editar.total240", isinstance(up, dict) and fnum(up.get("totalAmount")) == 240.00, 240.00,
            up.get("totalAmount") if isinstance(up, dict) else None)
    # Reabrir como o frontend faz: base = effectivePrice + discount -> mesmo resultado
    it_up = up["items"][0]
    base = round(fnum(it_up["effectivePrice"]) + fnum(it_up["discountAmount"]), 2)
    st, up2 = request("PUT", f"/api/admin/orders/{oid}", token=TOKEN, body={
        "items": [{"productId": pid, "quantity": 3, "effectivePrice": base,
                   "discountAmount": fnum(it_up["discountAmount"])}],
        "customerName": "Cliente Desc QA", "customerPhone": "51999990000"})
    R.check("DC.editar.ida_e_volta_estavel",
            isinstance(up2, dict) and fnum(up2.get("totalAmount")) == 240.00, 240.00,
            up2.get("totalAmount") if isinstance(up2, dict) else None)
    st, up3 = request("PUT", f"/api/admin/orders/{oid}", token=TOKEN, body={
        "items": [{"productId": pid, "quantity": 3, "effectivePrice": 100.00}],
        "customerName": "Cliente Desc QA", "customerPhone": "51999990000"})
    R.check("DC.editar.remove_desconto", isinstance(up3, dict) and fnum(up3.get("totalAmount")) == 300.00
            and fnum(up3["items"][0].get("discountAmount")) == 0.0, 300.00,
            up3.get("totalAmount") if isinstance(up3, dict) else None)
    st, up4 = request("PUT", f"/api/admin/orders/{oid}", token=TOKEN, body={
        "items": [{"productId": pid, "quantity": 1, "discountAmount": 150}],
        "customerName": "Cliente Desc QA", "customerPhone": "51999990000"})
    R.check("DC.editar.recusa_maior.400", st == 400, 400, st)
    # a recusa não pode ter deixado o pedido pela metade
    st, lst = request("GET", "/api/admin/orders?status=PENDENTE", token=TOKEN)
    cur = next((x for x in lst if x["id"] == oid), None) if isinstance(lst, list) else None
    R.check("DC.editar.recusa_nao_altera", cur is not None and fnum(cur["totalAmount"]) == 300.00, 300.00,
            cur.get("totalAmount") if cur else None)

    # DC8. Listagem devolve o desconto
    st, o8 = direct_order([{"productId": pid, "quantity": 1, "discountAmount": 7.00}])
    st, lst = request("GET", "/api/admin/orders?status=PENDENTE", token=TOKEN)
    cur = next((x for x in lst if x["id"] == o8["id"]), None) if isinstance(lst, list) else None
    R.check("DC.lista.traz_desconto",
            cur is not None and fnum(cur["items"][0].get("discountAmount")) == 7.00, 7.00,
            cur["items"][0].get("discountAmount") if cur else None)

    # DC9. DRE: confirmar venda com desconto -> receita líquida, descontos e bruta
    before = dre_now()
    st, oc = direct_order([{"productId": pid, "quantity": 2, "discountAmount": 15.00}], confirm=True)  # 2 x 85 = 170
    R.check("DC.confirmada.201", st == 201 and oc.get("status") == "CONFIRMADO", "CONFIRMADO",
            oc.get("status") if isinstance(oc, dict) else None)
    R.check("DC.confirmada.total170", isinstance(oc, dict) and fnum(oc.get("totalAmount")) == 170.00, 170.00,
            oc.get("totalAmount") if isinstance(oc, dict) else None)
    after = dre_now()
    d_rev = round(fnum(after.get("revenue")) - fnum(before.get("revenue")), 2)
    d_dis = round(fnum(after.get("discounts")) - fnum(before.get("discounts")), 2)
    d_gro = round(fnum(after.get("grossRevenue")) - fnum(before.get("grossRevenue")), 2)
    R.check("DC.dre.receita_liquida_170", d_rev == 170.00, 170.00, d_rev)
    R.check("DC.dre.descontos_30", d_dis == 30.00, 30.00, d_dis)        # 15 x 2
    R.check("DC.dre.receita_bruta_200", d_gro == 200.00, 200.00, d_gro)
    R.check("DC.dre.bruta_igual_liquida_mais_descontos",
            round(fnum(after["grossRevenue"]) - fnum(after["revenue"]) - fnum(after["discounts"]), 2) == 0.0,
            0.0, round(fnum(after["grossRevenue"]) - fnum(after["revenue"]) - fnum(after["discounts"]), 2))
    # CMV não muda por causa do desconto (custo 20 x 2 = 40); resultado cai pelo desconto
    d_cogs = round(fnum(after["cogs"]) - fnum(before["cogs"]), 2)
    R.check("DC.dre.cmv_40", d_cogs == 40.00, 40.00, d_cogs)
    d_net = round(fnum(after["netResult"]) - fnum(before["netResult"]), 2)
    R.check("DC.dre.resultado_130", d_net == 130.00, 130.00, d_net)     # 170 - 40

    # DC10. Pedido pendente NÃO entra no DRE
    st, opend = direct_order([{"productId": pid, "quantity": 1, "discountAmount": 5.00}])
    after2 = dre_now()
    R.check("DC.dre.pendente_nao_conta",
            round(fnum(after2["discounts"]) - fnum(after["discounts"]), 2) == 0.0, 0.0,
            round(fnum(after2["discounts"]) - fnum(after["discounts"]), 2))

    # DC11. Pagamento: o valor a receber é o total JÁ com desconto
    oid_c = oc["id"]
    st, s = request("GET", f"/api/admin/finance/orders/{oid_c}/payments", token=TOKEN)
    R.check("DC.pagto.total_com_desconto", isinstance(s, dict) and fnum(s.get("orderTotal")) == 170.00, 170.00,
            s.get("orderTotal") if isinstance(s, dict) else None)
    st, s = request("POST", f"/api/admin/finance/orders/{oid_c}/payments", token=TOKEN,
                    body={"method": "PIX", "grossAmount": 170.00})
    R.check("DC.pagto.quita_com_valor_liquido", isinstance(s, dict) and s.get("paymentStatus") == "PAGO", "PAGO",
            s.get("paymentStatus") if isinstance(s, dict) else None)

    # DC12. RBAC
    st, _ = request("POST", "/api/admin/orders", no_cookie=True, body={
        "items": [{"productId": pid, "quantity": 1, "discountAmount": 1}]})
    R.check("DC.rbac.sem_login_nega", st in (401, 403), "401/403", st)

    # DC13. Catálogo público não expõe o desconto manual (nem custo)
    st, cat = request("GET", "/api/products/catalog", no_cookie=True)
    R.check("DC.publico.sem_discountAmount",
            st == 200 and isinstance(cat, list) and all("discountAmount" not in p for p in cat[:50]), True, st)


# ===========================================================================
# SUÍTE PP — Pix parcelado
# ===========================================================================
def pix_payload(gross, rows, **extra):
    body = {"method": "PIX_PARCELADO", "grossAmount": gross,
            "schedule": [{"date": d, "amount": a} for d, a in rows]}
    body.update(extra)
    return body


def suite_pp():
    print("== SUÍTE PP: Pix parcelado ==")
    t = today()
    d1, d2, d3 = t + timedelta(days=10), t + timedelta(days=40), t + timedelta(days=70)

    oid = F.make_confirmed_order(300.00)
    R.check("PP.setup.pedido", oid is not None, "id", oid)
    if not oid:
        return
    st, summ = request("GET", f"/api/admin/finance/orders/{oid}/payments", token=TOKEN)
    order_number = summ.get("orderNumber") if isinstance(summ, dict) else ""

    # PP1. 3 parcelas informadas FORA de ordem -> liquidações ordenadas por data
    st, b = request("POST", f"/api/admin/finance/orders/{oid}/payments", token=TOKEN,
                    body=pix_payload(300.00, [(dstr(d2), 100.00), (dstr(d1), 150.00), (dstr(d3), 50.00)]))
    R.check("PP.criar.201", st == 201, 201, st)
    R.check("PP.quita.PAGO", isinstance(b, dict) and b.get("paymentStatus") == "PAGO", "PAGO",
            b.get("paymentStatus") if isinstance(b, dict) else None)
    pay = b["payments"][0] if isinstance(b, dict) and b.get("payments") else {}
    R.check("PP.metodo", pay.get("method") == "PIX_PARCELADO", "PIX_PARCELADO", pay.get("method"))
    R.check("PP.installments3", pay.get("installments") == 3, 3, pay.get("installments"))
    R.check("PP.bruto300", fnum(pay.get("grossAmount")) == 300.00, 300.00, pay.get("grossAmount"))
    R.check("PP.taxa0", fnum(pay.get("feeAmount")) == 0.0, 0.0, pay.get("feeAmount"))
    R.check("PP.liquido300", fnum(pay.get("netAmount")) == 300.00, 300.00, pay.get("netAmount"))
    sts = pay.get("settlements") or []
    R.check("PP.3_liquidacoes", len(sts) == 3, 3, len(sts))
    if len(sts) == 3:
        R.check("PP.liq.datas_ordenadas",
                [s["expectedDate"] for s in sts] == [dstr(d1), dstr(d2), dstr(d3)],
                [dstr(d1), dstr(d2), dstr(d3)], [s["expectedDate"] for s in sts])
        R.check("PP.liq.valores", [fnum(s["netAmount"]) for s in sts] == [150.0, 100.0, 50.0],
                [150.0, 100.0, 50.0], [fnum(s["netAmount"]) for s in sts])
        R.check("PP.liq.numeracao", [s["installmentNumber"] for s in sts] == [1, 2, 3], [1, 2, 3],
                [s["installmentNumber"] for s in sts])
        R.check("PP.liq.pendentes", all(s["status"] == "PENDENTE" for s in sts), "PENDENTE", [s["status"] for s in sts])
        R.check("PP.liq.soma_igual_liquido", round(sum(fnum(s["netAmount"]) for s in sts), 2) == 300.00, 300.00,
                round(sum(fnum(s["netAmount"]) for s in sts), 2))

    # PP2. Fluxo de caixa: cada parcela entra na SUA data, e só nela
    for n, (d, val) in enumerate([(d1, 150.0), (d2, 100.0), (d3, 50.0)], start=1):
        st, cf = request("GET", f"/api/admin/finance/cash-flow?from={dstr(d)}&to={dstr(d)}", token=TOKEN)
        mv = [m for m in (cf.get("movements") if isinstance(cf, dict) else []) or []
              if order_number and order_number in (m.get("description") or "")]
        R.check(f"PP.caixa.parcela{n}.uma_entrada", len(mv) == 1, 1, len(mv))
        if mv:
            R.check(f"PP.caixa.parcela{n}.valor", fnum(mv[0]["amount"]) == val, val, mv[0]["amount"])
            R.check(f"PP.caixa.parcela{n}.tipo_entrada", mv[0].get("type") == "ENTRADA", "ENTRADA", mv[0].get("type"))
            R.check(f"PP.caixa.parcela{n}.descricao_numerada", f"{n}/3" in (mv[0].get("description") or ""),
                    f"{n}/3", mv[0].get("description"))
    # nada entra no dia da venda (hoje) para este pedido
    st, cf = request("GET", f"/api/admin/finance/cash-flow?from={dstr(t)}&to={dstr(t)}", token=TOKEN)
    mv_hoje = [m for m in (cf.get("movements") if isinstance(cf, dict) else []) or []
               if order_number and order_number in (m.get("description") or "")]
    R.check("PP.caixa.nada_hoje", len(mv_hoje) == 0, 0, len(mv_hoje))

    # PP3. Excluir o pagamento remove as liquidações do caixa
    pay_id = pay.get("id")
    st, b2 = request("DELETE", f"/api/admin/finance/payments/{pay_id}", token=TOKEN)
    R.check("PP.excluir.2xx", st in (200, 204), "2xx", st)
    st, cf = request("GET", f"/api/admin/finance/cash-flow?from={dstr(d1)}&to={dstr(d3)}", token=TOKEN)
    mv = [m for m in (cf.get("movements") if isinstance(cf, dict) else []) or []
          if order_number and order_number in (m.get("description") or "")]
    R.check("PP.excluir.caixa_limpo", len(mv) == 0, 0, len(mv))
    st, summ = request("GET", f"/api/admin/finance/orders/{oid}/payments", token=TOKEN)
    R.check("PP.excluir.volta_pendente", isinstance(summ, dict) and summ.get("paymentStatus") == "PENDENTE",
            "PENDENTE", summ.get("paymentStatus") if isinstance(summ, dict) else None)

    # PP4. Validações do cronograma (todas 400, e nada é gravado)
    base = lambda rows, **kw: pix_payload(300.00, rows, **kw)
    ok2 = [(dstr(d1), 150.00), (dstr(d2), 150.00)]
    casos = [
        ("soma_menor", base([(dstr(d1), 100.00), (dstr(d2), 100.00)])),
        ("soma_maior", base([(dstr(d1), 200.00), (dstr(d2), 200.00)])),
        ("uma_parcela", base([(dstr(d1), 300.00)])),
        ("sem_cronograma", {"method": "PIX_PARCELADO", "grossAmount": 300.00}),
        ("cronograma_vazio", {"method": "PIX_PARCELADO", "grossAmount": 300.00, "schedule": []}),
        ("parcela_sem_data", {"method": "PIX_PARCELADO", "grossAmount": 300.00,
                              "schedule": [{"amount": 150.00}, {"date": dstr(d2), "amount": 150.00}]}),
        ("parcela_sem_valor", {"method": "PIX_PARCELADO", "grossAmount": 300.00,
                               "schedule": [{"date": dstr(d1)}, {"date": dstr(d2), "amount": 300.00}]}),
        ("parcela_valor_zero", base([(dstr(d1), 300.00), (dstr(d2), 0.00)])),
        ("parcela_valor_negativo", base([(dstr(d1), 350.00), (dstr(d2), -50.00)])),
        ("com_taxa", base(ok2, feeAmount=1.00)),
        ("data_invalida", {"method": "PIX_PARCELADO", "grossAmount": 300.00,
                           "schedule": [{"date": "31/02/2027", "amount": 150.00}, {"date": dstr(d2), "amount": 150.00}]}),
        ("25_parcelas", base([(dstr(t + timedelta(days=i + 1)), 12.00) for i in range(25)])),
        ("valor_zero", pix_payload(0, ok2)),
    ]
    for nome, body in casos:
        st, _ = request("POST", f"/api/admin/finance/orders/{oid}/payments", token=TOKEN, body=body)
        R.check(f"PP.valida.{nome}.400", st == 400, 400, st)
    st, summ = request("GET", f"/api/admin/finance/orders/{oid}/payments", token=TOKEN)
    R.check("PP.valida.nada_gravado", isinstance(summ, dict) and len(summ.get("payments", [])) == 0, 0,
            len(summ.get("payments", [])) if isinstance(summ, dict) else None)
    # cronograma em outra forma de pagamento é recusado
    st, _ = request("POST", f"/api/admin/finance/orders/{oid}/payments", token=TOKEN,
                    body={"method": "PIX", "grossAmount": 300.00,
                          "schedule": [{"date": dstr(d1), "amount": 150.00}, {"date": dstr(d2), "amount": 150.00}]})
    R.check("PP.valida.cronograma_em_pix_avista.400", st == 400, 400, st)
    st, _ = request("POST", f"/api/admin/finance/orders/{oid}/payments", token=TOKEN,
                    body={"method": "CARTAO_CREDITO", "grossAmount": 300.00, "installments": 2,
                          "schedule": [{"date": dstr(d1), "amount": 150.00}, {"date": dstr(d2), "amount": 150.00}]})
    R.check("PP.valida.cronograma_em_credito.400", st == 400, 400, st)

    # PP5. Limites aceitos: 2 e 24 parcelas; centavos fechando; data passada e hoje
    st, b = request("POST", f"/api/admin/finance/orders/{oid}/payments", token=TOKEN,
                    body=pix_payload(300.00, [(dstr(t), 100.00), (dstr(t), 100.00), (dstr(t), 100.00)]))
    R.check("PP.limite.mesma_data_aceita", st == 201, 201, st)
    if isinstance(b, dict) and b.get("payments"):
        request("DELETE", f"/api/admin/finance/payments/{b['payments'][-1]['id']}", token=TOKEN)
    oid2 = F.make_confirmed_order(240.00)
    rows24 = [(dstr(t + timedelta(days=30 * (i + 1))), 10.00) for i in range(24)]
    st, b = request("POST", f"/api/admin/finance/orders/{oid2}/payments", token=TOKEN, body=pix_payload(240.00, rows24))
    R.check("PP.limite.24_parcelas.201", st == 201, 201, st)
    if isinstance(b, dict) and b.get("payments"):
        R.check("PP.limite.24_liquidacoes", len(b["payments"][0]["settlements"]) == 24, 24,
                len(b["payments"][0]["settlements"]))
    oid3 = F.make_confirmed_order(100.00)
    st, b = request("POST", f"/api/admin/finance/orders/{oid3}/payments", token=TOKEN,
                    body=pix_payload(100.00, [(dstr(t), 33.33), (dstr(t + timedelta(days=30)), 33.33),
                                              (dstr(t + timedelta(days=60)), 33.34)]))
    R.check("PP.centavos.33_33_33_34.201", st == 201, 201, st)
    oid4 = F.make_confirmed_order(100.00)
    st, b = request("POST", f"/api/admin/finance/orders/{oid4}/payments", token=TOKEN,
                    body=pix_payload(100.00, [(dstr(t - timedelta(days=3)), 40.00), (dstr(t + timedelta(days=30)), 60.00)]))
    R.check("PP.data_passada.201", st == 201, 201, st)

    # PP6. Composição: parte Pix à vista + parte Pix parcelado -> PAGO
    oid5 = F.make_confirmed_order(300.00)
    st, b = request("POST", f"/api/admin/finance/orders/{oid5}/payments", token=TOKEN,
                    body={"method": "PIX", "grossAmount": 100.00})
    R.check("PP.misto.pix_avista.201", st == 201, 201, st)
    R.check("PP.misto.parcial", isinstance(b, dict) and b.get("paymentStatus") == "PARCIAL", "PARCIAL",
            b.get("paymentStatus") if isinstance(b, dict) else None)
    st, b = request("POST", f"/api/admin/finance/orders/{oid5}/payments", token=TOKEN,
                    body=pix_payload(200.00, [(dstr(t + timedelta(days=15)), 120.00), (dstr(t + timedelta(days=45)), 80.00)]))
    R.check("PP.misto.parcelado.201", st == 201, 201, st)
    R.check("PP.misto.quita", isinstance(b, dict) and b.get("paymentStatus") == "PAGO", "PAGO",
            b.get("paymentStatus") if isinstance(b, dict) else None)

    # PP7. Regressão das outras formas (continuam como antes)
    oid6 = F.make_confirmed_order(300.00)
    st, b = request("POST", f"/api/admin/finance/orders/{oid6}/payments", token=TOKEN,
                    body={"method": "CARTAO_CREDITO", "grossAmount": 300.00, "installments": 3})
    sts = b["payments"][0]["settlements"] if isinstance(b, dict) and b.get("payments") else []
    R.check("PP.regressao.credito3x_d30_d60_d90",
            [s["expectedDate"] for s in sts] == [dstr(t + timedelta(days=30 * n)) for n in (1, 2, 3)],
            "D+30/60/90", [s["expectedDate"] for s in sts])
    oid7 = F.make_confirmed_order(80.00)
    st, b = request("POST", f"/api/admin/finance/orders/{oid7}/payments", token=TOKEN,
                    body={"method": "PIX", "grossAmount": 80.00})
    sts = b["payments"][0]["settlements"] if isinstance(b, dict) and b.get("payments") else []
    R.check("PP.regressao.pix_avista_d0", len(sts) == 1 and sts[0]["expectedDate"] == dstr(t), dstr(t),
            sts[0]["expectedDate"] if sts else None)
    st, _ = request("POST", f"/api/admin/finance/orders/{oid7}/payments", token=TOKEN,
                    body={"method": "PIX_PARCELADOX", "grossAmount": 10.00})
    R.check("PP.regressao.metodo_invalido.400", st == 400, 400, st)

    # PP8. RBAC
    st, _ = request("POST", f"/api/admin/finance/orders/{oid}/payments", no_cookie=True,
                    body=pix_payload(300.00, ok2))
    R.check("PP.rbac.sem_login_nega", st in (401, 403), "401/403", st)

    # PP9. Desconto + Pix parcelado juntos: parcelas somam o total COM desconto
    pid = new_product(100.00)
    st, o = direct_order([{"productId": pid, "quantity": 3, "discountAmount": 10.00}], confirm=True)  # 3 x 90 = 270
    st, b = request("POST", f"/api/admin/finance/orders/{o['id']}/payments", token=TOKEN,
                    body=pix_payload(270.00, [(dstr(t), 90.00), (dstr(t + timedelta(days=30)), 90.00),
                                              (dstr(t + timedelta(days=60)), 90.00)]))
    R.check("PP.com_desconto.201", st == 201, 201, st)
    R.check("PP.com_desconto.quita", isinstance(b, dict) and b.get("paymentStatus") == "PAGO", "PAGO",
            b.get("paymentStatus") if isinstance(b, dict) else None)


def main():
    t0 = time.time()
    try:
        suite_dc()
        suite_pp()
    finally:
        F.cleanup_fin()
    dt = time.time() - t0
    total = R.passed + R.failed
    print("\n" + "=" * 60)
    print(f"TOTAL: {total} testes | PASS: {R.passed} | FAIL: {R.failed} | {dt:.1f}s")
    print("=" * 60)
    if R.failures:
        print("\nFALHAS:")
        for name, exp, got in R.failures:
            print(f"  - {name}: esperado={exp} obtido={got}")
    sys.exit(0 if R.failed == 0 else 1)


if __name__ == "__main__":
    main()
