// Loads every mechanic file in this folder. Each file calls register() when it
// loads, so adding a mechanic means adding a file here and editing nothing else.
// import.meta.glob is resolved by Vite and Vitest; run tools through them.
import.meta.glob(['./*.ts', '!./index.ts', '!./*.test.ts'], { eager: true });
