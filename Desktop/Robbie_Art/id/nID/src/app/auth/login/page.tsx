"use client";

import React, { useState } from 'react';
import { User, Mail, Wallet } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { auth, googleProvider } from '@/lib/firebase';
import { signInWithEmailAndPassword, createUserWithEmailAndPassword, signInWithPopup } from 'firebase/auth';
import { useAppKit, useAppKitAccount } from '@reown/appkit/react';
import { useEffect } from 'react';

export default function AuthPage() {
    const router = useRouter();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');
    const { open } = useAppKit();
    const { address, isConnected } = useAppKitAccount();

    // When wallet connects, redirect to the app
    useEffect(() => {
        if (isConnected && address) {
            router.push('/');
        }
    }, [isConnected, address, router]);

    const handleContinue = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!email || !password) return;
        setIsLoading(true);
        setError('');
        
        try {
            // Attempt to sign in
            await signInWithEmailAndPassword(auth, email, password);
            router.push('/');
        } catch (err: any) {
            // If user not found or invalid credential, attempt to create account
            if (err.code === 'auth/invalid-credential' || err.code === 'auth/user-not-found') {
                try {
                    await createUserWithEmailAndPassword(auth, email, password);
                    router.push('/');
                } catch (createErr: any) {
                    setError(createErr.message.replace('Firebase: ', ''));
                }
            } else {
                setError(err.message.replace('Firebase: ', ''));
            }
        } finally {
            setIsLoading(false);
        }
    };

    const handleGoogleSignIn = async () => {
        setIsLoading(true);
        setError('');
        try {
            await signInWithPopup(auth, googleProvider);
            router.push('/');
        } catch (err: any) {
            setError(err.message.replace('Firebase: ', ''));
            setIsLoading(false);
        }
    };

    return (
        <div className="relative flex min-h-screen font-sans text-white items-center justify-center p-4 bg-black overflow-hidden" style={{ isolation: 'isolate', fontFamily: '-apple-system, BlinkMacSystemFont, Inter, "Segoe UI", Roboto, sans-serif' }}>
            <video 
              autoPlay 
              loop 
              muted 
              playsInline 
              className="absolute inset-0 w-full h-full object-cover z-0"
              src="/img/e9mrpbe9mrpbe9mr.mp4"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/40 to-black/90 pointer-events-none z-0"></div>

            <div className="w-full max-w-sm flex flex-col items-center relative z-10 p-8">

                <h1 className="text-3xl font-bold mb-8 text-center">Welcome back</h1>

                {/* Auth Form / Buttons */}
                <div className="w-full space-y-3">
                    <form onSubmit={handleContinue} className="space-y-3">
                        <div className="relative space-y-4">
                            <input
                                type="email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                placeholder="Email address"
                                disabled={isLoading}
                                className="w-full bg-white/5 border border-white/10 rounded-2xl py-4 px-5 text-white placeholder-gray-400 focus:outline-none focus:border-white/40 focus:ring-1 focus:ring-white/40 transition-colors"
                            />
                            <input
                                type="password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                placeholder="Password"
                                disabled={isLoading}
                                className="w-full bg-white/5 border border-white/10 rounded-2xl py-4 px-5 text-white placeholder-gray-400 focus:outline-none focus:border-white/40 focus:ring-1 focus:ring-white/40 transition-colors"
                            />
                        </div>

                        {error && (
                            <div className="text-red-500 text-sm text-center py-1">
                                {error}
                            </div>
                        )}

                        <button
                            type="submit"
                            disabled={isLoading}
                            className="w-full bg-white hover:bg-gray-200 text-black font-bold py-4 px-5 mt-2 rounded-[32px] transition-all flex justify-center items-center shadow-[0_0_20px_rgba(255,255,255,0.1)] outline-none"
                        >
                            {isLoading ? (
                                <div className="w-5 h-5 border-2 border-black/30 border-t-black rounded-full animate-spin"></div>
                            ) : (
                                "Continue"
                            )}
                        </button>
                    </form>

                    <div className="flex items-center space-x-2 my-6 opacity-60">
                        <div className="flex-1 h-px bg-white/20"></div>
                        <span className="text-white/50 text-xs font-semibold tracking-wider">OR</span>
                        <div className="flex-1 h-px bg-white/20"></div>
                    </div>

                    <div className="space-y-3">
                        <button 
                            onClick={handleGoogleSignIn}
                            disabled={isLoading}
                            className="w-full bg-transparent hover:bg-white/10 border border-white/20 text-white font-medium py-3.5 px-4 rounded-2xl transition-all flex items-center justify-center space-x-3 backdrop-blur-md"
                        >
                            <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24">
                                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                            </svg>
                            <span>Continue with Google</span>
                        </button>
                        <button className="w-full bg-transparent hover:bg-white/10 border border-white/20 text-white font-medium py-3.5 px-4 rounded-2xl transition-all flex items-center justify-center space-x-3 backdrop-blur-md">
                            <svg className="w-[18px] h-[18px]" viewBox="0 0 21 21">
                                <path fill="#f25022" d="M1 1h9v9H1z" />
                                <path fill="#00a4ef" d="M1 11h9v9H1z" />
                                <path fill="#7fba00" d="M11 1h9v9h-9z" />
                                <path fill="#ffb900" d="M11 11h9v9h-9z" />
                            </svg>
                            <span>Continue with Microsoft Account</span>
                        </button>
                        <button
                            onClick={() => open()}
                            disabled={isLoading}
                            className="w-full bg-transparent hover:bg-purple-500/20 border border-purple-500/40 text-white font-medium py-3.5 px-4 rounded-2xl transition-all flex items-center justify-center space-x-3 backdrop-blur-md"
                        >
                            <span>Continue with Wallet</span>
                        </button>
                    </div>
                </div>

                {/* Footer */}
                <div className="mt-8 text-center text-xs text-gray-400 space-y-2 max-w-xs leading-relaxed font-medium">
                    <p>
                        By continuing, you agree to our <a href="/p/terms-of-service" className="text-white hover:underline transition">Terms of Service</a> and <a href="/p/privacy-policy" className="text-white hover:underline transition">Privacy Policy</a>.
                    </p>
                </div>
            </div>
        </div>
    );
}
