# HESED Semijoias — Documentação do Projeto

> **Arquivo único de contexto.** Toda a documentação do projeto (arquitetura, features, deploy, fluxo de trabalho, QA e contexto entre sessões) vive aqui. Não há outros arquivos de doc — se precisar de contexto, é este.
>
> **Última atualização:** 13/11/2026 (Black Friday: selo de desconto + catálogo escuro fixo em produção)
> **Status:** 🟢 Em produção e estável em https://hesedsemijoias.online

---

## 1. Visão geral

Sistema de gestão para uma loja de semijoias (HESED): catálogo público com envio de pedidos por WhatsApp + painel administrativo (produtos/estoque, pedidos, promoções, revendedoras/consignação, clientes, fornecedores, metas, dashboards analíticos e configurações).

### Stack

| Camada | Tecnologia |
|---|---|
| Backend | Java 21 · Spring Boot 3.3.2 · Maven · JWT (jjwt) |
| Banco | PostgreSQL 16 · JPA/Hibernate (`ddl-auto: update`) |
| Frontend | React 18 · TypeScript 5 · Vite 5.4 · Tailwind 3.4 · PWA (vite-plugin-pwa) |
| Upload | Armazenamento local (`/app/uploads`), validado por magic bytes |
| Infra | Docker Compose · Nginx (reverse proxy + SSL) · Let's Encrypt/Certbot |
| Hospedagem | VPS Hostinger (`103.199.184.97`) |

### Autenticação (resumo)
Login por **cookie JWT HttpOnly** (`SameSite=Strict`, `Secure` em prod). O token não vai no corpo da resposta nem é guardado no frontend — o browser envia o cookie automaticamente (`axios withCredentials`). Roles: **`ROLE_ADMIN`** e **`ROLE_OPERATOR`**. Rate limit de login: **20 tentativas/60s por IP** (filtro na app) + `5r/m` no Nginx.

---

## 2. Como rodar (ambientes locais)

Java em `/opt/homebrew/opt/openjdk/bin`. Sempre exportar o PATH antes dos comandos Maven/Java:
```bash
export PATH=/opt/homebrew/opt/openjdk/bin:$PATH
```

### DEV (padrão) — porta 8080, banco `hesed_db`
```bash
# Backend
export PATH=/opt/homebrew/opt/openjdk/bin:$PATH
SPRING_PROFILES_ACTIVE=dev java -jar target/hesed-api-0.1.0.jar --server.port=8080   # (cwd: backend)
# ou: mvn spring-boot:run

# Frontend (porta 5173, proxy /api e /uploads -> 8080)
npm run dev   # (cwd: frontend)
```
Admin dev: `admin@hesed.com` / `admin123`.

### HOMOLOG — porta 8081, banco `hesed_homolog`
```bash
export PATH=/opt/homebrew/opt/openjdk/bin:$PATH
COOKIE_SECURE=false java -jar target/hesed-api-0.1.0.jar --spring.profiles.active=homolog --server.port=8081
# Frontend apontando p/ homolog:
VITE_PROXY_TARGET=http://localhost:8081 VITE_DEV_PORT=5174 npm run dev   # porta 5174
```
Admin homolog: `admin@homolog.com` / `homolog123`.

### Build / testes
```bash
export PATH=/opt/homebrew/opt/openjdk/bin:$PATH
mvn -q package -DskipTests   # empacota target/hesed-api-0.1.0.jar (cwd: backend)
mvn test                     # testes unitários
npm run build                # frontend: tsc + vite build (cwd: frontend)
```

> **Nota de runtime:** `StockService` e `OrderService` são classes concretas que o Mockito **não** consegue mockar neste JDK (bug Byte Buddy). Testes que dependem deles usam instâncias **reais** com repositórios mockados e verificam o efeito (estado do produto, `Order` capturado). O `AnalyticsService` tem **7 dependências** de repositório no construtor — ao mexer nele, atualizar os `@Mock` do `AnalyticsServiceTest`.

---

## 3. Fluxo de trabalho: dev → homolog → produção

```
  dev  ──merge ff──►  homolog  ──merge ff──►  main (produção)
   │                     │                       │
 trabalho livre       baterias QA             no ar
 localhost 8080       localhost 8081          hesedsemijoias.online
 banco hesed_db       banco hesed_homolog     VPS / banco hesed_db
```

| Branch | Propósito | Ambiente |
|--------|-----------|----------|
| `dev` | Desenvolvimento e validação visual | Local 8080, `hesed_db` |
| `homolog` | Homologação + QA completo | Local 8081, `hesed_homolog` |
| `main` | Produção | VPS Hostinger, HTTPS |

**Padrão de trabalho (preferência do dono do produto):** valida visualmente em dev antes de subir; aprova cada etapa; exige QA completo antes de produção; nunca sobe sem backup.

**Regras de ouro:** nunca commitar direto na `main`; produção só recebe o que foi homologado; bancos sempre separados; `.env`/segredos nunca no Git. As 3 branches são mantidas alinhadas no mesmo commit após cada deploy.

### Promover
```bash
git push origin dev
git checkout homolog && git merge --ff-only dev && git push origin homolog
# (rodar QA em homolog; se aprovado:)
git checkout main && git merge --ff-only homolog && git push origin main
git checkout dev
```

---

## 4. Backend (`backend/src/main/java/com/hesed`)

Entry point `HesedApplication.java`. Build `backend/pom.xml`.

### 4.1 Entidades (`models/`)
Todas com `id` UUID e timestamps (`createdAt`/`updatedAt`).

- **User** (`users`): email (unique), name, phone, password (BCrypt força 12), role (default `ROLE_OPERATOR`).
- **Product** (`products`): sku (unique), name, description, category, **line** (linha do produto, texto opcional; alimenta filtro/modo luxo), imageUrl (capa) + imageUrls (galeria até 5, `product_images`), supplierPrice, costPrice, salePrice, **stockQuantity** (fonte da verdade), **reservedQuantity** (consignado; fora da loja mas ainda "nosso"), **stockStatus** (derivado: 0=ESGOTADO, ≤lowStockThreshold=BAIXO, senão DISPONIVEL), lowStockThreshold (default 3), supplier (opcional), purchaseDate, warrantyMonths (default 12), **onDemand** (sob encomenda), leadTimeDays.
- **Supplier** (`suppliers`): name, phone, email, website, notes.
- **Order** (`orders`): orderNumber (unique, ex `HSD-20260903-1234`), status (PENDENTE|CONFIRMADO|CANCELADO), **channel** (WHATSAPP|DIRETA|**CONSIGNADO**), totalAmount, orderedAt, resolvedAt, customer (opcional) + customerName/customerPhone (snapshot), items. Só CONFIRMADO entra na receita.
- **OrderItem** (`order_items`): snapshot productSku/productName/productCategory, unitPrice (cheio), effectivePrice (cobrado), costPrice, quantity, wasPromotion, discountPercent.
- **Customer** (`customers`): name, phone, email (unique, opcional), **birthDate** (data de nascimento, opcional), notes.
- **NotificationDismissal** (`notification_dismissals`): notificationKey (unique, ex. `BIRTHDAY:{customerId}:{ano}`), dismissedBy (userId), dismissedAt. Registra o que o usuário **dispensou** — as notificações em si são derivadas (não persistidas).
- **Promotion** (`promotions`): product, title, subtitle, discountPercent, promoPrice, bannerUrl, active, startsAt, endsAt, sortOrder.
- **Consignee** (`consignees`, revendedoras): name, phone, email (unique), **commissionRate** (fração 0..1).
- **Consignment** (`consignments`, lote): consignee, status (ABERTO|FECHADO|CANCELADO), **commissionRate** (snapshot do lote), **totalSold/commissionAmount/netAmount** (apurados no fechamento), openedAt, closedAt, notes, items.
- **ConsignmentItem** (`consignment_items`): product + snapshot productSku/productName, **quantity** (levado), **soldQuantity**, **returnedQuantity**, **unitSalePrice**, returnedAt, soldAt.
- **Sale / SaleItem** (`sales`/`sale_items`): estrutura de venda direta (legado; hoje as vendas fluem por Order).
- **StockMovement** (`stock_movements`): product, type (ENTRADA|SAIDA|AJUSTE|ESTORNO|**RESERVA**|**LIBERACAO**), delta, resultingQuantity, reason, orderId. Auditoria imutável.
- **MonthlyGoal** (`monthly_goals`): year, month, revenueTarget, ordersTarget. Sem meta no mês → herda a última anterior.
- **GoalChangeLog** (`goal_change_logs`): auditoria de alteração de meta (exige justificativa + changedBy).
- **MessageTemplate** (`message_templates`): templateKey (ORDER_CONFIRMED/ORDER_CANCELLED), title, body (variáveis `{cliente}{pedido}{total}{itens}`), imageUrl (opcional), active.
- **CatalogEvent** (`catalog_events`): telemetria anônima do catálogo (type VIEW|SELECT, sessionId, snapshot do produto).
- **Category** (`categories`): name (unique), active, sortOrder. Fonte das opções de categoria (Opção A — `Product.category` segue texto).
- **Line** (`product_lines`): name (unique), active, **luxo** (flag de linha de luxo), sortOrder. Cadastro de linha de produto (Kids, Pet, Inverno, Verão…). Segue o modelo da Category. Plugado ao produto: `Product.line` (texto, opcional). O flag `luxo` do produto é **derivado** (cruzando `product.line` com as Lines `luxo=true`), não persistido no produto.

### 4.2 Endpoints (controllers)

**Público**
- `POST /api/auth/login` · `POST /api/auth/logout` · `GET /api/auth/me`
- `GET /api/products` · `GET /api/products/catalog` (visão pública, sem custo/estoque/fornecedor)
- `GET /api/promotions` (ativas, sem esgotados)
- `POST /api/orders` (pedido do catálogo)
- `POST /api/catalog-events` (telemetria; nunca quebra)
- `GET /uploads/**`

