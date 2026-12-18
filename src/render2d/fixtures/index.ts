// Loads every fixture look in this folder (see look.ts).
// import.meta.glob is resolved by Vite and Vitest.
import.meta.glob(['./*.ts', '!./index.ts', '!./look.ts', '!./*.test.ts'], { eager: true });

export { lookOf, type TileBox } from './look.ts';
