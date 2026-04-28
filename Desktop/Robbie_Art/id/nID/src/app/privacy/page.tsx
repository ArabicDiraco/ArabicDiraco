import { redirect } from 'next/navigation';

export default function PrivacyPolicy() {
    // Automatically redirect users to the main privacy policy page
    redirect('https://neuriy.com/p/privacy-policy');
}
