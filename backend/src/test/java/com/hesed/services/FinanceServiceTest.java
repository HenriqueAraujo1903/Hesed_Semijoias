package com.hesed.services;

import com.hesed.dto.PaymentRequest;
import com.hesed.models.Order;
import com.hesed.models.Payment;
import com.hesed.models.PaymentSettlement;
import com.hesed.repositories.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Testes do registro de pagamento no FinanceService, com foco no Pix parcelado:
 * cada parcela (data + valor informados) vira uma liquidação (recebível) própria.
 * O AnalyticsService não é usado nesse fluxo e fica nulo (classe concreta que o
 * Mockito não consegue mockar neste JDK).
 */
@ExtendWith(MockitoExtension.class)
class FinanceServiceTest {

    @Mock private ExpenseRepository expenseRepository;
    @Mock private ExpenseCategoryRepository expenseCategoryRepository;
    @Mock private ExpenseInstallmentRepository installmentRepository;
    @Mock private PaymentRepository paymentRepository;
    @Mock private PaymentSettlementRepository settlementRepository;
    @Mock private CashEntryRepository cashEntryRepository;
    @Mock private OrderRepository orderRepository;
    @Mock private SupplierRepository supplierRepository;
    @Mock private ConsignmentRepository consignmentRepository;
    @Mock private OrderItemRepository orderItemRepository;

    private FinanceService service;
    private Order order;

    @BeforeEach
    void setUp() {
        service = new FinanceService(expenseRepository, expenseCategoryRepository, installmentRepository,
                paymentRepository, settlementRepository, cashEntryRepository, orderRepository,
                supplierRepository, consignmentRepository, null, orderItemRepository);
        order = Order.builder().id(UUID.randomUUID()).orderNumber("HSD-1")
                .totalAmount(new BigDecimal("300.00")).build();
        when(orderRepository.findById(order.getId())).thenReturn(Optional.of(order));
    }

    private PaymentRequest.ScheduleItem parcela(String date, String amount) {
        var it = new PaymentRequest.ScheduleItem();
        it.setDate(LocalDate.parse(date));
        it.setAmount(new BigDecimal(amount));
        return it;
    }

    private PaymentRequest pixParcelado(String gross, PaymentRequest.ScheduleItem... parcelas) {
        var req = new PaymentRequest();
        req.setMethod("PIX_PARCELADO");
        req.setGrossAmount(new BigDecimal(gross));
        req.setSchedule(List.of(parcelas));
        return req;
    }

    @Test
    @DisplayName("Pix parcelado: cada parcela vira uma liquidação na data e valor informados, ordenadas por data")
    void pixParcelado_createsOneSettlementPerInstallment() {
        // informadas fora de ordem de propósito
        var req = pixParcelado("300.00",
                parcela("2027-02-10", "100.00"),
                parcela("2027-01-10", "150.00"),
                parcela("2027-03-10", "50.00"));
        service.registerPayment(order.getId(), req);

        ArgumentCaptor<Payment> cap = ArgumentCaptor.forClass(Payment.class);
        verify(paymentRepository).save(cap.capture());
        Payment p = cap.getValue();
        assertThat(p.getMethod()).isEqualTo("PIX_PARCELADO");
        assertThat(p.getInstallments()).isEqualTo(3);
        assertThat(p.getGrossAmount()).isEqualByComparingTo("300.00");
        assertThat(p.getFeeAmount()).isEqualByComparingTo("0");
        assertThat(p.getNetAmount()).isEqualByComparingTo("300.00");

        List<PaymentSettlement> s = p.getSettlements();
        assertThat(s).hasSize(3);
        assertThat(s).extracting(PaymentSettlement::getInstallmentNumber).containsExactly(1, 2, 3);
        assertThat(s).extracting(PaymentSettlement::getExpectedDate)
                .containsExactly(LocalDate.parse("2027-01-10"), LocalDate.parse("2027-02-10"), LocalDate.parse("2027-03-10"));
        assertThat(s.get(0).getNetAmount()).isEqualByComparingTo("150.00");
        assertThat(s.get(1).getNetAmount()).isEqualByComparingTo("100.00");
        assertThat(s.get(2).getNetAmount()).isEqualByComparingTo("50.00");
        assertThat(s).allMatch(x -> "PENDENTE".equals(x.getStatus()));
        // soma das liquidações = líquido do pagamento (nada some no caixa)
        assertThat(s.stream().map(PaymentSettlement::getNetAmount).reduce(BigDecimal.ZERO, BigDecimal::add))
                .isEqualByComparingTo(p.getNetAmount());
    }

