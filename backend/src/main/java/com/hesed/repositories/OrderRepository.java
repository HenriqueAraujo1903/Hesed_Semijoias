package com.hesed.repositories;

import com.hesed.models.Order;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

public interface OrderRepository extends JpaRepository<Order, UUID> {

    boolean existsByOrderNumber(String orderNumber);

    @Query("SELECT o FROM Order o WHERE (:status IS NULL OR o.status = :status) " +
           "ORDER BY o.orderedAt DESC")
    List<Order> findByStatusFiltered(@Param("status") String status);

    long countByStatus(String status);

    /** Pedidos de um cliente específico, mais recentes primeiro. */
    @Query("SELECT o FROM Order o WHERE o.customer.id = :customerId ORDER BY o.orderedAt DESC")
    List<Order> findByCustomerId(@Param("customerId") UUID customerId);

    /** Busca pedido pelo ID da preferência do Mercado Pago. */
    java.util.Optional<Order> findByMpPreferenceId(String mpPreferenceId);

    /** Busca pedido pelo ID do pagamento aprovado no Mercado Pago. */
    java.util.Optional<Order> findByMpPaymentId(String mpPaymentId);

    // Contagem de pedidos por status dentro de um intervalo (para taxa de conversão).
    // Retorna: [status, quantidade]. from/to sempre concretos (service normaliza).
    @Query("SELECT o.status, COUNT(o.id) FROM Order o " +
           "WHERE o.orderedAt >= :from AND o.orderedAt <= :to " +
           "GROUP BY o.status")
    List<Object[]> countByStatusInRange(@Param("from") LocalDateTime from,
                                         @Param("to") LocalDateTime to);
}
