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

    if (
      import.meta.env.MODE === "fusion-desk" &&
      window.maomaoxiezuo?.fusionLibrary?.desk
    ) {
      const { default: Desk } = await import("./components/FusionFactory.vue");
      createApp(Desk)
        .provide("writingPlatform", window.maomaoxiezuo)
        .use(createPinia())
        .use(i18n)
        .mount("#app");
      return;
    }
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
      const login = createApp(MaomaoLogin).use(i18n);
      login.mount("#app");
      // Only the standalone login root has no conversation store. The same
      // component may also appear inside a session that must flush real writes.
      const dispose =
        window.maomaoxiezuo?.conversationPersistence?.onBeforeClose?.(() =>
          Promise.resolve()
        );
      if (dispose) login.onUnmount(dispose);
    }
  } catch (error) {
    console.error("Application language initialization failed.", error);
    createApp(StartupFailure).use(i18n).mount("#app");
  }
}

void mountApplication();
