<template>
  <div class="auth-layout">
    <div class="auth-container">
      <div class="auth-brand">
        <span class="brand-badge">W1</span>
        <h1 class="brand-title">CMS & Administration</h1>
      </div>
      <slot />
    </div>
  </div>
</template>

<style scoped>
.auth-layout {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: var(--bg-primary);
  padding: 1.5rem;
}
.auth-container {
  width: 100%;
  max-width: 420px;
}
.auth-brand {
  text-align: center;
  margin-bottom: 2rem;
}
.brand-badge {
  display: inline-block;
  background-color: var(--accent-primary);
  color: #fff;
  font-weight: 800;
  font-size: 1.25rem;
  padding: 0.35rem 0.85rem;
  border-radius: var(--radius-md);
  margin-bottom: 0.75rem;
  letter-spacing: 0.05em;
}
.brand-title {
  font-size: 1.25rem;
  font-weight: 700;
  color: var(--text-primary);
}
</style>
