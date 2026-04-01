# MVP — API de Medição de Custo de IA (Estimate + Record)

**Versão:** 1.0 (MVP)  
**Status:** Pronto para implementação  
**Modo de operação inicial:** **Shadow mode** (mede e registra, **não bloqueia**)

---

## 1) Objetivo do MVP

Criar uma API para **medir e registrar custos de IA por chamada e por documento**, permitindo:

- Visibilidade do custo por **modelo/provider**
- Visibilidade do custo por **documento** (especialmente documentos grandes)
- Comparação **estimado vs real**
- Identificação de “sangrias” por **vision**, **retries**, **cache miss**, **output excessivo**

> No MVP, a API **apenas reporta** (sem budget/enforcement e sem recomendação de modelo).

---

## 2) Consumidores

- **NV_IA** (pipeline IA)
- **hub-api / NV_Cadastro**
- **Dashboard interno** (UI)

---

## 3) Decisões de produto (confirmadas)

### 3.1 Medição agora, governança depois
- **MVP:** estimativa e contabilização real (observabilidade).
- **Futuro:** budgets/enforcement, roteamento/recomendação de modelo, regras avançadas.

### 3.2 Problema nº1 hoje
Falta de **visibilidade** causada por falta de **controle**, causada por falta de **padronização**.

### 3.3 Quem assina sucesso
- **Área de desenvolvimento** (somente).

---

## 4) Segurança e privacidade (LGPD / postura do MVP)

### 4.1 Prompt/texto bruto
- A API **pode receber** `prompt_text` **apenas** quando `input_tokens` não estiver disponível.
- **Proibido** armazenar ou logar texto bruto do prompt.
- Persistir apenas:
  - `prompt_hash` (ex.: sha256 do texto)
  - `prompt_chars`
  - `tokenization_method`
  - tokens finais (contagem)

> O texto deve ser descartado imediatamente após tokenização.

### 4.2 Identificadores
- Serão enviados pelo **backend** (NV_IA / hub-api), não por usuário final.
- Identificadores no MVP:
  - `document_id`
  - `tenant_id`

---

## 5) Escopo do MVP

### 5.1 Endpoints mínimos
1) **Estimate (síncrono, pré-chamada)**
   - `POST /v1/cost/estimate`

2) **Record (assíncrono, pós-chamada)**
   - `POST /v1/cost/record`

3) **Catálogo de preços (tabela interna)**
   - `GET /v1/pricing/models`

4) **Consultas para dashboard (mínimo viável)**
   - `GET /v1/cost/summary?from=&to=&tenant_id=`
   - `GET /v1/cost/by-document?document_id=`

> Ultra-MVP possível: iniciar apenas com (1) e (2), adicionando (3) e (4) logo em seguida.

---

## 6) Requisitos funcionais

### 6.1 Custos por tipo (MVP)
Suportar:
- **Tokens:** input e output (prompt/completion)
- **Vision:** custo por **página** e/ou por **imagem** (depende do provider/model)
- **Retries:** custo adicional por tentativas extras (se aplicável)
- **Cache:** registrar hit/miss e refletir “cacheSavings” quando fizer sentido (estimativa/observabilidade)

### 6.2 Moeda
- Base de cálculo: **USD**
- Retorno obrigatório: **USD e BRL**
- Persistir junto com cada cálculo:
  - `fx_rate_usd_brl`
  - `fx_timestamp`
  - `fx_source`

### 6.3 Retenção
- Eventos (`ai_cost_events`) retidos por **1 ano**.

---

## 7) Requisitos não-funcionais

### 7.1 Performance (SLO)
- `POST /v1/cost/estimate`: **< 50ms p95**

> Sem meta rígida de disponibilidade no MVP (monitorar e evoluir).

### 7.2 Observabilidade
- Logs estruturados com `trace_id/request_id`
- **Redação obrigatória**: nunca logar `prompt_text`

---

## 8) Contratos de API

> Todos os responses devem incluir:  
`total`, `breakdown`, `pricingVersion`, `assumptions`, `rounding`, `currency`.

---

### 8.1 `POST /v1/cost/estimate` (síncrono)

**Objetivo:** estimar custo **antes** de chamar o provider.

#### Request (JSON)
Campos recomendados:

- `provider` (string) — ex.: `"google"`, `"openai"`, `"anthropic"`, `"deepseek"`
- `model` (string)
- `document_id` (string)
- `tenant_id` (string)

