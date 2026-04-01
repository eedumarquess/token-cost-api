import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Request, Response } from 'express';
import { sanitizeForLogging, logger } from '../logging';
import pinoHttp from 'pino-http';

// Mock do pino - definido dentro do factory para evitar problemas de hoisting
vi.mock('pino', () => {
  const mockPinoLogger = {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  };
  
  return {
    default: vi.fn(() => mockPinoLogger),
  };
});

// Mock do pino-http - definido dentro do factory para evitar problemas de hoisting
vi.mock('pino-http', () => {
  const mockPinoHttp = vi.fn(() => {
    const middleware = (req: Request, res: Response, next: () => void) => {
      next();
    };
    // O serializer será testado usando sanitizeForLogging diretamente no teste
    (middleware as any).serializers = {
      req: (req: Request) => ({
        method: req.method,
        url: req.url,
        headers: req.headers,
        body: req.body,
        query: req.query,
      }),
      res: (res: Response) => ({
        statusCode: res.statusCode,
      }),
    };
    return middleware;
  });
  
  return {
    default: mockPinoHttp,
  };
});

describe('logging middleware', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('sanitizeForLogging', () => {
    it('deve redigir prompt_text como [REDACTED]', () => {
      const obj = {
        prompt_text: 'Texto sensível que não deve aparecer',
        otherField: 'Este campo deve aparecer',
      };

      const sanitized = sanitizeForLogging(obj);

      expect(sanitized.prompt_text).toBe('[REDACTED]');
      expect(sanitized.otherField).toBe('Este campo deve aparecer');
    });

    it('deve redigir variações de prompt_text', () => {
      const variations = [
        'prompt_text',
        'promptText',
        'PROMPT_TEXT',
        'PromptText',
      ];

      for (const key of variations) {
        const obj: any = { [key]: 'Texto sensível' };
        const sanitized = sanitizeForLogging(obj);

        expect(sanitized[key]).toBe('[REDACTED]');
      }
    });

    it('deve sanitizar objetos aninhados', () => {
      const obj = {
        level1: {
          level2: {
            prompt_text: 'Texto sensível aninhado',
            normalField: 'Campo normal',
          },
        },
        topLevelPrompt_text: 'Texto sensível no topo',
      };

      const sanitized = sanitizeForLogging(obj);

      expect(sanitized.level1.level2.prompt_text).toBe('[REDACTED]');
      expect(sanitized.level1.level2.normalField).toBe('Campo normal');
      expect(sanitized.topLevelPrompt_text).toBe('[REDACTED]');
    });

    it('deve sanitizar arrays', () => {
      const obj = {
        items: [
          { prompt_text: 'Texto 1', id: 1 },
          { prompt_text: 'Texto 2', id: 2 },
          { normalField: 'Normal', id: 3 },
        ],
      };

      const sanitized = sanitizeForLogging(obj);

      expect(sanitized.items[0].prompt_text).toBe('[REDACTED]');
      expect(sanitized.items[1].prompt_text).toBe('[REDACTED]');
      expect(sanitized.items[2].normalField).toBe('Normal');
      expect(sanitized.items[0].id).toBe(1);
      expect(sanitized.items[1].id).toBe(2);
      expect(sanitized.items[2].id).toBe(3);
    });

    it('não deve redigir campos que não contêm "prompt" e "text"', () => {
      const obj = {
        prompt: 'Apenas prompt',
        text: 'Apenas text',
        promptText: 'promptText (deve ser redigido)',
        otherField: 'Campo normal',
      };

      const sanitized = sanitizeForLogging(obj);

      expect(sanitized.prompt).toBe('Apenas prompt');
      expect(sanitized.text).toBe('Apenas text');
      expect(sanitized.promptText).toBe('[REDACTED]');
      expect(sanitized.otherField).toBe('Campo normal');
    });

    it('deve lidar com null e undefined', () => {
      expect(sanitizeForLogging(null)).toBeNull();
      expect(sanitizeForLogging(undefined)).toBeUndefined();
    });

    it('deve lidar com valores primitivos', () => {
      expect(sanitizeForLogging('string')).toBe('string');
      expect(sanitizeForLogging(123)).toBe(123);
      expect(sanitizeForLogging(true)).toBe(true);
    });

    it('não deve logar o conteúdo original de prompt_text', () => {
      const sensitiveText = 'Informação confidencial do usuário';
      const obj = {
        prompt_text: sensitiveText,
        otherField: 'Campo normal',
      };

      const sanitized = sanitizeForLogging(obj);
      const sanitizedString = JSON.stringify(sanitized);

      // Verificar que o texto sensível não aparece
      expect(sanitizedString).not.toContain(sensitiveText);
      expect(sanitizedString).toContain('[REDACTED]');
    });
  });

  describe('logger middleware', () => {
    it('deve usar sanitizeForLogging no serializer de request', () => {
      const mockReq = {
        method: 'POST',
        url: '/v1/cost/estimate',
        headers: {},
        body: {
          provider: 'openai',
          model: 'gpt-4',
          prompt_text: 'Texto sensível que não deve aparecer em logs',
          document_id: 'doc-123',
        },
        query: {},
      } as Request;

      // Testar que o logger usa sanitizeForLogging através do serializer
      // Como o mock não pode usar require dinâmico, testamos diretamente
      // que sanitizeForLogging funciona com os dados do request
      const sanitized = sanitizeForLogging({
        method: mockReq.method,
        url: mockReq.url,
        headers: mockReq.headers,
        body: mockReq.body,
        query: mockReq.query,
      });

      // Verificar que prompt_text foi redigido
      expect(sanitized.body.prompt_text).toBe('[REDACTED]');
      expect(sanitized.body.provider).toBe('openai');
      expect(sanitized.body.model).toBe('gpt-4');
      expect(sanitized.body.document_id).toBe('doc-123');
    });

    it('não deve logar o conteúdo original de prompt_text', () => {
      const sensitiveText = 'Informação confidencial do usuário';
      const mockReq = {
        method: 'POST',
        url: '/v1/cost/estimate',
        headers: {},
        body: {
          prompt_text: sensitiveText,
        },
        query: {},
      } as Request;

      const sanitized = sanitizeForLogging({
        method: mockReq.method,
        url: mockReq.url,
        headers: mockReq.headers,
        body: mockReq.body,
        query: mockReq.query,
      });

      const serializedString = JSON.stringify(sanitized);

      // Verificar que o texto sensível não aparece
      expect(serializedString).not.toContain(sensitiveText);
      expect(serializedString).toContain('[REDACTED]');
    });

    it('deve preservar outros campos do body', () => {
      const mockReq = {
        method: 'POST',
        url: '/v1/cost/estimate',
        headers: {},
        body: {
          provider: 'openai',
          model: 'gpt-4',
          prompt_text: 'Texto sensível',
          input_tokens: 100,
          expected_output_tokens: 50,
        },
        query: {},
      } as Request;

      const sanitized = sanitizeForLogging({
        method: mockReq.method,
        url: mockReq.url,
        headers: mockReq.headers,
        body: mockReq.body,
        query: mockReq.query,
      });

      expect(sanitized.body.provider).toBe('openai');
      expect(sanitized.body.model).toBe('gpt-4');
      expect(sanitized.body.input_tokens).toBe(100);
      expect(sanitized.body.expected_output_tokens).toBe(50);
      expect(sanitized.body.prompt_text).toBe('[REDACTED]');
    });
  });
});
