<script setup lang="ts">
definePageMeta({
  layout: 'auth',
});

useHead({
  title: 'Log In',
});

const { user, door, isAuthenticated, login, logout, fetchSession } = useAuth();
const route = useRoute();
const config = useRuntimeConfig();

const account = ref('');
const password = ref('');
const rememberMe = ref(false);
const error = ref('');
const isSubmitting = ref(false);
const lost = ref(false);
const setupComplete = computed(() => route.query.setup === '1');

const publicSiteUrl = computed(() => {
  const api = String(config.public.arabicDiracoApiUrl || 'https://diraco.com');
  if (api.includes('localhost:5000')) return 'http://localhost:3000';
  return 'https://diraco.com';
});

const goOn = () => navigateTo(safePath(route.query.redirect), { replace: true });

const handleLogin = async () => {
  error.value = '';
  isSubmitting.value = true;
  try {
    const res = await login(account.value, password.value, rememberMe.value);
    password.value = '';
    if (!res.success) error.value = res.error || 'Signing in didn’t work. Try again.';
    else if (isAuthenticated.value) await goOn();
  } finally {
    isSubmitting.value = false;
  }
};

const enter = async () => {
  await fetchSession().catch(() => {});
  if (isAuthenticated.value) await goOn();
};

// A link from an email comes from outside Admin, so then the browser keeps the cookies to itself until a page of ours asks.
onMounted(async () => {
  if (!user.value) await enter();
});
</script>

<template>
  <div class="arabicdiraco-login-page">
    <div id="login">
      <h1 class="logo">
        <a :href="publicSiteUrl" title="Arabic Diraco">
          <img src="/brand/arabic-diraco-logo.svg" alt="Arabic Diraco" class="logo-img" />
        </a>
      </h1>

      <div v-if="setupComplete" class="login-success" role="status">
        Installation complete. Log in with your administrator account.
      </div>

      <div v-if="error" id="login_error" role="alert">
        {{ error }}
      </div>

      <div v-if="user && door" id="loginform" class="second-step">
        <h2>{{ door.enrolled ? 'The second step' : 'Set up your second step' }}</h2>
        <p>{{ door.enrolled ? 'Your password is right. Now show that it’s really you.' : 'A password can be stolen, so Admin also asks for something only you have. You set this up once.' }}</p>
        <DoorEnter v-if="door.enrolled" :door="door" @done="enter" />
        <DoorSetup v-else :door="door" @done="enter" />
        <p class="second-other">Signed in as {{ user.displayName }}. <button type="button" @click="logout">Not you?</button></p>
      </div>

      <form v-else id="loginform" method="post" @submit.prevent="handleLogin">
        <div class="field-wrap">
          <label class="field-label" for="user_login">Username</label>
          <input
            id="user_login"
            v-model="account"
            type="text"
            name="log"
            autocapitalize="off"
            autocomplete="username"
            required
          />
        </div>
        <div class="field-wrap">
          <label class="field-label" for="user_pass">Password</label>
          <input
            id="user_pass"
            v-model="password"
            type="password"
            name="pwd"
            autocomplete="current-password"
            required
          />
        </div>
        <div class="forgetmenot-row">
          <button
            id="wp-submit"
            type="submit"
            class="button-primary"
            name="wp-submit"
            :disabled="isSubmitting"
          >
            {{ isSubmitting ? 'Logging In…' : 'Log In' }}
          </button>
          <label class="rememberme" for="rememberme">
            <input id="rememberme" v-model="rememberMe" name="rememberme" type="checkbox" value="forever" />
            Remember me
          </label>
        </div>
      </form>

      <p v-if="!user" id="nav">
        <a href="#" :aria-expanded="lost" @click.prevent="lost = !lost">Lost your password?</a>
        <span v-if="lost" class="lost" role="status">It belongs to your Arabic Diraco account, so you get a new one there. Admin can’t see or change it.</span>
      </p>
    </div>

    <p id="backtoblog">
      <a :href="publicSiteUrl">&larr; Go to Arabic Diraco</a>
    </p>
  </div>
</template>

<style scoped>
.arabicdiraco-login-page {
  min-height: 100vh;
  background: #f1f1f1;
  font-family: -apple-system, "Segoe UI", Arial, sans-serif;
  color: #333;
}

#login {
  width: 320px;
  padding: 8% 0 0;
  margin: 0 auto;
}

.logo {
  text-align: center;
  margin: 0 0 25px;
  font-size: inherit;
  font-weight: inherit;
}

.logo a {
  display: inline-block;
}

.logo-img {
  width: 140px;
  height: auto;
}

#login_error {
  border-left: 4px solid #d63638;
  margin-bottom: 20px;
  padding: 12px;
  font-size: 13px;
  color: #1d2327;
}

.login-success {
  border-left: 4px solid #00a32a;
  margin-bottom: 20px;
  padding: 12px;
  font-size: 13px;
  color: #1d2327;
}

.second-step h2 {
  font-size: 18px;
  font-weight: 600;
  margin-bottom: 6px;
}

.second-step > p {
  font-size: 14px;
  line-height: 1.5;
  margin-bottom: 16px;
}

.second-step > .second-other {
  margin: 20px 0 0;
  font-size: 13px;
  color: #50575e;
}

.second-other button {
  text-decoration: underline;
}

.lost {
  display: block;
  margin-top: 8px;
  line-height: 1.5;
  color: #50575e;
}

#loginform {
  margin-top: 20px;
  padding: 26px 24px 46px;
  background: transparent;
  border: none;
  box-shadow: none;
}

.field-label {
  display: block;
  font-size: 14px;
  color: #777;
  margin-bottom: 4px;
}

.field-wrap {
  margin-bottom: 16px;
}

#loginform input[type="text"],
#loginform input[type="password"] {
  width: 100%;
  padding: 6px 8px;
  font-size: 17px;
  border: 1px solid #ddd;
  background: transparent;
  box-shadow: none;
  border-radius: 2px;
  color: #333;
  outline: none;
}

#loginform input[type="text"]:focus,
#loginform input[type="password"]:focus {
  border-color: #5b9dd9;
  box-shadow: 0 0 0 1px #5b9dd9;
  outline: none;
}

.forgetmenot-row {
  display: flex;
  flex-direction: column;
  margin-top: 20px;
}

.button-primary {
  width: 100%;
  background: #4d8fb3;
  border: 1px solid #3e7c9e;
  color: #fff;
  font-size: 15px;
  padding: 10px 14px;
  border-radius: 3px;
  cursor: pointer;
  box-shadow: none;
}

.button-primary:hover:not(:disabled) {
  background: #4382a3;
  border-color: #38708e;
}

.button-primary:disabled {
  opacity: 0.7;
  cursor: default;
}

.rememberme {
  font-size: 13px;
  color: #777;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-top: 12px;
}

.rememberme input {
  margin-right: 6px;
}

#nav,
#backtoblog {
  width: 320px;
  margin: 0 auto;
  font-size: 13px;
  text-align: center;
}

#nav {
  margin-top: 16px;
  padding: 0 24px;
}

#nav a,
#backtoblog a {
  color: #50575e;
  text-decoration: none;
}

#nav a:hover,
#backtoblog a:hover {
  color: #135e96;
}

#backtoblog {
  margin: 16px auto 0;
  padding: 0 24px 40px;
}
</style>
