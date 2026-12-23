package com.hesed.controllers;

import com.hesed.config.CustomerAuthFilter;
import com.hesed.dto.customer.CustomerLoginRequest;
import com.hesed.dto.customer.CustomerRegisterRequest;
import com.hesed.dto.customer.CustomerSessionResponse;
import com.hesed.services.CustomerAuthService;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/**
 * Auth da conta online do cliente (catálogo).
 * Rotas públicas: /api/customer/register, /api/customer/login.
 * Rotas autenticadas (ROLE_CUSTOMER): /api/customer/me, /api/customer/logout,
 *   /api/customer/profile.
 */
@RestController
@RequestMapping("/api/customer")
public class CustomerAuthController {

    private final CustomerAuthService customerAuthService;

    @Value("${app.jwt.expiration-ms:86400000}")
    private long expirationMs;

    @Value("${app.cookie.secure:true}")
    private boolean cookieSecure;

    public CustomerAuthController(CustomerAuthService customerAuthService) {
        this.customerAuthService = customerAuthService;
    }

    @PostMapping("/register")
    public ResponseEntity<?> register(@Valid @RequestBody CustomerRegisterRequest request,
                                      HttpServletResponse response) {
        try {
            CustomerSessionResponse session = customerAuthService.register(request);
            attachCookie(response, session.getToken());
            return ResponseEntity.status(201).body(withoutToken(session));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    @PostMapping("/login")
    public ResponseEntity<?> login(@Valid @RequestBody CustomerLoginRequest request,
                                   HttpServletResponse response) {
        try {
            CustomerSessionResponse session = customerAuthService.login(request);
            attachCookie(response, session.getToken());
            return ResponseEntity.ok(withoutToken(session));
        } catch (RuntimeException e) {
            return ResponseEntity.status(401).body(Map.of("error", e.getMessage()));
        }
    }

    @PostMapping("/logout")
    public ResponseEntity<?> logout(HttpServletResponse response) {
        clearCookie(response);
        return ResponseEntity.ok(Map.of("ok", true));
    }

    @GetMapping("/me")
    public ResponseEntity<?> me(Authentication auth) {
        if (auth == null || !auth.isAuthenticated()) {
            return ResponseEntity.status(401).body(Map.of("error", "Não autenticado."));
        }
        try {
            CustomerSessionResponse session = customerAuthService.me(auth.getName());
            return ResponseEntity.ok(withoutToken(session));
        } catch (RuntimeException e) {
            return ResponseEntity.status(401).body(Map.of("error", e.getMessage()));
        }
    }

    @PutMapping("/profile")
    public ResponseEntity<?> updateProfile(Authentication auth,
                                           @Valid @RequestBody CustomerRegisterRequest request) {
        if (auth == null || !auth.isAuthenticated()) {
            return ResponseEntity.status(401).body(Map.of("error", "Não autenticado."));
        }
        try {
            CustomerSessionResponse session = customerAuthService.updateProfile(auth.getName(), request);
            return ResponseEntity.ok(withoutToken(session));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    // ---- helpers ----

    private void attachCookie(HttpServletResponse response, String token) {
        response.addHeader("Set-Cookie",
                String.format("%s=%s; Max-Age=%d; Path=/; HttpOnly; SameSite=Strict%s",
                        CustomerAuthFilter.COOKIE_NAME, token,
                        (int) (expirationMs / 1000),
                        cookieSecure ? "; Secure" : ""));
    }

    private void clearCookie(HttpServletResponse response) {
        response.addHeader("Set-Cookie",
                String.format("%s=; Max-Age=0; Path=/; HttpOnly; SameSite=Strict%s",
                        CustomerAuthFilter.COOKIE_NAME,
                        cookieSecure ? "; Secure" : ""));
    }

    /** Remove o token antes de serializar a resposta (nunca expor ao JS). */
    private CustomerSessionResponse withoutToken(CustomerSessionResponse s) {
        s.setToken(null);
        return s;
    }
}
