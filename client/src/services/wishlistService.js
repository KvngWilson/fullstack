import { wishlistApi } from "@/api/endpoints/wishlist";

// Compatibility facade: transport behavior lives in the endpoint module.
export const wishlistService = {
  getWishlist: wishlistApi.getWishlist,
  addToWishlist: wishlistApi.addToWishlist,
  removeFromWishlist: wishlistApi.removeFromWishlist,
  checkInWishlist: wishlistApi.checkInWishlist,
  clearWishlist: wishlistApi.clearWishlist,
};

export default wishlistService;
