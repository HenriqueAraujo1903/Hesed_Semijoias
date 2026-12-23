package com.hesed.controllers;

import com.hesed.dto.OrderResponse;
import com.hesed.repositories.OrderRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Pedidos visíveis ao próprio cliente logado (ROLE_CUSTOMER).
 * Retorna apenas os pedidos vinculados ao customerId do token —
 * o cliente nunca enxerga pedidos de outras pessoas.
 */
@RestController
@RequestMapping("/api/customer/orders")
public class CustomerOrderController {

    private final OrderRepository orderRepository;

    public CustomerOrderController(OrderRepository orderRepository) {
        this.orderRepository = orderRepository;
    }

    /** Lista todos os pedidos do cliente autenticado, mais recentes primeiro. */
    @GetMapping
    public ResponseEntity<?> list(Authentication auth) {
        if (auth == null || !auth.isAuthenticated()) {
            return ResponseEntity.status(401).body(Map.of("error", "Não autenticado."));
        }
        UUID customerId = UUID.fromString(auth.getName());
        List<OrderResponse> orders = orderRepository
                .findByCustomerId(customerId)
                .stream()
                .map(OrderResponse::fromPublic)
                .toList();
        return ResponseEntity.ok(orders);
    }

    /** Detalhe de um pedido específico do cliente. */
    @GetMapping("/{id}")
    public ResponseEntity<?> detail(@PathVariable UUID id, Authentication auth) {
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
