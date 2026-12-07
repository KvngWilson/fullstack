import { profileApi } from "@/api/endpoints/profile";

// Compatibility facade: transport behavior lives in the endpoint module.
export const profileService = {
  getProfile: profileApi.getProfile,
  updateProfile: profileApi.updateProfile,
  changePassword: profileApi.changePassword,
  deleteAccount: profileApi.deleteAccount,
  getAddresses: profileApi.getAddresses,
  addAddress: profileApi.addAddress,
  updateAddress: profileApi.updateAddress,
  deleteAddress: profileApi.deleteAddress,
  getSavedCards: profileApi.getSavedCards,
  addSavedCard: profileApi.addSavedCard,
  setPrimaryCard: profileApi.setPrimaryCard,
  deleteSavedCard: profileApi.deleteSavedCard,
};

export default profileService;
