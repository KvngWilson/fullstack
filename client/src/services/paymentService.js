import { paymentsApi } from "@/api/endpoints/payments";

// Compatibility facade: transport behavior lives in the endpoint module.
export const paymentsService = {
  createPayment: paymentsApi.createPayment,
  listPayments: paymentsApi.listPayments,
  verifyPaymentStatus: paymentsApi.verifyPaymentStatus,
  getPaymentById: paymentsApi.getPaymentById,
  getLatestPaymentForOrder: paymentsApi.getLatestPaymentForOrder,
};

export default paymentsService;
