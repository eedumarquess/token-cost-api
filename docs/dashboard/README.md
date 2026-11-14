# Dashboard Token Cost API

Dashboard Grafana para visualização de custos e comportamento do uso de LLM.

## Objetivo

O dashboard permite:
- Medir baseline antes de refatorações
- Validar resultados após refatorações
- Identificar operações/modelos/documentos mais caros
- Detectar sinais de sangria (fallback/retry)
- Monitorar erros por modelo/provider

## Pré-requisitos

1. **Grafana instalado e rodando**
   - Versão 9.0 ou superior
   - Plugin JSON API Data Source instalado (marcusolsson-json-datasource)

2. **Token Cost API rodando**
   - API disponível em `http://localhost:3000` (ou configurar URL base)

## Instalação

### Opção 1: Usando Docker (Recomendado)

O projeto já inclui configuração Docker para o Grafana:

1. **Iniciar Grafana**:
   ```bash
   docker-compose up -d grafana
   ```

2. **Acessar Grafana**:
   - URL: http://localhost:3001
   - Usuário: `admin`
   - Senha: `admin`

3. **Data Source e Dashboard**:
   - O plugin JSON API Data Source será instalado automaticamente
   - O data source `token-cost-api` será configurado automaticamente
   - O dashboard será importado automaticamente

4. **Verificar se a API está rodando**:
   ```bash
   # A API precisa estar rodando em http://localhost:3000
   npm run dev
   ```

5. **Se o dashboard não aparecer automaticamente**:
   - Veja instruções detalhadas em `docs/dashboard/IMPORTAR_DASHBOARD.md`
   - Ou importe manualmente: **Dashboards > Import** > Selecione `grafana/dashboards/token-cost-dashboard.json`

**Nota**: O data source está configurado para acessar a API em `http://host.docker.internal:3000`. Se a API estiver em outro lugar, edite `grafana/provisioning/datasources/datasource.yml` ou configure manualmente no Grafana.

### Opção 2: Instalação Manual

#### 1. Instalar Grafana

**Windows**:
- Baixe o instalador em: https://grafana.com/grafana/download?platform=windows
- Execute o instalador e siga as instruções
- O Grafana estará disponível em http://localhost:3000

**Linux/Mac**:
```bash
# Ubuntu/Debian
sudo apt-get install -y software-properties-common
sudo add-apt-repository "deb https://packages.grafana.com/oss/deb stable main"
sudo apt-get update
sudo apt-get install grafana

# Iniciar Grafana
sudo systemctl start grafana-server
sudo systemctl enable grafana-server
```

#### 2. Instalar Plugin JSON API Data Source

No Grafana, vá em **Configuration > Plugins** e instale:
- **JSON API Data Source** (marcusolsson-json-datasource)

Ou via CLI:
```bash
grafana-cli plugins install marcusolsson-json-datasource
sudo systemctl restart grafana-server
```

#### 3. Configurar Data Source

1. Vá em **Configuration > Data Sources**
2. Clique em **Add data source**
3. Selecione **JSON API**
4. Configure:
   - **Name**: `token-cost-api`
   - **URL**: `http://localhost:3000` (ou URL da sua API)
   - **HTTP Method**: `GET`
   - **Query String**: Deixe vazio (será configurado nas queries)

#### 4. Importar Dashboard

1. Vá em **Dashboards > Import**
2. Selecione o arquivo `grafana/dashboards/token-cost-dashboard.json`
3. Selecione o data source `token-cost-api`
4. Clique em **Import**

## Estrutura do Dashboard

### Filtros (Template Variables)

No topo do dashboard, você pode filtrar por:
- **From**: Data inicial (ex: `now-7d`, `2024-01-01T00:00:00.000Z`)
- **To**: Data final (ex: `now`, `2024-01-31T23:59:59.999Z`)
- **Tenant ID**: Filtrar por tenant específico (deixe vazio para todos)
- **Operation**: Filtrar por operação (ex: `extract`, `summarize`)
- **Provider**: Filtrar por provider (ex: `openai`, `anthropic`)
- **Model**: Filtrar por modelo (ex: `gpt-4`, `claude-3-opus`)