**Admin (`ROLE_ADMIN`)**
- **Produtos:** `GET/POST /api/admin/products`, `PUT/DELETE /api/admin/products/{id}`, `POST /api/admin/products/import` (CSV/Google Sheets), `POST /api/admin/products/upload`.
- **Pedidos:** `POST /api/admin/orders` (venda direta), `GET /api/admin/orders?status=`, `GET /api/admin/orders/summary`, `PUT /api/admin/orders/{id}`, `PATCH /api/admin/orders/{id}/status`.
- **Promoções:** `GET /api/admin/promotions`, `POST`, `PUT/{id}`, `PATCH /{id}/toggle`, `DELETE /{id}`.
- **Revendedoras:** `GET/POST /api/consignees`, `GET/PUT/DELETE /api/consignees/{id}` (RBAC ADMIN).
- **Consignação:** `GET /api/admin/consignments?status=`, `GET /{id}`, `POST` (abre lote, reserva estoque), `PUT /{id}/settle` (acerto), `POST /{id}/close` (fecha), `POST /{id}/cancel`.
- **Analytics:** `GET /api/admin/analytics/sales` (status, granularity day|month|year, from, to, category, promoOnly), `/engagement` (from,to), `/promotions` (from,to,category), `/resellers` (from,to), `/stock` (category,status,movementsFrom,movementsTo).
- **Visão geral:** `GET /api/admin/overview` (KPIs + série de receita 6 meses).
- **Metas:** `GET /api/admin/goals/current`, `GET /api/admin/goals` (year,month, com herança), `PUT` (upsert; alteração exige justificativa), `GET /history`, `GET /changes`.
- **Estoque:** `POST /api/admin/stock/{productId}/adjust` (ENTRADA soma / AJUSTE absoluto), `GET /{productId}/movements`, `GET /low`, `GET /warranty?days=`.
- **Fornecedores/Clientes/Usuários:** CRUD sob `/api/admin/suppliers`, `/api/admin/customers`, `/api/admin/users` (usuários com proteção: admin não se exclui/rebaixa, não remove o último admin).
- **Categorias:** CRUD sob `/api/admin/categories` (nome único, `active`, `sortOrder`; exclusão bloqueada se houver produto usando o nome). Público: `GET /api/products/categories` (nomes das categorias ativas — fonte dos seletores/filtros e do catálogo).
- **Linhas:** CRUD sob `/api/admin/lines` (nome único, `active`, **`luxo`**, `sortOrder`). Público: `GET /api/products/lines` (nomes das linhas ativas — fonte do filtro de linha do catálogo). O catálogo público (`GET /api/products` e `/catalog`) aceita `?line=` e devolve `line`+`luxo` (derivado) em cada produto.
- **Configurações:** `GET /api/admin/settings/messages`, `PUT /api/admin/settings/messages/{key}`.
- **Notificações:** `GET /api/admin/notifications` (lista derivada — aniversários na janela), `POST /api/admin/notifications/dismiss` (`{key}` — dispensa).

