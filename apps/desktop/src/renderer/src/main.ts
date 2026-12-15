import { installNativeTextContextMenu } from "./composables/nativeTextContextMenu";
import { createPinia } from "pinia";
import { createApp } from "vue";
import App from "./App.vue";
import MaomaoLogin from "../pages/MaomaoLogin.vue";
import { i18n, setAppLanguage } from "./i18n";
import { loadMessageCatalogs } from "./i18n/load-messages";
import StartupFailure from "./i18n/StartupFailure.vue";
import { initializeAppLanguage } from "./i18n/bootstrap";
import "./styles.css";

const platform = /Mac|Macintosh/.test(navigator.userAgent) ? "darwin" : "other";
document.documentElement.dataset.platform = platform;

if (window.maomaoxiezuo?.textContextMenu) {
  const dispose = installNativeTextContextMenu(
    window.maomaoxiezuo.textContextMenu
  );
  import.meta.hot?.dispose(dispose);
}

async function mountApplication(): Promise<void> {
  setAppLanguage("zh-CN", navigator.language);
  try {
    await Promise.all([
      initializeAppLanguage(
        window.maomaoxiezuo?.generalSettings,
        navigator.language,
        document.documentElement
      ),
      loadMessageCatalogs()
    ]);

    // Check authentication status
    const authResponse = await window.maomaoxiezuo?.maomaoAuth?.getStatus();

    if (authResponse?.success && authResponse.data?.authenticated) {
      // User is authenticated, mount main app
      createApp(App)
        .provide("writingPlatform", window.maomaoxiezuo)
        .use(createPinia())
        .use(i18n)
        .mount("#app");
    } else {
      // User is not authenticated, show login page
      createApp(MaomaoLogin).use(i18n).mount("#app");
    }
  } catch (error) {
    console.error("Application language initialization failed.", error);
    createApp(StartupFailure).use(i18n).mount("#app");
  }
}

void mountApplication();