### Painéis

#### 1. Métricas Principais (Top Row)
- **Total Cost (USD)**: Custo total no período
- **Total Calls**: Total de chamadas
- **Total Input Tokens**: Total de tokens de input
- **Total Output Tokens**: Total de tokens de output

#### 2. Daily Cost Breakdown
Gráfico de linha mostrando custo diário ao longo do tempo.

**Query**: `GET /v1/cost/summary`
- Parâmetros: `from`, `to`, `tenant_id`, `operation`, `provider`, `model`
- Campo: `dailyBreakdown`

#### 3. Cost by Provider/Model
Gráfico de barras mostrando distribuição de custo por provider/modelo.

**Query**: `GET /v1/cost/summary`
- Parâmetros: `from`, `to`, `tenant_id`, `operation`, `provider`, `model`
- Campo: `byProviderModel`

#### 4. Cost by Operation
Tabela mostrando breakdown de custo por operação.

**Query**: `GET /v1/cost/summary`
- Parâmetros: `from`, `to`, `tenant_id`, `operation`, `provider`, `model`
- Campo: `byOperation`

#### 5. Top 20 Documents (Most Expensive)
Tabela com ranking dos 20 documentos mais caros.

**Query**: `GET /v1/cost/top-documents`
- Parâmetros: `from`, `to`, `tenant_id`, `operation`, `provider`, `model`, `limit=20`
- Campo: `documents`

#### 6. Métricas de Retry/Cache/Erro
- **Retry Rate**: Taxa de retries (%)
- **Cache Hit Rate**: Taxa de cache hits (%)
- **Error Rate**: Taxa de erros (%)
- **Total Errors**: Total de erros

**Query**: `GET /v1/cost/summary`
- Parâmetros: `from`, `to`, `tenant_id`
- Campos: `metrics.retryRate`, `metrics.cacheHitRate`, `metrics.errorRate`, `metrics.totalErrors`

#### 7. Errors by Model/Provider
Tabela mostrando erros agrupados por modelo/provider.

**Query**: `GET /v1/cost/summary`
- Parâmetros: `from`, `to`, `tenant_id`, `provider`, `model`
- Campo: `errorMetrics`

#### 8. Errors by Status
Gráfico de barras mostrando distribuição de erros por status.

**Query**: `GET /v1/cost/summary`
- Parâmetros: `from`, `to`, `tenant_id`
- Campo: `errorMetrics`

## Queries da API

### GET /v1/cost/summary

Retorna resumo agregado de custos.

**Parâmetros de Query**:
- `from` (obrigatório): Data inicial (ISO 8601 datetime)
- `to` (obrigatório): Data final (ISO 8601 datetime)
- `tenant_id` (opcional): Filtrar por tenant
- `operation` (opcional): Filtrar por operação
- `provider` (opcional): Filtrar por provider
- `model` (opcional): Filtrar por modelo
- `document_id` (opcional): Filtrar por documento
- `request_id` (opcional): Filtrar por request ID

