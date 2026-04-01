# Guia de Teste - Models.dev Integration

## Como Testar

### Opção 1: Modo Degradado (Recomendado)

Configure no `.env`:

```bash
# Deixe vazio ou não defina
MODELSDEV_API_KEY=

# Habilite o modo degradado
MODELSDEV_ENABLED=true
```

O que acontece:
- A aplicação inicia normalmente
- `modelsdevClient.isEnabled()` retorna `true`
- `listModels()` e `getModel()` lançam erro quando chamados, mas não quebram a aplicação

### Opção 2: API Key Temporária

Se quiser testar apenas a estrutura do código:

```bash
MODELSDEV_API_KEY=test-key-fake-12345
MODELSDEV_ENABLED=false
```

O que acontece:
- A aplicação inicia normalmente
- `modelsdevClient.isEnabled()` retorna `true`
- `listModels()` e `getModel()` tentam chamar a API e recebem erro 401 (autenticação)

### Opção 3: API Key Real

Para usar de verdade:

1. Acesse https://models.dev/api-keys
2. Crie uma conta (se necessário)
3. Gere uma API key
4. Adicione no `.env`:

```bash
MODELSDEV_API_KEY=sua_api_key_real_aqui
MODELSDEV_ENABLED=false
```

## Teste Rápido

Crie um arquivo `test-modelsdev.ts`:

```typescript
import { modelsdevClient } from './src/integrations/modelsdev';

async function test() {
  console.log('=== Teste Models.dev Integration ===\n');
  
  console.log('1. Verificando se está habilitado...');
  console.log('   Habilitado:', modelsdevClient.isEnabled());
  
  console.log('\n2. Tentando listar modelos...');
  try {
    const response = await modelsdevClient.listModels();
    console.log('   Sucesso! Modelos encontrados:', response.models?.length || 0);
  } catch (error: any) {
    console.log('   Erro esperado:', error.message);
    console.log('   Tipo:', error.constructor.name);
  }
  
  console.log('\n3. Testando cache...');
  modelsdevClient.clearCache();
  console.log('   Cache limpo');
}

test().catch(console.error);
```

Execute:
```bash
npx tsx test-modelsdev.ts
```

## Recomendação

Para desenvolvimento/teste inicial, use a Opção 1 (Modo Degradado):
- Não precisa de API key
- Testa toda a estrutura do código
- Não quebra a aplicação
- Quando tiver a API key real, só adicionar no `.env`
