export const api = {
  mode: "local", // Phase 2 ຈະປ່ຽນເປັນ "remote"

  async login(handle, password) {
    // Phase 1: Local auth | Phase 2: POST /auth/login
    throw new Error("Wire auth feature module here");
  },

  async fetchChannels(communityId) {
    // Phase 2: GET /communities/:id/channels
    return [];
  },

  async sendMessage(channelId, payload) {
    // Phase 2: POST /channels/:id/messages
    return payload;
  }
};