**Response**:
```json
{
  "period": {
    "from": "2024-01-01T00:00:00.000Z",
    "to": "2024-01-31T23:59:59.999Z"
  },
  "totals": {
    "usd": 100.50,
    "brl": 502.50
  },
  "dailyBreakdown": [
    {
      "date": "2024-01-01",
      "usd": 10.25,
      "brl": 51.25,
      "count": 100
    }
  ],
  "byProviderModel": [
    {
      "provider": "openai",
      "model": "gpt-4",
      "usd": 50.25,
      "brl": 251.25,
      "count": 50,
      "totalTokens": 100000
    }
  ],
  "byOperation": [
    {
      "operation": "extract",
      "usd": 30.15,
      "brl": 150.75,
      "count": 30,
      "totalTokens": 60000
    }
  ],
  "metrics": {
    "totalCalls": 1000,
    "totalInputTokens": 500000,
    "totalOutputTokens": 250000,
    "cacheHitRate": 0.75,
    "retryRate": 0.05,
    "totalErrors": 10,
    "errorRate": 0.01
  },
  "errorMetrics": [
    {
      "provider": "openai",
      "model": "gpt-4",
      "totalErrors": 5,
      "errorRate": 0.05,
      "byStatus": {
        "ERROR": 3,
        "TIMEOUT": 2
      },
      "byType": {
        "RATE_LIMIT": 2,
        "SERVER_ERROR": 3
      }
    }
  ]
}
```

### GET /v1/cost/top-documents

Retorna ranking dos documentos mais caros.

**Parâmetros de Query**:
- `from` (obrigatório): Data inicial (ISO 8601 datetime)
- `to` (obrigatório): Data final (ISO 8601 datetime)
- `tenant_id` (opcional): Filtrar por tenant
- `operation` (opcional): Filtrar por operação
- `provider` (opcional): Filtrar por provider
- `model` (opcional): Filtrar por modelo
- `limit` (opcional): Número máximo de documentos (padrão: 20, máximo: 100)

**Response**:
```json
{
  "period": {
    "from": "2024-01-01T00:00:00.000Z",
    "to": "2024-01-31T23:59:59.999Z"
  },
  "documents": [
    {
      "documentId": "doc-123",
      "totalUsd": 50.25,
      "totalBrl": 251.25,
      "totalCalls": 25,
      "byOperation": [
        {
          "operation": "extract",
          "usd": 30.15,
          "brl": 150.75,
          "count": 15
        }
      ],
      "byProviderModel": [
        {
          "provider": "openai",
          "model": "gpt-4",
          "usd": 50.25,
          "brl": 251.25,
          "count": 25
        }
      ]
    }
  ]
}
```

## Como Rodar Local/Staging

### Local

1. Inicie a API:
   ```bash
   npm run dev
   ```

2. A API estará disponível em `http://localhost:3000`

3. Configure o data source no Grafana apontando para `http://localhost:3000`

### Staging

1. Configure a URL base do data source para a URL da API em staging
2. Certifique-se de que a API está acessível do Grafana
3. Se necessário, configure autenticação (API key ou basic auth)

## Personalização

### Adicionar Novos Painéis

1. No Grafana, clique em **Edit** no dashboard
2. Clique em **Add panel**
3. Configure a query usando o data source `token-cost-api`
4. Selecione o endpoint e parâmetros desejados
5. Configure a visualização (tabela, gráfico, stat, etc.)

### Modificar Filtros

1. No modo de edição, vá em **Dashboard settings > Variables**
2. Adicione ou modifique variáveis conforme necessário
3. Use as variáveis nas queries com `$variable_name`

## Troubleshooting

### Dashboard não carrega dados

1. Verifique se a API está rodando e acessível
2. Verifique a URL do data source
3. Verifique os logs do Grafana para erros de conexão
4. Teste a API diretamente (ex: `curl http://localhost:3000/v1/cost/summary?from=2024-01-01T00:00:00.000Z&to=2024-01-31T23:59:59.999Z`)

### Erros de formato de dados

1. Verifique se o plugin JSON API Data Source está instalado
2. Verifique se os campos nas queries correspondem aos campos da API
3. Consulte a documentação OpenAPI em `docs/openapi.yaml`

### Performance lenta

1. Reduza o período de tempo (from/to)
2. Use filtros mais específicos (tenant_id, operation, etc.)
3. Verifique índices no banco de dados
4. Considere adicionar cache na API

## Referências

- [Documentação OpenAPI](openapi.yaml)
- [README Principal](../../README.md)
- [Grafana JSON API Data Source](https://grafana.com/grafana/plugins/marcusolsson-json-datasource/)

