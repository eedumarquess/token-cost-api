# Teste Rápido do Dashboard

## Método Mais Rápido - Usar Query String Fixa

Já que os dados foram criados hoje (2026-01-06), use uma query fixa:

### No Grafana:

1. Vá em **Configuration > Data Sources**

2. Clique em `token-cost-api` (ou crie se não existir)

3. Configure:
   ```
   URL: http://host.docker.internal:3000
   ```

4. **Save & Test**

### Testar no Explore:

1. Vá em **Explore** (ícone de bússola)

2. Selecione `token-cost-api`

3. Cole esta configuração:
   ```
   Path: /v1/cost/summary
   Query String: from=2024-01-01T00:00:00.000Z&to=2026-12-31T23:59:59.999Z
   ```

4. Clique em **Run query**

5. **Se funcionar**, você verá o JSON com os dados

### Criar Painel Simples:

Se o Explore funcionar:

1. Volte ao dashboard

2. Clique em **Add** > **Visualization**

3. Selecione `token-cost-api`

4. Configure:
   ```
   Path: /v1/cost/summary
   Query String: from=2024-01-01T00:00:00.000Z&to=2026-12-31T23:59:59.999Z
   Fields: $.metrics.totalCalls
   ```

5. Selecione visualização **Stat**

6. **Apply**

Se este painel simples funcionar, o problema é nas variáveis do dashboard original (now-7d, now).

### Problema com Variáveis

O dashboard usa variáveis `$from` e `$to` que precisam ser convertidas para ISO 8601. O plugin JSON API pode não estar fazendo essa conversão.

**Solução temporária**: Use valores fixos nas queries até entendermos como configurar as variáveis corretamente.

