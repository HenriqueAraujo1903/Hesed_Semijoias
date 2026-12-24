package com.hesed.services;

import com.hesed.models.Order;
import com.hesed.repositories.CustomerRepository;
import com.hesed.repositories.OrderRepository;
import com.hesed.repositories.ProductRepository;
import com.hesed.repositories.PromotionRepository;
import com.hesed.repositories.StockMovementRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Testes do OrderService focados na regra de resolução de pedido: nome E
 * telefone do cliente são obrigatórios para CONFIRMAR e CANCELAR (necessários
 * para o aviso automático via WhatsApp).
 *
 * Nota: StockService é uma classe concreta e o Mockito não consegue mocká-la
 * neste JDK (bug Byte Buddy/JDK 26). Por isso usamos um StockService REAL com
 * repositórios mockados — como os pedidos de teste não têm itens, os métodos
 * de baixa/estorno percorrem lista vazia e não tocam os repositórios.
 */
@ExtendWith(MockitoExtension.class)
class OrderServiceTest {

    @Mock private OrderRepository orderRepository;
    @Mock private ProductRepository productRepository;
    @Mock private PromotionRepository promotionRepository;
    @Mock private StockMovementRepository stockMovementRepository;
    @Mock private CustomerRepository customerRepository;

    private OrderService orderService;

    @BeforeEach
    void setUp() {
        StockService stockService = new StockService(productRepository, stockMovementRepository);
        orderService = new OrderService(orderRepository, productRepository, promotionRepository,
                stockService, customerRepository);
    }

