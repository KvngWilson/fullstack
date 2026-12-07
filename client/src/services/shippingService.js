import { shippingApi } from "@/api/endpoints/shipping";

// Compatibility facade: transport behavior lives in the endpoint module.
export const shippingService = {
  calculateShippingRates: shippingApi.calculateShippingRates,
  getCheckoutShippingRates: shippingApi.getCheckoutShippingRates,
};

export default shippingService;
