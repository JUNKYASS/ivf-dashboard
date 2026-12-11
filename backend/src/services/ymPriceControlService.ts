import axios, { isAxiosError } from 'axios';
import { YM_API_BASE_URL } from '../constants';
import type { StoreId } from '../stores/registry';
import { assemblePriceControl, type PriceControlResponse, type RawPriceItem } from './priceControlService';
import { fetchYmBusinessId, ymHeaders } from './ymApiUtils';

const PAGE_LIMIT = 200;
const MAX_PAGES = 100;

type YmOfferPrice = {
  offerId?: string;
  price?: {
    value?: number;
    minimumForBestseller?: number;
  };
};

type YmPricesPage = {
  result?: {
    offers?: YmOfferPrice[];
    paging?: { nextPageToken?: string };
  };
  errors?: { message?: string }[];
};

export type YmPricedOffer = {
  offerId: string;
  price: number;
  minPrice: number;
};

function formatYmError(error: unknown): string {
  if (!isAxiosError(error)) {
    return error instanceof Error ? error.message : 'Не удалось получить цены Яндекс Маркета';
  }
  const status = error.response?.status;
  if (status === 401 || status === 403) {
    return 'Яндекс Маркет: токен не принят. Нужен доступ к ценам';
  }
  if (status === 429) {
    return 'Яндекс Маркет: превышен лимит запросов. Повторите через несколько минут';
  }
  const body = error.response?.data as { errors?: { message?: string }[] } | undefined;
  return body?.errors?.[0]?.message || 'Не удалось получить цены Яндекс Маркета';
}

async function fetchPricePage(apiToken: string, businessId: number, pageToken?: string): Promise<YmPricesPage> {
  try {
    const response = await axios.post<YmPricesPage>(
      `${YM_API_BASE_URL}/v2/businesses/${businessId}/offer-prices`,
      {},
      {
        headers: ymHeaders(apiToken),
        params: {
          limit: PAGE_LIMIT,
          ...(pageToken ? { pageToken } : {}),
        },
        timeout: 60_000,
      },
    );
    return response.data;
  } catch (error) {
    throw new Error(formatYmError(error));
  }
}

export async function fetchYmCabinetPrices(apiToken: string, businessId: number): Promise<YmPricedOffer[]> {
  const offers: YmPricedOffer[] = [];
  const seen = new Set<string>();
  let pageToken: string | undefined;

  for (let page = 0; page < MAX_PAGES; page += 1) {
    const data = await fetchPricePage(apiToken, businessId, pageToken);
    if (data.errors?.[0]?.message) {
      throw new Error(data.errors[0].message);
    }
    for (const offer of data.result?.offers ?? []) {
      const offerId = offer.offerId?.trim();
      if (!offerId || seen.has(offerId)) continue;
      seen.add(offerId);
      offers.push({
        offerId,
        price: offer.price?.value ?? 0,
        minPrice: offer.price?.minimumForBestseller ?? 0,
      });
    }
    pageToken = data.result?.paging?.nextPageToken;
    if (!pageToken) return offers;
  }

  throw new Error('Яндекс Маркет вернул слишком много страниц цен. Анализ остановлен.');
}

export function ymOffersToPriceItems(offerIds: string[], prices: Map<string, YmPricedOffer>): RawPriceItem[] {
  return offerIds.map((offerId) => {
    const price = prices.get(offerId);
    return {
      offer_id: offerId,
      price: {
        price: price?.price ?? 0,
        min_price: price?.minPrice ?? 0,
      },
    };
  });
}

export async function analyzeYmPrices(storeId: StoreId, apiToken: string): Promise<PriceControlResponse> {
  const businessId = await fetchYmBusinessId(apiToken);
  const offers = await fetchYmCabinetPrices(apiToken, businessId);
  const prices = new Map(offers.map((offer) => [offer.offerId, offer]));
  return assemblePriceControl(
    storeId,
    ymOffersToPriceItems(offers.map((offer) => offer.offerId), prices),
    new Date().toISOString(),
    'ym',
  );
}
