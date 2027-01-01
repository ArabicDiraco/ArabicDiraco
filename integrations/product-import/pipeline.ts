/**
 * Telebey 12-Stage Product Import Pipeline Entry Point
 *
 * SOURCE CONNECTOR -> DATA EXTRACTION -> DATA NORMALIZATION -> PRODUCT MATCHING
 * -> GTIN / MPN VALIDATION -> IMAGE DOWNLOAD -> IMAGE LICENSE VALIDATION
 * -> SPECIFICATION ENRICHMENT -> SKU GENERATION -> DATABASE IMPORT
 * -> ADMIN REVIEW -> PRODUCT PUBLICATION
 */

export { validateGtin, extractGtinSet, computeGs1CheckDigit } from '../gs1/gtin';
export { fetchIcecatProduct, testIcecatConnection } from '../icecat/client';
export { searchTechSpecs, testTechSpecsConnection, techSpecsConfigured } from '../techspecs/client';
export { parseSupplierFeed } from '../suppliers/feedConnector';
export { downloadAndOptimizeImage } from '../media/mediaPipeline';
export { generateTelebeySku, brandToCode, modelToCode, storageToCode, colorToCode } from './sku';
