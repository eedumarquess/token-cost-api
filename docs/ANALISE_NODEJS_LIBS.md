# Análise: Bibliotecas Node.js para MVP API de Medição de Custo de IA

## ✅ Resposta: SIM, Node.js tem as bibliotecas necessárias

## 1. Bibliotecas por Funcionalidade

### 1.1 Framework API REST
✅ **Express.js** ou **Fastify**
- Express: mais popular, ecossistema grande
- Fastify: mais performático (melhor para SLO < 50ms)
- Ambos suportam async/await nativamente

**Recomendação**: Fastify para melhor performance

```bash
npm install fastify
# ou
npm install express
```

---

### 1.2 ORM / Banco de Dados
✅ **Prisma** (recomendado) ou **TypeORM** ou **Sequelize**
- Prisma: type-safe, migrations excelentes, melhor DX
- TypeORM: mais flexível, suporta decorators
- Sequelize: mais maduro, mas menos type-safe

**Recomendação**: Prisma (melhor para TypeScript e migrations)

```bash
npm install prisma @prisma/client
```

---

### 1.3 Validação de Schemas
✅ **Zod** (recomendado) ou **Joi**
- Zod: type-safe, integra bem com TypeScript
- Joi: mais maduro, mas menos type-safe

**Recomendação**: Zod

```bash
npm install zod
```

---

### 1.4 Tokenização (CRÍTICO)

#### ✅ OpenAI (tiktoken)
**Opções disponíveis:**
1. **`@dqdm/tiktoken`** - Port oficial do tiktoken para Node.js
   ```bash
   npm install @dqdm/tiktoken
   ```
   - ✅ Suporta todos os modelos OpenAI
   - ✅ Mesma precisão do Python
   - ✅ Performance boa

2. **`js-tiktoken`** - Alternativa
   ```bash
   npm install js-tiktoken
   ```
   - ✅ Funcional, mas menos mantido

**Recomendação**: `@dqdm/tiktoken`

#### ✅ Anthropic Claude
**Opções:**
1. **`@anthropic-ai/sdk`** - SDK oficial
   ```bash
   npm install @anthropic-ai/sdk
   ```
   - ✅ Tem método de contagem de tokens
   - ✅ Suporta Claude 3.x

2. **Fallback**: Usar estimativa baseada em caracteres (menos preciso)

#### ⚠️ Google Gemini
- SDK oficial tem contagem de tokens
- **`@google/generative-ai`**
  ```bash
  npm install @google/generative-ai
  ```

#### ⚠️ DeepSeek / Outros
- Pode precisar de estimativa genérica (chars/4 aproximação)
- Ou usar API do provider se disponível

**Estratégia de Tokenização:**
```typescript
// Exemplo de serviço de tokenização
import { encoding_for_model } from '@dqdm/tiktoken';
import Anthropic from '@anthropic-ai/sdk';

class TokenizerService {
  // OpenAI
  countOpenAITokens(text: string, model: string): number {
    const encoding = encoding_for_model(model);
    return encoding.encode(text).length;
  }
  
  // Anthropic
  async countClaudeTokens(text: string): Promise<number> {
    const anthropic = new Anthropic();
    // Usar método do SDK
    return anthropic.messages.create({
      // ... usar apenas para contar tokens
    });
  }
  
  // Fallback genérico (menos preciso)
  estimateTokens(text: string): number {
    // Aproximação: ~4 chars por token
    return Math.ceil(text.length / 4);
  }
}
```

---

### 1.5 Câmbio USD/BRL (FX)
✅ **Axios** ou **node-fetch** + API externa
- ExchangeRate-API (gratuita com limite)
- Fixer.io
- CurrencyLayer
- Banco Central do Brasil (gratuita, atualização diária)

**Recomendação**: Axios + cache em memória/Redis

```bash
npm install axios
npm install node-cache  # Para cache simples
# ou
npm install ioredis     # Para Redis (melhor para produção)
```

---

### 1.6 Hash/Segurança (LGPD)
✅ **crypto** (nativo do Node.js)
- SHA256 para hash de prompts
- Não precisa de biblioteca externa

```typescript
import crypto from 'crypto';

function hashPrompt(text: string): string {
  return crypto.createHash('sha256').update(text).digest('hex');
}
```