Entrada de tokens:
- `input_tokens` (int) **OU**
- `prompt_text` (string) *(fallback somente para tokenização quando tokens não existirem)*

Opcional:
- `expected_output_tokens` (int)
- `pages` (int) — para vision por página
- `images` (int) — para vision por imagem
- `cache_status` (string) — `HIT|MISS|BYPASS`
- `retries_planned` (int)

#### Response (JSON)
- `total`: `{ "usd": number, "brl": number }`
- `breakdown`:
  - `inputCost`: `{ usd, brl }`
  - `outputCost`: `{ usd, brl }`
  - `visionCost`:
    - `perPage`: `{ usd, brl }` *(opcional)*
    - `perImage`: `{ usd, brl }` *(opcional)*
    - `total`: `{ usd, brl }`
  - `retryCost`: `{ usd, brl }` *(opcional)*
  - `cacheSavings`: `{ usd, brl }` *(opcional/observacional)*
  - `total`: `{ usd, brl }`
- `pricingVersion` (string)
- `assumptions` (array de strings / objeto):
  - incluir `tokenization_method` quando `prompt_text` for usado
- `rounding` (objeto) — casas decimais e regra
- `currency`:
  - `base`: `"USD"`
  - `returned`: `["USD","BRL"]`
  - `fxRateUsdBrl`: number
  - `fxTimestamp`: string
  - `fxSource`: string

---

### 8.2 `POST /v1/cost/record` (assíncrono)

**Objetivo:** registrar custo **real** com base no `usage` retornado pelo provider.

#### Request (JSON)
- `provider`, `model`, `document_id`, `tenant_id`
- `usage`:
  - `prompt_tokens` (int)
  - `completion_tokens` (int)
  - `total_tokens` (int)
  - `pages` (int, opcional)
  - `images` (int, opcional)
- `cache_status`: `HIT|MISS|BYPASS`
- `retries_used` (int)
- `request_id` (string) e/ou `trace_id` (string)
- `estimate_id` (string, opcional) — para comparar estimado vs real

#### Response (JSON)
- mesmos campos de custo do estimate +:
  - `record_id` (string)

#### Regras do Record
- **Idempotência recomendada** por `request_id` (evitar duplicação de evento).

---

### 8.3 `GET /v1/pricing/models`

**Objetivo:** listar modelos ativos e preços atuais.

#### Response (JSON)
- `pricingVersion` (string)
- `models`: lista com
  - `provider`, `model`
  - `input_per_1m_usd`
  - `output_per_1m_usd`
  - `vision_per_page_usd` (nullable)
  - `vision_per_image_usd` (nullable)
  - `currency` (USD)

---

### 8.4 `GET /v1/cost/summary`

**Objetivo:** endpoint mínimo para dashboard (agregado).

#### Query params
- `from` (date/datetime)
- `to` (date/datetime)
- `tenant_id` (opcional)

#### Response (JSON)
Sugestão:
- custo total por dia (USD/BRL)
- custo por provider/model
- contagem de chamadas
- cache hit rate
- retry rate
- delta estimado vs real (se disponível)

---

### 8.5 `GET /v1/cost/by-document`

**Objetivo:** visão detalhada de custo para um documento específico.

#### Query params
- `document_id` (obrigatório)

#### Response (JSON)
Sugestão:
- lista de eventos (estimate/record)
- total consolidado do documento
- breakdown consolidado
- distribuição por modelo/provider
- retries/cache/vision destacados

---

## 9) Fonte de preços (tabela interna)

### 9.1 Tabela `ai_pricing`
Campos mínimos:

- `provider` (string)
- `model` (string)
- `input_per_1m_usd` (decimal)
- `output_per_1m_usd` (decimal)
- `vision_per_page_usd` (decimal, nullable)
- `vision_per_image_usd` (decimal, nullable)
- `pricing_version` (string)
- `is_active` (bool)
- `updated_at` (datetime)

**Governança:**
- Alterações realizadas pela **área de desenvolvimento**.
- `pricing_version` deve ser atualizado quando houver alteração relevante.

---

## 10) Persistência de custos (1 ano)

### 10.1 Tabela `ai_cost_events`
Campos mínimos:

**IDs / correlação**
- `record_id` (pk)
- `estimate_id` (nullable)
- `request_id` (unique recomendado para idempotência)
- `trace_id`

