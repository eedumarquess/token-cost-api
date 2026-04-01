# Collection Postman - Token Cost API

## Como Importar

### Opção 1: Importar direto no Postman
1. Abra o Postman
2. Clique em **Import** (canto superior esquerdo)
3. Selecione **File** ou **Link**
4. Escolha o arquivo `docs/postman-collection.json`
5. Clique em **Import**

### Opção 2: Arrastar e soltar
1. Abra o Postman
2. Arraste o arquivo `docs/postman-collection.json` para a janela do Postman
3. A collection será importada automaticamente

## Configuração

### Variável de Ambiente
A collection usa uma variável `base_url` que está configurada para `http://localhost:3000` por padrão.

Para alterar:
1. Clique na collection **Token Cost API - Estimate**
2. Vá na aba **Variables**
3. Altere o valor de `base_url` conforme necessário
4. Exemplos:
   - Desenvolvimento local: `http://localhost:3000`
   - Staging: `https://api-staging.example.com`
   - Produção: `https://api.example.com`

## Requests Incluídos

A collection contém 15 requests organizados por categoria:

### Casos de Sucesso
1. **Estimate básico com input_tokens** - Caso mais comum
2. **Estimate com prompt_text** - Tokenização automática
3. **Estimate com vision (páginas)** - Suporte a vision por páginas
4. **Estimate com vision (imagens)** - Suporte a vision por imagens
5. **Estimate com retries** - Custo adicional por retries
6. **Estimate com cache HIT** - Economia de cache
7. **Estimate completo** - Todos os campos preenchidos
8. **Estimate com Anthropic** - Teste com provider Anthropic
9. **Estimate com Google** - Teste com provider Google

### Casos de Erro
10. **Erro - Modelo não existe** - Validação de modelo
11. **Erro - Campo provider faltando** - Validação de campos obrigatórios
12. **Erro - Nem input_tokens nem prompt_text** - Validação de entrada

### Edge Cases
13. **Edge case - Zero tokens** - Valores mínimos
14. **Edge case - Valores muito grandes** - Valores extremos
15. **Edge case - Cache HIT com retries** - Combinação de features

## Como Usar

1. **Certifique-se que o servidor está rodando:**
   ```bash
   npm run dev
   ```

2. **Selecione um request** na collection

3. **Clique em Send** para executar

4. **Verifique o response:**
   - Status code (200 para sucesso, 400/404 para erros)
   - Body do response (JSON formatado)
   - Tempo de resposta

## Dicas

### Executar Múltiplos Requests
1. Selecione a collection ou uma pasta
2. Clique nos três pontos (...)
3. Selecione **Run collection**
4. Configure as opções e clique em **Run**

### Criar Environment
Para facilitar a troca entre ambientes:

1. Clique em **Environments** (lateral esquerda)
2. Clique em **+** para criar novo
3. Adicione variável:
   - **Variable**: `base_url`
   - **Initial Value**: `http://localhost:3000`
   - **Current Value**: `http://localhost:3000`
4. Salve e selecione o environment no dropdown superior direito

### Adicionar Tests Automatizados
Você pode adicionar scripts de teste em cada request:

1. Selecione um request
2. Vá na aba **Tests**
3. Adicione código JavaScript, exemplo:
   ```javascript
   pm.test("Status code is 200", function () {
       pm.response.to.have.status(200);
   });

   pm.test("Response has total field", function () {
       var jsonData = pm.response.json();
       pm.expect(jsonData).to.have.property('total');
   });

   pm.test("Total has USD and BRL", function () {
       var jsonData = pm.response.json();
       pm.expect(jsonData.total).to.have.property('usd');
       pm.expect(jsonData.total).to.have.property('brl');
   });
   ```

## Estrutura do Response

Todos os responses de sucesso seguem este formato:

```json
{
  "total": {
    "usd": 0.06,
    "brl": 0.3318
  },
  "breakdown": {
    "inputCost": { "usd": 0.03, "brl": 0.1659 },
    "outputCost": { "usd": 0.03, "brl": 0.1659 },
    "total": { "usd": 0.06, "brl": 0.3318 }
  },
  "pricingVersion": "2024-01",
  "assumptions": [],
  "rounding": {
    "decimals": 6,
    "method": "round"
  },
  "currency": {
    "base": "USD",
    "returned": ["USD", "BRL"],
    "fxRateUsdBrl": 5.53,
    "fxTimestamp": "2025-12-22T22:07:08.522Z",
    "fxSource": "exchangerate-api"
  }
}
```

## Troubleshooting

### Erro: "Could not get response"
- Verifique se o servidor está rodando
- Verifique se a URL está correta (variável `base_url`)
- Verifique se não há firewall bloqueando

### Erro: "Model not found"
- Verifique se o seed foi executado: `npm run db:seed`
- Verifique se o modelo existe no catálogo

### Erro: "Invalid request"
- Verifique se todos os campos obrigatórios estão presentes
- Verifique se os tipos de dados estão corretos (números são números, não strings)

## Próximos Passos

Após testar o endpoint de estimate, você pode:
- Criar requests para outros endpoints (quando implementados)
- Adicionar mais testes automatizados
- Criar environments para diferentes ambientes
- Compartilhar a collection com a equipe

