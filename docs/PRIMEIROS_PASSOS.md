# Primeiros Passos - MVP API de Medição de Custo de IA

## 1. Decisões de Stack Tecnológica (Confirmadas)

- **Framework API**: **Express.js** com TypeScript
- **Banco de Dados**: **PostgreSQL**
- **ORM/Migrations**: **Prisma** (type-safe, migrations excelentes)
- **Validação**: **Zod** (type-safe schemas)
- **Tokenização**: 
  - `@dqdm/tiktoken` (OpenAI)
  - `@anthropic-ai/sdk` (Claude)
  - Fallback genérico quando necessário
- **FX (Câmbio)**: **ExchangeRate-API** (gratuito, 1.500 req/mês)
  - Cache em memória (node-cache) - TTL: 1 hora
- **Logging**: **Pino** (estruturado, performático)
- **Testes**: **Vitest**

## 2. Estrutura Inicial do Projeto

```
token-cost-api/
├── app/
│   ├── __init__.py
│   ├── main.py              # FastAPI app
│   ├── config.py            # Configurações
│   ├── database.py          # Conexão DB
│   ├── models/              # Modelos SQLAlchemy
│   │   ├── __init__.py
│   │   ├── pricing.py       # ai_pricing
│   │   └── cost_event.py    # ai_cost_events
│   ├── schemas/             # Pydantic schemas (validação)
│   │   ├── __init__.py
│   │   ├── estimate.py
│   │   ├── record.py
│   │   └── pricing.py
│   ├── services/            # Lógica de negócio
│   │   ├── __init__.py
│   │   ├── pricing.py       # Busca preços
│   │   ├── cost_calculator.py  # Cálculo de custos
│   │   ├── tokenizer.py     # Tokenização segura
│   │   └── fx_service.py    # Câmbio USD/BRL
│   ├── api/                 # Endpoints
│   │   ├── __init__.py
│   │   ├── v1/
│   │   │   ├── __init__.py
│   │   │   ├── cost.py      # /cost/estimate, /cost/record
│   │   │   └── pricing.py   # /pricing/models
│   ├── middleware/          # Middlewares
│   │   ├── __init__.py
│   │   ├── logging.py       # Logs estruturados (sem prompt_text)
│   │   └── tracing.py       # trace_id/request_id
│   └── utils/
│       ├── __init__.py
│       └── security.py      # Hash de prompts
├── migrations/              # Alembic migrations
├── tests/
│   ├── test_estimate.py
│   ├── test_record.py
│   ├── test_tokenizer.py    # Teste crítico: não logar prompt_text
│   └── test_pricing.py
├── .env.example
├── requirements.txt
├── README.md
└── docker-compose.yml       # PostgreSQL local (opcional)
```

## 3. Ordem de Implementação (Seguindo Épicos)

### FASE 1: Setup e Infraestrutura Base
1. ✅ Criar estrutura de pastas
2. ✅ Configurar ambiente (venv, requirements.txt)
3. ✅ Configurar banco de dados (PostgreSQL)
4. ✅ Setup de migrations (Alembic)
5. ✅ Configurar logging estruturado (com redação de prompt_text)

### FASE 2: EPIC 1 - Catálogo de Preços
1. ✅ Criar migration para tabela `ai_pricing`
2. ✅ Model SQLAlchemy para `ai_pricing`
3. ✅ Schema Pydantic para validação
4. ✅ Service para buscar preços (com cache)
5. ✅ Endpoint `GET /v1/pricing/models`
6. ✅ Seed inicial com alguns modelos (OpenAI, Anthropic, Google)

### FASE 3: Serviços Base
1. ✅ Serviço de FX (USD/BRL) com cache
2. ✅ Serviço de tokenização (com fallback seguro)
3. ✅ Serviço de cálculo de custos (reutilizável)

