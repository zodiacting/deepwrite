<template>
  <div class="login-container">
    <div class="login-card">
      <div class="login-header">
        <h1>毛毛写作</h1>
        <p>登录到毛毛动漫云端服务</p>
      </div>

      <form @submit.prevent="handleLogin" class="login-form">
        <div class="form-group">
          <label for="username">用户名</label>
          <input
            id="username"
            v-model="username"
            type="text"
            placeholder="请输入用户名"
            :disabled="loading"
            required
            autocomplete="username"
          />
        </div>

        <div class="form-group">
          <label for="password">密码</label>
          <input
            id="password"
            v-model="password"
            type="password"
            placeholder="请输入密码"
            :disabled="loading"
            required
            autocomplete="current-password"
          />
        </div>

        <div v-if="errorMessage" class="error-message">
          {{ errorMessage }}
        </div>

        <button type="submit" class="login-button" :disabled="loading">
          {{ loading ? "登录中..." : "登录" }}
        </button>
      </form>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from "vue";

const username = ref("");
const password = ref("");
const loading = ref(false);
const errorMessage = ref("");

interface LoginResponse {
  success: boolean;
  msg?: string;
  data?: {
    authenticated: boolean;
    user: {
      id: string;
      username: string;
      displayName?: string | null;
      email?: string | null;
    } | null;
  };
}

const handleLogin = async () => {
  if (!username.value || !password.value) {
    errorMessage.value = "请输入用户名和密码";
    return;
  }

  loading.value = true;
  errorMessage.value = "";

  try {
    const response = (await window.maomaoxiezuo?.maomaoAuth?.login({
      username: username.value,
      password: password.value
    })) as LoginResponse;

    if (response?.success && response.data?.authenticated) {
      // Login successful
      window.location.reload();
    } else {
      errorMessage.value = response?.msg || "登录失败";
    }
  } catch {
    errorMessage.value = "登录失败，请稍后重试";
  } finally {
    loading.value = false;
  }
};
</script>

<style scoped>
.login-container {
  position: fixed;
  inset: 0;
  display: grid;
  place-items: center;
  background: linear-gradient(135deg, #0a0d12 0%, #161d2b 100%);
}

.login-card {
  width: min(420px, calc(100vw - 2rem));
  background: #0f131c;
  border-radius: 16px;
  padding: clamp(2rem, 5vw, 3rem);
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.4);
}

.login-header {
  text-align: center;
  margin-block-end: 2rem;
}

.login-header h1 {
  font-size: clamp(1.75rem, 4vw, 2.25rem);
  font-weight: 600;
  color: #e9a568;
  margin: 0 0 0.5rem;
  letter-spacing: -0.02em;
}

.login-header p {
  font-size: 0.9375rem;
  color: #94a3b8;
  margin: 0;
  line-height: 1.5;
}

.login-form {
  display: grid;
  gap: 1.5rem;
}

.form-group {
  display: grid;
  gap: 0.5rem;
}

.form-group label {
  font-size: 0.875rem;
  font-weight: 500;
  color: #cbd5e1;
}

.form-group input {
  width: 100%;
  padding: 0.75rem 1rem;
  background: #1e2636;
  border: 1px solid #334155;
  border-radius: 8px;
  color: #f1f5f9;
  font-size: 0.9375rem;
  transition: all 0.2s;
}

.form-group input:focus {
  outline: none;
  border-color: #e9a568;
  background: #222938;
}

.form-group input:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.form-group input::placeholder {
  color: #64748b;
}

.error-message {
  padding: 0.75rem 1rem;
  background: rgba(239, 68, 68, 0.1);
  border: 1px solid rgba(239, 68, 68, 0.3);
  border-radius: 8px;
  color: #fca5a5;
  font-size: 0.875rem;
}

.login-button {
  width: 100%;
  padding: 0.875rem;
  background: #e9a568;
  border: none;
  border-radius: 999px;
  color: #0f131c;
  font-size: 1rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.login-button:hover:not(:disabled) {
  background: #f4b97d;
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(233, 165, 104, 0.3);
}

.login-button:active:not(:disabled) {
  transform: translateY(0);
}

.login-button:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
</style>
