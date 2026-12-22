import { browser } from '$app/environment';
import { derived, writable } from 'svelte/store';

export interface CartItem {
  id: string;
  productName: string;
  variantName: string;
  unitPrice: number; // cents
  quantity: number;
  image?: string;
}

export interface WishlistItem {
  id: string;
  productName: string;
  variantName: string;
  unitPrice: number; // cents
  image?: string;
}

export interface TelebeyOrder {
  id: string;
  createdAt: string;
  items: CartItem[];
  total: number;
  status: 'Confirmed' | 'Active';
}

function loadJson<T>(key: string, fallback: T): T {
  if (!browser) return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function persist<T>(key: string, value: T) {
  if (!browser) return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

const CART_KEY = 'telebey_cart_v1';
const WISHLIST_KEY = 'telebey_wishlist_v1';
const ORDERS_KEY = 'telebey_orders_v1';

function createCartStore() {
  const { subscribe, set, update } = writable<CartItem[]>(loadJson<CartItem[]>(CART_KEY, []));

  return {
    subscribe,
    add(item: Omit<CartItem, 'quantity'>, qty = 1) {
      update((items) => {
        const idx = items.findIndex((i) => i.id === item.id);
        const next =
          idx >= 0
            ? items.map((i, n) => (n === idx ? { ...i, quantity: i.quantity + qty } : i))
            : [...items, { ...item, quantity: qty }];
        persist(CART_KEY, next);
        return next;
      });
    },
    setQuantity(id: string, quantity: number) {
      update((items) => {
        const next = items.map((i) => (i.id === id ? { ...i, quantity: Math.max(1, quantity) } : i));
        persist(CART_KEY, next);
        return next;
      });
    },
    remove(id: string) {
      update((items) => {
        const next = items.filter((i) => i.id !== id);
        persist(CART_KEY, next);
        return next;
      });
    },
    clear() {
      set([]);
      persist(CART_KEY, []);
    }
  };
}

function createWishlistStore() {
  const { subscribe, update } = writable<WishlistItem[]>(loadJson<WishlistItem[]>(WISHLIST_KEY, []));

  return {
    subscribe,
    toggle(item: WishlistItem): boolean {
      let added = false;
      update((items) => {
        const exists = items.some((i) => i.id === item.id);
        const next = exists ? items.filter((i) => i.id !== item.id) : [...items, item];
        added = !exists;
        persist(WISHLIST_KEY, next);
        return next;
      });
      return added;
    },
    remove(id: string) {
      update((items) => {
        const next = items.filter((i) => i.id !== id);
        persist(WISHLIST_KEY, next);
        return next;
      });
    }
  };
}

function createOrdersStore() {
  const { subscribe, update } = writable<TelebeyOrder[]>(loadJson<TelebeyOrder[]>(ORDERS_KEY, []));

  return {
    subscribe,
    place(items: CartItem[]): TelebeyOrder {
      const order: TelebeyOrder = {
        id: `TB-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
        createdAt: new Date().toISOString(),
        items,
        total: items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0),
        status: 'Confirmed'
      };
      update((list) => {
        const next = [order, ...list];
        persist(ORDERS_KEY, next);
        return next;
      });
      return order;
    }
  };
}

export const cart = createCartStore();
export const wishlist = createWishlistStore();
export const orders = createOrdersStore();

export const cartCount = derived(cart, ($items) => $items.reduce((sum, i) => sum + i.quantity, 0));
export const cartTotal = derived(cart, ($items) => $items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0));
export const wishlistCount = derived(wishlist, ($items) => $items.length);