    @Test
    @DisplayName("Pix parcelado: soma das parcelas diferente do valor é recusada")
    void pixParcelado_sumMismatchRejected() {
        var req = pixParcelado("300.00", parcela("2027-01-10", "100.00"), parcela("2027-02-10", "100.00"));
        assertThatThrownBy(() -> service.registerPayment(order.getId(), req))
                .isInstanceOf(RuntimeException.class)
                .hasMessageContaining("soma das parcelas");
        verify(paymentRepository, never()).save(any());
    }

    @Test
    @DisplayName("Pix parcelado: exige ao menos 2 parcelas")
    void pixParcelado_requiresTwoInstallments() {
        var req = pixParcelado("300.00", parcela("2027-01-10", "300.00"));
        assertThatThrownBy(() -> service.registerPayment(order.getId(), req))
                .isInstanceOf(RuntimeException.class).hasMessageContaining("ao menos 2 parcelas");
        var semCronograma = new PaymentRequest();
        semCronograma.setMethod("PIX_PARCELADO");
        semCronograma.setGrossAmount(new BigDecimal("300.00"));
        assertThatThrownBy(() -> service.registerPayment(order.getId(), semCronograma))
                .isInstanceOf(RuntimeException.class).hasMessageContaining("ao menos 2 parcelas");
    }

    @Test
    @DisplayName("Pix parcelado: parcela sem data ou com valor zero é recusada")
    void pixParcelado_invalidInstallmentRejected() {
        var semData = parcela("2027-01-10", "150.00");
        semData.setDate(null);
        assertThatThrownBy(() -> service.registerPayment(order.getId(),
                pixParcelado("300.00", semData, parcela("2027-02-10", "150.00"))))
                .isInstanceOf(RuntimeException.class).hasMessageContaining("data");
        assertThatThrownBy(() -> service.registerPayment(order.getId(),
                pixParcelado("300.00", parcela("2027-01-10", "300.00"), parcela("2027-02-10", "0.00"))))
                .isInstanceOf(RuntimeException.class).hasMessageContaining("maior que zero");
    }

    @Test
    @DisplayName("Pix parcelado: não aceita taxa")
    void pixParcelado_feeRejected() {
        var req = pixParcelado("300.00", parcela("2027-01-10", "150.00"), parcela("2027-02-10", "150.00"));
        req.setFeeAmount(new BigDecimal("1.00"));
        assertThatThrownBy(() -> service.registerPayment(order.getId(), req))
                .isInstanceOf(RuntimeException.class).hasMessageContaining("não tem taxa");
    }

    @Test
    @DisplayName("cronograma enviado para outra forma de pagamento é recusado")
    void schedule_onlyForPixParcelado() {
        var req = new PaymentRequest();
        req.setMethod("PIX");
        req.setGrossAmount(new BigDecimal("300.00"));
        req.setSchedule(List.of(parcela("2027-01-10", "150.00"), parcela("2027-02-10", "150.00")));
        assertThatThrownBy(() -> service.registerPayment(order.getId(), req))
                .isInstanceOf(RuntimeException.class).hasMessageContaining("só vale para Pix parcelado");
    }

    @Test
    @DisplayName("Pix à vista continua igual: 1 liquidação em D+0")
    void pix_unchanged() {
        var req = new PaymentRequest();
        req.setMethod("PIX");
        req.setGrossAmount(new BigDecimal("70.00"));
        service.registerPayment(order.getId(), req);
        ArgumentCaptor<Payment> cap = ArgumentCaptor.forClass(Payment.class);
        verify(paymentRepository).save(cap.capture());
        assertThat(cap.getValue().getInstallments()).isEqualTo(1);
        assertThat(cap.getValue().getSettlements()).hasSize(1);
        assertThat(cap.getValue().getSettlements().get(0).getExpectedDate())
                .isEqualTo(cap.getValue().getPaidAt().toLocalDate());
    }
}