**Chaves**
- `tenant_id`
- `document_id`
- `provider`
- `model`

**Usage**
- `prompt_tokens`
- `completion_tokens`
- `total_tokens`
- `pages` (nullable)
- `images` (nullable)
- `retries`
- `cache_status`

**Custo**
- `total_usd`
- `total_brl`
- breakdown (colunas ou JSON controlado)

**FX**
- `fx_rate_usd_brl`
- `fx_timestamp`
- `fx_source`

**Privacidade**
- `prompt_hash`
- `prompt_chars`
- `tokenization_method`

**Meta**
- `pricing_version`
- `created_at`

**Índices recomendados**
- `(document_id, created_at)`
- `(tenant_id, created_at)`
- `(provider, model, created_at)`

### 10.2 Retenção
- job periódico removendo `created_at < now() - 365d`  
  (ou particionamento mensal para performance).

---

## 11) Fluxo ponta a ponta (Shadow Mode)

1) Pipeline (NV_IA / hub-api) prepara chamada de IA  
2) Chama `POST /v1/cost/estimate` (não bloqueia)  
3) Executa provider IA  
4) Recebe `usage` real  
5) Envia `POST /v1/cost/record` via fila/job assíncrono  
6) Dashboard usa `/summary` e `/by-document`

---

## 12) Métricas e KPIs (MVP)

### 12.1 KPIs
- custo/dia (USD/BRL)
- custo/doc (USD/BRL)
- economia estimada vs real (delta)
- cache hit rate
- retry rate
- custo por modelo/provider

> Itens como “% bloqueadas” e “% roteadas para modelo mais barato” ficam para fases futuras (quando houver enforcement/roteamento).

### 12.2 Métricas técnicas
- latência `estimate` p95
- taxa de erro `record`
- modelos sem preço (erros de catálogo)

---

## 13) Plano de rollout

### 13.1 Shadow mode (primeiro)
- calcular e registrar
- **não bloquear**
- habilitar via **feature flag** no NV_IA e hub-api

### 13.2 Evolução futura (fora do MVP)
- budgets por tenant/document/request
- enforcement (nega/degrada)
- recomendação/roteamento por custo/qualidade
- histórico com `effective_from` (se necessário futuramente)

---

## 14) Backlog (épicos + DoD)

### EPIC 1 — Catálogo de preços
**Entregas**
- tabela `ai_pricing`
- `GET /v1/pricing/models`
**DoD**
- modelos ativos listados com `pricingVersion`
- validações para modelo inexistente

### EPIC 2 — Estimate síncrono
**Entregas**
- `POST /v1/cost/estimate`
- USD+BRL com FX
- tokenização fallback segura (sem persistir texto)
**DoD**
- response completo (total/breakdown/pricingVersion/assumptions/rounding/currency)
- teste automático garantindo que `prompt_text` nunca é logado/persistido
- p95 < 50ms com catálogo/FX cacheados

### EPIC 3 — Record assíncrono
**Entregas**
- `POST /v1/cost/record`
- persistência em `ai_cost_events`
- idempotência por `request_id`
**DoD**
- registro idempotente
- custo por documento consolidável com queries

### EPIC 4 — Consultas para dashboard
**Entregas**
- `GET /v1/cost/summary`
- `GET /v1/cost/by-document`
**DoD**
- queries performáticas (índices ok)
- retorno consistente em USD/BRL

### EPIC 5 — Retenção (1 ano)
**Entregas**
- job expurgo/particionamento
**DoD**
- dados > 365 dias removidos
- sem degradação de consultas

### EPIC 6 — Rollout seguro
**Entregas**
- feature flag nos consumidores
- shadow mode ativo por padrão
**DoD**
- toggle sem risco
- sem impacto funcional no pipeline

---

## 15) Critérios de aceite do MVP (Checklist final)

- [ ] Estimate retorna custo em USD e BRL com FX usado
- [ ] Record registra custo real por usage do provider
- [ ] Breakdown inclui tokens + vision (page/image) + cache + retries
- [ ] `pricingVersion` presente em todas as respostas e eventos
- [ ] Nenhum prompt/texto bruto é armazenado ou logado (teste automatizado)
- [ ] Retenção configurada para 1 ano
- [ ] Shadow mode funcionando (sem bloqueio)
