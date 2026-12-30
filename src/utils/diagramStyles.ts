/**
 * Diagram styles without a `<style>` element, so the content security policy can refuse those everywhere.
 * The build points Mermaid here (see `mermaidStylesWithoutStyleTags` in vite.config.ts). Each diagram's rules
 * are already limited to its own id; they are added before it is drawn, because label sizes depend on them.
 */
const remove = new Map<string, () => void>();

export function adoptDiagramStyles(id: string, css: string): void {
  releaseDiagramStyles(id);
  try {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    remove.set(id, () => {
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter((other) => other !== sheet);
    });
  } catch {
    // Browsers older than 2023 cannot do that: use the element Mermaid would have added.
    const style = document.createElement('style');
    style.textContent = css;
    document.head.append(style);
    remove.set(id, () => style.remove());
  }
}

export function releaseDiagramStyles(id: string): void {
  remove.get(id)?.();
  remove.delete(id);
}
