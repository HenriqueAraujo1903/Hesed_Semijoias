package com.hesed.controllers;

import com.hesed.dto.CheckoutInitRequest;
import com.hesed.dto.CheckoutInitResponse;
import com.hesed.dto.OrderResponse;
import com.hesed.models.Customer;
import com.hesed.models.Order;
import com.hesed.repositories.CustomerRepository;
import com.hesed.repositories.OrderRepository;
import com.hesed.services.MercadoPagoService;
import com.hesed.services.OrderService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.UUID;

/**
 * Ponto de entrada do checkout pelo catálogo.
 *
 * POST /api/checkout/init   — cliente autenticado (ROLE_CUSTOMER) envia a sacola.
 *   1. Cria o pedido como PENDENTE no sistema.
 *   2. Cria a preferência no Mercado Pago.
 *   3. Grava o mpPreferenceId no pedido.
 *   4. Devolve a URL do checkout para o frontend redirecionar o cliente.
 *
 * POST /api/checkout/webhook — notificação do MP (público, validado internamente).
 *   Ver MercadoPagoWebhookController.
 */
@RestController
@RequestMapping("/api/checkout")
public class CheckoutController {

    private final OrderService orderService;
    private final OrderRepository orderRepository;
    private final CustomerRepository customerRepository;
    private final MercadoPagoService mercadoPagoService;

    public CheckoutController(OrderService orderService,
                               OrderRepository orderRepository,
                               CustomerRepository customerRepository,
                               MercadoPagoService mercadoPagoService) {
        this.orderService = orderService;
        this.orderRepository = orderRepository;
        this.customerRepository = customerRepository;
        this.mercadoPagoService = mercadoPagoService;
    }

    @PostMapping("/init")
    public ResponseEntity<?> init(@Valid @RequestBody CheckoutInitRequest request,
                                  Authentication auth) {
        if (auth == null || !auth.isAuthenticated()) {
            return ResponseEntity.status(401).body(Map.of("error", "Faça login para finalizar o pedido."));
        }

        try {
            UUID customerId = UUID.fromString(auth.getName());
            Customer customer = customerRepository.findById(customerId)
                    .orElseThrow(() -> new RuntimeException("Cliente não encontrado."));

            // Cria o pedido como PENDENTE vinculado ao cliente
            Order order = orderService.createForCheckout(
                    customer,
                    request.getProductIds(),
                    request.getNotes()
            );

            // Cria a preferência no Mercado Pago e grava o ID no pedido
            MercadoPagoService.PreferenceResult pref = mercadoPagoService.createPreference(order);
            order.setMpPreferenceId(pref.preferenceId());
            orderRepository.save(order);

            return ResponseEntity.ok(new CheckoutInitResponse(
                    order.getId(),
                    order.getOrderNumber(),
                    order.getTotalAmount(),
                    pref.checkoutUrl()
            ));

        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    /** Consulta o status de um pedido pelo ID (cliente autenticado, dono do pedido). */
    @GetMapping("/order/{id}")
    public ResponseEntity<?> orderStatus(@PathVariable UUID id, Authentication auth) {
        if (auth == null || !auth.isAuthenticated()) {
            return ResponseEntity.status(401).body(Map.of("error", "Não autenticado."));
        }
        UUID customerId = UUID.fromString(auth.getName());
        return orderRepository.findById(id)
                .filter(o -> o.getCustomer() != null && customerId.equals(o.getCustomer().getId()))
                .map(o -> ResponseEntity.ok(OrderResponse.fromPublic(o)))
                .orElse(ResponseEntity.status(404).build());
    }
}
