# MJ IAM Guard

Plataforma de **governança, certificação e recertificação de acessos de terceiros**, com ABAC, PAM, identidades não humanas (NHI), agente de triagem explicável, aprovações com segregação de funções, auditoria encadeada e persistência em PostgreSQL.

- **Repositório:** <https://github.com/c-l-e-b-s-o-n/mj-iam-guard>
- **Aplicação:** <https://mjiamguard.clebson.dev.br>
- **Documentação:** `/docs/` (somente com sessão autenticada)
- **Simulador:** `/simulator/` (somente com sessão autenticada)

O portal de documentação e o simulador não são mais públicos. O servidor resolve a sessão antes de entregar arquivos estáticos:

| Requisição | Sem sessão | Com sessão |
| --- | --- | --- |
| `GET /docs/` e `GET /simulator/` (HTML) | `302` para `/login.html?next=...` | `200` |
| Assets em `/docs/assets/...` e `/simulator/...` | `401 UNAUTHENTICATED` | `200` |
| Cache | `private, no-store` | `private, no-store` |

Após o login, o usuário retorna ao caminho original. O cliente de login aceita apenas destinos relativos que começam com `/`, não com `//` e sem barras invertidas.

## O que está implementado

- Cinco abas funcionais: Visão Geral & Tese, Inventário & Matriz, Ciclo de Vida & ABAC, Campanha de Recertificação e Auditoria & Exceções.
- Aba **Administração** restrita ao papel `ADMIN`, com lista de contas, link one-time de enrolment, reset assistido de MFA e personalização da marca.
- Login local em duas etapas: e-mail + senha com Argon2id e, depois, TOTP individual de 6 dígitos.
- Sessões persistidas em PostgreSQL, cookie `HttpOnly`, `SameSite=Lax` e `Secure` atrás de HTTPS.
- Enrolment individual com QR Code, códigos de recuperação e links one-time com hash no banco, validade curta e confirmação de senha.
- Solicitações de acesso com ticket Jira (dry-run), aprovação do proprietário e aprovação adicional do CISO para acesso privilegiado.
- Segregação de funções: solicitante não aprova a própria solicitação nem pode ser o aprovador dela.
- Provisionamento com TTL e menor privilégio (Entra ID e BeyondTrust em dry-run).
- Motor ABAC real no servidor, com avaliação persistida e auditada.
- Eventos de ciclo de vida: fim de contrato, mudança de função e inatividade.
- Campanha de recertificação `CAMP-Q4-2026`, com marcos D+5 e D+7.
- Agente XAI determinístico e versionado (`2026.12-v1`), sempre com decisão humana.
- Varredura de acessos órfãos e suspensão preventiva por SLA.
- Auditoria append-only com hash chain SHA-256, verificação de integridade e exportação CSV.
- Jobs agendados de TTL, órfãos e SLA.
- Portal de documentação em `/docs/`, protegido por sessão.
- Simulador visual em `/simulator/`, protegido por sessão, sem chamadas à API.
- Marca customizável por `ADMIN` (nome, logo e cores), persistida em `tenant_brand`.
- Docker Compose com `app`, `db`, `backup` e perfil opcional `tunnel` para o `cloudflared`.
- Smoke test end-to-end em `scripts/smoke.mjs`.

## Stack

| Camada | Tecnologia |
| --- | --- |
| Frontend | HTML5, JavaScript puro (ES Modules), Tailwind CSS compilado, Chart.js e Lucide locais |
| Backend | Node.js 22, Fastify 5, Zod, `pg`, `node-cron` |
| Autenticação | Argon2id, TOTP (`otplib`), sessões em PostgreSQL |
| Banco | PostgreSQL 16 |
| Deploy | Docker Compose, Cloudflare Tunnel, Debian 12 em CT LXC |
| Testes | `node:test` + smoke test E2E com `otplib` |

Versão atual: **2.2.0**. Schema e seed: **2026.12.4**. Política XAI: **2026.12-v1**.

## Arquitetura

