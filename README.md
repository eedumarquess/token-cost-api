# Token Cost API

API de Medição de Custo de IA (Estimate + Record)

## Stack Tecnológica

- **Runtime**: Node.js 20+
- **Framework**: Express.js
- **Language**: TypeScript
- **Database**: PostgreSQL
- **ORM**: Prisma
- **Validação**: Zod
- **Logging**: Pino
- **Cache**: node-cache (em memória)
- **Testes**: Vitest
- **Tokenização**: js-tiktoken (OpenAI), @anthropic-ai/sdk (Claude), fallback genérico

## Pré-requisitos

- Docker e Docker Compose
- (Opcional) Node.js 20+ e npm (apenas para desenvolvimento local)

## Instalação

### Opção 1: Docker (Recomendado)

A forma mais simples de rodar a aplicação é usando Docker, que já configura banco e API:

```bash
# Buildar e iniciar todos os serviços (API + PostgreSQL + pgAdmin)
docker-compose up --build

# Ou rodar em background
docker-compose up -d --build

# Verificar se está rodando
docker-compose ps
```

A aplicação estará disponível em:
- **API**: http://localhost:3001
- **Health check**: http://localhost:3001/health
- **pgAdmin**: http://localhost:5050

📚 **Documentação completa**: Ver `docs/DOCKER_SETUP.md`

### Opção 2: Desenvolvimento Local

Se preferir rodar localmente sem Docker para a API:

#### 1. Subir apenas o Banco de Dados

```bash
# Edite docker-compose.yml e comente o serviço "api"
docker-compose up -d postgres pgadmin
```

#### 2. Configurar a Aplicação

```bash
# Instalar dependências
npm install

# Configurar variáveis de ambiente
cp .env.example .env
```

**Importante**: O arquivo `.env` deve apontar para localhost:
```
DATABASE_URL=postgresql://user:password@localhost:5432/token_cost_db
PORT=3000
```

#### 3. Configurar o Banco

```bash
# Gerar Prisma Client
npm run db:generate

# Rodar migrations (criar tabelas)
npm run db:migrate

# (Opcional) Seed inicial de preços
npm run db:seed
```

#### 4. Iniciar a Aplicação

```bash
# Modo desenvolvimento (com hot reload)
npm run dev

# A aplicação estará disponível em: http://localhost:3000
# Health check: http://localhost:3000/health
```

## Comandos Úteis

### Docker

```bash
# Ver logs
docker-compose logs -f        # Todos os serviços
docker-compose logs -f api    # Apenas API
docker-compose logs -f postgres  # Apenas banco

# Parar serviços
docker-compose down

# Parar e remover volumes (apaga dados)
docker-compose down -v

# Rebuild da API
docker-compose up --build api

# Acessar shell da API
docker exec -it token-cost-api sh

# Acessar banco PostgreSQL
docker exec -it token-cost-postgres psql -U user -d token_cost_db
```

### Desenvolvimento Local

```bash
# Rodar testes
npm test

# Rodar testes uma vez (CI/CD)
npm run test:run

# Rodar testes com UI interativa
npm run test:ui

# Build para produção
npm run build

# Iniciar em produção
npm start

# Abrir Prisma Studio (UI do banco)
npm run db:studio
```

### Acessar pgAdmin (Visualizador de Banco)

1. Acesse: http://localhost:5050
2. Login:
   - **Email**: `admin@admin.com`
   - **Password**: `admin`
3. Adicionar servidor:
   - **Name**: `Token Cost DB` (qualquer nome)
   - **Host**: `postgres` (nome do serviço no docker-compose)
   - **Port**: `5432`
   - **Database**: `token_cost_db`
   - **Username**: `user`
   - **Password**: `password`

## Estrutura do Projeto

```
src/
├── index.ts                    # Entry point
├── config.ts                   # Configurações
├── database.ts                 # Prisma client
├── schemas/                    # Zod schemas (validação)
│   ├── estimate.ts
│   ├── record.ts
│   ├── pricing.ts
│   ├── summary.ts
│   └── admin.ts
├── services/                   # Lógica de negócio
│   ├── costCalculator.ts
│   ├── pricing.ts
│   ├── tokenizer.ts
│   ├── fx.ts
│   └── metrics.ts
├── routes/                     # Endpoints
│   ├── v1/
│   │   ├── cost.ts
│   │   ├── pricing.ts
│   │   ├── modelsdev.ts
│   │   └── admin/
│   │       └── pricing.ts
│   ├── metrics.ts
│   └── integrations/
│       └── modelsdev.ts
├── middleware/                 # Middlewares
│   ├── logging.ts
│   └── metrics.ts
├── integrations/               # Integrações externas
│   └── modelsdev/
│       ├── client.ts
│       └── errors.ts
└── types/                      # Type definitions
    └── modelsdev.ts
```

