export const services = new Map();
export function bootUtility(name, options) {
  services.set(name, options);
}
