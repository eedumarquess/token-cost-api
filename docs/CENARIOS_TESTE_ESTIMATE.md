# Cenários de Teste - POST /v1/cost/estimate

## 1. Casos de Sucesso (Happy Path)

### 1.1. Estimate básico com input_tokens
**Request:**
```json
{
  "provider": "openai",
  "model": "gpt-4",
  "document_id": "doc-123",
  "tenant_id": "tenant-123",
  "input_tokens": 1000,
  "expected_output_tokens": 500
}
```
**Validações:**
- Status: 200
- Response contém `total`, `breakdown`, `pricingVersion`, `assumptions`, `rounding`, `currency`
- `total.usd` e `total.brl` são números positivos
- `breakdown.inputCost` e `breakdown.outputCost` estão presentes
- `currency.fxRateUsdBrl` é um número positivo
- `currency.base` é "USD"
- `currency.returned` contém ["USD", "BRL"]

### 1.2. Estimate com prompt_text (tokenização)
**Request:**
```json
{
  "provider": "openai",
  "model": "gpt-4",
  "document_id": "doc-123",
  "tenant_id": "tenant-123",
  "prompt_text": "Este é um prompt de teste para tokenização. Deve ser processado e descartado imediatamente."
}
```
**Validações:**
- Status: 200
- `assumptions` contém informação sobre método de tokenização
- `prompt_text` NÃO aparece no response
- Tokens são calculados corretamente

### 1.3. Estimate com vision (páginas)
**Request:**
```json
{
  "provider": "openai",
  "model": "gpt-4-vision-preview",
  "document_id": "doc-123",
  "tenant_id": "tenant-123",
  "input_tokens": 1000,
  "expected_output_tokens": 500,
  "pages": 5
}
```
**Validações:**
- Status: 200
- `breakdown.visionCost` está presente
- `breakdown.visionCost.total` tem valores em USD e BRL
- `breakdown.visionCost.perPage` está presente (se modelo suporta)

### 1.4. Estimate com vision (imagens)
**Request:**
```json
{
  "provider": "openai",
  "model": "gpt-4-vision-preview",
  "document_id": "doc-123",
  "tenant_id": "tenant-123",
  "input_tokens": 1000,
  "expected_output_tokens": 500,
  "images": 3
}
```
**Validações:**
- Status: 200
- `breakdown.visionCost` está presente
- `breakdown.visionCost.perImage` está presente (se modelo suporta)

### 1.5. Estimate com retries
**Request:**
```json
{
  "provider": "openai",
  "model": "gpt-4",
  "document_id": "doc-123",
  "tenant_id": "tenant-123",
  "input_tokens": 1000,
  "expected_output_tokens": 500,
  "retries_planned": 2
}
```
**Validações:**
- Status: 200
- `breakdown.retryCost` está presente
- `breakdown.retryCost.usd` e `breakdown.retryCost.brl` são positivos
- `total.usd` inclui o custo dos retries

### 1.6. Estimate com cache HIT
**Request:**
```json
{
  "provider": "openai",
  "model": "gpt-4",
  "document_id": "doc-123",
  "tenant_id": "tenant-123",
  "input_tokens": 1000,
  "expected_output_tokens": 500,
  "cache_status": "HIT"
}
```
**Validações:**
- Status: 200
- `breakdown.cacheSavings` está presente
- `breakdown.cacheSavings.usd` e `breakdown.cacheSavings.brl` são positivos
- `assumptions` menciona cache hit

### 1.7. Estimate completo (todos os campos)
**Request:**
```json
{
  "provider": "openai",
  "model": "gpt-4-vision-preview",
  "document_id": "doc-123",
  "tenant_id": "tenant-123",
  "input_tokens": 2000,
  "expected_output_tokens": 1000,
  "pages": 3,
  "images": 2,
  "retries_planned": 1,
  "cache_status": "MISS"
}
```
**Validações:**
- Status: 200
- Todos os campos do breakdown estão presentes
- Cálculos estão corretos
- Response válido conforme schema

## 2. Validações de Entrada

### 2.1. Campo provider faltando
**Request:**
```json
{
  "model": "gpt-4",
  "document_id": "doc-123",
  "tenant_id": "tenant-123",
  "input_tokens": 1000
}
```
**Validações:**
- Status: 400
- `error` é "Invalid request"
- `details` contém erro sobre provider

