# Troubleshooting - Dashboard "No Data"

## Problema: Todos os painéis mostram "No data"

### 1. Verificar Data Source

1. Vá em **Configuration > Data Sources**
2. Clique em `token-cost-api`
3. Verifique a **URL**:
   - Se o Grafana está no Docker: `http://host.docker.internal:3000`
   - Se o Grafana está local: `http://localhost:3000`
4. Clique em **Save & Test**
5. Deve aparecer "Data source is working"

### 2. Testar API Manualmente

Teste se a API está respondendo:

```bash
# Do host (Windows)
Invoke-WebRequest -Uri "http://localhost:3000/v1/cost/summary?from=2024-01-01T00:00:00.000Z&to=2024-12-31T23:59:59.999Z" -UseBasicParsing

# Do container Grafana
docker exec token-cost-grafana wget -q -O - "http://host.docker.internal:3000/v1/cost/summary?from=2024-01-01T00:00:00.000Z&to=2024-12-31T23:59:59.999Z"
```

### 3. Verificar se há Dados no Banco

O dashboard só mostra dados se houver eventos de custo no banco:

```bash
# Verificar se há dados
npm run db:studio
# Ou via SQL
docker exec -it token-cost-postgres psql -U user -d token_cost_db -c "SELECT COUNT(*) FROM ai_cost_events;"
```

### 4. Ajustar Queries do Dashboard

O plugin JSON API pode precisar de ajustes nas queries. Para testar:

1. Edite um painel (clique em um painel > Edit)
2. Vá na aba **Query**
3. Verifique se o **Path** está correto: `/v1/cost/summary`
4. Verifique se os **Params** estão corretos:
   ```
   from: $from
   to: $to
   tenant_id: $tenant
   ```
5. Teste a query clicando em **Run query**

### 5. Usar IP ao invés de host.docker.internal

Se `host.docker.internal` não funcionar no Windows:

1. Descubra seu IP:
   ```bash
   ipconfig
   # Procure por "IPv4" (ex: 192.168.1.9)
   ```

2. Atualize o data source:
   - URL: `http://192.168.1.9:3000`

3. Ou edite `grafana/provisioning/datasources/datasource.yml`:
   ```yaml
   url: http://192.168.1.9:3000
   ```

4. Reinicie o Grafana:
   ```bash
   docker-compose restart grafana
   ```

### 6. Verificar Logs do Grafana

```bash
docker-compose logs -f grafana
```

Procure por erros relacionados a:
- Data source connection
- Query execution
- JSON parsing

### 7. Testar Query Manualmente no Grafana

1. Vá em **Explore** (ícone de bússola)
2. Selecione o data source `token-cost-api`
3. Configure uma query simples:
   - **Path**: `/v1/cost/summary`
   - **Params**:
     ```
     from: 2024-01-01T00:00:00.000Z
     to: 2024-12-31T23:59:59.999Z
     ```
4. Clique em **Run query**
5. Se funcionar aqui, o problema está nas queries do dashboard

### 8. Recriar Data Source Manualmente

Se o provisioning não funcionar:

1. Vá em **Configuration > Data Sources**
2. Clique em **Add data source**
3. Selecione **JSON API**
4. Configure:
   - **Name**: `token-cost-api`
   - **URL**: `http://host.docker.internal:3000` (ou seu IP)
   - **HTTP Method**: `GET`
5. Na aba **JSON Data**:
   - Deixe os campos padrão
6. Clique em **Save & Test**

### 9. Verificar Formato das Variáveis

As variáveis do dashboard (`$from`, `$to`) precisam estar no formato ISO 8601:

- `$from`: `2024-01-01T00:00:00.000Z`
- `$to`: `2024-12-31T23:59:59.999Z`

Se estiver usando `now-7d`, o Grafana pode não estar convertendo corretamente. Tente usar valores fixos para testar.

### 10. Criar Dados de Teste

Se não houver dados no banco, crie alguns eventos de teste:

```bash
# Use o Postman ou curl para criar alguns records
# Veja docs/examples-estimate-requests.json para exemplos
```

