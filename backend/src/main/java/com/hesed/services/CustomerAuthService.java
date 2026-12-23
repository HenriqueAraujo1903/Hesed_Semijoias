package com.hesed.services;

import com.hesed.config.JwtService;
import com.hesed.dto.customer.CustomerLoginRequest;
import com.hesed.dto.customer.CustomerRegisterRequest;
import com.hesed.dto.customer.CustomerSessionResponse;
import com.hesed.models.Customer;
import com.hesed.repositories.CustomerRepository;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

/**
 * Auth exclusiva do cliente da loja (conta online do catálogo).
 *
 * Totalmente separada do AuthService, que gerencia usuários do sistema
 * (operadoras e admins). Os dois nunca se cruzam — cookies distintos,
 * roles distintas, tabelas distintas.
 */
@Service
public class CustomerAuthService {

    private final CustomerRepository customerRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;

    public CustomerAuthService(CustomerRepository customerRepository,
                                PasswordEncoder passwordEncoder,
                                JwtService jwtService) {
        this.customerRepository = customerRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
    }

    /**
     * Registra um novo cliente com conta online.
     * Se o e-mail já existir MAS ainda não tiver senha (cadastro manual pelo admin),
     * o cliente "ativa" a conta definindo a senha — os dados são atualizados.
     * Se o e-mail já existir COM senha, lança erro (conflito).
     */
    @Transactional
    public CustomerSessionResponse register(CustomerRegisterRequest req) {
        String email = req.getEmail().trim().toLowerCase();

        if (customerRepository.existsByEmail(email)) {
            Customer existing = customerRepository.findByEmail(email).orElseThrow();
            if (existing.getPasswordHash() != null) {
                throw new RuntimeException("Este e-mail já possui uma conta. Faça login.");
            }
            // Ativa a conta de um cadastro admin existente
            existing.setName(req.getName().trim());
            existing.setPhone(trimToNull(req.getPhone()));
            existing.setBirthDate(req.getBirthDate());
            existing.setPasswordHash(passwordEncoder.encode(req.getPassword()));
            applyAddress(existing, req);
            Customer saved = customerRepository.save(existing);
            return buildSession(saved);
        }

        Customer customer = Customer.builder()
                .name(req.getName().trim())
                .email(email)
                .phone(trimToNull(req.getPhone()))
                .birthDate(req.getBirthDate())
                .passwordHash(passwordEncoder.encode(req.getPassword()))
                .addressZip(trimToNull(req.getAddressZip()))
                .addressStreet(trimToNull(req.getAddressStreet()))
                .addressNumber(trimToNull(req.getAddressNumber()))
                .addressComplement(trimToNull(req.getAddressComplement()))
                .addressNeighborhood(trimToNull(req.getAddressNeighborhood()))
                .addressCity(trimToNull(req.getAddressCity()))
                .addressState(trimToNull(req.getAddressState()))
                .build();

        return buildSession(customerRepository.save(customer));
    }

    /** Login do cliente: valida e-mail + senha, devolve sessão. */
    public CustomerSessionResponse login(CustomerLoginRequest req) {
        String email = req.getEmail().trim().toLowerCase();

        Customer customer = customerRepository.findByEmail(email)
                .orElseThrow(() -> new RuntimeException("E-mail ou senha incorretos."));

        if (customer.getPasswordHash() == null) {
            throw new RuntimeException("Esta conta não possui senha cadastrada. Entre em contato conosco.");
        }

        if (!passwordEncoder.matches(req.getPassword(), customer.getPasswordHash())) {
            throw new RuntimeException("E-mail ou senha incorretos.");
        }

        return buildSession(customer);
    }

    /** Retorna os dados da sessão a partir do customerId gravado no token. */
    public CustomerSessionResponse me(String customerId) {
        Customer customer = customerRepository.findById(UUID.fromString(customerId))
                .orElseThrow(() -> new RuntimeException("Cliente não encontrado."));
        return buildSession(customer);
    }

    /**
     * Atualiza os dados de perfil do cliente (nome, telefone, data de nascimento,
     * endereço). Não altera e-mail nem senha (fluxos separados).
     */
    @Transactional
    public CustomerSessionResponse updateProfile(String customerId, CustomerRegisterRequest req) {
        Customer customer = customerRepository.findById(UUID.fromString(customerId))
                .orElseThrow(() -> new RuntimeException("Cliente não encontrado."));

        customer.setName(req.getName().trim());
        customer.setPhone(trimToNull(req.getPhone()));
        customer.setBirthDate(req.getBirthDate());
        applyAddress(customer, req);

        return buildSession(customerRepository.save(customer));
    }

    // ---- helpers ----

    private CustomerSessionResponse buildSession(Customer c) {
        String token = jwtService.generateToken(c.getId().toString(), c.getEmail(), "ROLE_CUSTOMER");
        return CustomerSessionResponse.from(c, token);
    }

    private void applyAddress(Customer c, CustomerRegisterRequest req) {
        c.setAddressZip(trimToNull(req.getAddressZip()));
        c.setAddressStreet(trimToNull(req.getAddressStreet()));
        c.setAddressNumber(trimToNull(req.getAddressNumber()));
        c.setAddressComplement(trimToNull(req.getAddressComplement()));
        c.setAddressNeighborhood(trimToNull(req.getAddressNeighborhood()));
        c.setAddressCity(trimToNull(req.getAddressCity()));
        c.setAddressState(trimToNull(req.getAddressState()));
    }

    private String trimToNull(String s) {
        if (s == null) return null;
        String t = s.trim();
        return t.isEmpty() ? null : t;
    }
}
