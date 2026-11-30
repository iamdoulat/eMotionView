import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';

// Provide safe fallback values for static build / prerendering if env vars are missing or empty
const rawApiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim();
const isApiKeyValid = typeof rawApiKey === 'string' && rawApiKey.length > 0 && !rawApiKey.includes('undefined');

const firebaseConfig = {
  apiKey: isApiKeyValid ? rawApiKey : 'AIzaSyDummyBuildFallbackKey123456789012345',
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || 'emotionview.firebaseapp.com',
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'emotionview',
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || 'emotionview.appspot.com',
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || '1234567890',
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || '1:1234567890:web:dummyappid',
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID || 'G-DUMMYMEASURE',
};

let app: FirebaseApp;
if (!getApps().length) {
  try {
    app = initializeApp(firebaseConfig);
  } catch {
    app = initializeApp({
      apiKey: 'AIzaSyDummyBuildFallbackKey123456789012345',
      authDomain: 'emotionview.firebaseapp.com',
      projectId: 'emotionview',
    });
  }
} else {
  app = getApp();
}

let auth: Auth;
try {
  auth = getAuth(app);
} catch (error) {
  console.warn('[Firebase] Warning: Failed to initialize Firebase Auth with default app:', error);
  try {
    const fallbackApp = !getApps().some((a) => a.name === '[BUILD_FALLBACK]')
      ? initializeApp(
          {
            apiKey: 'AIzaSyDummyBuildFallbackKey123456789012345',
            authDomain: 'emotionview.firebaseapp.com',
            projectId: 'emotionview',
          },
          '[BUILD_FALLBACK]'
        )
      : getApp('[BUILD_FALLBACK]');
    auth = getAuth(fallbackApp);
  } catch {
    auth = {} as Auth;
  }
}

export { app, auth };
