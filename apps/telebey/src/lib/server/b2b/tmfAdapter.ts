import type { GlobalCatalogProduct } from '../global/catalogEngine';
import type { PartnerOrderRecord } from '../global/partnerEngine';

/**
 * TM Forum Open API Standards Adapter (Apache-2.0 Specification Compatibility — Next Level 05 Section 6).
 * Thin mapping layer over Telebey's existing catalog, partner ordering, and inventory modules:
 * - TMF620 Product Catalog Management (ProductOffering)
 * - TMF622 Product Ordering Management (ProductOrder)
 * - TMF637 Product Inventory Management (Product)
 */

export function toTmf620ProductOffering(product: GlobalCatalogProduct, baseUrl: string) {
  return {
    id: product.id,
    href: `${baseUrl}/api/v1/tmf/productCatalogManagement/v4/productOffering?id=${encodeURIComponent(product.id)}`,
    name: product.name,
    description: product.description,
    lifecycleStatus: product.isActive ? 'Active' : 'Retired',
    isBundle: false,
    isSellable: product.isActive,
    '@type': 'ProductOffering',
    category: product.categories.map((c) => ({ id: c, name: c, '@type': 'CategoryRef' })),
    place: product.countries.map((c) => ({ id: c, name: c, '@type': 'PlaceRef' })),
    productOfferingPrice: [
      {
        id: `${product.id}_${product.pricing.market}_${product.pricing.tier}`,
        name: `${product.pricing.market} ${product.pricing.tier} price`,
        priceType: product.kind === 'topup' ? 'oneTime' : 'recurringOrPrepaid',
        price: {
          unit: product.pricing.currency,
          value: Number((product.pricing.totalLocalMinor / 100).toFixed(2))
        },
        tax: [
          {
            taxCategory: 'VAT',
            taxRate: product.pricing.vatRatePct,
            taxAmount: {
              unit: product.pricing.currency,
              value: Number((product.pricing.taxLocalMinor / 100).toFixed(2))
            }
          }
        ],
        '@type': 'ProductOfferingPrice'
      }
    ],
    productSpecification: {
      id: product.code,
      name: product.dataLabel,
      validityDays: product.validityDays,
      networkOperators: product.networkOperators
    }
  };
}

export function toTmf622ProductOrder(order: PartnerOrderRecord, baseUrl: string) {
  return {
    id: order.id,
    href: `${baseUrl}/api/v1/tmf/productOrderingManagement/v4/productOrder?id=${encodeURIComponent(order.id)}`,
    externalId: order.externalRef || undefined,
    orderDate: order.createdAt,
    state: order.status === 'provisioned' ? 'completed' : order.status === 'failed' ? 'failed' : 'inProgress',
    '@type': 'ProductOrder',
    orderTotalPrice: [
      {
        priceType: 'oneTime',
        price: {
          taxIncludedAmount: {
            unit: order.currency,
            value: Number((order.totalMinor / 100).toFixed(2))
          }
        }
      }
    ],
    productOrderItem: [
      {
        id: '1',
        action: 'add',
        quantity: order.quantity,
        state: order.status === 'provisioned' ? 'completed' : 'inProgress',
        productOffering: { id: order.planId },
        product: {
          productSerialNumber: order.iccid,
          productCharacteristic: [
            { name: 'iccid', value: order.iccid },
            { name: 'lpaActivationCode', value: order.activationCode },
            { name: 'market', value: order.market }
          ]
        }
      }
    ]
  };
}

export function toTmf637ProductInventory(order: PartnerOrderRecord, baseUrl: string) {
  return {
    id: order.id,
    href: `${baseUrl}/api/v1/tmf/productInventory/v4/product?id=${encodeURIComponent(order.id)}`,
    name: `Telebey eSIM (${order.market})`,
    status: order.status === 'provisioned' ? 'active' : 'created',
    startDate: order.createdAt,
    productSerialNumber: order.iccid,
    '@type': 'Product',
    productOffering: { id: order.planId },
    productCharacteristic: [
      { name: 'iccid', value: order.iccid },
      { name: 'lpaActivationCode', value: order.activationCode },
      { name: 'market', value: order.market }
    ]
  };
}
