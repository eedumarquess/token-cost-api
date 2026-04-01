import { encodingForModel, getEncoding } from 'js-tiktoken';
import { pinoLogger } from '../middleware/logging';
import crypto from 'crypto';

/**
 * Tokeniza texto usando o encoder do OpenAI (TikToken)
 */
function tokenizeWithTiktoken(text: string, model: string): number {
  try {
    // Tentar obter encoding específico do modelo
    let encoding;
    try {
      encoding = encodingForModel(model as any);
    } catch {
      // Fallback para cl100k_base (usado por GPT-3.5, GPT-4)
      encoding = getEncoding('cl100k_base');
    }

    const tokens = encoding.encode(text);
    const count = tokens.length;
    
    return count;
  } catch (error) {
    pinoLogger.warn({ model, error }, 'Error tokenizing with TikToken, using fallback');
    throw error;
  }
}

/**
 * Tokeniza texto usando método genérico (fallback seguro)
 * Estima tokens baseado em caracteres (aproximação conservadora)
 * 
 * Nota: Providers que não expõem APIs públicas de tokenização
 * usam estimativa baseada em caracteres (~4 caracteres por token)
 */
function tokenizeWithFallback(text: string): number {
  // Estimativa conservadora: ~4 caracteres por token
  // Isso funciona razoavelmente bem para a maioria dos modelos
  return Math.ceil(text.length / 4);
}

/**
 * Gera hash SHA256 do texto (para logging seguro)
 */
function hashText(text: string): string {
  return crypto.createHash('sha256').update(text).digest('hex');
}

/**
 * Tokeniza texto de forma segura (sem logar o conteúdo)
 * 
 * @param text Texto a ser tokenizado
 * @param provider Provider do modelo (openai, anthropic, google, etc. - outros usam fallback)
 * @param model Nome do modelo (ex: gpt-4, claude-3-opus, gemini-pro)
 * @returns Número de tokens
 */
export async function tokenizeText(
  text: string,
  provider: string,
  model: string
): Promise<number> {
  // Gerar hash do texto para logging (sem expor o conteúdo)
  const textHash = hashText(text);
  const textLength = text.length;

  try {
    let tokenCount: number;

    // Escolher método de tokenização baseado no provider
    switch (provider.toLowerCase()) {
      case 'openai':
        tokenCount = tokenizeWithTiktoken(text, model);
        break;

      default:
        // Fallback genérico para outros providers (Anthropic, Google, etc.)
        // Não expõem APIs públicas de tokenização, então usamos estimativa baseada em caracteres
        pinoLogger.warn({ provider, model }, 'Using fallback tokenization');
        tokenCount = tokenizeWithFallback(text);
    }

    // Log seguro (sem conteúdo do texto)
    pinoLogger.debug(
      {
        provider,
        model,
        textHash,
        textLength,
        tokenCount,
      },
      'Text tokenized successfully'
    );

    return tokenCount;
  } catch (error) {
    // Log de erro (sem conteúdo do texto)
    pinoLogger.error(
      {
        provider,
        model,
        textHash,
        textLength,
        error: error instanceof Error ? error.message : 'Unknown error',
      },
      'Error tokenizing text, using fallback'
    );

    // Sempre retornar fallback em caso de erro
    return tokenizeWithFallback(text);
  }
}

/**
 * Tokeniza múltiplos textos de forma segura
 * 
 * @param texts Array de textos a serem tokenizados
 * @param provider Provider do modelo
 * @param model Nome do modelo
 * @returns Array com contagem de tokens para cada texto
 */
export async function tokenizeTexts(
  texts: string[],
  provider: string,
  model: string
): Promise<number[]> {
  // Processar em paralelo para melhor performance
  const tokenCounts = await Promise.all(
    texts.map((text) => tokenizeText(text, provider, model))
  );

  return tokenCounts;
}

