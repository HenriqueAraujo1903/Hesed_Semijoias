package com.hesed.dto.customer;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.time.LocalDate;

@Data
public class CustomerRegisterRequest {

    @NotBlank(message = "Nome obrigatório.")
    private String name;

    @NotBlank(message = "E-mail obrigatório.")
    @Email(message = "E-mail inválido.")
    private String email;

    @NotBlank(message = "Senha obrigatória.")
    @Size(min = 6, message = "A senha deve ter pelo menos 6 caracteres.")
    private String password;

    private String phone;
    private LocalDate birthDate;

    // Endereço (todos opcionais no cadastro; obrigatórios no checkout)
    private String addressZip;
    private String addressStreet;
    private String addressNumber;
    private String addressComplement;
    private String addressNeighborhood;
    private String addressCity;
    private String addressState;
}
