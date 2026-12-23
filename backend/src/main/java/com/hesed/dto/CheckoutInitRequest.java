package com.hesed.dto;

import jakarta.validation.constraints.NotEmpty;
import lombok.Data;

import java.util.List;
import java.util.UUID;

/**
 * Payload enviado pelo catálogo ao iniciar o checkout com pagamento.
 * O cliente já está autenticado (cookie jwt_customer) — o customerId
 * é extraído do token no backend.
 */
@Data
public class CheckoutInitRequest {

    @NotEmpty(message = "O pedido deve conter ao menos um item.")
    private List<UUID> productIds;

    private String notes;
}