### FASE 4: EPIC 2 - Estimate Síncrono
1. ✅ Schema de request/response para estimate
2. ✅ Endpoint `POST /v1/cost/estimate`
3. ✅ Validação de modelo existe no catálogo
4. ✅ Cálculo completo (tokens + vision + retries + cache)
5. ✅ Retorno em USD e BRL
6. ✅ Testes automatizados (especialmente segurança)

### FASE 5: EPIC 3 - Record Assíncrono
1. ✅ Criar migration para tabela `ai_cost_events`
2. ✅ Model SQLAlchemy para `ai_cost_events`
3. ✅ Schema de request/response para record
4. ✅ Endpoint `POST /v1/cost/record`
5. ✅ Idempotência por `request_id`
6. ✅ Persistência completa

### FASE 6: EPIC 4 - Consultas Dashboard
1. ✅ Endpoint `GET /v1/cost/summary`
2. ✅ Endpoint `GET /v1/cost/by-document`
3. ✅ Otimização de queries (índices)
4. ✅ Agregações performáticas

### FASE 7: Testes e Validação
1. ✅ Testes unitários de serviços
2. ✅ Testes de integração de endpoints
3. ✅ Teste crítico: garantir que prompt_text nunca é logado
4. ✅ Teste de performance (p95 < 50ms para estimate)

## 4. Checklist de Segurança (Crítico)

- [ ] Middleware de logging que redige `prompt_text` automaticamente
- [ ] Tokenização descarta texto imediatamente após contagem
- [ ] Validação de schemas não permite persistir `prompt_text`
- [ ] Teste automatizado que verifica logs não contêm texto de prompt
- [ ] Hash SHA256 de prompts antes de descartar texto
- [ ] Documentação clara sobre privacidade

## 5. Configurações Iniciais Necessárias

### Variáveis de Ambiente (.env)
```
DATABASE_URL=postgresql://user:pass@localhost:5432/token_cost_db
FX_API_KEY=  # Opcional para ExchangeRate-API (gratuito sem key)
FX_CACHE_TTL=3600  # 1 hora
LOG_LEVEL=info
NODE_ENV=development
PORT=3000
```

### Dependências Principais (package.json)
```json
{
  "dependencies": {
    "express": "^4.18.2",
    "@prisma/client": "^5.7.0",
    "@dqdm/tiktoken": "^1.0.0",
    "@anthropic-ai/sdk": "^0.9.0",
    "@google/generative-ai": "^0.2.0",
    "zod": "^3.22.4",
    "axios": "^1.6.2",
    "pino": "^8.16.2",
    "pino-pretty": "^10.2.3",
    "node-cache": "^5.1.2",
    "dotenv": "^16.3.1"
  },
  "devDependencies": {
    "typescript": "^5.3.3",
    "@types/express": "^4.17.21",
    "@types/node": "^20.10.5",
    "tsx": "^4.7.0",
    "prisma": "^5.7.0",
    "vitest": "^1.0.4",
    "@vitest/ui": "^1.0.4"
  }
}
```

## 6. Próximos Passos Imediatos

1. **Definir stack** (Python/FastAPI recomendado)
2. **Criar estrutura base** do projeto
3. **Configurar banco** e migrations
4. **Implementar EPIC 1** (catálogo de preços) - base para tudo
5. **Implementar serviços base** (FX, tokenização, cálculo)
6. **Implementar EPIC 2** (estimate) - primeiro endpoint funcional
7. **Implementar EPIC 3** (record) - persistência
8. **Implementar EPIC 4** (consultas) - dashboard

## 7. Decisões Técnicas (Confirmadas)

- [x] **Stack**: TypeScript/Express
- [x] **Banco**: PostgreSQL
- [x] **FX API**: ExchangeRate-API (recomendado - plano gratuito: 1.500 req/mês, sem API key necessária para USD/BRL)
  - Alternativa: Fixer.io (requer API key, mais features)
- [x] **Cache**: Cache em memória (node-cache)
- [x] **Deploy**: Docker

