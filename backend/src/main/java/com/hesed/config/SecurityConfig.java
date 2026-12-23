package com.hesed.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.Arrays;
import java.util.List;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfig {

    private final JwtAuthFilter jwtAuthFilter;
    private final CustomerAuthFilter customerAuthFilter;

    @Value("${app.cors.allowed-origins:http://localhost:5173,http://localhost:3000}")
    private String allowedOrigins;

    public SecurityConfig(JwtAuthFilter jwtAuthFilter, CustomerAuthFilter customerAuthFilter) {
        this.jwtAuthFilter = jwtAuthFilter;
        this.customerAuthFilter = customerAuthFilter;
    }

    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
        http
            .cors(cors -> cors.configurationSource(corsConfigurationSource()))
            .csrf(csrf -> csrf.disable())
            .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(auth -> auth
                // Preflight CORS
                .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                .requestMatchers("/error").permitAll()

                // ---- Auth do sistema (operadoras/admins) ----
                .requestMatchers("/api/auth/**").permitAll()

                // ---- Auth do cliente (conta online) ----
                .requestMatchers(HttpMethod.POST, "/api/customer/register").permitAll()
                .requestMatchers(HttpMethod.POST, "/api/customer/login").permitAll()
                // logout, me, profile exigem ROLE_CUSTOMER (filtradas pelo CustomerAuthFilter)
                .requestMatchers("/api/customer/**").hasAuthority("ROLE_CUSTOMER")

                // ---- Checkout ----
                // Webhook: público (MP não usa cookie); autenticação é feita internamente
                .requestMatchers(HttpMethod.POST, "/api/checkout/webhook").permitAll()
                // Stub de aprovação: só em dev (protegido pelo flag mpEnabled no controller)
                .requestMatchers(HttpMethod.POST, "/api/checkout/webhook/stub-approve").permitAll()
                // init e status do pedido exigem cliente autenticado
                .requestMatchers("/api/checkout/**").hasAuthority("ROLE_CUSTOMER")

                // ---- Catálogo público ----
                .requestMatchers(HttpMethod.GET, "/api/products/**").permitAll()
                .requestMatchers(HttpMethod.GET, "/api/products").permitAll()
                .requestMatchers(HttpMethod.GET, "/api/promotions/**").permitAll()
                .requestMatchers(HttpMethod.GET, "/api/promotions").permitAll()
                // Pedido legado pelo catálogo sem login (mantido para compatibilidade)
                .requestMatchers(HttpMethod.POST, "/api/orders").permitAll()
                // Telemetria
                .requestMatchers(HttpMethod.POST, "/api/catalog-events").permitAll()
                .requestMatchers("/uploads/**").permitAll()

                // ---- Admin ----
                .requestMatchers("/api/admin/**").hasAuthority("ROLE_ADMIN")
                .requestMatchers("/api/consignees/**").hasAuthority("ROLE_ADMIN")

                // Tudo mais exige autenticação
                .anyRequest().authenticated()
            )
            // CustomerAuthFilter roda antes do JwtAuthFilter para que o sistema
            // admin não sobrescreva a sessão do cliente e vice-versa.
            .addFilterBefore(customerAuthFilter, UsernamePasswordAuthenticationFilter.class)
            .addFilterBefore(jwtAuthFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder(12);
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration config = new CorsConfiguration();
        config.setAllowedOrigins(Arrays.asList(allowedOrigins.split(",")));
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        config.setAllowedHeaders(List.of("*"));
        config.setAllowCredentials(true);
        config.setMaxAge(3600L);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", config);
        return source;
    }
}
