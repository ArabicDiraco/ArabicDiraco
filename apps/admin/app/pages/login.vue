<script setup lang="ts">
definePageMeta({
  layout: 'auth',
});

const { login } = useAuth();
const route = useRoute();

const email = ref('admin@w1.com');
const password = ref('AdminPassword123!');
const error = ref('');
const isSubmitting = ref(false);

const handleLogin = async () => {
  error.value = '';
  isSubmitting.value = true;
  try {
    const res = await login(email.value, password.value);
    if (res.success) {
      const redirect = (route.query.redirect as string) || '/';
      await navigateTo(redirect);
    } else {
      error.value = res.error || 'Authentication failed. Please verify credentials.';
    }
  } finally {
    isSubmitting.value = false;
  }
};
</script>

<template>
  <div class="login-card">
    <h2 class="card-heading">Sign In to Control Center</h2>
    <p class="card-subheading">Privileged staff and editorial access only</p>

    <div v-if="error" class="error-banner">
      {{ error }}
    </div>

    <form class="login-form" @submit.prevent="handleLogin">
      <div class="form-group">
        <label for="email" class="form-label">Email Address</label>
        <input
          id="email"
          v-model="email"
          type="email"
          required
          class="form-input"
          placeholder="staff@w1.com"
          autocomplete="username"
        />
      </div>

      <div class="form-group">
        <label for="password" class="form-label">Password</label>
        <input
          id="password"
          v-model="password"
          type="password"
          required
          class="form-input"
          placeholder="••••••••••••"
          autocomplete="current-password"
        />
      </div>

      <button type="submit" class="submit-btn" :disabled="isSubmitting">
        {{ isSubmitting ? 'Authenticating...' : 'Sign In' }}
      </button>
    </form>
  </div>
</template>

<style scoped>
.login-card {
  background-color: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-lg);
  padding: 2rem;
  box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.4);
}
.card-heading {
  font-size: 1.25rem;
  font-weight: 700;
  color: var(--text-primary);
  margin-bottom: 0.25rem;
}
.card-subheading {
  font-size: 0.8125rem;
  color: var(--text-muted);
  margin-bottom: 1.5rem;
}
.error-banner {
  background-color: var(--danger-bg);
  border: 1px solid var(--danger);
  color: var(--danger);
  padding: 0.75rem 1rem;
  border-radius: var(--radius-md);
  font-size: 0.8125rem;
  margin-bottom: 1.25rem;
}
.login-form {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}
.form-group {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}
.form-label {
  font-size: 0.8125rem;
  font-weight: 500;
  color: var(--text-secondary);
}
.form-input {
  padding: 0.65rem 0.875rem;
  background-color: var(--bg-secondary);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-md);
  color: var(--text-primary);
  font-size: 0.875rem;
  outline: none;
  transition: border-color 0.2s;
}
.form-input:focus {
  border-color: var(--accent-primary);
}
.submit-btn {
  padding: 0.75rem;
  background-color: var(--accent-primary);
  color: #fff;
  border-radius: var(--radius-md);
  font-weight: 600;
  font-size: 0.875rem;
  transition: background-color 0.2s;
  margin-top: 0.5rem;
}
.submit-btn:hover:not(:disabled) {
  background-color: var(--accent-hover);
}
.submit-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
</style>
