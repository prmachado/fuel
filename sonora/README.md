# Sonora

Controle remoto simples para tocar/pausar/pular m&uacute;sicas do **YouTube
Music** que est&atilde;o tocando na TV (Fire TV Stick, Android TV, Google TV,
etc), a partir do navegador do celular.

> Este projeto n&atilde;o tem relação com o FuelPHP &mdash; est&aacute; neste
> reposit&oacute;rio apenas porque foi onde a sess&atilde;o de trabalho estava
> configurada.

## Como funciona

Usa a mesma API n&atilde;o-oficial ("Lounge API") que o pr&oacute;prio app do
YouTube usa na op&ccedil;&atilde;o **"Vincular com c&oacute;digo de
TV"**. Por ser uma API reversa (n&atilde;o documentada publicamente pelo
Google), ela pode parar de funcionar se o Google mudar algo &mdash; este
projeto &eacute; um teste/prot&oacute;tipo, n&atilde;o um produto est&aacute;vel.

**Limita&ccedil;&atilde;o atual:** n&atilde;o mostra o que est&aacute; tocando
em tempo real, s&oacute; envia comandos (tocar, pausar, pr&oacute;xima,
anterior, volume, tocar/enfileirar por link). Sess&atilde;o &eacute; global
(feito pra uso pessoal, n&atilde;o multiusu&aacute;rio).

## Como rodar (teste local)

Precisa rodar em um computador (n&atilde;o d&aacute; pra instalar direto no
celular sem um servidor rodando em algum lugar). O jeito mais simples pra
testar:

1. No seu computador, dentro da pasta `sonora`:
   ```bash
   npm install
   npm start
   ```
2. Descubra o IP local do computador na sua rede Wi-Fi (o mesmo Wi-Fi da TV e
   do celular):
   - Mac/Linux: `ipconfig getifaddr en0` (Mac) ou `hostname -I` (Linux)
   - Windows: `ipconfig` (procure "IPv4 Address")
3. No celular, abra o navegador e acesse `http://SEU-IP:3000` (ex:
   `http://192.168.0.42:3000`).
4. Na TV, abra o app **YouTube Music**, v&aacute; em
   Configura&ccedil;&otilde;es &rarr; **"Vincular com c&oacute;digo de TV"**
   (o nome exato pode variar) &mdash; vai aparecer um c&oacute;digo num&eacute;rico.
5. Digite esse c&oacute;digo na p&aacute;gina do celular e toque em "Parear".
6. Pronto: use os bot&otilde;es de tocar/pausar/pular, o controle de volume, ou
   cole um link do YouTube pra tocar/enfileirar.

### Instalar como app no celular

Depois de abrir `http://SEU-IP:3000` no celular:

- **Android (Chrome):** menu (&#8942;) &rarr; "Adicionar &agrave; tela
  inicial" / "Instalar app".
- **iPhone (Safari):** bot&atilde;o de compartilhar &rarr; "Adicionar &agrave;
  Tela de In&iacute;cio".

Vai virar um &iacute;cone na tela inicial que abre em tela cheia, como um app
normal.

### Instalar como APK (Android)

Se preferir um app de verdade em vez do atalho de navegador, tem um wrapper
Android nativo em [`android/`](./android) &mdash; uma `WebView` simples que
abre o Sonora. Gera um `.apk` instal&aacute;vel por sideload (fora da Play
Store). Veja `android/README.md` pra recompilar; o servidor
(`npm start`) continua sendo necess&aacute;rio do mesmo jeito, o APK s&oacute;
troca a forma de abrir a p&aacute;gina por um &iacute;cone de app real.

O app Android tenta achar o servidor sozinho na rede via mDNS (bot&atilde;o
"Procurar", tamb&eacute;m tentado automaticamente na primeira abertura) &mdash;
o `npm start` anuncia o servi&ccedil;o `_sonora._tcp.local`. Se n&atilde;o
achar em uns 8s (redes que bloqueiam multicast, comum em alguns roteadores/
MIUI), cai no campo manual de IP normalmente.

## Pr&oacute;ximos passos poss&iacute;veis

- Mostrar t&iacute;tulo/capa da m&uacute;sica atual em tempo real (exigiria
  manter a conex&atilde;o de eventos aberta com o Lounge API).
- Busca por nome de m&uacute;sica (exigiria uma API key do YouTube Data API).
- Hospedar o backend em algum lugar fixo (Railway, Fly.io, etc) pra
  n&atilde;o depender do computador ligado.
