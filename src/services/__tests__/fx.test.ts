import { describe, it, expect, beforeEach, vi } from 'vitest';
import { getUsdToBrlRate, getFxInfo, convertUsdToBrl, invalidateFxCache } from '../fx';
import axios from 'axios';
import { config } from '../../config';

// Mock do axios
vi.mock('axios');
vi.mocked(axios.get).mockResolvedValue({
  data: {
    rates: {
      BRL: 5.2,
    },
    base: 'USD',
    date: '2024-01-01',
  },
} as any);

// Mock do config
vi.mock('../../config', () => ({
  config: {
    fx: {
      apiUrl: 'https://api.exchangerate-api.com/v4/latest/USD',
      cacheTtl: 3600,
    },
  },
}));

// Mock do logger
vi.mock('../../middleware/logging', () => ({
  pinoLogger: {
    debug: vi.fn(),
    info: vi.fn(),
    error: vi.fn(),
  },
}));

describe('fx', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Limpar cache antes de cada teste
    invalidateFxCache();
  });

  describe('getFxInfo', () => {
    it('deve buscar taxa de câmbio da API', async () => {
      const fxInfo = await getFxInfo();

      expect(axios.get).toHaveBeenCalledWith(
        'https://api.exchangerate-api.com/v4/latest/USD',
        { timeout: 3600000 }
      );
      expect(fxInfo.rate).toBe(5.2);
      expect(fxInfo.timestamp).toBeDefined();
      expect(fxInfo.source).toBe('exchangerate-api');
    });

    it('deve usar cache após primeira chamada', async () => {
      // Primeira chamada
      const fxInfo1 = await getFxInfo();
      expect(axios.get).toHaveBeenCalledTimes(1);

      // Segunda chamada (deve usar cache)
      const fxInfo2 = await getFxInfo();
      expect(axios.get).toHaveBeenCalledTimes(1); // Não chamou novamente

      expect(fxInfo1.rate).toBe(fxInfo2.rate);
    });

    it('deve lançar erro quando API retorna taxa inválida', async () => {
      vi.mocked(axios.get).mockResolvedValueOnce({
        data: {
          rates: {
            BRL: 0, // Taxa inválida
          },
          base: 'USD',
          date: '2024-01-01',
        },
      } as any);

      await expect(getFxInfo()).rejects.toThrow('Invalid BRL rate received from API');
    });

    it('deve lançar erro quando API retorna sem BRL', async () => {
      vi.mocked(axios.get).mockResolvedValueOnce({
        data: {
          rates: {},
          base: 'USD',
          date: '2024-01-01',
        },
      } as any);

      await expect(getFxInfo()).rejects.toThrow('Invalid BRL rate received from API');
    });

    it('deve lançar erro quando API falha', async () => {
      vi.mocked(axios.get).mockRejectedValueOnce(new Error('Network error'));

      await expect(getFxInfo()).rejects.toThrow('Failed to fetch exchange rate');
    });

    it('deve retornar informações completas de FX', async () => {
      const fxInfo = await getFxInfo();

      expect(fxInfo).toHaveProperty('rate');
      expect(fxInfo).toHaveProperty('timestamp');
      expect(fxInfo).toHaveProperty('source');
      expect(typeof fxInfo.rate).toBe('number');
      expect(typeof fxInfo.timestamp).toBe('string');
      expect(fxInfo.source).toBe('exchangerate-api');
    });
  });

  describe('getUsdToBrlRate', () => {
    it('deve retornar apenas a taxa de câmbio', async () => {
      const rate = await getUsdToBrlRate();

      expect(rate).toBe(5.2);
      expect(typeof rate).toBe('number');
    });

    it('deve usar cache de getFxInfo', async () => {
      // Primeira chamada
      await getUsdToBrlRate();
      expect(axios.get).toHaveBeenCalledTimes(1);

      // Segunda chamada (deve usar cache)
      await getUsdToBrlRate();
      expect(axios.get).toHaveBeenCalledTimes(1); // Não chamou novamente
    });
  });

  describe('convertUsdToBrl', () => {
    it('deve converter USD para BRL corretamente', async () => {
      const usdAmount = 100;
      const brlAmount = await convertUsdToBrl(usdAmount);

      expect(brlAmount).toBe(520); // 100 * 5.2
    });

    it('deve converter valores decimais corretamente', async () => {
      const usdAmount = 0.5;
      const brlAmount = await convertUsdToBrl(usdAmount);

      expect(brlAmount).toBeCloseTo(2.6, 5); // 0.5 * 5.2
    });

    it('deve converter zero corretamente', async () => {
      const brlAmount = await convertUsdToBrl(0);
      expect(brlAmount).toBe(0);
    });

    it('deve usar taxa de câmbio atual', async () => {
      await convertUsdToBrl(100);
      expect(axios.get).toHaveBeenCalled();
    });
  });

  describe('invalidateFxCache', () => {
    it('deve limpar cache e forçar nova busca na API', async () => {
      // Primeira chamada
      await getFxInfo();
      expect(axios.get).toHaveBeenCalledTimes(1);

      // Invalidar cache
      invalidateFxCache();

      // Segunda chamada (deve buscar da API novamente)
      await getFxInfo();
      expect(axios.get).toHaveBeenCalledTimes(2);
    });
  });
});

