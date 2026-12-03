import { createContext, useContext } from 'react';
import type { useAppData } from './useAppData';

type AppDataStore = ReturnType<typeof useAppData>;

/**
 * The single app-wide data store.
 * Pages like Measure must use this instead of calling useAppData() again,
 * otherwise they get a separate copy of the data and new jobs never reach
 * the main app (or the cloud).
 */
export const AppDataContext = createContext<AppDataStore | null>(null);

export function useAppDataStore(): AppDataStore {
  const store = useContext(AppDataContext);
  if (!store) throw new Error('AppDataProvider is missing around this page');
  return store;
}