### 4.3 Segurança (`config/`)
- **SecurityConfig:** stateless, CSRF off, CORS com credenciais. Público: `/api/auth/**`, GETs de `/api/products` e `/api/promotions`, `POST /api/orders`, `POST /api/catalog-events`, `/uploads/**`. `/api/admin/**` e `/api/consignees/**` = `ROLE_ADMIN`. Demais = autenticado.
- **JwtService:** HMAC, subject = userId, claims email+role, expiração `app.jwt.expiration-ms`.
- **JwtAuthFilter:** lê token do cookie HttpOnly `jwt` (prioridade) ou do header `Authorization: Bearer` (retrocompat p/ scripts QA).
- **LoginRateLimitFilter:** 20 tentativas/60s por IP no `POST /api/auth/login` (429 + Retry-After).
- **DataInitializer:** NÃO faz seed de catálogo nem de usuários. Faz backfill idempotente de `stockQuantity` (dados pré-feature de estoque), seed dos templates ORDER_CONFIRMED/ORDER_CANCELLED/**BIRTHDAY**, das categorias de despesa (incl. "Compra de mercadoria" não-operacional) e das categorias de produto.

### 4.4 Profiles (`application*.yml`)
| Profile | Porta | Banco | cookie.secure | upload base-url |
|---|---|---|---|---|
| `application.yml` (dev, default) | 8080 | `hesed_db` | false | `http://localhost:8080/uploads` |
| `application-homolog.yml` | 8081 | `hesed_homolog` | `${COOKIE_SECURE:false}` | `http://localhost:8081/uploads` |
| `application-prod.yml` | 8080 | `hesed_db` (VPS, user `hesed`) | `${COOKIE_SECURE:true}` | `${UPLOAD_BASE_URL}` |

`ddl-auto: update` em todos (migração aditiva automática). Em prod, `JWT_SECRET` e `DB_PASSWORD` são obrigatórios (sem fallback).

---

## 5. Frontend (`frontend/src`)

- **api.ts:** axios com `baseURL = VITE_API_URL || '/api'`, `withCredentials: true`. Interceptor: 401 (ou 403 em rota `/admin/`) fora de probe de auth → redireciona para `/login`.
- **AuthContext:** `useAuth` (user, isAuthenticated, isAdmin, loading, logout); verifica sessão via `/auth/me` na inicialização.
- **ProtectedRoute:** spinner enquanto carrega; sem auth → `/login`; com `requiredRole` incompatível → `/dashboard`.
- **PWA (vite.config.ts / workbox):** `skipWaiting` + `clientsClaim` + `cleanupOutdatedCaches` (SW novo assume a cada deploy). Precache só de js/css/html/ico/svg/woff2; `/uploads` e `/api` fora do fallback; `/uploads` = NetworkFirst. PWA desabilitado em dev.

### Rotas e páginas
Público: `/login`, `/catalogo` (CatalogoPage — catálogo + sacola + WhatsApp).

Protegido (dentro do `DashboardLayout`):
- `/dashboard` — Visão Geral (KPIs + série de receita).
- `/dashboards` — hub dos dashboards; e as páginas **ROLE_ADMIN**: `/dashboards/vendas`, `/engajamento`, `/estoque`, `/promocoes`, `/revendedoras`.
- `/pedidos` (ADMIN) — gestão de pedidos.
- `/revendedoras` — CRUD de revendedoras (ConsigneesPage).
- `/consignacoes` (ADMIN) — gestão de lotes de consignação.
- `/admin/promocoes`, `/admin/cadastros` (clientes+fornecedores), `/admin/estoque` (produtos+reposição+garantia), `/admin/configuracoes` (usuários+mensagens) — todas ADMIN.
- Redirects: `/produtos` e `/admin/produtos` → `/admin/estoque`; `/admin/fornecedores` → `/admin/cadastros`; `/admin/usuarios` → `/admin/configuracoes`.

Menu (DashboardLayout): Visão Geral, Dashboards, Pedidos, Estoque, Cadastros, Revendedoras, Consignações, Promoções, **Financeiro**, Configurações (itens `adminOnly` só aparecem para admin). O header (desktop e mobile) tem o **sino de notificações** (`components/NotificationBell.tsx`): consulta `/admin/notifications` ao abrir o painel e a cada 5 min; dropdown com dispensar e "Enviar parabéns".

---

## 6. Features em produção

- **Catálogo público:** sacola, carrossel de promoções (sem esgotados), preço promocional (`effectivePrice`), telemetria anônima, galeria de fotos (até 5). Filtros de categoria em pílulas (quebram em várias linhas, sem scroll horizontal), posicionados abaixo do carrossel, logo antes da grade. Produtos **sem foto** exibem uma **imagem padrão da marca** ("FOTO DISPONÍVEL EM BREVE") servida localmente (`public/product-placeholder*.jpg`) — substitui o antigo fallback externo `placehold.co`.
- **Pedidos:** registro via catálogo/WhatsApp, venda direta, edição, confirmar/cancelar (ambos exigem nome+telefone), aviso automático via WhatsApp com template + imagem opcional (link com preview). O aviso abre o **WhatsApp Web** (`web.whatsapp.com/send`) já com o texto preenchido para a operadora enviar com um clique (semi-automático); a aba é aberta no clique e depois apontada para a URL, para não ser bloqueada como popup após as chamadas de API.
- **Estoque numérico:** quantidade como fonte da verdade; status derivado; baixa/estorno automático no pedido; ajuste manual (entrada/absoluto) com movimentações; alerta de baixo estoque e de garantia (3 faixas).
- **Produto sob encomenda (onDemand):** comprável no catálogo (selo "Sob encomenda" + prazo em dias úteis) sem consumir estoque nem entrar em alertas de reposição; conta na receita (custo estimado).
- **Cadastros:** clientes (com **data de nascimento** opcional), fornecedores, **categorias** e **linhas**; pedido pode vincular cliente (snapshot de nome/telefone).
- **Linhas de produto:** cadastro central (Cadastros → Linhas) de linhas (ex.: Kids, Pet, Inverno, Verão) com nome único, ativo/inativo, ordem e a flag **Luxo**. Plugado ao produto: o cadastro de produto tem um seletor **Linha** (opcional); o catálogo público ganha um **filtro por linha** (2ª fileira de pílulas).
- **Modo Luxo (catálogo público):** botão **"✦ Linha Luxo"** numa barra sticky no topo do catálogo. Ao ativar, o catálogo inteiro vira uma **vitrine premium** (fundo escuro/dourado, tipografia serif, muito respiro, cards editoriais com moldura hairline dourada) mostrando **apenas os produtos de linhas luxo** — com filtros de categoria/linha próprios (só o acervo luxo) e footer escuro coeso. Botão vira "Voltar ao catálogo" para sair. Produtos luxo também aparecem na grade normal com selo "✦ Luxo". Responsivo (2 colunas no mobile). O flag `luxo` é derivado no backend (produto cuja `line` está entre as Lines `luxo=true`); o catálogo público **nunca** vaza custo/estoque (validado por QA de segurança).
- **Notificações (sino no header):** ponto central de notificações para qualquer usuário logado (badge de contagem + dropdown). Hoje há um gerador: **aniversário de cliente** — notifica da véspera dos 5 dias até o próprio dia (janela 0..5, recorrente por ano, trata virada de ano e 29/02), uma por dia. As notificações são **derivadas** (calculadas em tempo real da data de nascimento — não persistidas); só as **dispensas** são gravadas (`notification_dismissals`, chave inclui o ano → reaparece no ano seguinte). Cada item mostra "Hoje 🎉 / Amanhã / Em N dias", com ações **Dispensar** e **Enviar parabéns** (leva a Configurações → Mensagens, `?tab=mensagens`, onde vive o template **BIRTHDAY** com a variável `{cliente}`).
- **Categorias de produto (Opção A):** cadastro central (Cadastros → Categorias) é a fonte de verdade dos seletores/filtros de categoria em todo o sistema (form e filtro de produto, catálogo público, dashboards Vendas/Estoque/Promoções). O `Product.category` continua sendo **texto** (sem FK): a entidade Category só alimenta as listas de opções. Renomear/inativar não altera produtos existentes; excluir é bloqueado se houver produto usando o nome; categoria inativa some dos seletores mas fica no cadastro. Seed inicial popula a tabela com as categorias distintas já presentes nos produtos (nada some dos filtros).
- **Precificação de produto (cadastro):** 4 campos — Preço fornecedor, Custo pago, **% de lucro** (default 85, editável) e Venda — com cálculo em cascata no frontend: Custo pago = Preço fornecedor ÷ 2; Venda = Custo ÷ (1 − lucro%/100) (85% ⇒ custo ÷ 0,15). Todos editáveis (editar venda na mão faz o % de lucro refletir o resultado). O cálculo vive só no frontend; o backend recebe/persiste `costPrice` e `salePrice` finais (o % de lucro NÃO é persistido — é derivável de custo/venda).
- **Promoções:** CRUD + carrossel público.
- **Consignação — Fase 1:** lotes com revendedoras. Abrir **reserva** estoque (disponível→reservado, movimento RESERVA); acerto por quantidade vendida; fechar **consome** os vendidos (SAIDA, sem voltar ao disponível), **devolve** o resto (LIBERACAO), gera venda canal **CONSIGNADO** na receita (sem dupla baixa) e apura comissão = totalSold × commissionRate (editável por lote, default da revendedora); cancelar libera todo o reservado.
- **Consignação — Fase 2 (Dashboard de Revendedoras):** KPIs (total vendido, comissão paga, líquido, taxa de venda + peças consignadas/vendidas/devolvidas + consignações abertas), ranking por revendedora e tabela de consignações em aberto. KPIs/ranking consideram lotes **fechados** cujo `closedAt` caiu no período; os abertos são sempre "agora" (com valor potencial).
- **Dashboards:** Vendas, Engajamento, Estoque, Promoções, Revendedoras — todos com filtro de período compartilhado (atalhos + intervalo customizado). **Financeiro** (novo) usa horizonte (3/6/12 meses) no lugar do filtro de período, por ser projeção.
- **Dashboard Financeiro (`/dashboards/financeiro`, ADMIN):** apresenta o **presente** e projeta o **futuro factual** (só o que já está lançado — não é previsão estatística de vendas). *Agora:* saldo de caixa do mês corrente (entradas/saídas), resultado do mês (DRE), a receber em aberto (liquidações de cartão PENDENTE), a pagar em aberto (parcelas PENDENTE, com destaque do que está em atraso) e a posição líquida em aberto. *Caixa realizado:* barras de entradas vs saídas dos últimos 6 meses. *Projeção:* mês a mês, recebíveis a repassar vs contas a pagar a vencer + saldo projetado acumulado (tabela + gráfico). Backend: `GET /api/admin/finance/forecast?months=` (`FinanceForecastResponse`) reaproveita `cashFlow`/`incomeStatement` e novas somas de repositório (`PaymentSettlementRepository.sumPendingBetween/sumAllPending`, `ExpenseInstallmentRepository.sumPendingDueBetween/sumAllPending`) — sem duplicar lógica nem alterar schema.
- **Metas mensais:** metas de receita/pedidos com herança e trava de alteração (justificativa + auditoria); progresso na Visão Geral.
- **Financeiro (módulo, aba própria):** quatro áreas —
  - **Fluxo de caixa:** extrato consolidado por período unindo, sem duplicar dados, os recebimentos (pela **data de repasse**), as parcelas de despesa pagas e os lançamentos manuais; KPIs de entradas/saídas/saldo. Como o caixa é dirigido pelas liquidações de `Payment`, pedidos confirmados **anteriores** ao módulo financeiro (sem pagamento registrado) foram trazidos ao caixa por um **backfill idempotente** no `DataInitializer` (ver §9).
  - **Contas a pagar (despesas):** despesas por categoria, com **parcelamento mensal**; status derivado das parcelas (PENDENTE/PARCIAL/PAGO; **ATRASADO** derivado em leitura quando a parcela vence no passado); marcar/reabrir parcela paga.
  - **Pagamentos de pedido:** um pedido aceita **várias formas**; cada pagamento tem valor bruto, **taxa** e líquido. **Cartão de crédito parcelado** gera liquidações (recebíveis) com **data de repasse da adquirente**: crédito **D+30/60/90…** (uma a cada 30 dias), débito **D+1 dia útil**, Pix/dinheiro/boleto/transferência **D+0**. O caixa usa a data de repasse; a taxa sai na data da venda.
  - **DRE mensal:** Receita − CMV = Margem bruta; − Comissões de consignação − Taxas de pagamento − Despesas operacionais = Resultado líquido. Comissão de consignação é **dedução separada** (não é custo do produto).
- **Entrada de compra em lote (Estoque → Compras):** registra uma compra do fornecedor com vários itens (produto **novo** cria o SKU; **existente** repõe estoque, com preços em cascata iguais ao cadastro individual). Dá **entrada no estoque** e gera **uma conta a pagar** parcelável ao fornecedor na categoria **"Compra de mercadoria"** (não-operacional). **Regra de custo:** a compra vira estoque (ativo), NÃO despesa operacional — o custo entra como **CMV só na venda**, contado uma vez (a categoria não-operacional é excluída do DRE para não duplicar).
- **Configurações:** CRUD de usuários; templates de mensagem WhatsApp com imagem opcional.
- **Segurança:** cookie HttpOnly, CSP, rate limit, uploads validados por magic bytes, catálogo sem vazar custo.

**Pendente (bloqueado):** **mensagem em massa** (broadcast de promoção) — aguarda o dono obter conta **WhatsApp Business / Meta Cloud API**. O aviso atual é semi-automático (abre o WhatsApp Web com o texto pronto), não faz envio em massa. A base de destinatários (entidade `Customer`) já existe; falta plugar a Cloud API e a tela de disparo. Quando houver a conta, fornecer: Phone Number ID, WhatsApp Business Account ID, token permanente e templates aprovados pela Meta.

---

## 7. Infraestrutura e deploy

### Containers (`docker-compose.yml`)
`hesed-postgres` (16-alpine, volume `postgres_data`, não exposto) · `hesed-backend` (Spring, profile prod, volume `uploads_data`, healthcheck em `/api/products/catalog`) · `hesed-frontend` (React+Nginx interno) · `hesed-nginx` (portas 80/443, proxy + SSL).
**SSL:** emissão inicial via `init-ssl.sh`; renovação pelo cron da VPS (`/root/renew-certs.sh`, 03:17 e 15:17 UTC), que roda `certbot/certbot` avulso nos volumes `certbot_*` e recarrega o Nginx. Não existe mais container `hesed-certbot`.

### VPS compartilhada com o ChurchStage
A VPS também hospeda o **ChurchStage** (`/opt/churchstage`, deploy por `deploy/update.sh`). Regras para os dois não conflitarem:
- **Um único Nginx** (`hesed-nginx`) atende os dois domínios. O bloco do ChurchStage fica entre `# >>> CHURCHSTAGE` e `# <<< CHURCHSTAGE` no `nginx/nginx.conf` **deste repositório** (o script `deploy/nginx/apply.sh` do ChurchStage troca só esse trecho).
- **Redes isoladas:** `hesed_semijoias_default` só tem containers do Hesed. A rede de borda `vps_edge` (externa, criada uma vez com `docker network create vps_edge`) tem só o `hesed-nginx` e o backend/frontend do ChurchStage. Assim o ChurchStage não enxerga o `postgres`/`backend`/`frontend` do Hesed.
- **Upstreams pelo nome do container** (`hesed-backend`, `hesed-frontend`), nunca pelo nome do serviço: os dois projetos têm serviços `backend`/`frontend`, e com o nome do serviço o Nginx chegou a alternar entre eles (tela piscando/logout em loop, nov/2026).
- **Domínio canônico** `hesedsemijoias.online` (sem www): `www` redireciona 301. As imagens são gravadas com URL absoluta nesse host e a CSP só libera `img-src 'self'`.
- Certificados dos dois domínios no mesmo volume (`hesed_semijoias_certbot_certs`), renovados pelo mesmo cron.

### Nginx (`nginx/nginx.conf`)
`server_tokens off`, gzip, `client_max_body_size 10M`. HTTP→HTTPS (com ACME webroot). HSTS, X-Frame-Options, nosniff, Referrer-Policy e **CSP** restritiva. Rate limit `5r/m` no login. Proxy `/api/` e `/uploads/` → backend, `/` → frontend; força `proxy_cookie_flags jwt HttpOnly SameSite=Strict`.
**Atenção ao editar na VPS:** o arquivo é montado sozinho no container (bind mount de arquivo). Edite sempre no mesmo inode (`cat novo > nginx.conf`), nunca com `sed -i`/`mv`, senão o container continua lendo a versão antiga. Depois: `docker exec hesed-nginx nginx -t && docker exec hesed-nginx nginx -s reload`.

### Variáveis (`.env` na VPS — ver `.env.example`)
`DB_NAME`, `DB_USERNAME`, `DB_PASSWORD`, `JWT_SECRET` (`openssl rand -base64 64`), `JWT_EXPIRATION_MS`, `CORS_ALLOWED_ORIGINS`, `UPLOAD_BASE_URL`. Em prod, `COOKIE_SECURE=true` (default do profile). O `.env` nunca vai para o Git.

### Procedimento de deploy (usado a cada release)
```bash
# 1. Backup do banco de produção ANTES de tudo
ssh root@103.199.184.97 'docker exec hesed-postgres sh -c "pg_dump -U \$POSTGRES_USER \$POSTGRES_DB" | gzip > /root/backups/hesed_db_pre_<feature>_$(date +%Y%m%d_%H%M%S).sql.gz'

# 2. Promover main (local): git checkout main && git merge --ff-only homolog && git push origin main

# 3. Na VPS: pull + rebuild
ssh root@103.199.184.97 'cd /root/Hesed_Semijoias && git pull origin main'
#   rebuild via processo em background:
#   cd /root/Hesed_Semijoias && docker compose up -d --build
#   (o aviso de "foreground" é falso positivo — sobe com -d)

# 4. Se o rebuild recriou o container frontend/backend, RECARREGAR o nginx externo
#    (senão ele mantém o upstream no IP antigo do container e devolve 502):
#    ssh root@103.199.184.97 'docker exec hesed-nginx nginx -s reload'
#    Se o deploy ALTEROU nginx/nginx.conf, o git grava um arquivo novo (inode novo)
#    e o container não o enxerga: recriar o Nginx (queda de ~2s nos dois sites):
#    ssh root@103.199.184.97 'cd /root/Hesed_Semijoias && docker compose up -d --force-recreate nginx'

# 5. Aguardar backend healthy e fazer smoke test HTTPS:
#    catálogo público 200, login admin 200, endpoint/asset novo respondendo, schema migrado.
```
**Rollback:** na VPS `git checkout <commit_anterior>` + `docker compose up -d --build`; restaurar banco pelo dump se necessário. Backups em `/root/backups/`.

### Acesso e credenciais
- **SSH:** `ssh root@103.199.184.97` (= `srv1939516.hstgr.cloud`).
- **Domínio:** hesedsemijoias.online (HTTPS Let's Encrypt, renovação automática).
- **Admin produção:** `suhsilvarodrigues@gmail.com` · `henriquecorreadearaujo@gmail.com`. **Senhas nunca neste arquivo** (o repositório é público): ficam só no gerenciador de senhas do dono.
- **Migração de schema:** `ddl-auto: update` aplica alterações aditivas no boot; dados preservados. Após deploy, confirmar o schema novo no banco.

---

## 8. QA (`qa/`)

Scripts Python (stdlib pura). Cada um cria e **limpa 100%** dos próprios dados ao final. Autenticam por cookie (com fallback header).

| Script | Cobre | Env (padrão) |
|---|---|---|
| `qa_homolog.py` | E2E completo + regressão (auth/RBAC, produtos, promoções, consignados, pedidos, segurança) | 8081, admin@homolog.com |
| `qa_financeiro.py` | **Financeiro** (categorias, contas a pagar/parcelas, pagamentos/repasse de cartão, caixa, DRE, compra em lote) **+ reexecuta a regressão do `qa_homolog`** — 562 casos | 8081, admin@homolog.com |
| `qa_notificacoes.py` | **Data de nascimento** do cliente + **notificações de aniversário** (janela, contagem, ordenação, dispensar, template BIRTHDAY, RBAC) — 34 casos | 8081, admin@homolog.com |
| `qa_estoque_dev.py` | Estoque: fornecedores, preços, status derivado, baixa/estorno, ajuste, garantia | 8080, admin@hesed.com |
| `qa_metas.py` | Metas mensais + Visão Geral (herança, trava/justificativa, auditoria) | 8081, admin@homolog.com |
| `qa_seguranca.py` | Red team: vazamento de custo, SSRF no import, upload por magic bytes, RBAC, rate limit | 8081, admin@homolog.com |
| `qa_leva_config.py` | Config (usuários, mensagens), clientes, catálogo/promo, **sob encomenda**, **CG (consignação)**, **RD (dashboard revendedoras)** e **EN (encoding UTF-8)** | 8081, admin@homolog.com, `QA_DB=hesed_homolog` |
| `qa_logo_assets.py` | Assets de logo via ImageMagick (resolução, transparência, integridade) | — (só arquivos locais) |
| `qa_desconto_pix.py` | **Desconto por peça**, **desconto no total do pedido** (rateio, receita líquida, DRE) e **Pix parcelado** (liquidações, fluxo de caixa, validações) — 155 casos | 8081/8080 (usa o harness do qa_financeiro) |

Parametrização: `QA_BASE`, `QA_ADMIN_EMAIL`, `QA_ADMIN_PASS` (e `QA_DB` no leva_config). Defaults apontam para homolog (8081), exceto `qa_estoque_dev` (dev 8080). Para rodar contra homolog, `qa_estoque_dev`/`qa_seguranca` precisam de `QA_ADMIN_EMAIL=admin@homolog.com QA_ADMIN_PASS=homolog123` explícitos.

> **⚠️ Rate limit de login (20/min por IP):** rodar as suítes **espaçadas ~65s** (`sleep 65` entre elas), senão o login passa a receber 429. A suíte de segurança faz muitos logins (teste de rate limit) — dar folga maior depois dela.

### Suíte de consignação — invariantes de estoque (via SQL, na `qa_leva_config`)
- **CG:** reserva preserva o total físico (disponível+reservado); guardas (excede estoque, revendedora/lote inválido, vendido>levado); acerto parcial não mexe no estoque; fechar baixa só os vendidos (sem dupla baixa) + devolve o resto + gera receita CONSIGNADO + comissão por lote + movimentos SAIDA/LIBERACAO; refechar/recancelar/acertar-fechado retornam 400; cancelar restaura estoque; 100% vendido / 100% devolvido; multi-produto; filtros de status.
- **RD:** coerência de KPIs/ranking/abertos, sell-through, ordenação desc, `net = total − comissão`, período futuro zera fechados mantendo abertos.
- **EN (encoding UTF-8):** regressão do bug do aviso WhatsApp. Verifica que as respostas JSON declaram `Content-Type: application/json;charset=UTF-8` e que um template com emojis (✨ 💛 🛍️ 💰 🥰) e acentos faz roundtrip idêntico pela API (salvar → reler sem corromper).

### Última bateria completa (homolog, 13/11/2026, commit `7d91282`): **2.207 casos, 0 falhas**
unit 136 · qa_leva_config 233 · qa_homolog 399 · qa_estoque_dev 262 · qa_metas 270 · qa_notificacoes 34 · qa_financeiro 562 · qa_seguranca 311 · qa_logo_assets 14. Mais um E2E avulso (não versionado) dos **acessos por horário**: 21/21 com o JVM em `America/Sao_Paulo` e em UTC (como a VPS).

### Bateria anterior (homolog): **1.611 casos, 0 falhas** (+ `qa_financeiro` **562** + `qa_notificacoes` **34**, 0 falhas)
unit 136 (inclui `CategoryServiceTest`: nome único, exclusão bloqueada em uso, exclusão ok sem vínculo) · qa_leva_config 233 (com CG/RD/EN) · qa_homolog 399 · qa_estoque_dev 262 · qa_seguranca 311 · qa_metas 270. Para o módulo financeiro, `qa_financeiro.py` roda **562** casos (regressão do `qa_homolog` + suítes financeiras), 0 falhas. Para a leva de notificações, `qa_notificacoes.py` roda **34** casos (data de nascimento + aniversário), 0 falhas.

Testes unitários cobrem também o **impacto da precificação**: `OrderServiceTest` (snapshot de preço no pedido — unitPrice=venda, costPrice=custo, effectivePrice com override; venda CONSIGNADO usa o preço do lote) e `AnalyticsServiceTest.sales`/`stock` (margem = receita − custo, marginPercent; valor de estoque a custo e a venda). Como o backend só lê custo/venda finais, esses testes travam os pontos financeiros/estoque contra regressão.

**Limpeza de resíduos QA em homolog** (produtos retidos por FK de pedido são comportamento correto; para zerar antes do veredito):
```sql
-- Rodar tudo numa ÚNICA sessão psql (a tabela temporária vive só nela).
-- Os pedidos QA são separados ANTES de apagar os itens: a versão antiga apagava
-- order_items primeiro e a subconsulta de orders voltava vazia, deixando pedidos
-- órfãos (sem itens) — 229 acumulados até nov/2026, removidos em 13/11.
BEGIN;
CREATE TEMP TABLE qa_orders AS
  SELECT DISTINCT oi.order_id AS id FROM order_items oi JOIN products p ON p.id=oi.product_id WHERE p.sku LIKE 'QA-%';
DELETE FROM payment_settlements WHERE payment_id IN (SELECT id FROM payments WHERE order_id IN (SELECT id FROM qa_orders));
DELETE FROM payments WHERE order_id IN (SELECT id FROM qa_orders);
DELETE FROM stock_movements WHERE order_id IN (SELECT id FROM qa_orders);
DELETE FROM order_items WHERE order_id IN (SELECT id FROM qa_orders);
DELETE FROM orders WHERE id IN (SELECT id FROM qa_orders);
DELETE FROM stock_movements WHERE product_id IN (SELECT id FROM products WHERE sku LIKE 'QA-%');
DELETE FROM product_images WHERE product_id IN (SELECT id FROM products WHERE sku LIKE 'QA-%');
DELETE FROM products WHERE sku LIKE 'QA-%';
COMMIT;
-- Conferência: deve dar 0
SELECT count(*) FROM orders o WHERE NOT EXISTS (SELECT 1 FROM order_items i WHERE i.order_id=o.id);
```

---

## 9. Estado atual e histórico

### Branches
| Branch | Commit | Situação |
|--------|--------|----------|
| `main` (produção) | = `homolog` = `dev` | No ar em https://hesedsemijoias.online |
| `homolog` | = `main` | — |
| `dev` | = `main` | Trabalhar aqui |

> As 3 branches estão alinhadas em `HEAD` do deploy de 24/12/2026 (antes disso `7eb124c`, de 23/12/2026, e `d5d2eac`, de 14/11/2026). Existe ainda a branch `feature/checkout-conta-cliente` (WIP, fora do fluxo — ver `PENDENCIAS.md`). Últimas levas: **toasts/confirmações do painel + upload de banner** (`1865e7b` + `09d789a`), **Black Friday no catálogo** (`1e7da20` + `b9bccfc` + `907779b`), **melhorias de catálogo** (`42173d1` + `e27b197`), **isolamento da VPS compartilhada + limpeza** (`2c361c8`), **remoção de senhas da doc** (`a9f8370`) e **acessos por horário** (`c82fb36` + correção de fuso `7d91282`). Backups pré-deploy: `/root/backups/hesed_db_pre_toastsbanner_20261114_140148.sql.gz` (toasts/banner), `/root/backups/hesed_db_pre_blackfriday_20261113_231024.sql.gz` (Black Friday), `/root/backups/hesed_db_pre_melhoriascatalogo_20261113_213536.sql.gz` (melhorias de catálogo) e `/root/backups/hesed_db_pre_horario_20261113_162420.sql.gz` (acessos por horário).

### Desconto por peça, desconto no pedido, Pix parcelado e compatibilidade mobile (`3572b42` + `be6d4ee` + `0da17b3` + `ceb7911`) — deploy 24/12/2026
**(1) Desconto por peça.** `order_items.discount_amount` (R$ **por unidade**, default 0; coluna criada por `ddl-auto: update`). O `effectivePrice` continua sendo o preço **final cobrado** (já abatido), então total do pedido, caixa, DRE e dashboards seguem corretos sem outras mudanças. Na API, `effectivePrice` do item de entrada passa a ser o preço **antes** do desconto e `discountAmount` o abatimento por unidade (sem `discountAmount` tudo funciona como antes); recusa 400 se negativo ou maior que o preço (igual ao preço = cortesia, permitido). O custo do item não muda, então a margem cai pelo desconto. Tela (Pedidos › novo/editar pedido): campo **Desc.** por item com alternância **R$ / %** (guarda sempre em R$), preço final e linha "Descontos concedidos"; card do pedido mostra a etiqueta "desc. R$ X". DRE (`/income-statement`) ganhou `grossRevenue` e `discounts`; `revenue` segue sendo a receita **líquida** e todas as contas abaixo dela não mudaram; a tela mostra "Receita bruta / (−) Descontos / = Receita líquida" quando há desconto. A consulta `discountGranted` (desconto de **promoção**) passou a excluir o desconto manual para não contá-lo em dobro.
**(1b) Desconto no total do pedido.** `orders.discount_amount` (R$, default 0; o pedido aceita `discountAmount` na criação e na edição de pendente). `totalAmount` = soma dos itens (já com os descontos por peça) − desconto do pedido; recusa 400 se negativo ou maior que o total dos itens (igual = total 0, permitido). Para a receita por produto/categoria e o DRE continuarem batendo com o caixa, o desconto é **rateado entre os itens** (`order_items.order_discount_share`, valor da linha inteira, proporcional ao valor de cada linha em centavos; a sobra de centavos vai 1 a 1 sem passar do valor da linha; a soma dos itens é exatamente o desconto). As 7 consultas de receita do `OrderItemRepository` passaram a usar `SUM(effectivePrice*quantity − orderDiscountShare)`, então dashboards, metas e DRE enxergam a receita líquida. O preço por peça (`effectivePrice`) não muda com este desconto. O DRE soma os dois tipos em `discounts` (por peça + do pedido). Tela: bloco **Desconto no pedido** (R$ ou %, sobre o total dos itens) acima do total, com linhas "Descontos nas peças" e "Desconto no pedido"; o card do pedido mostra a linha. O pedido do catálogo público não aceita desconto.
**(2) Pix parcelado** (`method = PIX_PARCELADO`). O pagamento recebe `schedule: [{date, amount}]` (2 a 24 parcelas; soma = valor do pagamento; sem taxa). Cada parcela vira uma liquidação (`PaymentSettlement`) na data e valor informados, então o **fluxo de caixa** e a projeção entram parcela a parcela, e o DRE reconhece a venda na data da venda (igual ao cartão parcelado). Datas passadas e a mesma data em várias parcelas são aceitas. Tela: nas duas telas de pagamento (confirmar venda e botão "Pagamento") a forma "Pix parcelado" abre o editor de parcelas (`components/PixScheduleEditor.tsx`): nº de parcelas, data e valor de cada uma, "Dividir igualmente" (centavos na última), conferência da soma em tempo real.
**(3) Compatibilidade mobile (revisão geral).** Auditoria automática em Chrome com 7 aparelhos emulados (iPhone SE 320 px, Galaxy S5 360, iPhone 13 390, Pixel 5 393, iPhone 15 Pro Max 430, iPad Mini 768 e iPhone 13 na horizontal 844×390) e varredura das 16 telas do painel. Correções: **(a)** `index.css`: em telas de toque (`pointer: coarse`) campos de formulário com **16 px** (abaixo disso o iOS dá zoom na página ao focar o campo) e controles dentro de modais com **mín. 40 px** (✕, +/−, links); fallback `90vh` onde não há `dvh`; **(b)** todos os modais passaram de `max-h-[90vh]` para `90dvh` (o `vh` do celular ignora a barra do navegador e cortava o rodapé) e os modais de Cadastros (categorias/linhas/clientes), Revendedoras, Usuários e "Configurar metas", que **não tinham limite de altura**, ganharam `max-h-[90dvh] overflow-y-auto` (na horizontal e no iPhone SE os botões Salvar ficavam fora da tela, sem rolagem); **(c)** catálogo público: a linha "preço + Selecionar" do card **quebra em telas estreitas** (o botão era cortado pela borda do card em ≈360 px; no iPhone 13 ficava colado na borda) e o botão tem altura de toque de 40 px; **(d)** botões de ação do card de pedido com 40 px de altura em telas de toque. Regra: novos modais devem usar `max-h-[90dvh] overflow-y-auto`.
**Deploy (24/12/2026):** backup `hesed_db_pre_desconto_pix_mobile_20261224_123131.sql.gz` (29 tabelas, 50 pedidos conferidos no dump); rebuild de backend e frontend (containers recriados, confirmado por timestamp) + reload do Nginx. A migração por `ddl-auto: update` criou `orders.discount_amount`, `order_items.discount_amount` e `order_items.order_discount_share` (numeric, `NOT NULL`, default 0): os 50 pedidos / 78 itens / 53 pagamentos existentes ficaram intactos e sem nulos, e a receita dos pedidos confirmados antigos é idêntica pelas duas fórmulas (R$ 7.875,97). Smoke test HTTPS OK (home, catálogo 172 produtos sem campos sensíveis, login inválido 401, admin e financeiro sem login 403, `www` 301, rotas SPA 200, bundle servido igual ao build local com "Desconto no pedido"/"Pix parcelado" e a regra `pointer: coarse` no CSS) e verificação do catálogo real em 6 aparelhos emulados (117 cards: botão "Selecionar" dentro do card, 40 px, sem rolagem horizontal). ChurchStage inalterado. O healthcheck do Docker gera um aviso `Connection reset by peer` a cada 30 s no log do backend (inofensivo).
**QA (homolog, `ceb7911`):** bateria completa de API/unitários **2.392 casos, 0 falhas** (unit 157 · qa_leva_config 233 · qa_homolog 399 · qa_estoque_dev 262 · qa_metas 270 · qa_notificacoes 34 · qa_financeiro 562 · qa_desconto_pix 155 · qa_seguranca 306 · qa_logo_assets 14) e **testes de interface em Chrome real, 1.064 checagens, 0 falhas** (auditoria de 7 aparelhos 343 · catálogo/tela baixa/modo escuro 112 · seletor de produto 78 · desconto + Pix parcelado 66 · varredura do painel em 5 aparelhos 465; scripts avulsos, não versionados). Detalhe do que já havia: unitários 157 (136 + 14 de desconto/rateio + 7 de `FinanceServiceTest`); `qa/qa_desconto_pix.py` **155 casos, 0 falhas** (dev; inclui a invariante rateio = desconto, receita líquida nos dashboards/DRE e cancelamento); regressão `qa_financeiro` no dev 560/562 — as 2 falhas (`C.*_ordenados_cat_nome`) são do espelho de dados de produção no dev (ordenação do banco ignora caixa; o teste usa ordem de bytes) e não ocorrem na homolog; `qa_estoque_dev` 262/262; teste de interface em Chrome real (desktop e celular 390 px, script avulso não versionado) **66 checagens, 0 falhas**, que também achou e corrigiu um transbordo do cronograma no celular. Não há mudança no que já está em produção até a promoção.
### Busca nos seletores de produto + ajustes de mobile nos modais (`e7819ef` + `7eb124c`) — deploy 23/12/2026
Mudança **só de frontend** (sem backend/schema). **(1)** Novo componente `components/ProductPicker.tsx` (combobox com busca por nome/SKU, sem distinção de acento/maiúsculas, várias palavras, teclado ↑ ↓ Enter Esc, limite de 50 resultados) no lugar do `<select>` nativo em **Estoque › Compras** (item existente), **Pedidos** (novo pedido/editar: adicionar item) e **Promoções** (campo Produto, obrigatório). Consignações já tinha busca própria. **(2)** Modais de produto e de entrada de compra no celular: `max-h` em `90dvh` (botão Salvar não some sob a barra do navegador), `inputMode` numérico/decimal, campos com `py-2.5`, galeria em 4 colunas e grade de preços sem desalinhamento.
**QA (homolog):** unitários 136, qa_leva_config 233, qa_homolog 399, qa_estoque_dev 262, qa_metas 270, qa_notificacoes 34, qa_financeiro 562, qa_seguranca 306, qa_logo_assets 14 — 0 falhas. Teste de interface em Chrome real (desktop e celular 390 px, com toque; script avulso, não versionado): 83 checagens do seletor (SKU, multi-termo, acento, vazio, limite de 50, teclado, clique fora, limpar, adicionar item, obrigatório em Promoções, sem erro de JS), 0 falhas. Deploy com backup `hesed_db_pre_busca_produtos_20261223_231641.sql.gz`, rebuild de backend e frontend (containers recriados, confirmado por timestamp) + reload do Nginx; smoke test HTTPS OK (home 200, catálogo 200 sem campos sensíveis, admin sem login 403, `www` 301, bundle servido igual ao build local). ChurchStage inalterado.
**Pendente (branch `feature/checkout-conta-cliente`):** checkout com Mercado Pago + conta do cliente, pausado — ver `PENDENCIAS.md`.
### Toasts/confirmações do painel + upload de banner (`1865e7b` + `74802a9` + `09d789a` + `d5d2eac`) — deploy 14/11/2026
Mudança **só de frontend** (sem backend/schema).
- **Feedback padrão do painel** (`components/Feedback.tsx`, `FeedbackProvider` em `main.tsx`): toasts de sucesso/erro/info e diálogo de confirmação no visual da marca, com modo escuro, Esc e leitor de tela. Substitui `window.alert`/`window.confirm` em todas as páginas do admin (produtos, promoções, cadastros, categorias, linhas, consignados, clientes, financeiro, pedidos, configurações, estoque, fornecedores, usuários). Confirmação destrutiva usa botão vermelho e foco inicial em "Cancelar".
- **Upload do banner do carrossel** no formulário de promoção (`components/BannerUploader.tsx`).
- `banners/` guarda a arte da campanha Black Friday. `*.tsbuildinfo` passou para o `.gitignore`.
**QA (homolog):** unitários + `qa_leva_config` 233, `qa_homolog` 399, `qa_estoque_dev` 262, `qa_metas` 270, `qa_notificacoes` 34, `qa_financeiro` 562, `qa_seguranca` 306, `qa_logo_assets` 14 — 0 falhas. Não há teste automatizado de interface; toasts e upload de banner não foram testados em navegador antes do deploy.
**Deploy:** backup `hesed_db_pre_toastsbanner_20261114_140148.sql.gz`; rebuild **somente do `frontend`** (`--no-deps`) + `nginx -t` e `nginx -s reload`. ChurchStage conferido antes/depois (containers sem recriação; `churchstage.com.br` 200, `www` 301). Smoke test HTTPS: `/`, `/catalogo`, `/login`, `/api/products/catalog`, `theme-init.js` 200; catálogo com 110 produtos sem custo/fornecedor; bundle servido igual ao do build local.
### Black Friday no catálogo: selo de desconto + modo escuro fixo (`1e7da20` + `b9bccfc` + `907779b`) — deploy 13/11/2026
Mudança **só de frontend** (sem backend/schema).
- **Selo de % de desconto** nos cards: pílula vermelha no canto inferior esquerdo da foto (`-18%`), além de um chip ao lado do preço riscado (só a partir de telas `sm`; no celular o chip empurrava o botão "Selecionar"). Na Linha Luxo vira um selo dourado discreto; o modal mostra "% OFF". O percentual vem da promoção; em promoções de **preço fixo** (o catálogo público devolve `discountPercent: null` nesses casos) é calculado de `salePrice` × `effectivePrice` (`discountPct()` em `CatalogoPage.tsx`). Descontos < 1% e peças **esgotadas** (não sob encomenda) não exibem selo.
- **Catálogo fixo em modo escuro** (`/catalogo`): não altera nem grava a preferência de tema do usuário (o painel admin segue a escolha de cada um); o botão de tema some no catálogo. O `ThemeProvider` aplica o tema efetivo por rota (`useLayoutEffect`).
- **Sem lampejo claro no celular:** `public/theme-init.js` (externo e síncrono no `<head>`) aplica `dark` antes da primeira pintura. Tem que ser arquivo externo porque a CSP do Nginx é `script-src 'self'` (script inline seria bloqueado). Medido em build de produção com CPU 6x mais lenta: a 1ª pintura saía clara (~0,8 s) antes da correção.
- **Como ENCERRAR a campanha:** em `frontend/public/theme-init.js` mude `FORCE_DARK_CATALOG` para `false` (é o único interruptor; o React lê `window.__FORCE_DARK_CATALOG__`) e faça o deploy do frontend. Testado: com `false` o catálogo volta a respeitar a preferência clara/escura. Usuários com o PWA instalado podem demorar a receber a atualização.

**QA (homolog, navegador real + suítes):** 66 checagens E2E de navegador (selo correto nos 139 produtos contra um oráculo independente; casos de borda 15%, 90%, 12,5%→13%, <1% sem selo, esgotado sem selo; Linha Luxo; modal; sacola com preço promocional; CTA do WhatsApp; tema com preferência clara/escura/vazia, navegação interna, preservação da preferência do admin; 1ª pintura escura; mobile 390) + `qa_seguranca` 306, `qa_homolog` 399, `qa_leva_config` 233 — 0 falhas. A inspeção visual achou 3 defeitos que foram corrigidos antes do deploy (lampejo claro, chip empurrando o botão, selo em peça esgotada).
**Achado pré-existente (não corrigido):** no celular (2 colunas) o botão "Selecionar" já fica colado/cortado na borda direita do card em produção (73 de 86 cards no teste) — preço e botão disputam a mesma linha.
**Deploy (VPS compartilhada com o ChurchStage):** backup `hesed_db_pre_blackfriday_20261113_231024.sql.gz`; rebuild **somente do `frontend`** com `docker compose up -d --build --no-deps frontend` (backend, banco, Nginx e ChurchStage não foram recriados — timestamps conferidos) + `nginx -t` e `nginx -s reload` (nunca restart). Smoke test HTTPS: catálogo/login/API 200, `theme-init.js` 200 (`application/javascript`), bundle novo servido, sem vazamento de custo/estoque; ChurchStage idêntico antes/depois (200 / www 301). Navegador real em produção: 13/13 (escuro com preferência clara, sem erro de CSP, 1ª pintura escura em desktop e celular lento).

### Melhorias de catálogo (`42173d1` + `e27b197`) — deploy 13/11/2026
Quatro melhorias no catálogo público (`CatalogoPage.tsx`) e uma mudança mínima no backend, sem alteração de schema.
- **CTA "Comprar pelo WhatsApp"** (verde `#25D366`) no modal da peça: gera um `orderNumber` novo por compra individual, registra o pedido (`POST /api/orders` com 1 produto, não bloqueante) e abre o `wa.me` de forma síncrona; telemetria `SELECT`; trava de duplo clique (2s). Esgotado (não sob encomenda) não mostra o botão. Sob encomenda inclui na mensagem a **data prevista** (hoje + `leadTimeDays` dias úteis, sem sábado/domingo; feriados não são considerados), também exibida no modal.
- **Descrição no card** da grade normal (`line-clamp-2`, só se houver texto; modo luxo fica sem).
- **Pílula "Lançamentos"** (antes de "Todos"): peças cadastradas nos últimos **15 dias**, limitadas às **50** mais recentes, sem esgotados; só aparece se houver novidade. Constantes `NEW_ARRIVALS_DAYS` / `NEW_ARRIVALS_MAX`. Backend: `PublicProductResponse` passou a expor `createdAt`.
- **Faixa de confiança** fina e fixa (sticky) no topo, com versão escura no modo luxo e rolagem horizontal no mobile.

**QA:** unitários 136, qa_homolog 399, qa_leva_config 233, qa_seguranca 306, qa_estoque_dev 262, qa_metas 270, qa_notificacoes 34, qa_financeiro 562, qa_logo_assets 14 — 0 falhas. `createdAt` foi removido da lista de campos proibidos do `qa_seguranca` (S1), pois agora é público de propósito (por isso 311 → 306 checagens). Teste focado: pedido individual 201 com total igual ao preço do catálogo. Deploy com backup `hesed_db_pre_melhoriascatalogo_20261113_213536.sql.gz`, rebuild de backend e frontend (confirmado por timestamp dos containers) + reload do Nginx; smoke test HTTPS OK (catálogo 200 com 110 produtos, `createdAt` em todos, sem vazamento de custo/estoque, bundle novo servido).

**Dev espelhado da produção (13/11):** o catálogo do banco `hesed_db` foi substituído por uma cópia das tabelas de catálogo de produção (produtos, fotos, categorias, linhas, promoções e fornecedores), sem clientes/pedidos/finanças. As URLs das fotos são absolutas (`hesedsemijoias.online/uploads/...`), então o dev lê as imagens direto da produção.

### Acessos ao catálogo por horário (`c82fb36` + `7d91282`) — deploy 13/11/2026
Dashboard de Engajamento ganha a seção **Acessos por horário**: cartões por turno (Madrugada 0–5h, Manhã 6–11h, Tarde 12–17h, Noite 18–23h, com destaque no pico), filtro local (dia todo / por turno / faixa de horário) e gráfico de barras por hora. O `/api/admin/analytics/engagement` passa a devolver `byHour` (0..23) e `byShift`, sempre no **horário de Brasília**. O `created_at` dos eventos é gravado no fuso do JVM (UTC na VPS, `America/Sao_Paulo` em dev/homolog): o banco agrupa por hora cheia (`date_trunc`) e o service converte de `ZoneId.systemDefault()` para `America/Sao_Paulo`. A 1ª versão assumia UTC e saía 3h adiantada em dev/homolog (corrigido em `7d91282`). Obs.: a série **por dia** do mesmo dashboard (`dailyByType`) ainda agrupa pelo fuso do JVM — em produção os dias são em UTC (eventos depois das 21h de Brasília caem no dia seguinte).

### Isolamento da VPS compartilhada + limpeza (`2c361c8`) — 11–13/11/2026
Tela piscando/logout em loop e fotos sumidas após o deploy do ChurchStage na mesma VPS. Causas e correções: upstreams do Nginx pelo nome do serviço (alternava com o ChurchStage) → nome do container; acesso por `www` bloqueava as fotos pela CSP → `www` redireciona para o domínio canônico; ChurchStage dentro da rede interna do Hesed → rede de borda `vps_edge` (ver §7 "VPS compartilhada com o ChurchStage"). Limpeza: arquivos do Railway, dependência `serve`, métodos sem uso, serviço `certbot` do compose.

### Linha no produto + filtro + modo Luxo no catálogo (`e072c02`) — deploy 25/09/2026
Pluga o cadastro de Linhas nos produtos e no catálogo. **(1)** `Product.line` (texto opcional, sem FK, espelha `category`); seletor **Linha** no cadastro de produto (admin), persistido em create/update/upsert e aceito no import CSV (coluna "linha"/"line" opcional). **(2)** Catálogo público ganha **filtro por linha** (`?line=` + 2ª fileira de pílulas) e o `PublicProductResponse` passa a expor `line` e `luxo`. **(3)** **Modo Luxo:** barra sticky no topo do catálogo com botão "✦ Linha Luxo" que transforma o catálogo numa **vitrine premium** (fundo escuro/dourado, serif, respiro, cards editoriais com moldura hairline; footer escuro coeso; 2 colunas no mobile) exibindo só os produtos de linhas luxo, com filtros próprios de categoria/linha do acervo luxo. Produtos luxo também aparecem na grade normal com selo. O flag `luxo` é **derivado** (`LineService.luxoNames()` cruzado com `product.line`), não persistido no produto.

**Design:** iterado com base em boas práticas de e-commerce de alta joalheria (Van Cleef, etc.): "a peça é a única cor", respiro/whitespace como recurso premium, tipografia serif, ponto de entrada persistente na navegação (barra sticky) em vez de botão solto.

**QA:** unitários **136** (0 falhas — inclui ProductService create/update/upsert com o campo line); regressão homolog **qa_homolog 399**, **qa_leva_config 233**, **qa_seguranca 311** (S1 confirma que o catálogo com line/luxo **não vaza** custo/estoque), **qa_estoque_dev 262** — todas 0 falhas. Teste focado: `/products/lines`, luxo derivado, filtro `?line=`, sem vazamento. Deploy com backup `hesed_db_pre_linhaluxo_20260925_012547.sql.gz`, rebuild Docker (confirmado por timestamp do container) + reload Nginx; smoke test HTTPS OK (catálogo 200 com 100 produtos, coluna `products.line` confirmada, bundle novo servido).

### Cadastro de linhas de produto (`87b1ab3`) — deploy 25/09/2026
Nova aba **Linhas** em Cadastros (CRUD: nome único, ordem, ativo/inativo e a flag **Luxo**), espelhando o cadastro de Categoria. Cria a tabela `product_lines` (via `ddl-auto: update`). Backend: `Line` + `LineRepository` + `LineService` (nome único case-insensitive, defaults active=true/luxo=false/sortOrder=0) + `LineController` `/api/admin/lines` (RBAC ADMIN herdado). DTOs `LineRequest`/`LineResponse` (com `luxo`). **Decisão de escopo:** esta feature é só o cadastro — o `Product` ainda não tem campo `line`, então o `LineService` NÃO tem a regra de "exclusão bloqueada por produto" (será plugada, junto do endpoint público de nomes ativos, na feature que criar os pontos de uso). Frontend: `pages/LinesPage.tsx` (lista com badge "✦ Luxo" + modal com checkboxes Luxo/Ativa) e aba **Linhas** em `CadastrosPage`. Nome de tabela `product_lines` (evita a palavra reservada `lines`). Validado em dev e homolog (CRUD, nome único 400, validação de nome, RBAC 403, criação da tabela). Deploy com backup `hesed_db_pre_linhas_20260925_002317.sql.gz`, rebuild Docker + reload Nginx; smoke test HTTPS OK (`/admin/lines` 200, tabela `product_lines` confirmada em produção).

### Dashboard Financeiro (`d98827a`) — deploy 25/09/2026
Novo dashboard em Dashboards → **Financeiro** (`/dashboards/financeiro`, ADMIN), sem alteração de schema. Foco: apresentar o **presente** (saldo de caixa do mês, resultado do mês/DRE, a receber e a pagar em aberto, posição líquida) e projetar o **futuro factual** — o que já está lançado, mês a mês: recebíveis de cartão a repassar (liquidações PENDENTE) vs. parcelas de despesa a vencer, com saldo projetado acumulado. Não é previsão estatística de vendas (opção A acordada). Backend: `GET /api/admin/finance/forecast?months=` → `FinanceForecastResponse` (bloco presente + `history` 6 meses de caixa realizado + `forecast` N meses). `FinanceService.forecast(1..24)` reaproveita `cashFlow`/`incomeStatement` e novas queries de soma pendente (`PaymentSettlementRepository.sumPendingBetween/sumAllPending`, `ExpenseInstallmentRepository.sumPendingDueBetween/sumAllPending`). Frontend: `pages/dashboards/FinanceDashboardPage.tsx` (KpiCard compartilhado + gráficos SVG no padrão dos demais dashboards; seletor de horizonte 3/6/12 meses). Validado em dev e homolog (RBAC 403 sem login; horizonte respeitado). Deploy com backup `hesed_db_pre_dashfinanceiro_20260924_235952.sql.gz`, rebuild Docker + reload Nginx; smoke test HTTPS OK (forecast 200, rota SPA 200).

> **⚠️ Lição de deploy (25/09):** ao reaproveitar um terminal de background para `docker compose up -d --build`, o output pode vir do cache do deploy anterior e mascarar que o rebuild não rodou (o container continua "Up N minutes" antigo, endpoint novo dá 404). **Sempre confirmar o rebuild pelo timestamp de criação do container** (`docker ps --format "{{.CreatedAt}}"`) e por um smoke test do endpoint/asset novo — não confiar só no texto "Recreated/Started".

### Backfill de pagamento p/ pedidos antigos no fluxo de caixa (`79d8e58`) — deploy 24/09/2026
Correção sem alteração de schema. O **fluxo de caixa** é dirigido pelas liquidações de `Payment`/`PaymentSettlement`, que só nascem no registro (manual) de pagamento — então pedidos já `CONFIRMADO` **antes** do módulo financeiro ficaram sem pagamento e **não apareciam no caixa** (o DRE já os via, pois lê direto dos pedidos confirmados por competência).

**Solução:** migração idempotente no `DataInitializer.backfillOrderPayments`, apoiada em `PaymentRepository.findConfirmedOrdersWithoutPayment()` (JPQL `NOT EXISTS`). Para cada pedido confirmado sem pagamento, cria um `Payment` **à vista** — método `DINHEIRO`, sem taxa (`gross=net=total`) — com uma liquidação **D+0** na data de confirmação do pedido (`resolvedAt`, fallback `orderedAt`), marcada por `notes` ("Pagamento registrado automaticamente…"). Idempotente: uma vez com pagamento, o pedido sai do conjunto (seguro reexecutar no boot).

**QA (focado):** validado em dev (23 pedidos migrados), homolog (8 migrados, 0 divergências em `gross=net=total`, `fee=0` e `expected_date`=data de confirmação; idempotência confirmada em 2º boot). Deploy com backup `hesed_db_pre_backfill_pagamentos_20260924_231442.sql.gz`, rebuild Docker + reload Nginx. Em produção **15 pedidos** migrados (era 15 confirmados sem pagamento → 0); smoke test HTTPS OK (catálogo 200, login 200, cash-flow lista os recebimentos).

### Data de nascimento + notificações de aniversário (`e8c764f`) — deploy 18/09/2026
Duas features numa leva, com alteração de schema (aditiva). **(1)** Cliente ganhou **data de nascimento** (opcional, validação `@Past` — não aceita futuro), exibida na tabela/cards e no formulário de Cadastros → Clientes. **(2)** **Ponto de notificações** (sino no header, desktop e mobile) com o primeiro gerador: **aniversário de cliente**.

**Modelo:** notificações são **derivadas** em tempo real (`NotificationService` varre clientes com `birthDate` e calcula `daysUntil` na janela 0..5), não são persistidas — só as **dispensas** (`NotificationDismissal`). A chave `BIRTHDAY:{customerId}:{ano}` inclui o ano do próximo aniversário, então dispensar em 2026 não silencia 2027. Cálculo de dias trata virada de ano e 29/02 (cai em 28/02 em ano não-bissexto). Endpoints `GET /api/admin/notifications` e `POST /api/admin/notifications/dismiss`.

**UX:** sino com badge; dropdown lista "Hoje 🎉 / Amanhã / Em N dias" com **Dispensar** e **Enviar parabéns** (navega para Configurações → Mensagens via `?tab=mensagens`). Template **BIRTHDAY** semeado (usa `{cliente}`).

**QA:** `qa/qa_notificacoes.py` (34 casos: birthDate persistência/edição/remoção/futura/opcional; janela 0..5; contagem; ordenação; dispensar idempotente e persistente; RBAC; template) — **0 falhas**. Regressão `qa_financeiro.py` reexecutada: **562, 0 falhas** (corrigido para ancorar em `date.today()` + próximo dia útil, evitando falso negativo por data fixa). Deploy com backup `hesed_db_pre_notificacoes_20260918_162101.sql.gz`, rebuild Docker + reload Nginx; smoke test HTTPS OK e schema (`notification_dismissals`, `customers.birth_date`) confirmado em produção.

### Módulo financeiro (`7c1017c`) — deploy 17/09/2026
Feature grande, com alteração de schema (aditiva). Entregou: **fluxo de caixa**, **contas a pagar** com parcelamento, **pagamentos de pedido** (múltiplas formas, taxa/líquido, cartão parcelado com datas de repasse), **DRE mensal** e **entrada de compra em lote** (estoque + conta a pagar ao fornecedor). Removeu a entidade legada `Sale`/`SaleItem` (as tabelas `sales`/`sale_items` ficam órfãs no banco, inertes — `ddl-auto` não dropa; sem perda de dado).

**Decisões de modelagem (custo não conta em dobro):**
- A **venda** é a única fonte de receita: `Order` com status `CONFIRMADO` (a antiga `Sale` era legado sem uso).
- **CMV** entra uma vez, na venda, via `costPrice` do `OrderItem`. A **comissão de consignação** é dedução de venda **separada**, não um segundo custo.
- **Compra de mercadoria** (lote) NÃO é despesa no DRE: vira estoque. A conta a pagar gerada usa categoria com `operational=false`, excluída do cálculo de despesas do DRE.

**Repasse de cartão (recebíveis):** cada `Payment` gera `PaymentSettlement`(s) com `expectedDate` — crédito Nx a cada 30 dias (D+30, D+60…), crédito 1x em D+30, débito em D+1 dia útil (pula fim de semana; feriados não considerados), demais em D+0. O **fluxo de caixa** lança a entrada na data de repasse; o **DRE** reconhece receita/taxa na data da venda (competência).

**Novas entidades:** `Payment`, `PaymentSettlement`, `Expense`, `ExpenseInstallment`, `ExpenseCategory` (com flag `operational`), `CashEntry`, `PurchaseBatch`, `PurchaseBatchItem`. Endpoints sob `/api/admin/finance/**` e `/api/admin/stock/purchases` (herdam ROLE_ADMIN). Frontend: `FinancePage` (rota `/admin/financeiro`) + aba **Compras** em Estoque + campos de pagamento no modal de pedido.

**QA:** bateria dedicada `qa/qa_financeiro.py` — reexecuta a regressão do `qa_homolog` (399) + 7 suítes financeiras (categorias, despesas/parcelas, pagamentos/repasse, caixa, DRE, compra em lote, volume). **562 casos, 0 falhas** em homolog. Deploy com backup prévio (`hesed_db_pre_financeiro_20260917_002942.sql.gz`), rebuild Docker + reload do Nginx; smoke test HTTPS OK e 8 tabelas financeiras confirmadas no banco de produção.

### Imagem padrão de produto sem foto (`267f649`)
Só frontend + 2 assets estáticos. Produtos sem foto passaram a exibir a **arte da marca** ("FOTO DISPONÍVEL EM BREVE") no lugar do antigo fallback externo `placehold.co` (dependência de terceiros, sem identidade). Duas versões locais em `frontend/public/`: **`product-placeholder-square.jpg`** (800×800, para os cards e o modal do produto — áreas `aspect-square`, com `object-cover` preenche sem faixas nem cortar o texto) e **`product-placeholder.jpg`** (1024×559 paisagem, para o carrossel de promoções). Helper central em `frontend/src/utils/image.ts` (`PRODUCT_PLACEHOLDER`, `PRODUCT_PLACEHOLDER_WIDE`, `handleImageError`). Aplicado em: grade do catálogo, modal de detalhe, carrossel de promoções e card do admin de promoções. Adicionado **`onError`** nas `<img>` de produto: se uma foto real quebrar (arquivo removido / URL inválida), cai no placeholder em vez de mostrar imagem quebrada. As imagens originais grandes foram otimizadas com ImageMagick (2,5 MB → ~60 KB). **Deploy só de frontend** (sem alteração de schema/dados); o backup de banco foi feito mesmo assim por regra de ouro.

### Filtros de categoria no catálogo — melhoria visual (`41019a1` + `af0e4a7`)
Só frontend. Os chips de categoria deixaram de ter scroll horizontal e passaram a **pílulas que quebram em várias linhas** (centralizadas, com contorno sutil — escalam bem com muitas categorias). O bloco de filtros foi **movido para abaixo do carrossel de promoções**, logo antes da grade. Deploy só de frontend (sem backup de banco; o backend usou cache e não reiniciou).

### Cadastro de categorias de produto (`e519088`)
Nova aba **Categorias** em Cadastros (CRUD: nome, ordem, ativo/inativo). Backend: `Category` + `CategoryService` (nome único; exclusão bloqueada se houver produto usando o nome) + `CategoryController` `/api/admin/categories` + `GET /api/products/categories` (público, nomes ativos). Seed no `DataInitializer` popula a tabela a partir das categorias distintas dos produtos (idempotente, só se vazia). Frontend: `CategoriesPage`, e os seletores/filtros de categoria (produto, catálogo, dashboards) passaram a ler da nova fonte em vez de derivar de `/products/catalog`. **Opção A**: `Product.category` continua texto (sem FK) — a entidade só alimenta as listas.

### Leva de catálogo/marketing (`baf3033`)
- Garantia **6 meses → 1 ano** no catálogo.
- Hero com diferenciais (Não escurece · Antialérgica · Garantia de 1 ano); rodapé com acabamentos (Ouro 18K, Prata 1000 e Ródio).
- Ícone do WhatsApp no link "Atendimento via WhatsApp".

### Correção do aviso WhatsApp — emojis quebrados + popup (`3410bee` + `d8c4fd7`)
Dois bugs no aviso automático de confirmação/cancelamento de pedido:
1. **Popup bloqueado:** `window.open` era chamado após os `await` das chamadas de API, fora do gesto de clique → o navegador bloqueava a aba. Correção: abrir a aba **no clique** e só depois apontá-la para a URL (via `sendWhatsAppViaWindow` recebendo o handle da janela).
2. **Emojis viravam `�`:** duas causas somadas — (a) a API respondia `application/json` **sem** `charset=UTF-8` e, com `nosniff` no Nginx, o navegador quebrava multi-byte → corrigido no `WebConfig` (`extendMessageConverters` força UTF-8 no JSON e no texto); (b) o **`wa.me`** no desktop macOS faz handoff para o app nativo e **corrompe emojis** (4 bytes → `�`) → trocado para **`web.whatsapp.com/send`** (WhatsApp Web), que preserva o UTF-8. Regressão coberta pela suíte **EN** do `qa_leva_config`.

### Campo % de lucro no cadastro de produto (`4ea9444` + `bdc8fc9`)
Novo campo **% de lucro** (default 85, editável) no formulário de produto, entre Custo pago e Venda. Cálculo em cascata no frontend: Custo pago = Preço fornecedor ÷ 2; Venda = Custo ÷ (1 − lucro%/100) (85% ⇒ custo ÷ 0,15, ou seja o custo é 15% da venda). Todos os campos editáveis; editar a Venda na mão faz o % de lucro refletir o resultado real. **Só frontend** — o backend recebe/persiste `costPrice` e `salePrice` finais como antes (o % de lucro não é persistido). Testes de impacto (margem, valor de estoque, snapshot de preço) adicionados em `OrderServiceTest`/`AnalyticsServiceTest`.

### Padrões técnicos aprendidos (evitar retrabalho)
- **PostgreSQL + JPQL:** o Postgres não infere o tipo de parâmetro `null` (agrava com JOIN FETCH + Pageable). Normalizar datas no service: `from` → `2000-01-01`, `to` → `now()+1ano`. Padrão repetido em todos os métodos do `AnalyticsService`.
- **`List.of(new Object[]{...})`** com um único array vira `List<Object>` → usar `List.<Object[]>of(...)`.
- **Mockito/JDK:** `StockService`/`OrderService` não são mockáveis (Byte Buddy) — usar instâncias reais com repos mockados.
- **PWA:** ao mexer em PWA/upload/nginx, revalidar o service worker (skipWaiting/clientsClaim) servindo o build (`npx vite preview`), pois SW velho já causou "fotos quebradas" no painel.
- **Encoding UTF-8:** respostas HTTP devem declarar `charset=UTF-8` (feito no `WebConfig`); e o aviso ao cliente usa `web.whatsapp.com/send`, não `wa.me` (este corrompe emojis no handoff pro app nativo no desktop).
- **Deploy: 502 após `docker compose up -d --build`.** Quando o rebuild recria o container frontend (ou backend), ele ganha um **IP interno novo**, mas o `hesed-nginx` (que não é recriado) mantém o upstream no IP antigo → `connect() failed (111: Connection refused)` e **502** só nas rotas do container recriado (a API pode seguir 200 se o backend não mudou de IP). Correção: `docker exec hesed-nginx nginx -s reload` após o rebuild. Já incorporado ao procedimento de deploy (passo 4).
- **DNS de produção / "Credenciais inválidas" falso.** Se o login falha com a requisição em `(failed)`/0 B no DevTools e o site não abre, checar **DNS** antes de suspeitar do backend: comparar o IP resolvido (`dig @8.8.8.8 hesedsemijoias.online`) com a VPS (`103.199.184.97`) e testar direto pelo IP (`curl -k https://103.199.184.97/`). Já aconteceu: domínio suspenso (NS `dns-suspended.com`) e, depois de reativado, **cache DNS negativo** preso na máquina/rede (macOS: `sudo dscacheutil -flushcache && sudo killall -HUP mDNSResponder`; Windows: `ipconfig /flushdns`; ou trocar DNS para `1.1.1.1`/`8.8.8.8`). A aplicação estava intacta o tempo todo.

### Migrações de schema aplicadas (aditivas, via `ddl-auto: update`)
`products.reserved_quantity`, `products.on_demand`, `products.lead_time_days`; `consignments`(`commission_rate`,`total_sold`,`commission_amount`,`net_amount`); `consignment_items`(`quantity`,`sold_quantity`,`returned_quantity`,`unit_sale_price`,`product_sku`,`product_name`); `orders.customer_id`; `users.phone`; `message_templates`(+`image_url`); tabelas `customers`, `catalog_events`, `monthly_goals`, `goal_change_logs`, **`categories`** (nova, via cadastro de categorias — `Product.category` segue como texto, sem FK). A Fase 2 (dashboard) e o campo % de lucro **não** alteraram schema. **Módulo financeiro (`7c1017c`):** 8 tabelas novas — `payments`, `payment_settlements`, `expenses`, `expense_installments`, `expense_categories`, `cash_entries`, `purchase_batches`, `purchase_batch_items` — criadas no boot; `expense_categories.operational` distingue despesa operacional (entra no DRE) de "Compra de mercadoria" (não-operacional). As tabelas legadas `sales`/`sale_items` deixaram de ser mapeadas (ficam órfãs, sem perda de dado). **Notificações (`e8c764f`):** coluna `customers.birth_date` + tabela nova `notification_dismissals`. **Linhas de produto (`87b1ab3`):** tabela nova `product_lines` (name unique, active, `luxo`, sort_order, timestamps). **Linha no produto (`e072c02`):** coluna nova `products.line` (texto, opcional/nullable). O backfill de pagamento (`79d8e58`) e o Dashboard Financeiro (`d98827a`) **não** alteraram schema.

### Backups de produção (`/root/backups/` na VPS)
Mais recentes: `hesed_db_pre_placeholder_20260916_155252.sql.gz` (imagem padrão de produto), `hesed_db_pre_financeiro_20260917_002942.sql.gz` (**módulo financeiro** — 8 tabelas financeiras) e `hesed_db_pre_notificacoes_20260918_162101.sql.gz` (**data de nascimento + notificações** — coluna `customers.birth_date` + tabela `notification_dismissals`). O módulo financeiro adicionou as 8 tabelas financeiras; a leva de notificações adicionou a coluna/tabela citadas; as demais levas (incl. imagem padrão) não alteraram schema.

### Próxima feature planejada
**Mensagem em massa (WhatsApp Business/Meta Cloud API)** — bloqueada até o dono obter a conta (ver seção 6). Decisão em aberto: manter o cadastro de clientes só para fluxos internos (atual) ou também capturar telefone no catálogo público (hoje o catálogo não pede telefone).
