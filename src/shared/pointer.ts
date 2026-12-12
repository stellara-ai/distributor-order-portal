/**
 * Whether the device has a mouse or trackpad (`(pointer: fine)`, the stylesheet's `pointer-fine:`), read
 * once: a device does not change its kind of pointer while the app is open. With one, a number is typed
 * straight into its field, and the on-screen number pad stays hidden; on a touch screen the pad types it.
 */
export const typesIn = Boolean(globalThis.matchMedia?.('(pointer: fine)').matches)
