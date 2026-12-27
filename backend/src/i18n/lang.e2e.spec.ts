import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import { AddressInfo } from 'net';
import { io as ioClient, Socket } from 'socket.io-client';
import request from 'supertest';
import { AppModule } from '../app.module';
import { resetDb } from '../test-utils/reset-db';

/**
 * The app in Portuguese, English and Spanish (client, 2026-12-24): the app
 * sends X-Lang (and `lang` in the socket handshake) and the server answers in
 * that language. No header — the admin panel, older app versions — stays
 * Portuguese, exactly as before.
 */
describe('Player language (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaClient;
  let jwt: JwtService;
  let url: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    await app.listen(0);
    prisma = new PrismaClient();
    jwt = app.get(JwtService);
    url = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await app.close();
  });

  beforeEach(() => resetDb(prisma));

  const http = () => request(app.getHttpServer());
  const wrongLogin = (lang?: string) => {
    const req = http().post('/auth/login');
    if (lang) req.set('X-Lang', lang);
    return req.send({ phone: '+5511990001111', password: 'errada-123' });
  };

  it('answers an error in the language the app asked for', async () => {
    const pt = await wrongLogin();
    const en = await wrongLogin('en');
    const es = await wrongLogin('es');
    expect(en.status).toBe(pt.status);
    expect(pt.body.message).toBe('Telefone ou senha inválidos.');
    expect(en.body.message).toBe('Invalid phone or password.');
    expect(es.body.message).toBe('Teléfono o contraseña inválidos.');
    expect(en.body.statusCode).toBe(pt.body.statusCode);
  });

  it('keeps Portuguese for X-Lang: pt and for unknown languages', async () => {
    expect((await wrongLogin('pt')).body.message).toBe('Telefone ou senha inválidos.');
    expect((await wrongLogin('fr')).body.message).toBe('Telefone ou senha inválidos.');
  });

  it('translates validation messages too', async () => {
    const res = await http().post('/auth/login').set('X-Lang', 'es').send({ phone: 'abc', password: 'x' });
    expect(res.status).toBe(400);
    expect(res.body.message).toContain('el teléfono debe ser un número válido');
  });

  it('names the lobby rooms in the player language', async () => {
    const token = await jwt.signAsync({ sub: 'user-lang', phone: '+5511990002222' });
    const lobby = (lang: string) =>
      http().get('/tables').set('Authorization', `Bearer ${token}`).set('X-Lang', lang).expect(200);
    expect((await lobby('pt')).body.map((r: { name: string }) => r.name)).toContain('Poker — Nível 1');
    expect((await lobby('en')).body.map((r: { name: string }) => r.name)).toContain('Poker — Level 1');
    expect((await lobby('es')).body.map((r: { name: string }) => r.name)).toContain('Poker — Nivel 1');
  });

  it('serves the download page in the browser language, or the one picked', async () => {
    const en = (await http().get('/baixar').set('Accept-Language', 'en-US,en;q=0.9').expect(200)).text;
    expect(en).toContain('Download CAPA CONTEST for Android');
    expect(en).toContain('<html lang="en">');
    const es = (await http().get('/baixar?lang=es').set('Accept-Language', 'en-US').expect(200)).text;
    expect(es).toContain('Descarga CAPA CONTEST para Android');
    const pt = (await http().get('/baixar').expect(200)).text;
    expect(pt).toContain('Baixe o CAPA CONTEST para Android');
    expect(pt).toContain('href="?lang=en"');
  });

  it('answers a socket refusal in the language of the handshake', async () => {
    const token = await jwt.signAsync({ sub: 'user-lang', phone: '+5511990002222' });
    const refusal = (lang?: string) =>
      new Promise<string>((resolve, reject) => {
        const socket: Socket = ioClient(url, {
          auth: lang ? { token, lang } : { token },
          transports: ['websocket'],
          reconnection: false,
        });
        socket.on('connected', () =>
          socket.emit('table:emote', { tableId: 'poker-l1', emote: 'not-an-emote' }, (ack: { error: string }) => {
            socket.close();
            resolve(ack.error);
          }),
        );
        socket.on('connect_error', reject);
        setTimeout(() => reject(new Error('no answer')), 4000);
      });
    expect(await refusal()).toBe('Emoji inválido.');
    expect(await refusal('en')).toBe('Invalid emoji.');
    expect(await refusal('es')).toBe('Emoji inválido.');
  });
});
