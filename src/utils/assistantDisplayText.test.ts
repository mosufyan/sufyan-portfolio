import { describe, expect, it } from 'vitest';
import {
  assistantTextDirection,
  prepareAssistantDisplayText,
  restoreSpokenEmail,
  restoreSpokenUrlPath,
} from './assistantDisplayText';

describe('assistantDisplayText', () => {
  it('restores spoken emails to literal form', () => {
    expect(restoreSpokenEmail('Email sufyan dot net at gmail dot com please')).toBe(
      'Email sufyan.net@gmail.com please'
    );
    expect(restoreSpokenEmail('reach sufyan devotee net at gmail devotee com')).toBe(
      'reach sufyan.net@gmail.com'
    );
  });

  it('restores spoken LinkedIn paths', () => {
    expect(
      restoreSpokenUrlPath('See linkedin.com slash in slash mohammed-sufyan for more')
    ).toBe('See linkedin.com/in/mohammed-sufyan for more');
  });

  it('enforces canonical contact literals', () => {
    const out = prepareAssistantDisplayText(
      'Write to sufyan dot net at gmail dot com or linkedin.com slash in slash mohammed-sufyan',
      {
        email: 'sufyan.net@gmail.com',
        linkedin: 'https://www.linkedin.com/in/mohammed-sufyan',
      }
    );
    expect(out).toContain('sufyan.net@gmail.com');
    expect(out).toContain('https://www.linkedin.com/in/mohammed-sufyan');
  });

  it('prepareAssistantDisplayText keeps proper nouns like Cisco', () => {
    const out = prepareAssistantDisplayText('He works at Cisco. Email sufyan dot net at gmail dot com.');
    expect(out).toContain('at Cisco');
    expect(out).toContain('sufyan.net@gmail.com');
  });
});

describe('contact details in every language', () => {
  const contacts = { email: 'sufyan.net@gmail.com', linkedin: 'https://www.linkedin.com/in/mohammed-sufyan' };
  const show = (text: string) => prepareAssistantDisplayText(text, contacts);

  it.each([
    ['Urdu', 'ای میل sufyan.net@gmail.com ہے، اور LinkedIn لنک linkedin.com ہے۔'],
    ['Urdu, spelled out', 'رابطہ: سفیان ڈاٹ نیٹ ایٹ جی میل ڈاٹ کام، اور لنکڈ ان بھی۔'],
    ['Urdu, mixed', 'sufyan ڈاٹ net ایٹ gmail ڈاٹ com اور linkedin ڈاٹ com سلیش in سلیش mohammed-sufyan'],
    ['Arabic', 'البريد sufyan.net@gmail.com وعلى linkedin.com/in/mohammedsufyan،'],
    ['Hindi', 'ईमेल sufyan डॉट net ऐट gmail डॉट com और लिंक्डइन पर मिलें।'],
    ['Telugu', 'sufyan.net@gmail.com లేదా www.linkedin.com ద్వారా'],
    ['Kannada', 'sufyan ಡಾಟ್ net ಅಟ್ gmail ಡಾಟ್ com ಅಥವಾ linkedin.com'],
    ['Tamil', 'sufyan டாட் net அட் gmail டாட் com அல்லது LinkedIn'],
    ['English', 'Email sufyan dot net at gmail dot com or linkedin.com.'],
  ])('%s', (_language, text) => {
    const out = show(text);
    expect(out).toContain(contacts.email);
    expect(out.split(contacts.linkedin)).toHaveLength(2);
    expect(out.replace(contacts.linkedin, '').toLowerCase()).not.toContain('linkedin.com');
  });

  it('leaves other people’s profiles and addresses alone', () => {
    const text = 'See https://www.linkedin.com/in/alex-medovar or alex@example.com on LinkedIn.';
    expect(show(text)).toBe(text);
  });

  it('does not turn a look-alike site into the owner\u2019s profile', () => {
    for (const text of ['See https://linkedin.com.example.org/login', 'See https://my-linkedin.com/in/x']) {
      expect(show(text)).toBe(text);
    }
  });

  it('stays fast on text made to slow it down', () => {
    for (const text of [`a${'-dot'.repeat(23)} !`, `a${' dot b'.repeat(2000)} !`, `linkedin.com/${'-slash'.repeat(2000)}!`]) {
      const started = performance.now();
      show(text);
      expect(performance.now() - started).toBeLessThan(400);
    }
  });

  it('keeps words that contain "dot" whole', () => {
    expect(restoreSpokenEmail('anecdotes dot team at example dot com')).toBe('anecdotes.team@example.com');
  });

  it('reads mainly Urdu or Arabic text right to left', () => {
    expect(assistantTextDirection('LinkedIn لنک یہ ہے، براہ کرم رابطہ کریں')).toBe('rtl');
    expect(assistantTextDirection('Reach him on LinkedIn')).toBeUndefined();
    expect(assistantTextDirection('ईमेल भेजें')).toBeUndefined();
  });
});
