<script setup lang="ts">
import type { SiteBlock, SiteBlockItem } from '@arabicdiraco/sdk';
import { siteCollections } from '~/composables/useSiteCollections';

/** Ordered content blocks of a page. Each block type shows only the fields it uses. */
const blocks = defineModel<SiteBlock[]>({ required: true });

type Field = 'heading' | 'intro' | 'body' | 'imageUrl' | 'button' | 'link' | 'collection' | 'emptyText' | 'items' | 'contactItems';

const blockTypes: { type: string; label: string; help: string; fields: Field[] }[] = [
  { type: 'text', label: 'Text', help: 'A heading with paragraphs. Leave a blank line between paragraphs; start lines with "- " for a list.', fields: ['heading', 'body'] },
  { type: 'split', label: 'Text with image', help: 'Text on the left, optional image on the right, with a text link.', fields: ['heading', 'body', 'imageUrl', 'link'] },
  { type: 'cards', label: 'Cards', help: 'A row of cards with an icon, title, text and optional link.', fields: ['heading', 'intro', 'items'] },
  { type: 'collection', label: 'Collection list', help: 'Shows items from a collection (divisions, portfolio, leadership, news …). Hidden when empty, unless an intro or empty text is set.', fields: ['heading', 'intro', 'collection', 'emptyText', 'link'] },
  { type: 'notice', label: 'Notice', help: 'Highlighted statement, e.g. regulatory information.', fields: ['heading', 'body'] },
  { type: 'cta', label: 'Call to action', help: 'Heading, sentence, one button and a text link.', fields: ['heading', 'body', 'button', 'link'] },
  { type: 'contacts', label: 'Enquiry types', help: 'Contact cards. An empty email or phone uses the site\'s general contact details.', fields: ['heading', 'intro', 'contactItems'] },
  { type: 'contactDetails', label: 'Company contact details', help: 'Shows the company name, address, email and phone from the site settings.', fields: ['heading', 'emptyText'] },
  { type: 'hero', label: 'Homepage header', help: 'Buttons and optional image of the homepage header. Its headline, label and text are the page title, kicker and summary. Without an image the DIRACO globe artwork is shown.', fields: ['imageUrl', 'button', 'link'] }
];

const icons = ['building', 'chart', 'shield', 'globe', 'compass', 'clock', 'scale', 'handshake', 'check', 'document', 'leaf', 'news', 'users', 'user', 'mail', 'phone', 'pin'];
const layouts = [
  { value: 'cards', label: 'Cards' },
  { value: 'rows', label: 'Rows' },
  { value: 'list', label: 'Compact list' },
  { value: 'people', label: 'People (portraits)' },
  { value: 'news', label: 'News list' },
  { value: 'showcase', label: 'Showcase (large coloured tiles)' }
];

const openIndex = ref<number | null>(null);

function info(type: string) {
  return blockTypes.find((b) => b.type === type) ?? { type, label: type, help: '', fields: ['heading', 'body'] as Field[] };
}

function has(block: SiteBlock, field: Field) {
  return info(block.type).fields.includes(field);
}

const newType = ref('text');

function add() {
  const block: SiteBlock = { type: newType.value };
  if (newType.value === 'collection') {
    block.collection = 'divisions';
    block.layout = 'cards';
  }
  if (newType.value === 'cards' || newType.value === 'contacts') block.items = [];
  blocks.value = [...blocks.value, block];
  openIndex.value = blocks.value.length - 1;
}

function move(index: number, delta: number) {
  const next = [...blocks.value];
  const [item] = next.splice(index, 1);
  next.splice(index + delta, 0, item!);
  blocks.value = next;
  openIndex.value = index + delta;
}

function remove(index: number) {
  if (!confirm('Remove this block?')) return;
  blocks.value = blocks.value.filter((_, i) => i !== index);
  openIndex.value = null;
}

function addItem(block: SiteBlock) {
  block.items = [...(block.items ?? []), { title: '', text: '', icon: block.type === 'contacts' ? 'mail' : 'globe' } as SiteBlockItem];
}

function removeItem(block: SiteBlock, index: number) {
  block.items = (block.items ?? []).filter((_, i) => i !== index);
}

function moveItem(block: SiteBlock, index: number, delta: number) {
  const next = [...(block.items ?? [])];
  const [item] = next.splice(index, 1);
  next.splice(index + delta, 0, item!);
  block.items = next;
}

function setLimit(block: SiteBlock, value: string) {
  const n = Number(value);
  if (n > 0) block.limit = n;
  else delete block.limit;
}
</script>

