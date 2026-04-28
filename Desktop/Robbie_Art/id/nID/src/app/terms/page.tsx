import { redirect } from 'next/navigation';

export default function TermsOfService() {
    // Automatically redirect users to the main terms of service page
    redirect('https://neuriy.com/p/terms-of-service');
}
