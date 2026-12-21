/** JavaScriptCore has no TextEncoder/TextDecoder; the CTF's base64 command needs UTF-8 both ways. */
const g = globalThis as unknown as Record<string, unknown>;
if (typeof g.TextEncoder === 'undefined') {
  g.TextEncoder = class {
    encode(text: string): Uint8Array {
      const bin = unescape(encodeURIComponent(text));
      return Uint8Array.from(bin, (c) => c.charCodeAt(0));
    }
  };
}
if (typeof g.TextDecoder === 'undefined') {
  g.TextDecoder = class {
    decode(bytes: Uint8Array): string {
      const bin = Array.from(bytes, (b) => String.fromCharCode(b)).join('');
      try { return decodeURIComponent(escape(bin)); } catch { return bin.replace(/[\x80-\xff]/g, '\uFFFD'); }
    }
  };
}
export {};
