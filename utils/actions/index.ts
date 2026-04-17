"use server";

// Legacy Supabase actions have been replaced by NextAuth.js
// If you need server-side operations that require authentication,
// use the session token in your fetch headers.

export const logout = async () => {
  // This is now handled on the client-side via next-auth/react signOut()
  // This skeleton remains to prevent immediate breakages until components are updated.
};