## Endpoints

### Endpoints Principais

- ✅ `POST /v1/cost/estimate` - Estimar custo antes da chamada
- ✅ `POST /v1/cost/record` - Registrar custo real
- ✅ `GET /v1/pricing/models` - Listar modelos e preços
- ✅ `GET /v1/cost/summary` - Resumo agregado (dashboard)
- ✅ `GET /v1/cost/by-document` - Custo por documento
- ✅ `GET /v1/cost/compare-prices/:provider/:model` - Comparar preços (interno vs Models.dev)

### Endpoints Administrativos

- ✅ `POST /v1/admin/pricing` - Criar novo modelo de preço
- ✅ `PATCH /v1/admin/pricing/:id` - Atualizar modelo de preço
- ✅ `DELETE /v1/admin/pricing/:id` - Desativar modelo de preço (soft delete)
- ✅ `GET /v1/admin/pricing/history/:id` - Histórico de mudanças de preço

### Endpoints de Integração

- ✅ `GET /v1/modelsdev/models` - Listar modelos do Models.dev
- ✅ `GET /integrations/modelsdev/status` - Status da integração Models.dev

### Endpoints de Monitoramento

- ✅ `GET /health` - Health check da aplicação
- ✅ `GET /metrics` - Métricas da API (total de requisições, erros, latência, etc.)

### Documentação da API

A documentação completa da API está disponível em formato OpenAPI/Swagger:
- **Arquivo**: `docs/openapi.yaml`
- **Visualizar**: 
  - [Swagger Editor](https://editor.swagger.io/) - Cole o conteúdo do arquivo `docs/openapi.yaml`
  - [Swagger UI](https://swagger.io/tools/swagger-ui/) - Para servir localmente
  - Ou use extensões do VS Code como "OpenAPI (Swagger) Editor"

Para mais detalhes, consulte:
- `docs/OPENAPI_README.md` - Guia de visualização da documentação
- `docs/POSTMAN_README.md` - Coleção Postman para testes
- `docs/examples-estimate-requests.json` - Exemplos de requisições

## Segurança (LGPD)

- **Nunca** logar ou persistir `prompt_text`
- Apenas hash (SHA256), contagem de chars e método de tokenização são armazenados
- Middleware de logging redige automaticamente campos sensíveis
- Tokenização descarta texto imediatamente após contagem
- Validação de schemas não permite persistir `prompt_text`

## Integrações

### Models.dev

A API pode se integrar com Models.dev para comparação de preços.

#### Configuração

1. Obtenha uma API key em https://models.dev/api-keys
2. Adicione no arquivo `.env`:
   ```bash
   MODELSDEV_API_KEY=sua_api_key_aqui
   MODELSDEV_ENABLED=false  # ou true para habilitar
   ```
3. Reinicie a aplicação

#### Verificar Status

```bash
curl http://localhost:3001/integrations/modelsdev/status
```

**Response:**
```json
{
  "enabled": true,
  "status": "available",
  "message": "Models.dev integration is active",
  "timestamp": "2024-01-01T00:00:00.000Z"
}
```

#### Uso

Quando habilitado, endpoints adicionais ficam disponíveis:

- `GET /v1/modelsdev/models` - Listar modelos do Models.dev
- `GET /v1/cost/compare-prices/:provider/:model` - Comparar preços entre nosso banco e Models.dev

**Exemplo de comparação:**
```bash
curl http://localhost:3001/v1/cost/compare-prices/openai/gpt-4
```

Ver documentação completa em `docs/MODELSDEV_SETUP.md` e `docs/openapi.yaml`.

## Métricas

A API expõe métricas de performance e uso através do endpoint `GET /metrics`:

- Total de requisições
- Total de erros
- Tempo médio de resposta
- Requests por segundo
- Taxa de erro
- Uptime
- Métricas por endpoint (total, erros, média, p50, p95, p99, min, max, req/s)

## Testes

O projeto utiliza Vitest para testes. Scripts disponíveis:

```bash
# Rodar todos os testes
npm test

# Rodar testes uma vez (útil para CI/CD)
npm run test:run

# Rodar testes com UI interativa
npm run test:ui
```

Testes estão organizados em:
- Testes unitários de serviços
- Testes de integração de endpoints
- Testes de segurança (garantir que prompt_text nunca é logado)

## Docker

O projeto está totalmente containerizado com Docker:

- `Dockerfile` - Imagem da aplicação (Node.js 20 Alpine, multi-stage build)
- `docker-compose.yml` - Orquestração de serviços (API + PostgreSQL + pgAdmin)
- Migrations rodam automaticamente no startup da API
- API exposta na porta **3001**
- Network bridge para comunicação entre containers

📚 **Documentação completa**: Ver `docs/DOCKER_SETUP.md`

## Licença

ISC

