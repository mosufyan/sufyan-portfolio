/** Lightweight pub/sub so UnifiedScrollHud can hide while the chat panel is open. */

type Listener = (open: boolean) => void;

let chatPanelOpen = false;
const listeners = new Set<Listener>();

export function setChatPanelOpen(open: boolean): void {
  if (chatPanelOpen === open) return;
  chatPanelOpen = open;
  for (const listener of listeners) listener(open);
}

export function isChatPanelOpen(): boolean {
  return chatPanelOpen;
}

export function subscribeChatPanelOpen(listener: Listener): () => void {
  listeners.add(listener);
  listener(chatPanelOpen);
  return () => {
    listeners.delete(listener);
  };
}
