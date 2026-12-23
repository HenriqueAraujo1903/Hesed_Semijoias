package com.hesed.models;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.UUID;

/**
 * Cliente da loja.
 *
 * Serve dois propósitos:
 *   1. Cadastro interno (painel admin) — nome, telefone, e-mail, aniversário.
 *   2. Conta online do cliente — e-mail + senha (BCrypt) para login no catálogo,
 *      acompanhamento de pedidos e endereço de entrega.
 *
 * As duas bases NÃO se cruzam com a entidade User (operadoras/admins do sistema).
 * passwordHash nulo = cliente criado manualmente pelo admin, sem acesso online.
 */
@Entity
@Table(name = "customers", indexes = {
        @Index(name = "idx_customers_email", columnList = "email")
})
@Getter @Setter
@NoArgsConstructor @AllArgsConstructor
@Builder
public class Customer {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false, length = 120)
    private String name;

    @Column(length = 30)
    private String phone;

    @Column(unique = true)
    private String email;

    /** Data de nascimento (opcional). Base para felicitação de aniversário. */
    @Column(name = "birth_date")
    private LocalDate birthDate;

    // ---- Acesso online (conta do cliente) ----

    /**
     * Hash BCrypt da senha do cliente. Nulo quando o cadastro foi feito pelo
     * admin e o cliente ainda não criou sua conta online.
     */
    @Column(name = "password_hash")
    private String passwordHash;

    // ---- Endereço principal de entrega ----

    @Column(name = "address_zip", length = 10)
    private String addressZip;

    @Column(name = "address_street", length = 200)
    private String addressStreet;

    @Column(name = "address_number", length = 20)
    private String addressNumber;

    @Column(name = "address_complement", length = 80)
    private String addressComplement;

    @Column(name = "address_neighborhood", length = 100)
    private String addressNeighborhood;

    @Column(name = "address_city", length = 100)
    private String addressCity;

    @Column(name = "address_state", length = 2)
    private String addressState;

    // ---- Notas internas (admin) ----

    @Column(columnDefinition = "TEXT")
    private String notes;

    @CreationTimestamp
    @Column(name = "created_at", updatable = false)
    private LocalDateTime createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at")
    private LocalDateTime updatedAt;
}