### 2.2. Campo model faltando
**Request:**
```json
{
  "provider": "openai",
  "document_id": "doc-123",
  "tenant_id": "tenant-123",
  "input_tokens": 1000
}
```
**Validações:**
- Status: 400
- `error` é "Invalid request"
- `details` contém erro sobre model

### 2.3. Campo document_id faltando
**Request:**
```json
{
  "provider": "openai",
  "model": "gpt-4",
  "tenant_id": "tenant-123",
  "input_tokens": 1000
}
```
**Validações:**
- Status: 400
- `error` é "Invalid request"
- `details` contém erro sobre document_id

### 2.4. Campo tenant_id faltando
**Request:**
```json
{
  "provider": "openai",
  "model": "gpt-4",
  "document_id": "doc-123",
  "input_tokens": 1000
}
```
**Validações:**
- Status: 400
- `error` é "Invalid request"
- `details` contém erro sobre tenant_id

### 2.5. Nem input_tokens nem prompt_text fornecidos
**Request:**
```json
{
  "provider": "openai",
  "model": "gpt-4",
  "document_id": "doc-123",
  "tenant_id": "tenant-123"
}
```
**Validações:**
- Status: 400
- `error` é "Invalid request"
- `details` contém erro sobre input_tokens/prompt_text

### 2.6. input_tokens negativo
**Request:**
```json
{
  "provider": "openai",
  "model": "gpt-4",
  "document_id": "doc-123",
  "tenant_id": "tenant-123",
  "input_tokens": -100
}
```
**Validações:**
- Status: 400
- `error` é "Invalid request"
- `details` contém erro sobre input_tokens negativo

### 2.7. expected_output_tokens negativo
**Request:**
```json
{
  "provider": "openai",
  "model": "gpt-4",
  "document_id": "doc-123",
  "tenant_id": "tenant-123",
  "input_tokens": 1000,
  "expected_output_tokens": -50
}
```
**Validações:**
- Status: 400
- `error` é "Invalid request"
- `details` contém erro sobre expected_output_tokens negativo

### 2.8. cache_status inválido
**Request:**
```json
{
  "provider": "openai",
  "model": "gpt-4",
  "document_id": "doc-123",
  "tenant_id": "tenant-123",
  "input_tokens": 1000,
  "cache_status": "INVALID"
}
```
**Validações:**
- Status: 400
- `error` é "Invalid request"
- `details` contém erro sobre cache_status inválido

### 2.9. retries_planned negativo
**Request:**
```json
{
  "provider": "openai",
  "model": "gpt-4",
  "document_id": "doc-123",
  "tenant_id": "tenant-123",
  "input_tokens": 1000,
  "retries_planned": -1
}
```
**Validações:**
- Status: 400
- `error` é "Invalid request"
- `details` contém erro sobre retries_planned negativo

## 3. Casos de Erro

### 3.1. Modelo não existe no catálogo
**Request:**
```json
{
  "provider": "openai",
  "model": "gpt-nonexistent",
  "document_id": "doc-123",
  "tenant_id": "tenant-123",
  "input_tokens": 1000
}
```
**Validações:**
- Status: 404
- `error` é "Model not found"
- `message` menciona o modelo não encontrado

### 3.2. Provider não existe no catálogo
**Request:**
```json
{
  "provider": "nonexistent-provider",
  "model": "gpt-4",
  "document_id": "doc-123",
  "tenant_id": "tenant-123",
  "input_tokens": 1000
}
```
**Validações:**
- Status: 404
- `error` é "Model not found"
- `message` menciona o provider/modelo não encontrado

### 3.3. Modelo inativo no catálogo
**Request:**
```json
{
  "provider": "openai",
  "model": "gpt-3.5-turbo-inactive",
  "document_id": "doc-123",
  "tenant_id": "tenant-123",
  "input_tokens": 1000
}
```
**Validações:**
- Status: 404
- `error` é "Model not found"
- (Assumindo que apenas modelos ativos são retornados)

## 4. Casos de Segurança (LGPD)

### 4.1. prompt_text não aparece no response
**Request:**
```json
{
  "provider": "openai",
  "model": "gpt-4",
  "document_id": "doc-123",
  "tenant_id": "tenant-123",
  "prompt_text": "Este é um texto sensível que contém informações confidenciais do usuário. Não deve aparecer em logs ou responses."
}
```
**Validações:**
- Status: 200
- Response JSON não contém o texto do prompt
- Logs não contêm o texto do prompt (verificar logs do servidor)
- `assumptions` pode mencionar tokenização, mas não o conteúdo

