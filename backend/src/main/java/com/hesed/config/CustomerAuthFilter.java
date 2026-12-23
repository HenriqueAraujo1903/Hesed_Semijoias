package com.hesed.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Arrays;
import java.util.List;

/**
 * Extrai o token JWT do cliente (conta online do catálogo) do cookie HttpOnly
 * "jwt_customer". Completamente separado do JwtAuthFilter (que lê o cookie
 * "jwt" dos usuários do sistema).
 *
 * Roda ANTES do JwtAuthFilter na chain para que, se já houver autenticação
 * do sistema, ela não seja sobrescrita — e vice-versa. Na prática os dois
 * cookies nunca coexistem no mesmo browser simultaneamente.
 */
@Component
public class CustomerAuthFilter extends OncePerRequestFilter {

    public static final String COOKIE_NAME = "jwt_customer";

    private final JwtService jwtService;

    public CustomerAuthFilter(JwtService jwtService) {
        this.jwtService = jwtService;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {

        // Só age se ainda não houver autenticação do sistema na thread
        if (SecurityContextHolder.getContext().getAuthentication() == null) {
            String token = extractToken(request);
            if (token != null && jwtService.isValid(token)) {
                String userId = jwtService.getUserId(token);
                String role   = jwtService.getRole(token);

                // Aceita apenas tokens com role ROLE_CUSTOMER
                if ("ROLE_CUSTOMER".equals(role)) {
                    var auth = new UsernamePasswordAuthenticationToken(
                            userId,
                            null,
                            List.of(new SimpleGrantedAuthority(role))
                    );
                    SecurityContextHolder.getContext().setAuthentication(auth);
                }
            }
        }

        filterChain.doFilter(request, response);
    }

    private String extractToken(HttpServletRequest request) {
        Cookie[] cookies = request.getCookies();
        if (cookies == null) return null;
        return Arrays.stream(cookies)
                .filter(c -> COOKIE_NAME.equals(c.getName()))
                .map(Cookie::getValue)
                .filter(v -> v != null && !v.isBlank())
                .findFirst()
                .orElse(null);
    }
}
