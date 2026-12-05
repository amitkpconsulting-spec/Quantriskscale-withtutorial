/**
 * Currency registry for QUANTRISKSCALE.
 *
 * A scenario stores its currency as an ISO 4217 code (e.g. `INR`), while older
 * payloads and the bundled DPDP pack still use the bare symbol (`₹`). Every
 * helper below resolves both forms so a scenario's inputs, stored values and
 * every rendered output (KPI ribbon, charts, tooltips, tables, PDF, CSV,
 * narrative) stay in one currency.
 */

export type CurrencyCode =
  | 'AUD'
  | 'BRL'
  | 'CAD'
  | 'CNY'
  | 'ETB'
  | 'EUR'
  | 'INR'
  | 'JPY'
  | 'KES'
  | 'LRD'
  | 'PEN'
  | 'ZAR'
  | 'GBP'
  | 'USD';

export interface CurrencyDefinition {
  code: CurrencyCode;
  symbol: string;
  name: string;
  /** Jurisdictions listed for the picker; EUR spans several. */
  region: string;
  locale: string;
  /**
   * Planning rate: how many units of this currency one USD buys.
   * Used only to express the USD-priced control catalogue in the active
   * currency — it is not a live FX feed.
   */
  unitsPerUsd: number;
  /** Indian digit grouping (lakh / crore) instead of thousands / millions. */
  indianGrouping?: boolean;
}

export const CURRENCIES: CurrencyDefinition[] = [
  {
    code: 'AUD',
    symbol: 'A$',
    name: 'Australian Dollar',
    region: 'Australia',
    locale: 'en-AU',
    unitsPerUsd: 1.55
  },
  {
    code: 'BRL',
    symbol: 'R$',
    name: 'Brazilian Real',
    region: 'Brazil',
    locale: 'pt-BR',
    unitsPerUsd: 5.4
  },
  {
    code: 'CAD',
    symbol: 'C$',
    name: 'Canadian Dollar',
    region: 'Canada',
    locale: 'en-CA',
    unitsPerUsd: 1.36
  },
  {
    code: 'CNY',
    symbol: '¥',
    name: 'Yuan Renminbi',
    region: 'China',
    locale: 'zh-CN',
    unitsPerUsd: 7.2
  },
  {
    code: 'ETB',
    symbol: 'Br',
    name: 'Ethiopian Birr',
    region: 'Ethiopia',
    locale: 'am-ET',
    unitsPerUsd: 57
  },
  {
    code: 'EUR',
    symbol: '€',
    name: 'Euro',
    region: 'France · Germany · Eurozone',
    locale: 'de-DE',
    unitsPerUsd: 0.92
  },
  {
    code: 'INR',
    symbol: '₹',
    name: 'Indian Rupee',
    region: 'India',
    locale: 'en-IN',
    unitsPerUsd: 83,
    indianGrouping: true
  },
  {
    code: 'JPY',
    symbol: '¥',
    name: 'Yen',
    region: 'Japan',
    locale: 'ja-JP',
    unitsPerUsd: 150
  },
  {
    code: 'KES',
    symbol: 'KSh',
    name: 'Kenyan Shilling',
    region: 'Kenya',
    locale: 'en-KE',
    unitsPerUsd: 129
  },
  {
    code: 'LRD',
    symbol: 'L$',
    name: 'Liberian Dollar',
    region: 'Liberia',
    locale: 'en-LR',
    unitsPerUsd: 190
  },
  {
    code: 'PEN',
    symbol: 'S/',
    name: 'Peruvian Sol',
    region: 'Peru',
    locale: 'es-PE',
    unitsPerUsd: 3.75
  },
  {
    code: 'ZAR',
    symbol: 'R',
    name: 'South African Rand',
    region: 'South Africa',
    locale: 'en-ZA',
    unitsPerUsd: 18.5
  },
  {
    code: 'GBP',
    symbol: '£',
    name: 'Pound Sterling',
    region: 'United Kingdom',
    locale: 'en-GB',
    unitsPerUsd: 0.79
  },
  {
    code: 'USD',
    symbol: '$',
    name: 'US Dollar',
    region: 'United States',
    locale: 'en-US',
    unitsPerUsd: 1
  }
];

const BY_CODE = new Map<string, CurrencyDefinition>(CURRENCIES.map(c => [c.code, c]));

