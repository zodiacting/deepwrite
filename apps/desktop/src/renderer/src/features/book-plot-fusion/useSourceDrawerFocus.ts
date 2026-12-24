import { onBeforeUnmount, watch, type Ref, type WatchSource } from "vue";

export function useSourceDrawerFocus(
  isOpen: WatchSource<boolean>,
  closeButton: Ref<HTMLButtonElement | null>,
  onClose: () => void
): void {
  let previouslyFocusedElement: HTMLElement | null = null;

  function handleKeydown(event: KeyboardEvent): void {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    event.preventDefault();
    onClose();
  }

  watch(
    isOpen,
    (open) => {
      if (open) {
        const activeElement = document.activeElement;
        previouslyFocusedElement =
          activeElement &&
          typeof (activeElement as HTMLElement).focus === "function"
            ? (activeElement as HTMLElement)
            : null;
        window.addEventListener("keydown", handleKeydown);
        queueMicrotask(() => closeButton.value?.focus());
      } else {
        previouslyFocusedElement?.focus();
        previouslyFocusedElement = null;
        window.removeEventListener("keydown", handleKeydown);
      }
    },
    { immediate: true }
  );
  onBeforeUnmount(() => window.removeEventListener("keydown", handleKeydown));
}
