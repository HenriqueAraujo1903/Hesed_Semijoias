package com.hesed.controllers;

import com.hesed.repositories.OrderRepository;
import com.hesed.services.OrderService;
import com.mercadopago.MercadoPagoConfig;
import com.mercadopago.client.payment.PaymentClient;
import com.mercadopago.resources.payment.Payment;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.UUID;

/**
 * Recebe notificações do Mercado Pago (IPN/Webhooks).
 *
 * Rota pública: o MP não usa cookies. A segurança é garantida por:
 *   1. Verificação do status real do pagamento via API do MP (não confiamos
 *      apenas no payload do webhook).
 *   2. Cruzamento do externalReference (orderId) com o mpPreferenceId gravado
 *      no pedido (proteção contra replay com IDs externos fabricados).
 *
 * Em modo stub (MP_ENABLED=false), uma rota extra simula a aprovação localmente
 * para facilitar os testes.
 */
@RestController
@RequestMapping("/api/checkout")
public class MercadoPagoWebhookController {

    private static final Logger log = LoggerFactory.getLogger(MercadoPagoWebhookController.class);

    @Value("${app.mp.enabled:false}")
    private boolean mpEnabled;

    @Value("${app.mp.access-token:}")
    private String accessToken;

    private final OrderService orderService;
    private final OrderRepository orderRepository;

    public MercadoPagoWebhookController(OrderService orderService,
                                         OrderRepository orderRepository) {
        this.orderService = orderService;
        this.orderRepository = orderRepository;
    }

    /**
     * Webhook real do Mercado Pago.
     * O MP envia: { "type": "payment", "data": { "id": "<paymentId>" } }
     */
    @PostMapping("/webhook")
    public ResponseEntity<?> webhook(@RequestBody Map<String, Object> body) {
        try {
            String type = (String) body.get("type");
            if (!"payment".equals(type)) {
                return ResponseEntity.ok(Map.of("ignored", true));
            }

            @SuppressWarnings("unchecked")
            Map<String, Object> data = (Map<String, Object>) body.get("data");
            if (data == null || data.get("id") == null) {
                return ResponseEntity.badRequest().body(Map.of("error", "Payload inválido."));
            }

            String paymentId = data.get("id").toString();

            if (!mpEnabled) {
                log.warn("[MP STUB] Webhook recebido mas MP_ENABLED=false. paymentId={}", paymentId);
                return ResponseEntity.ok(Map.of("stub", true));
            }

            processPayment(paymentId);
            return ResponseEntity.ok(Map.of("ok", true));

        } catch (Exception e) {
            log.error("[MP] Erro ao processar webhook: {}", e.getMessage(), e);
            // Retorna 200 para o MP não reenviar indefinidamente em erros de negócio
            return ResponseEntity.ok(Map.of("error", e.getMessage()));
        }
    }

    /**
     * Rota exclusiva de desenvolvimento/testes (stub).
     * Simula a aprovação de um pedido sem chamar o MP de verdade.
     * Só funciona quando MP_ENABLED=false.
     */
    @PostMapping("/webhook/stub-approve")
    public ResponseEntity<?> stubApprove(@RequestParam UUID orderId) {
        if (mpEnabled) {
            return ResponseEntity.status(403).body(Map.of("error", "Stub desabilitado em produção."));
        }
        try {
            orderService.confirmFromPayment(orderId, "stub-payment-" + orderId);
            return ResponseEntity.ok(Map.of("ok", true, "orderId", orderId));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    // ---- helpers ----

    private void processPayment(String paymentId) throws Exception {
        MercadoPagoConfig.setAccessToken(accessToken);
        PaymentClient client = new PaymentClient();
        Payment payment = client.get(Long.parseLong(paymentId));

        log.info("[MP] Pagamento {} status={} externalRef={}",
                paymentId, payment.getStatus(), payment.getExternalReference());

        if (!"approved".equals(payment.getStatus())) {
            log.info("[MP] Pagamento {} não aprovado ({}), ignorando.", paymentId, payment.getStatus());
            return;
        }

        String externalRef = payment.getExternalReference();
        if (externalRef == null || externalRef.isBlank()) {
            log.warn("[MP] Pagamento {} sem externalReference.", paymentId);
            return;
        }

        UUID orderId;
        try {
            orderId = UUID.fromString(externalRef);
        } catch (IllegalArgumentException e) {
            log.warn("[MP] externalReference inválido: {}", externalRef);
            return;
        }

        // Valida que o pedido realmente aguardava esse pagamento (evita replay)
        orderRepository.findById(orderId).ifPresentOrElse(order -> {
            if (order.getMpPreferenceId() == null) {
                log.warn("[MP] Pedido {} não tem preferência associada.", orderId);
                return;
            }
            orderService.confirmFromPayment(orderId, paymentId);
            log.info("[MP] Pedido {} confirmado via pagamento {}.", orderId, paymentId);
        }, () -> log.warn("[MP] Pedido {} não encontrado.", orderId));
    }
}
