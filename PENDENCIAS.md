# Pendências

## feature/checkout-conta-cliente

**Branch:** `feature/checkout-conta-cliente` (commit `ec4650c`)
**Status:** WIP — trabalho pausado, não testado em homolog/prod.

### O que foi feito

Implementação inicial do fluxo de checkout com Mercado Pago e da área "Minha Conta" para o cliente do catálogo público.

**Backend (modificados):**
- `SecurityConfig` — adicionou `CustomerAuthFilter` e as rotas `/api/customer/**`, `/api/checkout/**` e webhook do MP
- `Customer`, `Order`, `CustomerRepository`, `OrderRepository`, `OrderService` — extensões para conta do cliente (login/registro separado do admin)
- `application.yml`, `application-homolog.yml`, `application-prod.yml` — configurações do Mercado Pago (`MP_ENABLED`, `MP_ACCESS_TOKEN`, URLs de retorno)
- `pom.xml` — dependências novas (SDK do MP, etc.)

**Backend (novos):**
- `CustomerAuthFilter`, `CustomerAuthService` — autenticação do cliente via cookie, separada do JWT admin
- `CheckoutController`, `MercadoPagoWebhookController`, `MercadoPagoService` — fluxo de pagamento
- `CustomerAuthController` — register/login/logout/me
- `CustomerOrderController` — pedidos do cliente autenticado
- `CheckoutInitRequest/Response`, `dto/customer/CustomerLoginRequest`, `CustomerRegisterRequest`, `CustomerSessionResponse`

**Frontend (novos):**
- `CustomerAuthContext` — contexto de sessão do cliente
- `CheckoutModal` — modal de checkout integrado ao catálogo
- `MinhaContaPage`, `AccountSummaryPage`, `PerfilPage`, `EnderecoPage`, `MeusPedidosPage`, `PedidoDetalhePage`, `CheckoutResultPage`

### O que falta antes de mergear

- [ ] Testar fluxo completo em dev (registro → login → checkout → webhook → pedido confirmado)
- [ ] Configurar `MP_ACCESS_TOKEN` real (conta Mercado Pago da Hesed ainda não criada — ver DOCUMENTACAO.md seção 6)
- [ ] Testar modo stub (`MP_ENABLED=false`) com `/api/checkout/webhook/stub-approve`
- [ ] QA de segurança: confirmar que rotas admin não aceitam cookie de cliente e vice-versa
- [ ] Roteamento do frontend: plugar as páginas de Minha Conta no `App.tsx`/router
- [ ] Homolog: variáveis de ambiente no `docker-compose.yml` para o ambiente homolog
- [ ] Prod: `MP_ACCESS_TOKEN` como variável de ambiente na VPS (nunca em código)
- [ ] Registrar a URL do webhook no painel do Mercado Pago (`https://hesedsemijoias.online/api/checkout/webhook`)
- [ ] Atualizar `DOCUMENTACAO.md` com o deploy desta feature

### Pré-requisitos externos

- Conta Mercado Pago da Hesed criada e aprovada
- `MP_ACCESS_TOKEN` (produção) disponível para o deploy

### Para retomar

```bash
git checkout feature/checkout-conta-cliente
```
