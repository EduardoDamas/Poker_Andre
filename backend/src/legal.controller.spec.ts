import { mkdirSync, mkdtempSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { LegalController, withLangLinks } from './legal.controller';

describe('legal pages in three languages', () => {
  let legal: LegalController;

  beforeAll(() => {
    const dir = mkdtempSync(join(tmpdir(), 'legal-'));
    mkdirSync(join(dir, 'en'));
    writeFileSync(join(dir, 'TERMOS_DE_USO.html'), '<html><body><h1>TERMOS</h1></body></html>');
    writeFileSync(join(dir, 'en', 'TERMOS_DE_USO.html'), '<html><body><h1>TERMS</h1></body></html>');
    writeFileSync(join(dir, 'POLITICA_DE_PRIVACIDADE.html'), '<html><body><h1>PRIVACIDADE</h1></body></html>');
    process.env.LEGAL_DIR = dir;
    legal = new LegalController();
  });
  afterAll(() => delete process.env.LEGAL_DIR);

  it('serves the Portuguese original by default', () => {
    expect(legal.termos()).toContain('TERMOS');
    expect(legal.termos(undefined, 'pt-BR,pt;q=0.9')).toContain('TERMOS');
  });

  it('follows ?lang=, then the browser language', () => {
    expect(legal.termos('en')).toContain('TERMS');
    expect(legal.termos(undefined, 'en-US,en;q=0.9')).toContain('TERMS');
    expect(legal.termos('pt', 'en-US')).toContain('TERMOS');
  });

  it('falls back to Portuguese when a translation is missing', () => {
    const es = legal.termos('es');
    expect(es).toContain('TERMOS');
    expect(es).toContain('<b>PT</b>'); // the links say what is really shown
    expect(legal.privacidade('en')).toContain('PRIVACIDADE');
  });

  it('puts the language links at the top, hidden when printing', () => {
    const html = withLangLinks('<html><body class="x"><h1>T</h1></body></html>', 'en');
    expect(html).toMatch(/<body class="x">\n<nav class="lang-links"/);
    expect(html).toContain('<a href="?lang=pt">PT</a> · <b>EN</b> · <a href="?lang=es">ES</a>');
    expect(html).toContain('@media print { .lang-links { display: none; } }');
  });
});