    private Order pendingOrder(String name, String phone) {
        Order o = Order.builder()
                .id(UUID.randomUUID())
                .orderNumber("HSD-1")
                .status("PENDENTE")
                .customerName(name)
                .customerPhone(phone)
                .build();
        lenient().when(orderRepository.findById(o.getId())).thenReturn(Optional.of(o));
        lenient().when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));
        return o;
    }

    @Test
    @DisplayName("confirmar sem telefone é bloqueado (mesmo com nome)")
    void confirm_requiresPhone() {
        Order o = pendingOrder("Maria", null);

        assertThatThrownBy(() -> orderService.updateStatus(o.getId(), "CONFIRMADO"))
                .isInstanceOf(RuntimeException.class)
                .hasMessageContaining("telefone");

        verify(orderRepository, never()).save(any());
    }

    @Test
    @DisplayName("confirmar sem nome é bloqueado")
    void confirm_requiresName() {
        Order o = pendingOrder(null, "51999998888");

        assertThatThrownBy(() -> orderService.updateStatus(o.getId(), "CONFIRMADO"))
                .isInstanceOf(RuntimeException.class)
                .hasMessageContaining("nome");

        verify(orderRepository, never()).save(any());
    }

    @Test
    @DisplayName("cancelar sem telefone é bloqueado")
    void cancel_requiresPhone() {
        Order o = pendingOrder("Maria", "   ");

        assertThatThrownBy(() -> orderService.updateStatus(o.getId(), "CANCELADO"))
                .isInstanceOf(RuntimeException.class)
                .hasMessageContaining("telefone");

        verify(orderRepository, never()).save(any());
    }

    @Test
    @DisplayName("confirmar com nome e telefone: aplica status e resolvedAt")
    void confirm_okWithNameAndPhone() {
        Order o = pendingOrder("Maria", "(51) 99999-8888");

        var resp = orderService.updateStatus(o.getId(), "CONFIRMADO");

        assertThat(o.getStatus()).isEqualTo("CONFIRMADO");
        assertThat(o.getResolvedAt()).isNotNull();
        assertThat(resp.getStatus()).isEqualTo("CONFIRMADO");
    }

    @Test
    @DisplayName("cancelar com nome e telefone: aplica status")
    void cancel_okWithNameAndPhone() {
        Order o = pendingOrder("Maria", "51999998888");

        var resp = orderService.updateStatus(o.getId(), "CANCELADO");

        assertThat(o.getStatus()).isEqualTo("CANCELADO");
        assertThat(o.getResolvedAt()).isNotNull();
        assertThat(resp.getStatus()).isEqualTo("CANCELADO");
    }

    @Test
    @DisplayName("reabrir (PENDENTE) não exige nome/telefone")
    void reopen_doesNotRequireContact() {
        Order o = Order.builder()
                .id(UUID.randomUUID()).orderNumber("HSD-2").status("CONFIRMADO")
                .customerName(null).customerPhone(null).build();
        when(orderRepository.findById(o.getId())).thenReturn(Optional.of(o));
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));

        var resp = orderService.updateStatus(o.getId(), "PENDENTE");

        assertThat(o.getStatus()).isEqualTo("PENDENTE");
        assertThat(o.getResolvedAt()).isNull();
        assertThat(resp.getStatus()).isEqualTo("PENDENTE");
    }

    @Test
    @DisplayName("status inválido é rejeitado")
    void invalidStatus() {
        Order o = pendingOrder("Maria", "51999998888");
        assertThatThrownBy(() -> orderService.updateStatus(o.getId(), "ENTREGUE"))
                .isInstanceOf(RuntimeException.class)
                .hasMessageContaining("inválido");
    }

    @Test
    @DisplayName("venda direta com customerId: vincula cliente e preenche snapshot nome/telefone")
    void createDirect_withCustomerId_fillsSnapshot() {
        UUID cid = UUID.randomUUID();
        com.hesed.models.Customer c = com.hesed.models.Customer.builder()
                .id(cid).name("Maria Cadastrada").phone("51988887777").build();
        when(customerRepository.findById(cid)).thenReturn(Optional.of(c));
        when(orderRepository.existsByOrderNumber(any())).thenReturn(false);
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));

        var req = new com.hesed.dto.AdminOrderCreateRequest();
        var item = new com.hesed.dto.AdminOrderCreateRequest.Item();
        item.setProductId(UUID.randomUUID());
        item.setQuantity(1);
        item.setEffectivePrice(java.math.BigDecimal.TEN);
        req.setItems(java.util.List.of(item));
        req.setCustomerId(cid);
        req.setConfirm(false);
        when(productRepository.findById(item.getProductId()))
                .thenReturn(Optional.of(com.hesed.models.Product.builder()
                        .id(item.getProductId()).sku("SKU1").name("Anel")
                        .salePrice(java.math.BigDecimal.TEN).costPrice(java.math.BigDecimal.ONE).build()));
        when(promotionRepository.findActiveByProduct(any(), any())).thenReturn(java.util.List.of());

        var resp = orderService.createDirect(req);

        assertThat(resp.getCustomerId()).isEqualTo(cid);
        assertThat(resp.getCustomerName()).isEqualTo("Maria Cadastrada");
        assertThat(resp.getCustomerPhone()).isEqualTo("51988887777");
    }

    @Test
    @DisplayName("venda direta sem customerId: usa texto solto e não vincula cliente")
    void createDirect_withoutCustomerId_usesFreeText() {
        when(orderRepository.existsByOrderNumber(any())).thenReturn(false);
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));

        var req = new com.hesed.dto.AdminOrderCreateRequest();
        var item = new com.hesed.dto.AdminOrderCreateRequest.Item();
        item.setProductId(UUID.randomUUID());
        item.setQuantity(1);
        req.setItems(java.util.List.of(item));
        req.setCustomerName("Cliente Avulso");
        req.setCustomerPhone("5133330000");
        req.setConfirm(false);
        when(productRepository.findById(item.getProductId()))
                .thenReturn(Optional.of(com.hesed.models.Product.builder()
                        .id(item.getProductId()).sku("SKU2").name("Colar")
                        .salePrice(java.math.BigDecimal.TEN).costPrice(java.math.BigDecimal.ONE).build()));
        when(promotionRepository.findActiveByProduct(any(), any())).thenReturn(java.util.List.of());

        var resp = orderService.createDirect(req);

        assertThat(resp.getCustomerId()).isNull();
        assertThat(resp.getCustomerName()).isEqualTo("Cliente Avulso");
        assertThat(resp.getCustomerPhone()).isEqualTo("5133330000");
    }

    // ===========================================================================
    // Snapshot de preço no pedido — impacto financeiro da precificação.
    // O backend grava custo/venda FINAIS que vêm do produto; a mudança de UI
    // (cálculo de custo/venda/% lucro) não altera essas regras. Estes testes
    // travam o comportamento para pegar qualquer regressão.
    // ===========================================================================

    private com.hesed.dto.AdminOrderCreateRequest directReq(UUID productId, int qty, java.math.BigDecimal override) {
        var req = new com.hesed.dto.AdminOrderCreateRequest();
        var item = new com.hesed.dto.AdminOrderCreateRequest.Item();
        item.setProductId(productId);
        item.setQuantity(qty);
        item.setEffectivePrice(override);
        req.setItems(java.util.List.of(item));
        req.setConfirm(false);
        return req;
    }

    @Test
    @DisplayName("snapshot: item copia unitPrice=venda e costPrice=custo do produto (sem promoção)")
    void snapshot_copiesSalePriceAndCost() {
        when(orderRepository.existsByOrderNumber(any())).thenReturn(false);
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));
        UUID pid = UUID.randomUUID();
        // Produto precificado pela nova regra: fornecedor 176 → custo 88 → venda 88/0,15 = 586,67
        when(productRepository.findById(pid)).thenReturn(Optional.of(com.hesed.models.Product.builder()
                .id(pid).sku("AN-1").name("Anel").category("Anel")
                .salePrice(new java.math.BigDecimal("586.67")).costPrice(new java.math.BigDecimal("88.00")).build()));
        when(promotionRepository.findActiveByProduct(any(), any())).thenReturn(java.util.List.of());

        var resp = orderService.createDirect(directReq(pid, 2, null));

        var it = resp.getItems().get(0);
        assertThat(it.getUnitPrice()).isEqualByComparingTo("586.67");     // preço cheio = venda do produto
        assertThat(it.getEffectivePrice()).isEqualByComparingTo("586.67"); // sem promoção = preço cheio
        assertThat(it.getCostPrice()).isEqualByComparingTo("88.00");       // custo do snapshot
        assertThat(it.getWasPromotion()).isFalse();
        // Total = effectivePrice * qty
        assertThat(resp.getTotalAmount()).isEqualByComparingTo("1173.34");
    }

    @Test
    @DisplayName("snapshot: preço negociado (override) vira effectivePrice; custo permanece o do produto")
    void snapshot_overridePrice() {
        when(orderRepository.existsByOrderNumber(any())).thenReturn(false);
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));
        UUID pid = UUID.randomUUID();
        when(productRepository.findById(pid)).thenReturn(Optional.of(com.hesed.models.Product.builder()
                .id(pid).sku("AN-2").name("Brinco").category("Brinco")
                .salePrice(new java.math.BigDecimal("100.00")).costPrice(new java.math.BigDecimal("15.00")).build()));
        when(promotionRepository.findActiveByProduct(any(), any())).thenReturn(java.util.List.of());

        var resp = orderService.createDirect(directReq(pid, 1, new java.math.BigDecimal("90.00")));

        var it = resp.getItems().get(0);
        assertThat(it.getUnitPrice()).isEqualByComparingTo("100.00");     // referência = venda
        assertThat(it.getEffectivePrice()).isEqualByComparingTo("90.00"); // negociado
        assertThat(it.getCostPrice()).isEqualByComparingTo("15.00");      // custo inalterado (margem preservada)
        assertThat(resp.getTotalAmount()).isEqualByComparingTo("90.00");
    }

    @Test
    @DisplayName("venda CONSIGNADO: effectivePrice = preço de venda do lote; unitPrice/custo do produto")
    void consignmentSale_usesLotPrice() {
        when(orderRepository.existsByOrderNumber(any())).thenReturn(false);
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));
        UUID pid = UUID.randomUUID();
        when(productRepository.findById(pid)).thenReturn(Optional.of(com.hesed.models.Product.builder()
                .id(pid).sku("CG-1").name("Pulseira").category("Pulseira")
                .salePrice(new java.math.BigDecimal("200.00")).costPrice(new java.math.BigDecimal("30.00")).build()));

        // Preço do lote (unitSalePrice) diferente do salePrice atual do produto.
        var saleItem = new OrderService.ConsignmentSaleItem(pid, 3, new java.math.BigDecimal("180.00"));
        Order sale = orderService.createConsignmentSale("Maria Revendedora",
                java.util.List.of(saleItem), java.time.LocalDateTime.now());

        assertThat(sale.getChannel()).isEqualTo("CONSIGNADO");
        assertThat(sale.getStatus()).isEqualTo("CONFIRMADO");
        var it = sale.getItems().get(0);
        assertThat(it.getUnitPrice()).isEqualByComparingTo("200.00");     // referência = venda do produto
        assertThat(it.getEffectivePrice()).isEqualByComparingTo("180.00"); // preço praticado no lote
        assertThat(it.getCostPrice()).isEqualByComparingTo("30.00");       // custo entra na margem do dashboard
        assertThat(sale.getTotalAmount()).isEqualByComparingTo("540.00");  // 180 * 3
    }

    // ---- Desconto manual por peça ----

    private com.hesed.dto.AdminOrderCreateRequest discountReq(UUID productId, int qty,
            java.math.BigDecimal base, java.math.BigDecimal discount) {
        var req = directReq(productId, qty, base);
        req.getItems().get(0).setDiscountAmount(discount);
        return req;
    }

    private UUID productForDiscount(String sale, String cost) {
        lenient().when(orderRepository.existsByOrderNumber(any())).thenReturn(false);
        lenient().when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));
        UUID pid = UUID.randomUUID();
        lenient().when(productRepository.findById(pid)).thenReturn(Optional.of(com.hesed.models.Product.builder()
                .id(pid).sku("DS-1").name("Colar").category("Colar")
                .salePrice(new java.math.BigDecimal(sale)).costPrice(new java.math.BigDecimal(cost)).build()));
        lenient().when(promotionRepository.findActiveByProduct(any(), any())).thenReturn(java.util.List.of());
        return pid;
    }

    @Test
    @DisplayName("desconto por peça: effectivePrice = preço - desconto; total = final x qtd; custo e preço cheio intactos")
    void discount_reducesEffectivePriceAndTotal() {
        UUID pid = productForDiscount("100.00", "20.00");
        var resp = orderService.createDirect(discountReq(pid, 3, null, new java.math.BigDecimal("12.50")));
        var it = resp.getItems().get(0);
        assertThat(it.getUnitPrice()).isEqualByComparingTo("100.00");      // preço cheio preservado
        assertThat(it.getDiscountAmount()).isEqualByComparingTo("12.50");   // desconto por unidade
        assertThat(it.getEffectivePrice()).isEqualByComparingTo("87.50");   // preço final cobrado
        assertThat(it.getCostPrice()).isEqualByComparingTo("20.00");        // custo não muda (margem cai)
        assertThat(it.getSubtotal()).isEqualByComparingTo("262.50");        // 87,50 x 3
        assertThat(resp.getTotalAmount()).isEqualByComparingTo("262.50");
    }

    @Test
    @DisplayName("desconto por peça: abate do preço negociado (override), não do preço cheio")
    void discount_appliesOverOverridePrice() {
        UUID pid = productForDiscount("100.00", "20.00");
        var resp = orderService.createDirect(discountReq(pid, 1,
                new java.math.BigDecimal("90.00"), new java.math.BigDecimal("10.00")));
        assertThat(resp.getItems().get(0).getEffectivePrice()).isEqualByComparingTo("80.00");
        assertThat(resp.getItems().get(0).getUnitPrice()).isEqualByComparingTo("100.00");
    }

    @Test
    @DisplayName("sem desconto: discountAmount = 0 e nada muda (compatibilidade)")
    void discount_absentMeansZero() {
        UUID pid = productForDiscount("100.00", "20.00");
        var resp = orderService.createDirect(discountReq(pid, 1, null, null));
        assertThat(resp.getItems().get(0).getDiscountAmount()).isEqualByComparingTo("0");
        assertThat(resp.getItems().get(0).getEffectivePrice()).isEqualByComparingTo("100.00");
    }

    @Test
    @DisplayName("desconto igual ao preço (peça de cortesia) é permitido; preço final = 0")
    void discount_equalToPriceAllowed() {
        UUID pid = productForDiscount("100.00", "20.00");
        var resp = orderService.createDirect(discountReq(pid, 1, null, new java.math.BigDecimal("100.00")));
        assertThat(resp.getItems().get(0).getEffectivePrice()).isEqualByComparingTo("0");
        assertThat(resp.getTotalAmount()).isEqualByComparingTo("0");
    }

    @Test
    @DisplayName("desconto maior que o preço da peça é recusado")
    void discount_greaterThanPriceRejected() {
        UUID pid = productForDiscount("100.00", "20.00");
        assertThatThrownBy(() -> orderService.createDirect(
                discountReq(pid, 1, null, new java.math.BigDecimal("100.01"))))
                .isInstanceOf(RuntimeException.class)
                .hasMessageContaining("maior que o preço");
        verify(orderRepository, never()).save(any());
    }

    @Test
    @DisplayName("desconto negativo é recusado")
    void discount_negativeRejected() {
        UUID pid = productForDiscount("100.00", "20.00");
        assertThatThrownBy(() -> orderService.createDirect(
                discountReq(pid, 1, null, new java.math.BigDecimal("-1"))))
                .isInstanceOf(RuntimeException.class)
                .hasMessageContaining("negativo");
    }

    // ---- Desconto no total do pedido (rateado entre os itens) ----

    private UUID lenientProduct(String sku, String sale) {
        UUID pid = UUID.randomUUID();
        lenient().when(productRepository.findById(pid)).thenReturn(Optional.of(com.hesed.models.Product.builder()
                .id(pid).sku(sku).name("Prod " + sku).category("Anel")
                .salePrice(new java.math.BigDecimal(sale)).costPrice(new java.math.BigDecimal("10.00")).build()));
        return pid;
    }

    private com.hesed.dto.AdminOrderCreateRequest orderDiscountReq(String orderDiscount, Object[]... lines) {
        var req = new com.hesed.dto.AdminOrderCreateRequest();
        var items = new java.util.ArrayList<com.hesed.dto.AdminOrderCreateRequest.Item>();
        for (Object[] l : lines) {
            var it = new com.hesed.dto.AdminOrderCreateRequest.Item();
            it.setProductId((UUID) l[0]);
            it.setQuantity((Integer) l[1]);
            if (l.length > 2 && l[2] != null) it.setDiscountAmount(new java.math.BigDecimal((String) l[2]));
            items.add(it);
        }
        req.setItems(items);
        if (orderDiscount != null) req.setDiscountAmount(new java.math.BigDecimal(orderDiscount));
        req.setConfirm(false);
        lenient().when(orderRepository.existsByOrderNumber(any())).thenReturn(false);
        lenient().when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));
        lenient().when(promotionRepository.findActiveByProduct(any(), any())).thenReturn(java.util.List.of());
        return req;
    }

    private java.math.BigDecimal sumShares(com.hesed.dto.OrderResponse r) {
        return r.getItems().stream().map(com.hesed.dto.OrderResponse.Item::getOrderDiscountShare)
                .reduce(java.math.BigDecimal.ZERO, java.math.BigDecimal::add);
    }

    @Test
    @DisplayName("desconto no pedido: total = itens - desconto; rateio proporcional à linha e soma igual ao desconto")
    void orderDiscount_reducesTotalAndAllocatesProportionally() {
        UUID a = lenientProduct("A", "100.00");
        UUID b = lenientProduct("B", "50.00");
        var resp = orderService.createDirect(orderDiscountReq("30.00", new Object[]{a, 1}, new Object[]{b, 1}));
        assertThat(resp.getDiscountAmount()).isEqualByComparingTo("30.00");
        assertThat(resp.getTotalAmount()).isEqualByComparingTo("120.00");
        assertThat(resp.getItems().get(0).getOrderDiscountShare()).isEqualByComparingTo("20.00");
        assertThat(resp.getItems().get(1).getOrderDiscountShare()).isEqualByComparingTo("10.00");
        assertThat(sumShares(resp)).isEqualByComparingTo("30.00");
        // o preço final por peça NÃO muda: o desconto do pedido não vira desconto por peça
        assertThat(resp.getItems().get(0).getEffectivePrice()).isEqualByComparingTo("100.00");
        assertThat(resp.getItems().get(0).getDiscountAmount()).isEqualByComparingTo("0");
    }

    @Test
    @DisplayName("desconto no pedido: centavos de arredondamento são distribuídos e a soma fecha exatamente")
    void orderDiscount_roundingSumsExactly() {
        UUID a = lenientProduct("A", "33.33");
        UUID b = lenientProduct("B", "33.33");
        UUID c = lenientProduct("C", "33.33");
        var resp = orderService.createDirect(orderDiscountReq("10.00",
                new Object[]{a, 1}, new Object[]{b, 1}, new Object[]{c, 1}));
        assertThat(sumShares(resp)).isEqualByComparingTo("10.00");
        assertThat(resp.getTotalAmount()).isEqualByComparingTo("89.99");   // 99.99 - 10.00
        resp.getItems().forEach(i -> assertThat(i.getOrderDiscountShare()).isBetween(
                new java.math.BigDecimal("3.33"), new java.math.BigDecimal("3.34")));
    }

    @Test
    @DisplayName("desconto no pedido combina com desconto por peça e quantidade > 1")
    void orderDiscount_withPieceDiscountAndQuantity() {
        UUID a = lenientProduct("A", "100.00");
        // 2 x (100 - 10) = 180; desconto do pedido 20 -> total 160
        var resp = orderService.createDirect(orderDiscountReq("20.00", new Object[]{a, 2, "10.00"}));
        assertThat(resp.getItems().get(0).getEffectivePrice()).isEqualByComparingTo("90.00");
        assertThat(resp.getItems().get(0).getOrderDiscountShare()).isEqualByComparingTo("20.00");
        assertThat(resp.getTotalAmount()).isEqualByComparingTo("160.00");
    }

    @Test
    @DisplayName("desconto igual ao total dos itens é permitido (total 0)")
    void orderDiscount_equalToItemsTotalAllowed() {
        UUID a = lenientProduct("A", "100.00");
        UUID b = lenientProduct("B", "50.00");
        var resp = orderService.createDirect(orderDiscountReq("150.00", new Object[]{a, 1}, new Object[]{b, 1}));
        assertThat(resp.getTotalAmount()).isEqualByComparingTo("0");
        assertThat(resp.getItems().get(0).getOrderDiscountShare()).isEqualByComparingTo("100.00");
        assertThat(resp.getItems().get(1).getOrderDiscountShare()).isEqualByComparingTo("50.00");
    }

    @Test
    @DisplayName("desconto maior que o total dos itens é recusado e nada é salvo")
    void orderDiscount_greaterThanItemsRejected() {
        UUID a = lenientProduct("A", "100.00");
        assertThatThrownBy(() -> orderService.createDirect(orderDiscountReq("100.01", new Object[]{a, 1})))
                .isInstanceOf(RuntimeException.class).hasMessageContaining("maior que o total dos itens");
        verify(orderRepository, never()).save(any());
    }

    @Test
    @DisplayName("desconto negativo no pedido é recusado")
    void orderDiscount_negativeRejected() {
        UUID a = lenientProduct("A", "100.00");
        assertThatThrownBy(() -> orderService.createDirect(orderDiscountReq("-5.00", new Object[]{a, 1})))
                .isInstanceOf(RuntimeException.class).hasMessageContaining("negativo");
    }

    @Test
    @DisplayName("sem desconto no pedido: tudo como antes (desconto 0, rateio 0)")
    void orderDiscount_absentMeansZero() {
        UUID a = lenientProduct("A", "100.00");
        var resp = orderService.createDirect(orderDiscountReq(null, new Object[]{a, 1}));
        assertThat(resp.getDiscountAmount()).isEqualByComparingTo("0");
        assertThat(resp.getItems().get(0).getOrderDiscountShare()).isEqualByComparingTo("0");
        assertThat(resp.getTotalAmount()).isEqualByComparingTo("100.00");
    }

    @Test
    @DisplayName("editar pedido pendente: rateio é refeito (trocar itens) e pode ser removido")
    void orderDiscount_updateRecomputesAllocation() {
        UUID a = lenientProduct("A", "100.00");
        UUID b = lenientProduct("B", "100.00");
        Order o = pendingOrder("Maria", "51999998888");
        var req = new com.hesed.dto.OrderUpdateRequest();
        var ia = new com.hesed.dto.OrderUpdateRequest.Item(); ia.setProductId(a); ia.setQuantity(1);
        var ib = new com.hesed.dto.OrderUpdateRequest.Item(); ib.setProductId(b); ib.setQuantity(1);
        req.setItems(java.util.List.of(ia, ib));
        req.setDiscountAmount(new java.math.BigDecimal("40.00"));
        lenient().when(promotionRepository.findActiveByProduct(any(), any())).thenReturn(java.util.List.of());
        var resp = orderService.update(o.getId(), req);
        assertThat(resp.getTotalAmount()).isEqualByComparingTo("160.00");
        assertThat(sumShares(resp)).isEqualByComparingTo("40.00");

        // remove um item: o desconto passa a ser rateado só no que restou
        req.setItems(java.util.List.of(ia));
        resp = orderService.update(o.getId(), req);
        assertThat(resp.getTotalAmount()).isEqualByComparingTo("60.00");
        assertThat(resp.getItems().get(0).getOrderDiscountShare()).isEqualByComparingTo("40.00");

        // remove o desconto
        req.setDiscountAmount(null);
        resp = orderService.update(o.getId(), req);
        assertThat(resp.getTotalAmount()).isEqualByComparingTo("100.00");
        assertThat(resp.getItems().get(0).getOrderDiscountShare()).isEqualByComparingTo("0");

        // itens passam a valer menos que o desconto -> recusa
        req.setDiscountAmount(new java.math.BigDecimal("150.00"));
        assertThatThrownBy(() -> orderService.update(o.getId(), req))
                .isInstanceOf(RuntimeException.class).hasMessageContaining("maior que o total dos itens");
    }
}
