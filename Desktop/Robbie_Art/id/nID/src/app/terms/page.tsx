import React from 'react';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import type { Metadata } from 'next';
import Image from 'next/image';

export const metadata: Metadata = {
    title: 'Terms of Service',
};

export default function TermsOfService() {
    return (
        <div className="min-h-screen bg-gray-50 dark:bg-zinc-950 font-sans text-zinc-900 dark:text-gray-100 p-6 md:p-12 selection:bg-purple-500/30">
            <div className="max-w-3xl mx-auto">
                <nav className="mb-12 flex items-center justify-between">
                    <Link href="/" className="flex items-center text-gray-500 hover:text-purple-600 transition-colors">
                        <ArrowLeft className="mr-2" size={20} />
                        <span className="font-medium">Back to app</span>
                    </Link>
                    <div className="flex items-center space-x-2">
                        <Image src="/img/219251487.png" alt="Neuriy" width={32} height={32} className="rounded-lg" />
                        <span className="font-bold tracking-tight">Neuriy</span>
                    </div>
                </nav>

                <div className="prose prose-purple dark:prose-invert max-w-none">
                    <h1 className="text-4xl font-extrabold tracking-tight mb-2">Terms of Service</h1>
                    <p className="text-gray-500 dark:text-gray-400 mb-4">Ready for Production</p>
                    <p className="text-gray-500 dark:text-gray-400 mb-8">
                        The full Terms of Service are available at{' '}
                        <a href="https://neuriy.com/p/terms-of-service" target="_blank" rel="noopener noreferrer" className="text-purple-600 hover:underline">
                            neuriy.com/p/terms-of-service
                        </a>
                    </p>

                    <div className="space-y-8">
                        <section>
                            <h2 className="text-2xl font-bold mb-4">1. Acceptance of Terms</h2>
                            <p className="leading-relaxed text-zinc-700 dark:text-gray-300">
                                By accessing or utilizing the Neuriy platform, you agree to comply with and be bound by these unified Terms of Service. If you do not agree to these terms, you may not access our interactive 3D computing platform.
                            </p>
                        </section>

                        <section>
                            <h2 className="text-2xl font-bold mb-4">2. Usage Limits &amp; Authentication</h2>
                            <p className="leading-relaxed text-zinc-700 dark:text-gray-300">
                                Neuriy utilizes a frictionless &quot;Anonymous Quota&quot; system for unauthenticated visitors. Visitors operate on a strict query ceiling (presently 5 AI prompts). Exceeding this quota mandates the creation of an official account to prevent automated abuse and secure your persistent context history.
                            </p>
                        </section>

                        <section>
                            <h2 className="text-2xl font-bold mb-4">3. Custom Tool Installations</h2>
                            <p className="leading-relaxed text-zinc-700 dark:text-gray-300">
                                The Neuriy Extension Protocol allows the sideloading of React and JavaScript native mini-applications directly into the chat bubble interface (via the Chat Tool Installer). You are strictly prohibited from loading malicious external URLs or intentionally looping UI processes that destabilize the core client frame.
                            </p>
                        </section>
                    </div>
                </div>
            </div>
        </div>
    );
}