const LEGACY_SYMBOL_MAP: Record<string, CurrencyCode> = {
  $: 'USD',
  'US$': 'USD',
  USD: 'USD',
  '£': 'GBP',
  GBP: 'GBP',
  '€': 'EUR',
  EUR: 'EUR',
  '¥': 'JPY',
  JPY: 'JPY',
  '₹': 'INR',
  INR: 'INR',
  'A$': 'AUD',
  'R$': 'BRL',
  'C$': 'CAD',
  CNY: 'CNY',
  RMB: 'CNY',
  ETB: 'ETB',
  KES: 'KES',
  'KSh': 'KES',
  'L$': 'LRD',
  LRD: 'LRD',
  PEN: 'PEN',
  ZAR: 'ZAR',
  R: 'ZAR'
};

/** Resolve a stored symbol or ISO code to a registry entry. Unknown currencies fall back to USD. */
export function resolveCurrency(currency: string | null | undefined): CurrencyDefinition {
  if (!currency) return BY_CODE.get('USD')!;
  const trimmed = String(currency).trim();
  const upper = trimmed.toUpperCase();

  const direct = BY_CODE.get(upper);
  if (direct) return direct;

  const legacy = LEGACY_SYMBOL_MAP[trimmed] || LEGACY_SYMBOL_MAP[upper];
  if (legacy) return BY_CODE.get(legacy)!;

  // `currency` may arrive as "INR (₹)" or "$ (USD)" from authored labels.
  const token = upper.match(/\b([A-Z]{3})\b/)?.[1];
  if (token && BY_CODE.has(token)) return BY_CODE.get(token)!;

  return BY_CODE.get('USD')!;
}

/** Canonical ISO code for a stored currency (legacy symbols included). */
export function currencyCode(currency: string | null | undefined): CurrencyCode {
  return resolveCurrency(currency).code;
}

/** Display symbol for a stored currency. */
export function currencySymbol(currency: string | null | undefined): string {
  return resolveCurrency(currency).symbol;
}

export function currencyName(currency: string | null | undefined): string {
  return resolveCurrency(currency).name;
}

/** Compact label used in headers: `INR (₹)`. */
export function currencyLabel(currency: string | null | undefined): string {
  const def = resolveCurrency(currency);
  return `${def.code} (${def.symbol})`;
}

/** Units of `currency` required for one USD, per the planning rates above. */
export function currencyUnitsPerUsd(currency: string | null | undefined): number {
  return resolveCurrency(currency).unitsPerUsd;
}

/** Convert an amount between two currencies using the planning rates. */
export function convertCurrency(
  amount: number,
  from: string | null | undefined,
  to: string | null | undefined
): number {
  if (!Number.isFinite(amount)) return 0;
  const fromDef = resolveCurrency(from);
  const toDef = resolveCurrency(to);
  if (fromDef.code === toDef.code) return amount;
  return (amount / fromDef.unitsPerUsd) * toDef.unitsPerUsd;
}

/** Units of `currency` for a USD-priced catalogue line (control costs, benchmarks). */
export function convertFromUsd(amountUsd: number, currency: string | null | undefined): number {
  return amountUsd * currencyUnitsPerUsd(currency);
}

/** Metadata label stored on a scenario for its unit scale (`$`, `$k`, `₹ Cr`…). */
export function unitLabelFor(currency: string | null | undefined, unitScale: number): string {
  const symbol = currencySymbol(currency);
  if (unitScale >= 1_000_000) return `${symbol}M`;
  if (unitScale >= 1_000) return `${symbol}k`;
  return symbol;
}

/** Human scale name for the dropdown (`Exact units`, `Thousands (1k)`…). */
export function unitScaleName(unitScale: number): string {
  if (unitScale >= 1_000_000) return 'Millions (1M)';
  if (unitScale >= 1_000) return 'Thousands (1k)';
  return 'Exact units (1x)';
}

/** Number of scenario units that roughly equals `usd` — used for money input steps. */
export function moneyStep(unitScale: number, usdStep = 10_000): number {
  const scale = unitScale > 0 ? unitScale : 1;
  const step = usdStep / scale;
  return step >= 1 ? Math.round(step) : Number(step.toFixed(2));
}

/** Full picker option text: `INR (₹) — Indian Rupee · India`. */
export function currencyOptionLabel(def: CurrencyDefinition): string {
  return `${def.code} (${def.symbol}) — ${def.name} · ${def.region}`;
}
