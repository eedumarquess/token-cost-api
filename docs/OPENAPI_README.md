# Documentação OpenAPI/Swagger - Token Cost API

## Arquivo

A especificação OpenAPI 3.0 está disponível em: `docs/openapi.yaml`

## Como Visualizar

### Opção 1: Swagger Editor Online (Recomendado)

1. Acesse: https://editor.swagger.io/
2. Clique em **File > Import file**
3. Selecione o arquivo `docs/openapi.yaml`
4. A documentação será exibida automaticamente

### Opção 2: Swagger UI Local

1. Instale o Swagger UI:
```bash
npm install -g swagger-ui-serve
```

2. Execute:
```bash
swagger-ui-serve docs/openapi.yaml
```

3. Acesse: http://localhost:3001

### Opção 3: VS Code

1. Instale a extensão "OpenAPI (Swagger) Editor" no VS Code
2. Abra o arquivo `docs/openapi.yaml`
3. Use o comando "OpenAPI: Preview" para visualizar

### Opção 4: Redoc

1. Instale o Redoc CLI:
```bash
npm install -g redoc-cli
```

2. Execute:
```bash
redoc-cli serve docs/openapi.yaml
```

3. Acesse: http://localhost:8080

## Estrutura da Documentação

A documentação OpenAPI inclui:

- **Endpoints principais:**
  - `POST /v1/cost/estimate` - Estimar custo
  - `POST /v1/cost/record` - Registrar custo real
  - `GET /v1/cost/summary` - Resumo agregado
  - `GET /v1/cost/by-document` - Custo por documento
  - `GET /v1/pricing/models` - Listar modelos e preços
  - `GET /health` - Health check

- **Schemas completos:**
  - Request/Response schemas para todos os endpoints
  - Modelos de dados (CurrencyAmount, CostBreakdown, etc.)
  - Validações e constraints
  - Exemplos de requisições e respostas

- **Informações adicionais:**
  - Descrições detalhadas de cada endpoint
  - Exemplos de uso
  - Códigos de erro e suas descrições
  - Informações sobre segurança (LGPD)

## Gerar Clientes/Servers

A partir da especificação OpenAPI, você pode gerar:

### Clientes (SDKs)

```bash
# Instalar openapi-generator
npm install -g @openapitools/openapi-generator-cli

# Gerar cliente TypeScript
openapi-generator-cli generate \
  -i docs/openapi.yaml \
  -g typescript-axios \
  -o ./generated/client

# Gerar cliente Python
openapi-generator-cli generate \
  -i docs/openapi.yaml \
  -g python \
  -o ./generated/python-client
```

### Servidor (Stub)

```bash
# Gerar servidor Express/TypeScript
openapi-generator-cli generate \
  -i docs/openapi.yaml \
  -g nodejs-express-server \
  -o ./generated/server
```

## Validação

Para validar a especificação OpenAPI:

```bash
# Instalar swagger-cli
npm install -g swagger-cli

# Validar
swagger-cli validate docs/openapi.yaml
```

## Atualização

Quando novos endpoints ou schemas forem adicionados:

1. Atualize o arquivo `docs/openapi.yaml`
2. Valide a especificação: `swagger-cli validate docs/openapi.yaml`
3. Teste visualmente no Swagger Editor
4. Atualize este README se necessário