```mermaid
flowchart LR
    B["Navegador<br/>HTML + JS puro"] -->|HTTPS| CF["Cloudflare Tunnel"]
    CF -->|HTTP 10.10.10.180:3001| A["Fastify<br/>API + estáticos + gate de sessão"]
    A -->|pg| D[("PostgreSQL 16")]
    A --> J["Jobs: TTL, órfãos, SLA"]
    BK["Container backup"] -->|pg_dump diário| V[("./backups")]
    D --> BK
```

- Frontend em JavaScript puro com ES Modules, Tailwind compilado e assets locais. Não há CDN em produção.
- Backend Fastify em JavaScript, com validação Zod, `pg`, Argon2id, TOTP, `node-cron` e auditoria própria.
- O app escuta `3000` dentro do container. No host, a porta é definida por `APP_HOST_PORT`; nesta entrega de produção, `3001`.
- Integrações corporativas em **dry-run explícito**: Jira, Entra ID, BeyondTrust PAM e ERP/RH. Nenhuma credencial real é usada nesta fase.

## Como executar localmente

### Opção 1 — Docker Compose (recomendada)

Pré-requisitos: Docker com Compose.

```bash
cp .env.example .env
# Edite o .env:
#   POSTGRES_PASSWORD
#   TOTP_ENCRYPTION_KEY
#   SEED_PASSWORD (mínimo 12 caracteres)
#   APP_ORIGIN
docker compose up -d --build
```

Para acesso local em HTTP, ajuste no `.env`:

```dotenv
APP_ORIGIN=http://127.0.0.1:3000
APP_BIND_IP=127.0.0.1
APP_HOST_PORT=3000
COOKIE_SECURE=false
```

Acesse `http://127.0.0.1:3000/login.html`. O primeiro login de cada conta conduz ao enrolment do autenticador. Em desenvolvimento, o ADMIN também pode gerar links one-time na aba **Administração**. O `/setup.html` continua disponível apenas com `SETUP_ENABLED=true` e `SETUP_TOKEN` definido.

Para gerar segredos:

```bash
openssl rand -base64 32   # TOTP_ENCRYPTION_KEY (32 bytes)
openssl rand -hex 32      # SETUP_TOKEN (somente desenvolvimento)
openssl rand -hex 24      # POSTGRES_PASSWORD
```

### Opção 2 — Node.js + PostgreSQL local

Pré-requisitos: Node.js 22+ e PostgreSQL 16 em `localhost:5432`.

```bash
npm install
# Configure DATABASE_URL, SEED_PASSWORD e TOTP_ENCRYPTION_KEY no .env
npm run build:web
npm run build:docs
npm run db:migrate
npm run db:seed
npm start
```

Acesse `http://localhost:3000`. Para rodar sem Docker, use um PostgreSQL local e um `.env` próprio; nunca reutilize o banco de produção.

### Contas sintéticas

A seed cria contas com estes e-mails. A senha inicial é a definida em `SEED_PASSWORD` (nunca versionada) e cada conta configura o próprio TOTP no primeiro acesso.

| Usuário | E-mail | Papel |
| --- | --- | --- |
| Ana Ribeiro | `admin@mjiamguard.local` | `ADMIN` |
| Clebson Johnson | `clebson@mjiamguard.local` | `SPONSOR` |
| Mariana Costa | `mariana.costa@mjiamguard.local` | `APPROVER` |
| Roberto Almeida | `roberto.almeida@mjiamguard.local` | `APPROVER` |
| Fernanda Lima | `fernanda.lima@mjiamguard.local` | `APPROVER` |
| Carlos Silva | `carlos.silva@mjiamguard.local` | `CISO` |
| Helena Souza | `helena.souza@mjiamguard.local` | `AUDITOR` |
| Rafael Mendes | `rafael.mendes@mjiamguard.local` | `IAM_ANALYST` |

## Scripts

| Script | Efeito |
| --- | --- |
| `npm start` | Inicia a API e o frontend em `server/index.js` |
| `npm run dev` | Inicia com `node --watch` |
| `npm run db:migrate` | Aplica o schema idempotente |
| `npm run db:seed` | Cria a seed se o banco estiver vazio |
| `npm run build:web` | Compila Tailwind, compila o CSS do simulador e copia vendor/fontes locais |
| `npm run build:css` | Compila apenas o CSS da aplicação |
| `npm run build:simulator` | Compila apenas o CSS isolado do simulador |
| `npm run build:docs` | Gera o portal de documentação em `public/docs` |
| `npm run copy:vendor` | Copia Chart.js, Lucide e Inter para `public/vendor` e `public/fonts` |
| `npm run smoke` | Executa o smoke test E2E contra `SMOKE_BASE_URL` |
| `npm test` | Executa os testes com `node --test` |

