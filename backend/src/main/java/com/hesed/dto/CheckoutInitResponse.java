package com.hesed.dto;

import lombok.AllArgsConstructor;
import lombok.Data;

import java.math.BigDecimal;
import java.util.UUID;

/** Retorno do POST /api/checkout/init. */
@Data
@AllArgsConstructor
public class CheckoutInitResponse {
    /** ID do pedido criado no sistema. */
    private UUID orderId;
    /** Número legível, ex: HSD-20260903-1234. */
    private String orderNumber;
    /** Valor total do pedido. */
    private BigDecimal totalAmount;
    /** URL do Checkout Pro do Mercado Pago (ou URL stub em dev). */
    private String checkoutUrl;
}
