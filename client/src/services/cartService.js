import { cartApi } from "@/api/endpoints/cart";

// Compatibility facade: transport behavior lives in the endpoint module.
export const cartService = {
  getCart: cartApi.getCart,
  addToCart: cartApi.addToCart,
  updateCartItem: cartApi.updateCartItem,
  removeFromCart: cartApi.removeFromCart,
  clearCart: cartApi.clearCart,
  getCartCount: cartApi.getCartCount,
};

export default cartService;
