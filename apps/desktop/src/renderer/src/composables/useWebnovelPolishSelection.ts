import { randomHex8 } from "@maomaoxiezuo/shared";
import { getCurrentScope, onScopeDispose } from "vue";
import { createScopedTranslator } from "../i18n";
import { uiMessage } from "../ui-feedback";
import {
  createEditorTextReference,
  createRenderedEditorTextReference
} from "../utils/editorTextReferences";
import { textareaOffsetToMarkdownSource } from "../utils/bookImageInsertion";
import { richMarkdownEditorAt } from "../utils/richMarkdownBridge";
import type { EditorSelectionReferenceSource } from "./useEditorSelectionInsertion";
import type { EditorTextReference } from "../types/conversation";
import {
  webnovelEndingExcerpt,
  type WebnovelPolishAction
} from "../utils/webnovelPolishActionIds";
export interface WebnovelPolishRequest {
  action: WebnovelPolishAction;
  reference: EditorTextReference;
  isCurrent(): boolean;
}
const t = createScopedTranslator("extras.webnovelPolish");

export function useWebnovelPolishSelection(options: {
  source(): EditorSelectionReferenceSource | undefined;
  textarea(): HTMLTextAreaElement | null | undefined;
  preview(): HTMLElement | null;
  disabled(): boolean;
  dispatch(request: WebnovelPolishRequest): void;
}) {
  let disposed = false;
  if (getCurrentScope())
    onScopeDispose(() => {
      disposed = true;
    });
  let captured:
    | {
        source: EditorSelectionReferenceSource;
        reference?: EditorTextReference | undefined;
      }
    | undefined;
  function capture() {
    captured = undefined;
    const current = options.source();
    if (!current || options.disabled()) return;
    const source = {
      ...current,
      document: { ...current.document, path: [...current.document.path] }
    };
    const input = { id: randomHex8(), ...source };
    const preview = options.preview();
    const rich = richMarkdownEditorAt(preview);
    let reference: EditorTextReference | undefined;
    if (preview) {
      const selection = globalThis.getSelection?.();
      if (rich)
        reference = createEditorTextReference({
          ...input,
          ...rich.selection()
        });
      else if (
        selection &&
        selection.rangeCount === 1 &&
        !selection.isCollapsed &&
        preview.contains(selection.getRangeAt(0).commonAncestorContainer)
      ) {
        reference = createRenderedEditorTextReference({
          ...input,
          text: selection.toString()
        });
      }
    } else {
      const textarea = options.textarea();
      if (textarea)
        reference = createEditorTextReference({
          ...input,
          start: textareaOffsetToMarkdownSource(
            source.document.content,
            textarea.selectionStart
          ),
          end: textareaOffsetToMarkdownSource(
            source.document.content,
            textarea.selectionEnd
          )
        });
    }
    captured = { source, reference };
  }
  function select(action: WebnovelPolishAction) {
    if (options.disabled()) return;
    const current = options.source();
    const snapshot = captured;
    captured = undefined;
    if (
      !current ||
      !snapshot ||
      current.resourceId !== snapshot.source.resourceId ||
      current.document.id !== snapshot.source.document.id ||
      current.document.content !== snapshot.source.document.content
    ) {
      uiMessage.info(t("selectionChanged"));
      return;
    }
    let reference = snapshot.reference;
    if (!reference && action === "rewrite_ending_hook") {
      const text = webnovelEndingExcerpt(current.document.content);
      const end = current.document.content.trimEnd().length;
      reference = createEditorTextReference({
        id: randomHex8(),
        ...current,
        start: end - text.length,
        end
      });
    }
    if (!reference) {
      uiMessage.info(
        t(
          action === "set_style_anchor"
            ? "selectAnchorFirst"
            : "selectTextFirst"
        )
      );
      return;
    }
    options.dispatch({
      action,
      reference,
      isCurrent() {
        if (disposed) return false;
        const live = options.source();
        return (
          live?.resourceId === snapshot.source.resourceId &&
          live.document.id === snapshot.source.document.id &&
          live.document.content === snapshot.source.document.content
        );
      }
    });
  }
  return { capture, select };
}
