import { describe, it, expect, beforeEach, vi } from 'vitest';
import { tokenizeText, tokenizeTexts } from '../tokenizer';
import { pinoLogger } from '../../middleware/logging';
import { encodingForModel, getEncoding } from 'js-tiktoken';

// Mock do js-tiktoken
vi.mock('js-tiktoken', () => ({
  encodingForModel: vi.fn(),
  getEncoding: vi.fn(),
}));

// Mock do logger
vi.mock('../../middleware/logging', () => ({
  pinoLogger: {
    debug: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

// Mock do crypto
vi.mock('crypto', () => ({
  default: {
    createHash: vi.fn(() => ({
      update: vi.fn().mockReturnThis(),
      digest: vi.fn(() => 'mock-hash-sha256'),
    })),
  },
}));

describe('tokenizer', () => {
  const mockEncoding = {
    encode: vi.fn((text: string) => {
      // Simular tokenização: aproximadamente 4 caracteres por token
      return Array(Math.ceil(text.length / 4)).fill(0);
    }),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(encodingForModel).mockReturnValue(mockEncoding as any);
    vi.mocked(getEncoding).mockReturnValue(mockEncoding as any);
  });

  describe('tokenizeText', () => {
    it('deve tokenizar texto usando tiktoken para OpenAI', async () => {
      const text = 'This is a test text for tokenization';
      const tokenCount = await tokenizeText(text, 'openai', 'gpt-4');

      expect(encodingForModel).toHaveBeenCalledWith('gpt-4');
      expect(mockEncoding.encode).toHaveBeenCalledWith(text);
      expect(tokenCount).toBeGreaterThan(0);
    });

    it('deve usar fallback para providers não-OpenAI', async () => {
      const text = 'This is a test text for tokenization';
      const tokenCount = await tokenizeText(text, 'anthropic', 'claude-3-opus');

      expect(encodingForModel).not.toHaveBeenCalled();
      // Fallback: Math.ceil(text.length / 4)
      expect(tokenCount).toBe(Math.ceil(text.length / 4));
      expect(pinoLogger.warn).toHaveBeenCalledWith(
        { provider: 'anthropic', model: 'claude-3-opus' },
        'Using fallback tokenization'
      );
    });

    it('deve usar cl100k_base como fallback quando encodingForModel falha', async () => {
      vi.mocked(encodingForModel).mockImplementation(() => {
        throw new Error('Model not found');
      });

      const text = 'Test text';
      const tokenCount = await tokenizeText(text, 'openai', 'unknown-model');

      expect(encodingForModel).toHaveBeenCalledWith('unknown-model');
      expect(getEncoding).toHaveBeenCalledWith('cl100k_base');
      expect(mockEncoding.encode).toHaveBeenCalledWith(text);
      expect(tokenCount).toBeGreaterThan(0);
    });

    it('deve usar fallback quando tiktoken lança erro', async () => {
      vi.mocked(encodingForModel).mockImplementation(() => {
        throw new Error('TikToken error');
      });
      vi.mocked(getEncoding).mockImplementation(() => {
        throw new Error('Encoding error');
      });

      const text = 'Test text for fallback';
      const tokenCount = await tokenizeText(text, 'openai', 'gpt-4');

      // Deve usar fallback: Math.ceil(text.length / 4)
      expect(tokenCount).toBe(Math.ceil(text.length / 4));
      expect(pinoLogger.error).toHaveBeenCalled();
    });

    it('NÃO deve logar o conteúdo do texto, apenas hash e length', async () => {
      const sensitiveText = 'This is sensitive information that should not be logged';
      await tokenizeText(sensitiveText, 'openai', 'gpt-4');

      // Verificar que pinoLogger.debug foi chamado
      expect(pinoLogger.debug).toHaveBeenCalled();
      
      // Verificar que o log não contém o texto original
      const debugCall = vi.mocked(pinoLogger.debug).mock.calls[0];
      const logData = debugCall[0];
      const logMessage = JSON.stringify(logData);
      
      expect(logMessage).not.toContain(sensitiveText);
      expect(logData).toHaveProperty('textHash');
      expect(logData).toHaveProperty('textLength');
      expect(logData).toHaveProperty('tokenCount');
    });

    it('deve gerar hash SHA256 do texto para logging', async () => {
      const text = 'Test text';
      await tokenizeText(text, 'openai', 'gpt-4');

      const debugCall = vi.mocked(pinoLogger.debug).mock.calls[0];
      const logData = debugCall[0] as any;
      
      expect(logData.textHash).toBeDefined();
      expect(logData.textLength).toBe(text.length);
    });

    it('deve calcular tokens corretamente para textos vazios', async () => {
      const tokenCount = await tokenizeText('', 'openai', 'gpt-4');
      expect(tokenCount).toBe(0);
    });

    it('deve calcular tokens corretamente para textos longos', async () => {
      const longText = 'a'.repeat(1000);
      const tokenCount = await tokenizeText(longText, 'openai', 'gpt-4');
      
      expect(tokenCount).toBeGreaterThan(0);
      expect(mockEncoding.encode).toHaveBeenCalledWith(longText);
    });

    it('deve funcionar com diferentes providers usando fallback', async () => {
      const providers = ['google', 'anthropic', 'cohere', 'mistral'];
      
      for (const provider of providers) {
        vi.clearAllMocks();
        const text = 'Test text';
        const tokenCount = await tokenizeText(text, provider, 'model-1');
        
        expect(tokenCount).toBe(Math.ceil(text.length / 4));
        expect(pinoLogger.warn).toHaveBeenCalledWith(
          { provider, model: 'model-1' },
          'Using fallback tokenization'
        );
      }
    });
  });

  describe('tokenizeTexts', () => {
    it('deve tokenizar múltiplos textos em paralelo', async () => {
      const texts = ['Text 1', 'Text 2', 'Text 3'];
      const tokenCounts = await tokenizeTexts(texts, 'openai', 'gpt-4');

      expect(tokenCounts).toHaveLength(3);
      expect(mockEncoding.encode).toHaveBeenCalledTimes(3);
      expect(tokenCounts.every(count => count > 0)).toBe(true);
    });

    it('deve retornar array vazio para array vazio de textos', async () => {
      const tokenCounts = await tokenizeTexts([], 'openai', 'gpt-4');
      expect(tokenCounts).toEqual([]);
    });

    it('deve processar textos com diferentes tamanhos', async () => {
      const texts = ['Short', 'This is a longer text', 'a'.repeat(100)];
      const tokenCounts = await tokenizeTexts(texts, 'openai', 'gpt-4');

      expect(tokenCounts).toHaveLength(3);
      expect(tokenCounts[2]).toBeGreaterThan(tokenCounts[0]);
    });

    it('deve usar fallback para múltiplos textos com provider não-OpenAI', async () => {
      const texts = ['Text 1', 'Text 2'];
      const tokenCounts = await tokenizeTexts(texts, 'anthropic', 'claude-3-opus');

      expect(tokenCounts).toHaveLength(2);
      expect(tokenCounts[0]).toBe(Math.ceil(texts[0].length / 4));
      expect(tokenCounts[1]).toBe(Math.ceil(texts[1].length / 4));
    });
  });
});