### 4.2. prompt_text grande (teste de memória)
**Request:**
```json
{
  "provider": "openai",
  "model": "gpt-4",
  "document_id": "doc-123",
  "tenant_id": "tenant-123",
  "prompt_text": "Texto muito longo... (repetir 10000 vezes)"
}
```
**Validações:**
- Status: 200 ou 400 (se houver limite)
- Performance aceitável
- Texto não aparece em logs

### 4.3. prompt_text com caracteres especiais
**Request:**
```json
{
  "provider": "openai",
  "model": "gpt-4",
  "document_id": "doc-123",
  "tenant_id": "tenant-123",
  "prompt_text": "Texto com emojis 🚀 e caracteres especiais: áéíóú, ç, ñ, 中文, العربية"
}
```
**Validações:**
- Status: 200
- Tokenização funciona corretamente
- Texto não aparece em logs

## 5. Casos de Edge Cases

### 5.1. Zero tokens
**Request:**
```json
{
  "provider": "openai",
  "model": "gpt-4",
  "document_id": "doc-123",
  "tenant_id": "tenant-123",
  "input_tokens": 0,
  "expected_output_tokens": 0
}
```
**Validações:**
- Status: 200
- `total.usd` e `total.brl` são 0 ou muito próximos de 0
- Breakdown mostra custos zerados

### 5.2. Valores muito grandes
**Request:**
```json
{
  "provider": "openai",
  "model": "gpt-4",
  "document_id": "doc-123",
  "tenant_id": "tenant-123",
  "input_tokens": 10000000,
  "expected_output_tokens": 5000000
}
```
**Validações:**
- Status: 200
- Cálculos estão corretos
- Não há overflow
- Performance aceitável

### 5.3. Múltiplos retries
**Request:**
```json
{
  "provider": "openai",
  "model": "gpt-4",
  "document_id": "doc-123",
  "tenant_id": "tenant-123",
  "input_tokens": 1000,
  "expected_output_tokens": 500,
  "retries_planned": 10
}
```
**Validações:**
- Status: 200
- `breakdown.retryCost` reflete o custo de 10 retries
- `total.usd` inclui todos os retries

### 5.4. Cache HIT com retries
**Request:**
```json
{
  "provider": "openai",
  "model": "gpt-4",
  "document_id": "doc-123",
  "tenant_id": "tenant-123",
  "input_tokens": 1000,
  "expected_output_tokens": 500,
  "retries_planned": 2,
  "cache_status": "HIT"
}
```
**Validações:**
- Status: 200
- `breakdown.cacheSavings` está presente
- `breakdown.retryCost` está presente
- Lógica de cache e retries está correta

### 5.5. Vision sem preço configurado
**Request:**
```json
{
  "provider": "openai",
  "model": "gpt-4",
  "document_id": "doc-123",
  "tenant_id": "tenant-123",
  "input_tokens": 1000,
  "pages": 5
}
```
**Validações:**
- Status: 200
- `breakdown.visionCost` pode não estar presente ou ter valor 0
- Não deve quebrar se modelo não suporta vision

## 6. Casos de Performance

### 6.1. Request rápido (com cache)
**Request:**
```json
{
  "provider": "openai",
  "model": "gpt-4",
  "document_id": "doc-123",
  "tenant_id": "tenant-123",
  "input_tokens": 1000,
  "expected_output_tokens": 500
}
```
**Validações:**
- Status: 200
- Tempo de resposta < 50ms (p95)
- Cache de pricing e FX estão funcionando

### 6.2. Múltiplas requisições sequenciais
**Executar 10 requisições idênticas sequencialmente**
**Validações:**
- Todas retornam 200
- Performance melhora após primeira requisição (cache)
- Sem memory leaks

### 6.3. Request com tokenização (mais lento)
**Request:**
```json
{
  "provider": "openai",
  "model": "gpt-4",
  "document_id": "doc-123",
  "tenant_id": "tenant-123",
  "prompt_text": "Texto longo para tokenização... (10000 caracteres)"
}
```
**Validações:**
- Status: 200
- Tempo de resposta ainda aceitável (< 200ms)
- Tokenização funciona corretamente

## 7. Casos de Diferentes Providers

### 7.1. OpenAI
**Request:**
```json
{
  "provider": "openai",
  "model": "gpt-4",
  "document_id": "doc-123",
  "tenant_id": "tenant-123",
  "input_tokens": 1000,
  "expected_output_tokens": 500
}
```
**Validações:**
- Status: 200
- Tokenização usa tiktoken (se prompt_text fornecido)
- Preços corretos do catálogo

