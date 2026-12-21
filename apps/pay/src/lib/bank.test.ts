import { describe, expect, it } from 'vitest';
import { activityLabel, amountText, isCrypto, shortAddress } from './bank';

describe('banking helpers', () => {
  it('formats money with thousands separators', () => {
    expect(amountText('1250.50', 'AED')).toBe('1,250.50');
    expect(amountText('-3500.00', 'AED')).toBe('−3,500.00');
  });

  it('keeps crypto decimals but drops trailing zeros after the second', () => {
    expect(amountText('0.00995000', 'BTC')).toBe('0.00995');
    expect(amountText('750.000000', 'USDC')).toBe('750.00');
    expect(amountText('1.500000000', 'ETH')).toBe('1.50');
  });

  it('knows which assets are crypto', () => {
    expect(['USDC', 'BTC', 'ETH'].every(isCrypto)).toBe(true);
    expect(['AED', 'EUR', 'USD', 'GBP'].some(isCrypto)).toBe(false);
  });

  it('shortens long addresses only', () => {
    expect(shortAddress('0x52908400098527886E0F7030069857D2E4169EE7')).toBe('0x529084…169EE7');
    expect(shortAddress('ADC1234')).toBe('ADC1234');
    expect(shortAddress(null)).toBe('');
  });

  it('names crypto activity', () => {
    expect(activityLabel('crypto_in')).toBe('Crypto received');
    expect(activityLabel('crypto_out')).toBe('Crypto sent');
  });
});
