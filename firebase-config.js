/* ============================================================
   Khayal — firebase-config.js (Run 40)
   PUBLIC Firebase web-app values ONLY (they identify the project;
   they are NOT secrets and cannot read data by themselves).

   WHERE TO GET THEM (exact steps in
   "NO PUBLISH - FIREBASE PUSH SETUP (Run 40).md"):
   - apiKey / authDomain / projectId / messagingSenderId / appId:
       Firebase console → Project settings → General →
       "Your apps" → Web app → SDK setup and configuration.
   - FIREBASE_VAPID_KEY:
       Firebase console → Project settings → Cloud Messaging →
       Web Push certificates → copy the key pair value.

   The Firebase SERVICE ACCOUNT (private key) must NEVER be placed
   here — it goes to Supabase Secrets (FIREBASE_SERVICE_ACCOUNT) for
   the push-worker Edge Function only.

   Empty values = push features stay disabled with a clear admin
   message; nothing else on the site changes.
   Written against `self` so the SAME file works in the page
   (self === window) and inside sw.js via importScripts.
   ============================================================ */
self.FIREBASE_CONFIG = {
  apiKey: 'AIzaSyCxeRL20XBVpcp98nrVSPtAQ2yQaPiobWI',
  authDomain: 'khayal-shop-eg.firebaseapp.com',
  projectId: 'khayal-shop-eg',
  messagingSenderId: '358311872161',
  appId: '1:358311872161:web:06ba55faf5222267f8d2e0'
};
self.FIREBASE_VAPID_KEY = 'BHoI0RFG9pdTv61kC8VvAWuSYw-jQYBMdRwwJxlriz0CAc7yVF2zxFv3w89wuX4LEnj1z6F7HcJJVZQpx3qZcSI';

