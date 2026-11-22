import { useContext } from 'react';
import type { AppServices } from './compositionRoot.ts';
import { ServicesContext } from './servicesContext.ts';

/**
 * Services provided by the composition root.
 * @throws {Error} When used outside `<ServicesContext>`.
 */
export function useServices(): AppServices {
  const services = useContext(ServicesContext);
  if (!services) throw new Error('useServices must be used inside <ServicesContext>');
  return services;
}
