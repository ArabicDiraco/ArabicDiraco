/** What the iPhone app shows. Administrators edit one document; the app reads it through the website. */

type Requester = <T>(path: string, init?: RequestInit) => Promise<T>;

export interface MobileAppItem {
  key: string;
  label: string;
  visible: boolean;
}

export interface MobileAppTile {
  id: string;
  label: string;
  arabic?: string | null;
  sticker: string;
  /** A path of the website (/tv) or an https address. */
  href: string;
  visible: boolean;
  /** The heading it stands under; empty lets the app choose. */
  group?: 'finance' | 'entertainment' | 'reading' | 'communication' | 'lifestyle' | null;
  /** A short line under the name. */
  text?: string | null;
  textArabic?: string | null;
}

export interface MobileAppFeatures {
  login: boolean;
  radio: boolean;
  podcasts: boolean;
  stocks: boolean;
  crypto: boolean;
  stickers: boolean;
  wallet: boolean;
  outsideNews: boolean;
}

export interface MobileAppDocument {
  tabs: MobileAppItem[];
  sections: MobileAppItem[];
  tiles: MobileAppTile[];
  features: MobileAppFeatures;
  topStorySlug?: string | null;
  notice: { visible: boolean; text: string; href?: string | null };
  maintenance: { on: boolean; message: string };
  accentColor: string;
  minimumVersion?: string | null;
  updateUrl?: string | null;
  /** Diraco Pay in the App Store; empty shows "Coming soon". */
  payAppUrl?: string | null;
}

export interface MobileAppAdmin {
  document: MobileAppDocument;
  /** Send it back when saving; a save based on an older revision is refused (409 REVISION_CHANGED). */
  revision: number;
  isDefault: boolean;
  defaultDocument: MobileAppDocument;
  stickers: string[];
  updatedAtUtc?: string | null;
  updatedBy?: string | null;
  canEdit: boolean;
}

export class MobileAppApi {
  constructor(private readonly request: Requester) {}

  /** The settings and whether the user may change them (needs mobile.app). */
  get() { return this.request<MobileAppAdmin>("/api/v1/mobile-app"); }
  /** Replaces the whole document. */
  update(document: MobileAppDocument, revision: number) {
    return this.request<MobileAppAdmin>("/api/v1/mobile-app", { method: "PUT", body: JSON.stringify({ document, revision }) });
  }
}