<template>
  <div class="site-list">
    <p v-if="!blocks.length" class="site-muted">This page has no blocks yet.</p>

    <div v-for="(block, index) in blocks" :key="index" class="site-block">
      <div class="site-block-head">
        <strong>{{ info(block.type).label }}</strong>
        <span class="site-muted">{{ block.heading || block.collection || '' }}</span>
        <button type="button" class="site-icon-btn" :disabled="index === 0" title="Move up" @click="move(index, -1)">↑</button>
        <button type="button" class="site-icon-btn" :disabled="index === blocks.length - 1" title="Move down" @click="move(index, 1)">↓</button>
        <button type="button" class="btn btn-secondary" @click="openIndex = openIndex === index ? null : index">
          {{ openIndex === index ? 'Close' : 'Edit' }}
        </button>
        <button type="button" class="site-icon-btn" title="Remove block" @click="remove(index)">✕</button>
      </div>

      <div v-if="openIndex === index" class="site-block-body">
        <p class="site-hint">{{ info(block.type).help }}</p>

        <div v-if="has(block, 'heading')" class="site-field">
          <label class="site-label" :for="`b${index}-heading`">Heading</label>
          <input :id="`b${index}-heading`" v-model="block.heading" class="form-input" />
        </div>
        <div v-if="has(block, 'intro')" class="site-field">
          <label class="site-label" :for="`b${index}-intro`">Intro sentence</label>
          <input :id="`b${index}-intro`" v-model="block.intro" class="form-input" />
        </div>
        <div v-if="has(block, 'body')" class="site-field">
          <label class="site-label" :for="`b${index}-body`">Text</label>
          <textarea :id="`b${index}-body`" v-model="block.body" class="form-input" rows="6"></textarea>
        </div>
        <SitesImageField v-if="has(block, 'imageUrl')" :id="`b${index}-image`" v-model="block.imageUrl" label="Image (optional)" />

        <template v-if="has(block, 'collection')">
          <div class="site-row">
            <div class="site-field">
              <label class="site-label" :for="`b${index}-collection`">Collection</label>
              <select :id="`b${index}-collection`" v-model="block.collection" class="form-input">
                <option v-for="c in siteCollections" :key="c.key" :value="c.key">{{ c.label }}</option>
              </select>
            </div>
            <div class="site-field">
              <label class="site-label" :for="`b${index}-layout`">Layout</label>
              <select :id="`b${index}-layout`" v-model="block.layout" class="form-input">
                <option v-for="l in layouts" :key="l.value" :value="l.value">{{ l.label }}</option>
              </select>
            </div>
          </div>
          <div class="site-row">
            <div class="site-field">
              <label class="site-label" :for="`b${index}-filter`">Only items with sector / kicker</label>
              <input :id="`b${index}-filter`" v-model="block.filter" class="form-input" placeholder="e.g. Real estate (optional)" />
            </div>
            <div class="site-field">
              <label class="site-label" :for="`b${index}-limit`">Maximum number of items</label>
              <input :id="`b${index}-limit`" :value="block.limit ?? ''" type="number" min="0" class="form-input" placeholder="All" @input="setLimit(block, ($event.target as HTMLInputElement).value)" />
            </div>
          </div>
          <label class="site-check"><input v-model="block.featuredOnly" type="checkbox" /> Only featured items</label>
        </template>

        <div v-if="has(block, 'emptyText')" class="site-field">
          <label class="site-label" :for="`b${index}-empty`">Text when there is nothing to show</label>
          <input :id="`b${index}-empty`" v-model="block.emptyText" class="form-input" placeholder="Leave empty to hide the block" />
        </div>

        <div v-if="has(block, 'button')" class="site-row">
          <div class="site-field">
            <label class="site-label" :for="`b${index}-btn`">Button text</label>
            <input :id="`b${index}-btn`" v-model="block.buttonLabel" class="form-input" />
          </div>
          <div class="site-field">
            <label class="site-label" :for="`b${index}-btnhref`">Button link</label>
            <input :id="`b${index}-btnhref`" v-model="block.buttonHref" class="form-input" placeholder="/contact" />
          </div>
        </div>
        <div v-if="has(block, 'link')" class="site-row">
          <div class="site-field">
            <label class="site-label" :for="`b${index}-link`">Text link</label>
            <input :id="`b${index}-link`" v-model="block.linkLabel" class="form-input" />
          </div>
          <div class="site-field">
            <label class="site-label" :for="`b${index}-linkhref`">Text link address</label>
            <input :id="`b${index}-linkhref`" v-model="block.linkHref" class="form-input" placeholder="/about" />
          </div>
        </div>

        <div v-if="has(block, 'items') || has(block, 'contactItems')" class="site-field">
          <span class="site-label">{{ has(block, 'items') ? 'Cards' : 'Enquiry types' }}</span>
          <div v-for="(item, i) in block.items ?? []" :key="i" class="site-sub">
            <div class="site-row">
              <input v-model="item.title" class="form-input" placeholder="Title" :aria-label="`Item ${i + 1} title`" />
              <select v-model="item.icon" class="form-input" :aria-label="`Item ${i + 1} icon`">
                <option v-for="icon in icons" :key="icon" :value="icon">Icon: {{ icon }}</option>
              </select>
            </div>
            <textarea v-model="item.text" class="form-input" rows="2" placeholder="Text" :aria-label="`Item ${i + 1} text`"></textarea>
            <div v-if="has(block, 'items')" class="site-row">
              <input v-model="item.href" class="form-input" placeholder="Link (optional), e.g. /corporate/governance" :aria-label="`Item ${i + 1} link`" />
            </div>
            <div v-else class="site-row">
              <input v-model="item.email" type="email" class="form-input" placeholder="Email (optional)" :aria-label="`Item ${i + 1} email`" />
              <input v-model="item.phone" class="form-input" placeholder="Phone (optional)" :aria-label="`Item ${i + 1} phone`" />
            </div>
            <div class="site-actions">
              <button type="button" class="site-icon-btn" :disabled="i === 0" title="Move up" @click="moveItem(block, i, -1)">↑</button>
              <button type="button" class="site-icon-btn" :disabled="i === (block.items?.length ?? 0) - 1" title="Move down" @click="moveItem(block, i, 1)">↓</button>
              <button type="button" class="btn btn-secondary" @click="removeItem(block, i)">Remove</button>
            </div>
          </div>
          <div><button type="button" class="btn btn-secondary" @click="addItem(block)">Add {{ has(block, 'items') ? 'card' : 'enquiry type' }}</button></div>
        </div>
      </div>
    </div>

    <div class="site-actions" style="align-items: center">
      <select v-model="newType" class="form-input" style="width: auto" aria-label="Block type">
        <option v-for="b in blockTypes" :key="b.type" :value="b.type">{{ b.label }}</option>
      </select>
      <button type="button" class="btn btn-secondary" @click="add">Add block</button>
    </div>
  </div>
</template>
