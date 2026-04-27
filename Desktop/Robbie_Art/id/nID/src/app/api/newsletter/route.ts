import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

export async function POST(req: Request) {
  try {
    const { email } = await req.json();

    if (!email) {
      return NextResponse.json({ error: 'Email is required' }, { status: 400 });
    }

    // Path to the tmp file in the root workspace
    // Since this runs in neuriy-frontend, going up one dir gets to root
    const tmpFilePath = path.join(process.cwd(), '..', 'newsletter_tmp.txt');

    const mockEmailContent = `
=============================================
NEW SUBSCRIBER
Time: ${new Date().toISOString()}
To: ${email}
From: hello@Neuriy.com

Subject: Nice to meet you!

Dear Subscriber,

Thank you for your interest in Neuriy! We're excited to have you join our newsletter. Expect to hear from us soon with the latest updates on intelligent space design.

Best,
The Neuriy Team
=============================================
`;

    fs.appendFileSync(tmpFilePath, mockEmailContent);

    return NextResponse.json({ success: true, message: 'Subscribed successfully' }, { status: 200 });
  } catch (error) {
    console.error('Newsletter error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
