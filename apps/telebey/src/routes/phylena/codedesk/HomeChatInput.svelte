<script lang="ts">
  import { createEventDispatcher, onMount } from 'svelte';
  import { l } from '$lib/i18n';
  import { PHYLENA_STENCIL_PATH } from './phylenaIcons';

  export let dark = false;
  export let isAr = false;

  const dispatch = createEventDispatcher<{
    focusChange: boolean;
    typingPulse: void;
  }>();

  const PHYLENA_CHAT_URL = 'https://platform.phylena.com/en/chat-ca7';

  const MODELS = [
    { id: 'qwen', letter: 'Q', name: 'Qwen (CA7)', note: 'Fast everyday reasoning', noteAr: 'استدلال سريع للاستخدام اليومي' },
    { id: 'phylena', letter: 'P', name: 'Phylena Brain', note: 'Connected company data', noteAr: 'بيانات شركتك المتصلة' },
    { id: 'cerebrum', letter: 'C', name: 'Cerebrum', note: 'Deep multi-source analysis', noteAr: 'تحليل عميق متعدد المصادر' }
  ];

  const QUICK_COMMANDS = [
    { cmd: 'reasoning', detail: 'Step-by-step analysis', detailAr: 'تحليل خطوة بخطوة' },
    { cmd: 'models', detail: 'Cycle Qwen / Phylena / Cerebrum', detailAr: 'التبديل بين Qwen / Phylena / Cerebrum' },
    { cmd: 'docs', detail: 'platform.phylena.com/en/docs', detailAr: 'platform.phylena.com/ar/docs' }
  ];

  const APPS_LINKS = [
    { label: 'Datasets', labelAr: 'مجموعات البيانات', local: '/cloud/datasets', icon: 'db' },
    { label: 'AI Models', labelAr: 'نماذج الذكاء الاصطناعي', local: '/cloud/models', icon: 'sparkles' },
    { label: 'Telebey Cloud', labelAr: 'سحابة Telebey', local: '/cloud', icon: 'db' },
    { label: '5G Plans', labelAr: 'باقات 5G', local: '/plans', icon: 'db' }
  ];

  let prompt = '';
  let reasoning = true;
  let modelIdx = 0;
  let attachment: string | null = null;
  let isFocused = false;
  let openPopover: 'none' | 'model' | 'apps' = 'none';
  let voiceNote = false;

  let fileInput: HTMLInputElement | null = null;
  let rootEl: HTMLDivElement | null = null;

  $: activeModel = MODELS[modelIdx] ?? MODELS[0];
  $: hasText = prompt.trim().length > 0;
  $: slashMatches =
    prompt.startsWith('/') && !prompt.includes(' ')
      ? QUICK_COMMANDS.filter((c) => c.cmd.startsWith(prompt.slice(1).toLowerCase()))
      : [];

  onMount(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (rootEl && !rootEl.contains(e.target as Node)) {
        openPopover = 'none';
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') openPopover = 'none';
    };
    document.addEventListener('mousedown', onClickOutside);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onClickOutside);
      window.removeEventListener('keydown', onKeyDown);
    };
  });

  function runSlashCommand(cmd: string) {
    prompt = '';
    dispatch('typingPulse');
    if (cmd === 'reasoning') {
      reasoning = !reasoning;
    } else if (cmd === 'models') {
      modelIdx = (modelIdx + 1) % MODELS.length;
    } else if (cmd === 'docs') {
      window.open(`https://platform.phylena.com/${isAr ? 'ar' : 'en'}/docs`, '_blank', 'noopener,noreferrer');
    }
  }

  function handleSubmit() {
    if (slashMatches.length > 0) {
      runSlashCommand(slashMatches[0].cmd);
      return;
    }
    const q = prompt.trim();
    const base = isAr ? 'https://platform.phylena.com/ar/chat-ca7' : PHYLENA_CHAT_URL;
    const url = q ? `${base}?q=${encodeURIComponent(q)}` : base;
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  function handleKeyDown(e: KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  }

  function onFileChange(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (file) {
      attachment = file.name;
      dispatch('typingPulse');
    }
    input.value = '';
  }
</script>

<div bind:this={rootEl} class="ci-root" class:dark class:focused={isFocused}>
  <!-- Soft feathered mist halo bridging the background directly into the top of the composer -->
  <div class="ci-halo" aria-hidden="true"></div>

  <!-- Slash-command autocomplete dropdown -->
  {#if slashMatches.length > 0}
    <div class="ci-slash-menu">
      {#each slashMatches as item (item.cmd)}
        <button type="button" class="ci-slash-item" on:click={() => runSlashCommand(item.cmd)}>
          <span class="ci-slash-cmd">/{item.cmd}</span>
          <span class="ci-slash-detail">{isAr ? item.detailAr : item.detail}</span>
        </button>
      {/each}
    </div>
  {/if}

  <!-- Phylena iOS GlowFrame + Composer Card -->
  <div class="ci-card">
    <div class="ci-top-rim" aria-hidden="true"></div>

    {#if attachment}
      <div class="ci-attach-row">
        <span class="ci-attach-chip">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48" />
          </svg>
          <span>{attachment}</span>
          <button
            type="button"
            class="ci-attach-rm"
            aria-label={isAr ? 'إزالة المرفق' : 'Remove attachment'}
            on:click={() => (attachment = null)}
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </span>
      </div>
    {/if}

    <textarea
      rows="1"
      bind:value={prompt}
      on:focus={() => {
        isFocused = true;
        dispatch('focusChange', true);
      }}
      on:blur={() => {
        isFocused = false;
        dispatch('focusChange', false);
      }}
      on:input={() => {
        voiceNote = false;
        dispatch('typingPulse');
      }}
      on:keydown={handleKeyDown}
      placeholder={isAr ? 'اسأل Phylena أي شيء' : 'Ask Phylena anything'}
      aria-label={isAr ? 'اسأل Phylena أي شيء' : 'Ask Phylena anything'}
      class="ci-textarea"
    ></textarea>

    <!-- Bottom Toolbar: [Q tile] [+] [💡 Reasoning] [⊞] ... [Mic / Send] -->
    <div class="ci-toolbar">
      <div class="ci-left-tools">
        <!-- 1. Blue Gradient Model Tile -->
        <div class="ci-pop-anchor">
          <button
            type="button"
            class="ci-model-tile"
            title={`Model: ${activeModel.name}`}
            aria-label={`Select AI model (${activeModel.name})`}
            on:click={() => (openPopover = openPopover === 'model' ? 'none' : 'model')}
          >
            {#if activeModel.letter === 'P'}
              <svg viewBox="0 0 62.208 50.4" class="ci-stencil-icon" fill="currentColor" aria-hidden="true">
                <path d={PHYLENA_STENCIL_PATH} />
              </svg>
            {:else}
              {activeModel.letter}
            {/if}
          </button>

          {#if openPopover === 'model'}
            <div class="ci-popover ci-popover--model">
              {#each MODELS as m, idx (m.id)}
                <button
                  type="button"
                  class="ci-pop-row"
                  class:selected={idx === modelIdx}
                  on:click={() => {
                    modelIdx = idx;
                    openPopover = 'none';
                    dispatch('typingPulse');
                  }}
                >
                  <span class="ci-pop-badge">
                    {#if m.letter === 'P'}
                      <svg viewBox="0 0 62.208 50.4" class="ci-stencil-sm" fill="currentColor" aria-hidden="true">
                        <path d={PHYLENA_STENCIL_PATH} />
                      </svg>
                    {:else}
                      {m.letter}
                    {/if}
                  </span>
                  <span class="ci-pop-copy">
                    <span class="ci-pop-name">{m.name}</span>
                    <span class="ci-pop-note">{isAr ? m.noteAr : m.note}</span>
                  </span>
                </button>
              {/each}
            </div>
          {/if}
        </div>

        <!-- 2. Plus (+) Attach Button -->
        <input bind:this={fileInput} type="file" class="ci-hidden-input" on:change={onFileChange} />
        <button
          type="button"
          class="ci-icon-btn ci-plus-btn"
          title={isAr ? 'إرفاق ملف' : 'Attach file'}
          aria-label={isAr ? 'إرفاق ملف' : 'Attach file'}
          on:click={() => fileInput?.click()}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
            <path d="M5 12h14M12 5v14" />
          </svg>
        </button>

        <!-- 3. Reasoning Toggle Pill -->
        <button
          type="button"
          class="ci-reasoning-btn"
          class:active={reasoning}
          aria-pressed={reasoning}
          on:click={() => {
            reasoning = !reasoning;
            dispatch('typingPulse');
          }}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5" />
            <path d="M9 18h6M10 22h4" />
          </svg>
          <span>{isAr ? 'الاستدلال' : 'Reasoning'}</span>
        </button>

        <!-- 4. Platform / Apps 4-square Grid Icon -->
        <div class="ci-pop-anchor">
          <button
            type="button"
            class="ci-icon-btn ci-apps-btn"
            title={isAr ? 'أدوات Phylena' : 'Phylena tools'}
            aria-label={isAr ? 'أدوات Phylena' : 'Phylena tools'}
            on:click={() => (openPopover = openPopover === 'apps' ? 'none' : 'apps')}
          >
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <rect width="7" height="7" x="3" y="3" rx="1" />
              <rect width="7" height="7" x="14" y="3" rx="1" />
              <rect width="7" height="7" x="14" y="14" rx="1" />
              <rect width="7" height="7" x="3" y="14" rx="1" />
            </svg>
          </button>

          {#if openPopover === 'apps'}
            <div class="ci-popover ci-popover--apps">
              {#each APPS_LINKS as item (item.label)}
                <a
                  href={$l(item.local)}
                  class="ci-app-link"
                  on:click={() => (openPopover = 'none')}
                >
                  {#if item.icon === 'sparkles'}
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#1e56ff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z" />
                    </svg>
                  {:else}
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#1e56ff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <ellipse cx="12" cy="5" rx="9" ry="3" />
                      <path d="M3 5v14a9 3 0 0 0 18 0V5" />
                      <path d="M3 12a9 3 0 0 0 18 0" />
                    </svg>
                  {/if}
                  <span>{isAr ? item.labelAr : item.label}</span>
                </a>
              {/each}
            </div>
          {/if}
        </div>
      </div>

      <!-- 5. Morphing Action Square Button (Mic -> Send) -->
      <button
        type="button"
        class="ci-send-btn"
        aria-label={hasText ? (isAr ? 'إرسال الرسالة' : 'Send message') : (isAr ? 'إدخال صوتي' : 'Voice input')}
        title={hasText ? (isAr ? 'إرسال' : 'Send') : (isAr ? 'صوت' : 'Voice')}
        on:click={() => {
          if (hasText) {
            handleSubmit();
          } else {
            voiceNote = true;
            dispatch('typingPulse');
          }
        }}
      >
        {#if hasText}
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="m5 12 7-7 7 7" />
            <path d="M12 19V5" />
          </svg>
        {:else}
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
            <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
            <line x1="12" x2="12" y1="19" y2="22" />
          </svg>
        {/if}
      </button>
    </div>
  </div>

  <p class="ci-caption">
    {#if voiceNote}
      {isAr
        ? 'الإدخال الصوتي قادم قريباً · اكتب سؤالك واضغط Enter للدردشة'
        : 'Voice input is coming soon · Type a question and press Enter to chat'}
    {:else}
      {isAr
        ? 'قد يرتكب Phylena أخطاء. تحقق من المعلومات المهمة.'
        : 'Phylena can make mistakes. Check important info.'}
    {/if}
  </p>
</div>

<style>
  .ci-root {
    position: relative;
    width: 100%;
    max-width: 560px;
  }

  .ci-halo {
    pointer-events: none;
    position: absolute;
    inset-inline: 0;
    top: -48px;
    height: 96px;
    border-radius: 9999px;
    filter: blur(32px);
    opacity: 0.8;
    transition: opacity 500ms ease;
    background: radial-gradient(
      ellipse 68% 65% at 50% 68%,
      rgba(255, 255, 255, 0.96) 0%,
      rgba(30, 86, 255, 0.09) 52%,
      rgba(255, 255, 255, 0) 100%
    );
  }
  .ci-root.focused .ci-halo {
    opacity: 1;
  }
  .ci-root.dark .ci-halo {
    background: radial-gradient(
      ellipse 68% 65% at 50% 68%,
      rgba(30, 86, 255, 0.22) 0%,
      rgba(11, 42, 143, 0.12) 52%,
      rgba(22, 22, 22, 0) 100%
    );
  }

  .ci-slash-menu {
    margin-bottom: 8px;
    overflow: hidden;
    border-radius: 14px;
    border: 1px solid #e4e6ea;
    background: #ffffff;
    color: #111111;
    padding: 6px 0;
    box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.12);
  }
  .ci-root.dark .ci-slash-menu {
    border-color: #303030;
    background: #242424;
    color: #f4f4f5;
  }
  .ci-slash-item {
    width: 100%;
    border: 0;
    background: transparent;
    color: inherit;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 8px 16px;
    text-align: start;
    font: inherit;
    font-size: 13.5px;
    cursor: pointer;
    transition: background-color 150ms ease;
  }
  .ci-slash-item:hover {
    background: #f4f5f7;
  }
  .ci-root.dark .ci-slash-item:hover {
    background: #2c2c2c;
  }
  .ci-slash-cmd {
    font-weight: 500;
  }
  .ci-slash-detail {
    color: #6b7078;
  }
  .ci-root.dark .ci-slash-detail {
    color: #8b8b8b;
  }

  .ci-card {
    position: relative;
    border-radius: 20px;
    border: 1px solid #e4e6ea;
    background: rgba(244, 245, 247, 0.92);
    padding: 16px 16px 12px;
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
    box-shadow: 0 10px 28px rgba(0, 0, 0, 0.06);
    transition: border-color 300ms ease, background-color 300ms ease, box-shadow 300ms ease;
  }
  .ci-root.focused .ci-card {
    border-color: rgba(30, 86, 255, 0.45);
    background: rgba(244, 245, 247, 0.96);
    box-shadow: 0 0 0 1px rgba(30, 86, 255, 0.2), 0 14px 32px rgba(0, 0, 0, 0.08);
  }
  .ci-root.dark .ci-card {
    border-color: #303030;
    background: rgba(36, 36, 36, 0.92);
    box-shadow: 0 14px 32px rgba(0, 0, 0, 0.38);
  }
  .ci-root.dark.focused .ci-card {
    border-color: rgba(74, 120, 255, 0.65);
    background: rgba(36, 36, 36, 0.96);
    box-shadow: 0 0 0 1px rgba(30, 86, 255, 0.35), 0 12px 36px rgba(0, 0, 0, 0.45);
  }

  .ci-top-rim {
    pointer-events: none;
    position: absolute;
    inset-inline: 32px;
    top: -1px;
    height: 1px;
    background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.95), transparent);
  }
  .ci-root.dark .ci-top-rim {
    background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.14), transparent);
  }
  .ci-root.focused .ci-top-rim {
    background: linear-gradient(90deg, transparent, rgba(74, 120, 255, 0.7), transparent);
  }

  .ci-attach-row {
    margin-bottom: 8px;
    display: flex;
    align-items: center;
  }
  .ci-attach-chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    border-radius: 9999px;
    padding: 4px 12px;
    font-size: 12px;
    font-weight: 500;
    background: #eceef1;
    color: #111111;
  }
  .ci-root.dark .ci-attach-chip {
    background: #2c2c2c;
    color: #f4f4f5;
  }
  .ci-attach-rm {
    border: 0;
    background: transparent;
    color: inherit;
    padding: 0;
    display: inline-flex;
    cursor: pointer;
    opacity: 0.7;
  }
  .ci-attach-rm:hover {
    opacity: 1;
  }

  .ci-textarea {
    width: 100%;
    min-height: 34px;
    max-height: 140px;
    resize: none;
    border: 0;
    background: transparent;
    padding: 4px 0;
    font: inherit;
    font-size: 16px;
    line-height: 1.45;
    color: #111111;
    outline: none;
    box-shadow: none;
  }
  .ci-textarea::placeholder {
    color: #6b7078;
  }
  .ci-root.dark .ci-textarea {
    color: #f4f4f5;
  }
  .ci-root.dark .ci-textarea::placeholder {
    color: #8b8b8b;
  }

  .ci-toolbar {
    margin-top: 12px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .ci-left-tools {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .ci-pop-anchor {
    position: relative;
  }
  .ci-hidden-input {
    display: none;
  }

  .ci-model-tile {
    display: inline-flex;
    height: 34px;
    width: 34px;
    align-items: center;
    justify-content: center;
    border: 0;
    border-radius: 9px;
    background: linear-gradient(135deg, #3d6dff 0%, #1e56ff 100%);
    color: #ffffff;
    font: inherit;
    font-size: 18px;
    line-height: 1;
    font-weight: 900;
    letter-spacing: -0.04em;
    box-shadow: 0 2px 10px rgba(30, 86, 255, 0.35);
    cursor: pointer;
    transition: transform 150ms ease;
  }
  .ci-model-tile:hover {
    transform: scale(1.03);
  }
  .ci-model-tile:active {
    transform: scale(0.97);
  }
  .ci-stencil-icon {
    height: 15px;
    width: auto;
  }
  .ci-stencil-sm {
    height: 12px;
    width: auto;
  }

  .ci-icon-btn {
    display: inline-flex;
    height: 34px;
    width: 34px;
    align-items: center;
    justify-content: center;
    border: 0;
    border-radius: 9px;
    cursor: pointer;
    transition: background-color 150ms ease, color 150ms ease;
  }
  .ci-plus-btn {
    background: #eceef1;
    color: #6b7078;
  }
  .ci-plus-btn:hover {
    background: #e1e4e9;
    color: #111111;
  }
  .ci-root.dark .ci-plus-btn {
    background: #2c2c2c;
    color: #9b9b9b;
  }
  .ci-root.dark .ci-plus-btn:hover {
    background: #353535;
    color: #f4f4f5;
  }

  .ci-apps-btn {
    background: transparent;
    color: #111111;
  }
  .ci-apps-btn:hover {
    background: #eceef1;
  }
  .ci-root.dark .ci-apps-btn {
    color: #f4f4f5;
  }
  .ci-root.dark .ci-apps-btn:hover {
    background: #2c2c2c;
  }

  .ci-reasoning-btn {
    display: inline-flex;
    height: 34px;
    align-items: center;
    gap: 6px;
    border: 0;
    border-radius: 10px;
    padding: 0 12px;
    font: inherit;
    font-size: 13.5px;
    font-weight: 500;
    background: transparent;
    color: #111111;
    cursor: pointer;
    transition: background-color 150ms ease, color 150ms ease;
  }
  .ci-reasoning-btn:hover {
    background: #eceef1;
  }
  .ci-reasoning-btn.active {
    background: rgba(30, 86, 255, 0.1);
    color: #1e56ff;
  }
  .ci-root.dark .ci-reasoning-btn {
    color: #f4f4f5;
  }
  .ci-root.dark .ci-reasoning-btn:hover {
    background: #2c2c2c;
  }
  .ci-root.dark .ci-reasoning-btn.active {
    background: rgba(30, 86, 255, 0.18);
    color: #4a78ff;
  }

  .ci-send-btn {
    display: inline-flex;
    height: 34px;
    width: 34px;
    flex-shrink: 0;
    align-items: center;
    justify-content: center;
    border: 0;
    border-radius: 9px;
    background: #111111;
    color: #ffffff;
    cursor: pointer;
    transition: transform 180ms ease, background-color 180ms ease;
  }
  .ci-send-btn:hover {
    transform: scale(1.04);
  }
  .ci-send-btn:active {
    transform: scale(0.95);
  }
  .ci-root.dark .ci-send-btn {
    background: #ffffff;
    color: #111111;
  }

  .ci-popover {
    position: absolute;
    bottom: calc(100% + 10px);
    inset-inline-start: 0;
    z-index: 30;
    border-radius: 16px;
    border: 1px solid #e4e6ea;
    background: #ffffff;
    color: #111111;
    padding: 6px;
    box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.25);
  }
  .ci-root.dark .ci-popover {
    border-color: #303030;
    background: #1e1e1e;
    color: #f4f4f5;
  }
  .ci-popover--model {
    width: 224px;
  }
  .ci-popover--apps {
    width: 192px;
  }

  .ci-pop-row {
    width: 100%;
    border: 0;
    background: transparent;
    color: inherit;
    display: flex;
    align-items: center;
    gap: 10px;
    border-radius: 12px;
    padding: 8px 10px;
    text-align: start;
    font: inherit;
    cursor: pointer;
    transition: background-color 150ms ease;
  }
  .ci-pop-row:hover {
    background: #f4f5f7;
  }
  .ci-pop-row.selected {
    background: #eff4ff;
  }
  .ci-root.dark .ci-pop-row:hover {
    background: #2a2a2a;
  }
  .ci-root.dark .ci-pop-row.selected {
    background: rgba(30, 86, 255, 0.2);
  }

  .ci-pop-badge {
    display: inline-flex;
    height: 28px;
    width: 28px;
    flex-shrink: 0;
    align-items: center;
    justify-content: center;
    border-radius: 7px;
    background: linear-gradient(135deg, #3d6dff 0%, #1e56ff 100%);
    color: #ffffff;
    font-size: 14px;
    font-weight: 900;
  }
  .ci-pop-copy {
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .ci-pop-name {
    font-size: 13px;
    font-weight: 600;
    line-height: 1.25;
  }
  .ci-pop-note {
    font-size: 11.5px;
    color: #6b7078;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .ci-root.dark .ci-pop-note {
    color: #8b8b8b;
  }

  .ci-app-link {
    display: flex;
    align-items: center;
    gap: 8px;
    border-radius: 12px;
    padding: 8px 12px;
    font-size: 13.5px;
    font-weight: 500;
    color: inherit;
    text-decoration: none;
    transition: background-color 150ms ease;
  }
  .ci-app-link:hover {
    background: #f4f5f7;
  }
  .ci-root.dark .ci-app-link:hover {
    background: #2a2a2a;
  }

  .ci-caption {
    margin: 10px 0 0;
    text-align: center;
    font-size: 12px;
    color: #7c818c;
  }
  .ci-root.dark .ci-caption {
    color: #7a7d85;
  }
</style>
