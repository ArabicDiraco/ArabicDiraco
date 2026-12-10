import type { ResolvedProduct } from '@arabicdiraco/sdk';

declare global {
  namespace App {
    interface Locals {
      /** The live product behind this request's host, found in the product registry. */
      product: ResolvedProduct;
      lang: 'en' | 'ar';
    }
  }
}

export {};