O smoke test valida, entre outros pontos, que `/docs/` e `/simulator/` redirecionam sem sessão, que assets respondem `401` e que o acesso autenticado retorna `200`.

Exemplo de smoke test:

```powershell
$env:SMOKE_BASE_URL='https://mjiamguard.clebson.dev.br'
$env:SEED_PASSWORD='...'
npm run smoke
```

> O smoke test **altera o banco**. Execute-o apenas em ambiente de teste ou depois de um backup/restauração controlada.

## Estrutura

```text
.
├── Dockerfile
├── docker-compose.yml
├── .env.example
├── tailwind.config.js
├── tailwind.simulator.config.js
├── public/
│   ├── index.html              # Shell da aplicação autenticada
│   ├── login.html              # Login em duas etapas (senha + TOTP)
│   ├── enroll.html             # Enrolment por link one-time (token no fragmento)
│   ├── setup.html              # Bootstrap TOTP (somente desenvolvimento)
│   ├── 404.html                # Página de erro estática
│   ├── src/css/                # Tailwind compilado + estilos
│   ├── src/js/
│   │   ├── main.js             # Bootstrap autenticado
│   │   ├── login.js            # Fluxo de login
│   │   ├── enroll.js           # Enrolment por link one-time
│   │   ├── setup.js            # Bootstrap TOTP de desenvolvimento
│   │   ├── services/           # API, store e branding
│   │   ├── components/         # Cabeçalho, cards, gráficos e modais
│   │   └── pages/              # Cinco abas + Administração (ADMIN)
│   ├── simulator/              # Simulador visual estático (HTML/CSS/JS)
│   ├── docs/                   # Portal gerado por build:docs (não versionado)
│   ├── vendor/                 # Chart.js e Lucide locais
│   └── fonts/                  # Inter local
├── server/
│   ├── index.js                # Fastify, segurança, gate de docs/simulador e estáticos
│   ├── protected.js            # Regras de proteção de /docs e /simulator
│   ├── config.js               # Variáveis de ambiente
│   ├── db.js                   # Pool e transações
│   ├── schema.sql              # Schema PostgreSQL
│   ├── migrate.js              # Migração idempotente
│   ├── seed.js                 # Seed sintética
│   ├── auth.js                 # Argon2id, TOTP, sessão e CSRF de origem
│   ├── audit.js                # Hash chain e verificação
│   ├── xai.js                  # Política XAI determinística
│   ├── jobs.js                 # TTL, órfãos e SLA
│   └── routes/                 # Rotas de auth, negócio e administração
├── docs-site/                  # Fonte única da documentação (Markdown e assets)
├── scripts/                    # Build, smoke test e utilitários
├── test/                       # Testes com node:test
└── backups/                    # Dumps diários (gerado no deploy)
```

## Operação

### Saúde e logs

```bash
docker compose ps
curl -fsS "http://127.0.0.1:${APP_HOST_PORT:-3000}/healthz"
docker compose logs -f app
```

### Backup e restauração

O container `backup` executa `pg_dump` diário em `./backups` e remove arquivos com mais de 14 dias.

```bash
# Restaurar um dump
gunzip -c backups/mjiamguard-AAAAMMDD-HHMMSS.sql.gz | \
  docker compose exec -T db psql -U mjiamguard -d mjiamguard
```

O destino definitivo do backup (off-site/WORM) e a política formal de retenção ainda serão definidos na fase 2.

### Restaurar a seed

O seed recusa sobrescrever um banco com usuários. Para uma restauração controlada em ambiente de teste:

```bash
docker compose exec -T -e FORCE_SEED=true \
  -e ALLOW_DESTRUCTIVE_SEED=true app node server/seed.js
```

Em produção, `ALLOW_DESTRUCTIVE_SEED=true` precisa ser explícito. Não há botão de restauração da seed na interface; o **Reset** do simulador reinicia apenas a simulação local.

