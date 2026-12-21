import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { describe, expect, it } from 'vitest';

const rootDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const indexCss = fs.readFileSync(path.join(rootDir, 'src', 'index.css'), 'utf8');
const indexHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
const mobileToc = fs.readFileSync(
  path.join(rootDir, 'src', 'components', 'MobileSectionToc.tsx'),
  'utf8'
);
const componentsDir = path.join(rootDir, 'src', 'components');

const MODAL_FILES = [
  'ResumeModal.tsx',
  'CommandPalette.tsx',
  'CredentialModal.tsx',
  'DigitalCardModal.tsx',
  'EngineeringTerminal.tsx',
  'AccessGateModal.tsx',
  'AnnouncementsModal.tsx',
  'PWAInstallButton.tsx',
  'CvAnalyticsView.tsx',
  'SecurityArchitectureModal.tsx',
] as const;

describe('PWA standalone safe-area chrome', () => {
  it('keeps translucent iOS status bar with viewport-fit=cover (edge-to-edge PWA)', () => {
    expect(indexHtml).toMatch(/viewport-fit=cover/);
    expect(indexHtml).toMatch(
      /apple-mobile-web-app-status-bar-style"\s+content="black-translucent"/
    );
  });

  it('defines safe-area + navbar offset tokens used by sticky chrome', () => {
    expect(indexCss).toMatch(/--safe-area-top:\s*env\(safe-area-inset-top,\s*0px\)/);
    expect(indexCss).toMatch(/--navbar-row-h:\s*3\.5rem/);
    expect(indexCss).toMatch(
      /--site-chrome-offset:\s*calc\(var\(--navbar-row-h\)\s*\+\s*var\(--safe-area-top\)\)/
    );
    expect(indexCss).toMatch(/header\.navbar-chrome\s*\{[^}]*padding-top:\s*var\(--safe-area-top\)/s);
    expect(indexCss).toMatch(
      /scroll-padding-top:\s*calc\(6rem\s*\+\s*var\(--safe-area-top\)\)/
    );
  });

  it('anchors the mobile section TOC below the safe-area-aware chrome height', () => {
    expect(mobileToc).toMatch(/top-\[var\(--site-chrome-offset\)\]/);
    expect(mobileToc).not.toMatch(/\btop-14\b/);
    expect(mobileToc).not.toMatch(/\btop-16\b/);
  });
});

describe('responsive modal panel height', () => {
  it('defines a phone-first modal max-height without rem clamps', () => {
    expect(indexCss).toMatch(/\.modal-panel-h\s*\{/);
    expect(indexCss).toMatch(
      /max-height:\s*calc\(\s*100dvh\s*-\s*var\(--safe-area-top\)\s*-\s*env\(safe-area-inset-bottom,\s*0px\)/
    );
    expect(indexCss).toMatch(/--modal-lg-max:\s*46rem/);
  });

  it('uses modal-panel-h on every site dialog and drops mobile rem clamps', () => {
      const remClamp = /max-h-\[min\(calc\(100dvh[\s\S]*?\d+rem\)\)\]/;

    for (const file of MODAL_FILES) {
      const source = fs.readFileSync(path.join(componentsDir, file), 'utf8');
      expect(source, `${file} should use modal-panel-h`).toMatch(/\bmodal-panel-h\b/);
      expect(source, `${file} should not rem-clamp mobile max-height`).not.toMatch(remClamp);
    }
  });
});
