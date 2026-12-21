/**
 * Diraco Pay addition. Node globals the WDK dependency graph (bitcoinjs-lib, TronWeb) expects at
 * module load, installed before any WDK module evaluates (ES imports run in order, and this is the
 * worker's first import). In the browser `buffer` is the npm polyfill (see vite.config.ts); on
 * Node it is the built-in, so this is a no-op there.
 */
import { Buffer } from "buffer";

const g = globalThis as { Buffer?: unknown; global?: unknown };
g.Buffer ??= Buffer;
g.global ??= globalThis;
