import { draftMode } from 'next/headers'
import { redirect } from 'next/navigation'

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const secret = searchParams.get('secret')
  const slug = searchParams.get('slug')
  const collection = searchParams.get('collection')

  if (secret !== process.env.PAYLOAD_PREVIEW_SECRET) {
    return new Response('Invalid token', { status: 401 })
  }

  (await draftMode()).enable()

  if (collection === 'pages') {
    redirect(`/p/${slug}`)
  }

  if (collection === 'posts') {
    redirect(`/p/research/${slug}`)
  }

  redirect('/')
}
