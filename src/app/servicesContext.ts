import { createContext } from 'react';
import type { AppServices } from './compositionRoot.ts';

/** React context through which components receive their services (Dependency Injection). */
export const ServicesContext = createContext<AppServices | null>(null);