## Publicação

A aplicação é publicada em `https://mjiamguard.clebson.dev.br` por um **túnel nomeado** do Cloudflare.

| Item | Valor |
| --- | --- |
| CT da aplicação | 180 |
| Diretório da stack | `/opt/mj-iam-guard` |
| Projeto Compose | `mj-iam-guard` |
| Banco e usuário | `mjiamguard` |
| IP e porta na rede interna | `10.10.10.180:3001` |
| Bind do app | `0.0.0.0:3001` no host (`APP_BIND_IP=0.0.0.0`, `APP_HOST_PORT=3001`) |
| Hostname público | `mjiamguard.clebson.dev.br` |

O ambiente anterior da banca permanece na porta `3000`, sem alterações. A nova stack usa banco, volume, projeto Compose e credenciais próprios; não reutilize os dados da banca.

No Cloudflare Zero Trust → Networks → Tunnels, configure o public hostname `mjiamguard.clebson.dev.br` para o serviço `http://10.10.10.180:3001`. O `APP_ORIGIN` de produção é `https://mjiamguard.clebson.dev.br` e `COOKIE_SECURE=true`.

Validação pública:

```bash
curl -fsS https://mjiamguard.clebson.dev.br/healthz
curl -sS -o /dev/null -w '%{http_code}\n' https://mjiamguard.clebson.dev.br/docs/
curl -sS -o /dev/null -w '%{http_code}\n' https://mjiamguard.clebson.dev.br/simulator/
```

Sem sessão, as duas últimas chamadas devem retornar `302` para o login. Com uma sessão válida, retornam `200`.

## Segurança

- Senhas com Argon2id (`memoryCost=19456`, `timeCost=2`, `parallelism=1`).
- TOTP criptografado em repouso com AES-256-GCM.
- Sessões opacas com hash SHA-256 no banco, expiração e revogação.
- Cookie `HttpOnly`, `SameSite=Lax` e `Secure` atrás de HTTPS.
- Validação de `Origin`/`Referer` em todas as rotas `/api/`.
- Rate limit global e limite mais rígido no login.
- Helmet com CSP restritiva, sem CDN e sem `unsafe-eval`.
- Gate de sessão em `/docs/` e `/simulator/`, com `401` para assets e `private, no-store`.
- Auditoria append-only protegida por trigger no PostgreSQL.
- Segregação de funções e dupla aprovação para privilégio.
- Banco sem porta publicada; a aplicação é exposta apenas na rede interna usada pelo túnel.
- Container da aplicação roda com usuário `node`, não-root.
- `/api/config` não expõe senha, contas ou segredos.

## Limitações desta fase

- Jira, Entra ID, BeyondTrust e ERP/RH são **dry-run**: registram a intenção e a evidência, mas não chamam APIs reais.
- A trilha de auditoria é append-only no banco e verificável por hash chain, mas ainda não é WORM externo/SIEM.
- Cada usuário tem TOTP individual e códigos de recuperação; não há SSO/SAML/OIDC nem MFA resistente a phishing (FIDO2).
- O simulador é uma demonstração visual estática: não consulta a API, não grava dados e não substitui o motor ABAC real do servidor.
- Backup é local no CT; falta retenção off-site.
- A restauração da seed é destrutiva e exige variáveis explícitas; não há botão de reset na interface.

## Próxima fase

**Prioridades imediatas**

- CI/CD com imagem versionada, testes automáticos e rollback.
- Backup off-site com teste de restauração e retenção formal.
- Observabilidade: métricas, traces e alertas.
- Testes dedicados para ABAC, SoD e hash chain.

**Integrações reais**

- Jira, Entra ID, BeyondTrust PAM e ERP/RH com APIs reais, outbox e retentativa.
- Exportação contínua da trilha para WORM/SIEM.
- SSO/SAML/OIDC e MFA resistente a phishing (FIDO2).

## Documentação

- [Portal de documentação](https://mjiamguard.clebson.dev.br/docs/) — requer login
- [Simulador visual](https://mjiamguard.clebson.dev.br/simulator/) — requer login
- [Fonte da documentação](./docs-site/content)
