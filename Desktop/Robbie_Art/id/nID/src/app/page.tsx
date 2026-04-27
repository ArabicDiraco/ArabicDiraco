"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "@/lib/firebase";

export default function Home() {
  const router = useRouter();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        // If logged in, redirect to external URL
        window.location.href = "https://chat.neuriy.com";
      } else {
        // If not logged in, redirect to login page
        router.push("/auth/login");
      }
    });

    return () => unsubscribe();
  }, [router]);

  return (
    <main className="min-h-screen flex items-center justify-center bg-black">
      <div className="w-6 h-6 border-2 border-white/20 border-t-white rounded-full animate-spin"></div>
    </main>
  );
}
