# Configuração - Models.dev Integration

## Visão Geral

Esta documentação descreve como configurar a integração com a API do Models.dev.

## Variáveis de Ambiente

Adicione as seguintes variáveis ao seu arquivo `.env`:

```bash
# Models.dev API Configuration
MODELSDEV_API_KEY=your_api_key_here
MODELSDEV_API_URL=https://api.models.dev
MODELSDEV_TIMEOUT=10000
MODELSDEV_RETRIES=3
MODELSDEV_ENABLED=false
MODELSDEV_CACHE_TTL=86400
```

### Descrição das Variáveis

| Variável | Descrição | Padrão | Obrigatório |
|----------|-----------|--------|-------------|
| `MODELSDEV_API_KEY` | Chave de API do Models.dev | - | Sim (quando habilitado) |
| `MODELSDEV_API_URL` | URL base da API | `https://api.models.dev` | Não |
| `MODELSDEV_TIMEOUT` | Timeout de requisições em ms | `10000` (10s) | Não |
| `MODELSDEV_RETRIES` | Número de tentativas em caso de falha | `3` | Não |
| `MODELSDEV_ENABLED` | Habilita/desabilita a integração | `false` | Não |
| `MODELSDEV_CACHE_TTL` | TTL do cache em segundos | `86400` (24h) | Não |

## Configuração

### 1. Obter API Key

1. Acesse o dashboard do Models.dev
2. Navegue até a seção de API Keys
3. Crie uma nova API key
4. Copie a chave gerada

### 2. Configurar no Projeto

1. Abra o arquivo `.env` na raiz do projeto
2. Adicione as variáveis acima
3. Defina `MODELSDEV_ENABLED=true` quando estiver pronto para usar

### 3. Verificar Configuração

A integração verifica automaticamente se está habilitada e configurada:

```typescript
import { modelsdevClient } from './integrations/modelsdev';

if (modelsdevClient.isEnabled()) {
  // Integração está pronta para uso
} else {
  // Integração desabilitada ou não configurada
}
```

## Uso

### Listar Modelos

```typescript
import { modelsdevClient } from './integrations/modelsdev';

// Verificar se está habilitado
if (modelsdevClient.isEnabled()) {
  // Listar modelos
  const response = await modelsdevClient.listModels();
  console.log(response.models);
}
```

### Buscar Modelo Específico

```typescript
import { modelsdevClient } from './integrations/modelsdev';

// Buscar modelo específico
const model = await modelsdevClient.getModel('gpt-4');
console.log(model.pricing);
```

### Cache

Modelos são cacheados por 24 horas (configurável via `MODELSDEV_CACHE_TTL`):

```typescript
// Invalidar cache manualmente
modelsdevClient.clearCache();
```

O cache protege contra falhas temporárias da API - se houver erro de rede, o sistema tenta usar dados em cache.

## Tratamento de Erros

A integração inclui tratamento específico para diferentes tipos de erros. Todos os erros da API são lançados como `ExternalServiceError`:

```typescript
import { modelsdevClient } from './integrations/modelsdev';
import { ExternalServiceError } from './integrations/modelsdev';

try {
  const models = await modelsdevClient.listModels();
} catch (error) {
  if (error instanceof ExternalServiceError) {
    console.error(`Erro do serviço ${error.service}: ${error.message}`);
    console.error(`Status: ${error.statusCode}`);
  }
}
```

Tipos de erros:

- **AuthenticationError** (401/403): API key inválida ou expirada
- **RateLimitError** (429): Limite de requisições excedido
- **TimeoutError**: Requisição excedeu o timeout configurado
- **NetworkError**: Problemas de conexão (automaticamente logados)
- **APIError**: Outros erros da API (4xx, 5xx)

Erros de rede são automaticamente logados e o sistema tenta usar cache quando disponível.

## Retry Automático

O cliente implementa retry automático com backoff exponencial:

- Retries configuráveis (padrão: 3 tentativas)
- Backoff exponencial (1s, 2s, 4s, ... até 10s máximo)
- Não faz retry para erros de autenticação
- Respeita `Retry-After` header em rate limits

## Modo Degradado

A integração funciona sem API key quando `MODELSDEV_ENABLED=true` está configurado (modo degradado). Isso permite que a aplicação inicie normalmente mesmo sem a API key, mas os métodos `listModels()` e `getModel()` lançarão `ExternalServiceError` se chamados.

```typescript
import { modelsdevClient } from './integrations/modelsdev';

// A aplicação inicia normalmente mesmo sem API key
if (modelsdevClient.isEnabled()) {
  // Só tenta usar a API se estiver habilitado
  try {
    const models = await modelsdevClient.listModels();
  } catch (error) {
    // Tratar erro graciosamente
  }
}
```

## Estrutura de Arquivos

```
src/
├── integrations/
│   └── modelsdev/
│       ├── client.ts          # Cliente HTTP base
│       ├── errors.ts          # Utilitários de tratamento de erros
│       └── index.ts           # Exports principais
├── types/
│   └── modelsdev.ts           # Types e interfaces TypeScript
└── config.ts                  # Configurações (inclui modelsdev)
```

## Próximos Passos

Após configurar a estrutura base, você pode:

1. Implementar endpoints específicos da API Models.dev
2. Criar serviços de negócio que usam o cliente
3. Adicionar testes de integração
4. Implementar cache se necessário

## Troubleshooting

### Erro: "API key not configured"
- Verifique se `MODELSDEV_API_KEY` está definida no `.env`
- Verifique se o arquivo `.env` está sendo carregado corretamente

### Erro: "Authentication failed"
- Verifique se a API key está correta
- Verifique se a API key não expirou
- Verifique se a API key tem as permissões necessárias

### Erro: "Rate limit exceeded"
- Aguarde o tempo indicado no header `Retry-After`
- Considere aumentar o intervalo entre requisições
- Verifique seu plano de API no Models.dev

### Erro: "Request timeout"
- Aumente o valor de `MODELSDEV_TIMEOUT`
- Verifique sua conexão de internet
- Verifique se a API do Models.dev está operacional

