import { initializeApp, getApps, getApp } from "firebase/app";
import { getAuth, GoogleAuthProvider } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyB-wfqzVbPcT5Bf1JvJNGKA3j8K6BPyMhw",
  authDomain: "robbieart-com.firebaseapp.com",
  projectId: "robbieart-com",
  storageBucket: "robbieart-com.firebasestorage.app",
  messagingSenderId: "762094443577",
  appId: "1:762094443577:web:bb725c4d3c8b5c943c41e8",
  measurementId: "G-K9YYD5CMS7"
};

// Initialize Firebase only once to prevent Next.js hot-reload issues
const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const googleProvider = new GoogleAuthProvider();

export { app, auth, db, googleProvider };
