<script setup lang="ts">
import { ExternalLink, ListChecks, RefreshCw } from 'lucide-vue-next';

useHead({ title: 'HomeNet Ready to open?' });

interface Facts {
  address: string;
  signIn: boolean;
  returnUrl: string;
  mainServer: boolean;
  email: string;
  phone: string;
  office: string;
  mailTo: string;
  homes: number;
  advisors: number;
  examples: number;
  family: { on: boolean; url: string; answers: boolean };
}

const { site, problem } = useHomeNet();
const facts = ref<Facts | null>(null);
const error = ref('');
const notice = ref('');
const loading = ref(false);
const sending = ref(false);

async function load() {
  loading.value = true;
  error.value = '';
  try {
    facts.value = await $fetch<Facts>('/api/homenet/ready');
  } catch (e) {
    error.value = problem(e);
  } finally {
    loading.value = false;
  }
}
onMounted(load);

async function sendTest() {
  sending.value = true;
  error.value = '';
  notice.value = '';
  try {
    const { sentTo } = await $fetch<{ sentTo: string }>('/api/homenet/ready', { method: 'POST' });
    notice.value = `Sent to ${sentTo}. Did it arrive? Look in the spam folder too.`;
  } catch (e) {
    error.value = problem(e);
  } finally {
    sending.value = false;
  }
}

interface Item { title: string; done: boolean; text: string; to?: string; go?: string; test?: boolean }

const items = computed<Item[]>(() => {
  const f = facts.value;
  if (!f) return [];
  const count = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
  const missing = [!f.email && 'an email address', !f.phone && 'a phone number', !f.office && 'an office address'].filter(Boolean);
  return [
    {
      title: 'Own web address with https',
      done: f.address.startsWith('https://'),
      text: f.address.startsWith('https://')
        ? `The site knows it is on ${f.address}.`
        : `The site now runs on ${f.address}. Run ./online.sh on your server; docs/go-live.md tells how.`,
    },
    {
      title: 'Members can sign in',
      done: f.signIn,
      text: f.signIn
        ? 'The keys of AUTHENTIC are filled in.'
        : `Ask AUTHENTIC for a client id and a client secret, and give them this return address: ${f.returnUrl}. Put both keys in the file .env on your server and run ./online.sh again.`,
    },
    {
      title: 'The main server answers',
      done: f.mainServer,
      text: f.mainServer
        ? 'The pages you make under Websites are shown on HomeNet.'
        : 'HomeNet cannot reach it, so your own pages and contact details are not shown. Is it running?',
    },
    {
      title: 'Contact details',
      done: !missing.length,
      text: missing.length
        ? `The contact page still misses ${missing.join(' and ')}.`
        : `${f.email} and ${f.phone} are on the contact page.`,
      to: '/sites/homenet/settings',
      go: 'Change contact details',
    },
    {
      title: 'An email when something waits',
      done: !!f.mailTo,
      text: f.mailTo
        ? `New requests, reports, homes and advisors are told to ${f.mailTo}, without names.`
        : 'You only see here that a visitor asks for a viewing or reports something. Fill in MAIL_HOST, MAIL_USER and MAIL_PASSWORD in the file .env on your server and run ./online.sh again to get an email.',
      test: !!f.mailTo,
    },
    {
      title: 'Real homes',
      done: f.homes > 0,
      text: f.homes
        ? `${count(f.homes, 'real home')} ${f.homes === 1 ? 'is' : 'are'} online.`
        : 'No real home is online yet. Every home needs a permit number.',
      to: '/homenet',
      go: 'Go to the homes',
    },
    {
      title: 'Real advisors',
      done: f.advisors > 0,
      text: f.advisors ? `${count(f.advisors, 'approved advisor')} on the site.` : 'No real advisor is approved yet.',
      to: '/homenet/agents',
      go: 'Go to the advisors',
    },
    {
      title: 'No more examples',
      done: f.examples === 0,
      text: f.examples
        ? `${count(f.examples, 'made-up home, advisor or article', 'made-up homes, advisors and articles')} left, with photos that are not yours. “Remove all examples” is on the page Properties.`
        : 'Everything on the site is real.',
      to: '/homenet',
      go: 'Remove them',
    },
    {
      title: 'Links at the bottom of the site',
      done: !f.family.on || f.family.answers,
      text: !f.family.on
        ? 'Only links to pages of HomeNet itself.'
        : f.family.answers
          ? `They also go to ${f.family.url}, which answers.`
          : `They also go to ${f.family.url}, which does not answer. Turn them off until it is online.`,
      to: '/homenet/site',
      go: 'Go to Look & Menu',
    },
  ];
});
const done = computed(() => items.value.filter((i) => i.done).length);
</script>

<template>
  <div class="cms-page">
    <div class="cms-head">
      <div>
        <h1 class="cms-title"><ListChecks :size="22" /> Ready to open?</h1>
        <p class="cms-desc">What HomeNet still needs before you tell everyone about it.</p>
      </div>
      <div class="cms-actions">
        <a :href="site" target="_blank" rel="noopener" class="btn btn-secondary"><ExternalLink :size="15" /> View HomeNet</a>
        <button type="button" class="btn btn-secondary" :disabled="loading" @click="load"><RefreshCw :size="15" /> {{ loading ? 'Checking…' : 'Check again' }}</button>
      </div>
    </div>
    <div v-if="error" class="cms-error" role="alert">{{ error }}</div>
    <div v-if="notice" class="cms-success" role="status">{{ notice }}</div>

    <template v-if="facts">
      <section class="cms-card">
        <h2 class="cms-card-title">{{ done === items.length ? 'Everything here is done' : `${done} of ${items.length} done` }}</h2>
        <ul>
          <li v-for="i in items" :key="i.title" class="cms-list-item rd-item">
            <span :class="['cms-badge', i.done ? 'published' : 'changed']">{{ i.done ? 'Done' : 'To do' }}</span>
            <div class="grow">
              <strong>{{ i.title }}</strong>
              <p class="cms-muted">{{ i.text }}</p>
            </div>
            <NuxtLink v-if="!i.done && i.to" :to="i.to" class="btn btn-secondary">{{ i.go }}</NuxtLink>
            <button v-if="i.test" type="button" class="btn btn-secondary" :disabled="sending" @click="sendTest">{{ sending ? 'Sending…' : 'Send a test email' }}</button>
          </li>
        </ul>
      </section>

      <section class="cms-card">
        <h2 class="cms-card-title">Only you can check this</h2>
        <ul class="rd-self">
          <li>Sign in as a member on your own phone, place a home with photos, and approve it here.</li>
          <li>Send an email to {{ facts.email || 'your contact address' }} from another address. Does it arrive?</li>
          <li>Read the terms of use and the privacy policy on the site, and let a lawyer in Dubai read them too. The company names at the bottom of every page have to be yours.</li>
          <li>Ask RERA which licence you need for what you do with HomeNet.</li>
          <li>Copy the file .env and the folder backups from your server to another safe place.</li>
        </ul>
      </section>
    </template>
  </div>
</template>

<style scoped>
.rd-item { align-items: flex-start; gap: 0.75rem; padding: 0.875rem 0; flex-wrap: wrap; }
.rd-item .cms-badge { min-width: 3.75rem; justify-content: center; }
.rd-item .grow { min-width: 14rem; }
.rd-item p { margin: 0.125rem 0 0; overflow-wrap: anywhere; }
.rd-self { display: grid; gap: 0.625rem; padding-left: 1.125rem; list-style: disc; font-size: 0.875rem; }
</style>