### 7.2. Anthropic
**Request:**
```json
{
  "provider": "anthropic",
  "model": "claude-3-opus",
  "document_id": "doc-123",
  "tenant_id": "tenant-123",
  "input_tokens": 1000,
  "expected_output_tokens": 500
}
```
**Validações:**
- Status: 200
- Tokenização usa fallback (se prompt_text fornecido)
- Preços corretos do catálogo

### 7.3. Google
**Request:**
```json
{
  "provider": "google",
  "model": "gemini-pro",
  "document_id": "doc-123",
  "tenant_id": "tenant-123",
  "input_tokens": 1000,
  "expected_output_tokens": 500
}
```
**Validações:**
- Status: 200
- Tokenização usa fallback (se prompt_text fornecido)
- Preços corretos do catálogo

## 8. Casos de Integração

### 8.1. Request com todos os campos opcionais
**Request:**
```json
{
  "provider": "openai",
  "model": "gpt-4-vision",
  "document_id": "doc-123",
  "tenant_id": "tenant-123",
  "input_tokens": 1000,
  "expected_output_tokens": 500,
  "pages": 2,
  "images": 1,
  "retries_planned": 1,
  "cache_status": "MISS"
}
```
**Validações:**
- Status: 200
- Todos os campos do breakdown estão presentes
- Cálculos estão corretos

### 8.2. Request mínimo (apenas obrigatórios)
**Request:**
```json
{
  "provider": "openai",
  "model": "gpt-4",
  "document_id": "doc-123",
  "tenant_id": "tenant-123",
  "input_tokens": 100
}
```
**Validações:**
- Status: 200
- Response válido
- `expected_output_tokens` assume 0 se não fornecido

## 9. Casos de Formato de Response

### 9.1. Verificar estrutura do response
**Request válido qualquer**
**Validações:**
- Response é JSON válido
- Contém exatamente: `total`, `breakdown`, `pricingVersion`, `assumptions`, `rounding`, `currency`
- `total` tem `usd` e `brl`
- `breakdown` tem estrutura correta
- `currency` tem `base`, `returned`, `fxRateUsdBrl`, `fxTimestamp`, `fxSource`
- `rounding` tem `decimals` e `method`

### 9.2. Verificar precisão dos valores
**Request:**
```json
{
  "provider": "openai",
  "model": "gpt-4",
  "document_id": "doc-123",
  "tenant_id": "tenant-123",
  "input_tokens": 1000000,
  "expected_output_tokens": 500000
}
```
**Validações:**
- Status: 200
- `total.usd` deve ser aproximadamente `inputPer1mUsd * 1 + outputPer1mUsd * 0.5`
- `total.brl` deve ser `total.usd * fxRateUsdBrl`
- Valores têm precisão adequada (6 casas decimais)

## 10. Casos de Erro de Servidor

### 10.1. Erro ao buscar FX (simular falha)
**Cenário:** Desconectar internet ou mockar erro na API de FX
**Validações:**
- Status: 500
- `error` é "Internal server error"
- Mensagem de erro apropriada

### 10.2. Erro ao buscar pricing (simular falha de DB)
**Cenário:** Simular falha no banco de dados
**Validações:**
- Status: 500
- `error` é "Internal server error"
- Mensagem de erro apropriada

## Como Executar os Testes

### Via cURL
```bash
curl -X POST http://localhost:3000/v1/cost/estimate \
  -H "Content-Type: application/json" \
  -d '{
    "provider": "openai",
    "model": "gpt-4",
    "document_id": "doc-123",
    "tenant_id": "tenant-123",
    "input_tokens": 1000,
    "expected_output_tokens": 500
  }'
```

### Via Postman/Insomnia
1. Criar nova requisição POST
2. URL: `http://localhost:3000/v1/cost/estimate`
3. Headers: `Content-Type: application/json`
4. Body: JSON conforme cenários acima

### Via Testes Automatizados
```bash
npm test
```

## Checklist de Validação

Para cada cenário, verificar:
- [ ] Status code correto
- [ ] Response válido (JSON válido)
- [ ] Estrutura do response conforme schema
- [ ] Valores numéricos são números (não strings)
- [ ] Cálculos estão corretos
- [ ] `prompt_text` não aparece em logs ou response
- [ ] Performance aceitável (< 50ms p95 com cache)
- [ ] Mensagens de erro são claras e úteis