---

### 1.7 Logging Estruturado
✅ **Pino** (recomendado) ou **Winston**
- Pino: mais performático, JSON estruturado nativo
- Winston: mais features, mas mais pesado

**Recomendação**: Pino

```bash
npm install pino pino-pretty
```

**Middleware de redação (crítico):**
```typescript
// Middleware que remove prompt_text dos logs
function sanitizeLogs(obj: any): any {
  if (typeof obj !== 'object') return obj;
  const sanitized = { ...obj };
  delete sanitized.prompt_text;
  // Recursivo para objetos aninhados
  return sanitized;
}
```

---

### 1.8 Testes
✅ **Jest** ou **Vitest**
- Jest: mais popular, ecossistema grande
- Vitest: mais rápido, melhor para TypeScript

**Recomendação**: Vitest

```bash
npm install -D vitest @vitest/ui
```

---

### 1.9 TypeScript (Recomendado)
✅ **TypeScript** + **tsx** ou **ts-node**
- Type-safety crítico para evitar bugs
- Melhor DX

```bash
npm install -D typescript @types/node tsx
```

---

## 2. Comparação: Node.js vs Python

| Funcionalidade | Node.js | Python | Vantagem |
|---------------|---------|--------|----------|
| **API Framework** | Express/Fastify | FastAPI | Empate (ambos excelentes) |
| **Tokenização OpenAI** | @dqdm/tiktoken | tiktoken | Python (oficial) |
| **Tokenização Claude** | @anthropic-ai/sdk | anthropic SDK | Empate |
| **ORM** | Prisma | SQLAlchemy | Empate |
| **Validação** | Zod | Pydantic | Empate |
| **Performance** | Excelente (async nativo) | Boa (FastAPI) | Node.js (ligeiramente) |
| **Ecossistema IA** | Bom | Excelente | Python |
| **Type Safety** | TypeScript | Python 3.11+ | Empate |
| **Deploy** | Fácil | Fácil | Empate |

---

## 3. Stack Recomendada para Node.js

### Dependências Principais
```json
{
  "dependencies": {
    "fastify": "^4.24.0",
    "@fastify/cors": "^8.4.0",
    "@prisma/client": "^5.7.0",
    "@dqdm/tiktoken": "^1.0.0",
    "@anthropic-ai/sdk": "^0.9.0",
    "@google/generative-ai": "^0.2.0",
    "zod": "^3.22.0",
    "axios": "^1.6.0",
    "pino": "^8.16.0",
    "node-cache": "^5.1.2"
  },
  "devDependencies": {
    "typescript": "^5.3.0",
    "@types/node": "^20.10.0",
    "tsx": "^4.7.0",
    "prisma": "^5.7.0",
    "vitest": "^1.0.0",
    "@vitest/ui": "^1.0.0"
  }
}
```

---

## 4. Considerações Importantes

### ✅ Vantagens do Node.js
1. **Performance**: Async nativo, excelente para I/O
2. **Ecossistema**: NPM tem tudo que precisa
3. **TypeScript**: Type-safety excelente
4. **Deploy**: Fácil (Docker, Vercel, Railway, etc)
5. **Equipe**: Se já usa Node.js, curva de aprendizado menor

### ⚠️ Pontos de Atenção
1. **Tokenização**: 
   - `@dqdm/tiktoken` é port do Python, funciona bem
   - Para modelos novos, pode ter delay na atualização
   - Fallback genérico menos preciso que Python

2. **Performance Estimate**:
   - Fastify + cache pode atingir < 50ms p95
   - Cache de preços e FX é crítico

3. **LGPD/Segurança**:
   - Middleware de redação precisa ser bem implementado
   - Testes automatizados são críticos

---

## 5. Conclusão

✅ **Node.js é totalmente viável** para este MVP

**Recomendações:**
- Usar **Fastify** (melhor performance)
- **Prisma** para ORM (melhor DX)
- **@dqdm/tiktoken** para OpenAI
- **@anthropic-ai/sdk** para Claude
- **Zod** para validação
- **Pino** para logging
- **TypeScript** obrigatório

**Próximo passo**: Criar estrutura base do projeto com essas tecnologias.

