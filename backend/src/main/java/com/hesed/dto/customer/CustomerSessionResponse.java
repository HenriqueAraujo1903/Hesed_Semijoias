package com.hesed.dto.customer;

import com.hesed.models.Customer;
import lombok.Data;

import java.time.LocalDate;
import java.util.UUID;

/**
 * Dados da sessão do cliente retornados após login/registro/me.
 * O token é incluído apenas para o controller colocá-lo no cookie —
 * o body enviado ao frontend omite o token.
 */
@Data
public class CustomerSessionResponse {

    private UUID id;
    private String name;
    private String email;
    private String phone;
    private LocalDate birthDate;
    private String role;

    // Endereço
    private String addressZip;
    private String addressStreet;
    private String addressNumber;
    private String addressComplement;
    private String addressNeighborhood;
    private String addressCity;
    private String addressState;

    /** Interno — usado pelo controller para emitir o cookie. Nunca vai ao body. */
    private transient String token;

    public static CustomerSessionResponse from(Customer c, String token) {
        CustomerSessionResponse r = new CustomerSessionResponse();
        r.id            = c.getId();
        r.name          = c.getName();
        r.email         = c.getEmail();
        r.phone         = c.getPhone();
        r.birthDate     = c.getBirthDate();
        r.role          = "ROLE_CUSTOMER";
        r.addressZip    = c.getAddressZip();
        r.addressStreet = c.getAddressStreet();
        r.addressNumber = c.getAddressNumber();
        r.addressComplement  = c.getAddressComplement();
        r.addressNeighborhood = c.getAddressNeighborhood();
        r.addressCity   = c.getAddressCity();
        r.addressState  = c.getAddressState();
        r.token         = token;
        return r;
    }
}
