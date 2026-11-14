# Configuração Manual do Data Source

## Passo 1: Recriar o Data Source

1. No Grafana, vá em **Configuration** (ícone de engrenagem) > **Data Sources**

2. Se já existir `token-cost-api`, **DELETE** ele

3. Clique em **Add data source**

4. Procure e selecione **JSON API**

5. Configure:
   ```
   Name: token-cost-api
   URL: http://host.docker.internal:3000
   ```

6. Em **Query string** (deixe vazio)

7. Em **Custom HTTP Headers**, clique em **Add Header**:
   ```
   Header: Content-Type
   Value: application/json
   ```

8. Clique em **Save & Test**
   - Deve aparecer "Data source is working"

## Passo 2: Testar no Explore

1. Vá em **Explore** (ícone de bússola no menu lateral)

2. Selecione o data source `token-cost-api`

3. Configure a query:
   - **Path**: `/v1/cost/summary`
   - **Query String**: `from=2024-01-01T00:00:00.000Z&to=2026-12-31T23:59:59.999Z`

4. Clique em **Run query**

5. Deve mostrar os dados da API

## Passo 3: Editar os Painéis do Dashboard

Se o Explore funcionar mas o dashboard não:

1. Abra o dashboard

2. Clique em um painel (ex: "Total Cost (USD)")

3. Clique no título do painel > **Edit**

4. Na aba **Query**:
   - **Path**: `/v1/cost/summary`
   - **Query String**: `from=2024-01-01T00:00:00.000Z&to=2026-12-31T23:59:59.999Z`

5. **Fields** / **JSONPath**:
   - Para "Total Cost (USD)": `$.totals.usd`
   - Para "Total Calls": `$.metrics.totalCalls`
   - Para "Total Input Tokens": `$.metrics.totalInputTokens`
   - Para "Total Output Tokens": `$.metrics.totalOutputTokens`

6. Clique em **Apply**

## Alternativa: Dashboard Simplificado

Se o dashboard JSON não funcionar, crie painéis simples:

### Painel: Total Cost (USD)

1. Clique em **Add** > **Visualization**
2. Selecione o data source `token-cost-api`
3. Configure:
   - **Path**: `/v1/cost/summary`
   - **Query String**: `from=2024-01-01T00:00:00.000Z&to=2026-12-31T23:59:59.999Z`
   - **Fields**: `$.totals.usd`
4. Em **Panel options**:
   - **Title**: Total Cost (USD)
   - **Visualization**: Stat
5. Em **Standard options**:
   - **Unit**: currency (USD)
   - **Decimals**: 2
6. Clique em **Apply**

Repita para os outros painéis ajustando o JSONPath conforme necessário.

