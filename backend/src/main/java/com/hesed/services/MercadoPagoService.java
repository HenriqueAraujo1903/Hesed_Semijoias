package com.hesed.services;

import com.hesed.models.Order;
import com.hesed.models.OrderItem;
import com.mercadopago.MercadoPagoConfig;
import com.mercadopago.client.preference.*;
import com.mercadopago.resources.preference.Preference;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

/**
 * Integração com o Mercado Pago (Checkout Pro).
 *
 * Quando MP_ENABLED=false (padrão enquanto a conta não for criada), o serviço
 * opera em modo stub: devolve uma URL fictícia de pagamento e simula o webhook
 * localmente. Assim o fluxo completo pode ser testado antes de ter a conta.
 *
 * Quando MP_ENABLED=true, o access token real é obrigatório.
 */
@Service
public class MercadoPagoService {

    private static final Logger log = LoggerFactory.getLogger(MercadoPagoService.class);

    @Value("${app.mp.enabled:false}")
    private boolean mpEnabled;

    @Value("${app.mp.access-token:}")
    private String accessToken;

    @Value("${app.mp.back-url-success:http://localhost:5173/catalogo/resultado?payment=success}")
    private String backUrlSuccess;

    @Value("${app.mp.back-url-failure:http://localhost:5173/catalogo/resultado?payment=failure}")
    private String backUrlFailure;

    @Value("${app.mp.back-url-pending:http://localhost:5173/catalogo/resultado?payment=pending}")
    private String backUrlPending;

    @Value("${app.mp.webhook-url:}")
    private String webhookUrl;

    /**
     * Cria uma preferência de pagamento no Mercado Pago para o pedido informado.
     * Retorna a URL do checkout (init_point) a ser aberta pelo cliente.
     *
     * Em modo stub, devolve uma URL de retorno direto simulando aprovação.
     */
    public PreferenceResult createPreference(Order order) {
        if (!mpEnabled) {
            log.info("[MP STUB] Simulando preferência para pedido {}", order.getOrderNumber());
            String stubUrl = backUrlSuccess + "&order=" + order.getId() + "&stub=true";
            return new PreferenceResult("stub-preference-" + order.getId(), stubUrl);
        }

        try {
            MercadoPagoConfig.setAccessToken(accessToken);

            List<PreferenceItemRequest> items = buildItems(order);

            PreferenceBackUrlsRequest backUrls = PreferenceBackUrlsRequest.builder()
                    .success(backUrlSuccess + "&order=" + order.getId())
                    .failure(backUrlFailure + "&order=" + order.getId())
                    .pending(backUrlPending + "&order=" + order.getId())
                    .build();

            PreferenceRequest.PreferenceRequestBuilder builder = PreferenceRequest.builder()
                    .externalReference(order.getId().toString())
                    .items(items)
                    .backUrls(backUrls)
                    .autoReturn("approved");

            if (webhookUrl != null && !webhookUrl.isBlank()) {
                builder.notificationUrl(webhookUrl);
            }

            Preference preference = new PreferenceClient().create(builder.build());
            return new PreferenceResult(preference.getId(), preference.getInitPoint());

        } catch (Exception e) {
            log.error("[MP] Erro ao criar preferência para pedido {}: {}", order.getOrderNumber(), e.getMessage());
            throw new RuntimeException("Erro ao iniciar pagamento. Tente novamente.", e);
        }
    }

    private List<PreferenceItemRequest> buildItems(Order order) {
        List<PreferenceItemRequest> items = new ArrayList<>();
        for (OrderItem oi : order.getItems()) {
            int qty = oi.getQuantity() != null ? oi.getQuantity() : 1;
            BigDecimal price = oi.getEffectivePrice() != null ? oi.getEffectivePrice() : BigDecimal.ZERO;

            items.add(PreferenceItemRequest.builder()
                    .id(oi.getProductSku())
                    .title(oi.getProductName())
                    .quantity(qty)
                    .unitPrice(price)
                    .currencyId("BRL")
                    .build());
        }
        return items;
    }

    /** Resultado da criação de preferência: ID e URL do checkout. */
    public record PreferenceResult(String preferenceId, String checkoutUrl) {}
}
