# Sonora Android (WebView wrapper)

App Android nativo m&iacute;nimo: uma `WebView` que carrega o Sonora
(`../server.js`) rodando em algum endere&ccedil;o da sua rede. Existe pra dar
um &iacute;cone de app de verdade (instal&aacute;vel via APK), em vez de
depender de "Adicionar &agrave; tela inicial" pelo navegador.

Na primeira abertura, o app pede o endere&ccedil;o do servidor (ex:
`http://192.168.0.42:3000`) e salva pra da&iacute; em diante. D&aacute; pra
trocar a qualquer momento pelo campo no topo da tela.

## Rebuild

Precisa do Android SDK (`build-tools;34.0.0`, `platforms;android-34`) e
Gradle. Com o `sdk.dir` configurado em `local.properties`:

```bash
gradle assembleDebug
```

O APK sai em `app/build/outputs/apk/debug/app-debug.apk`, assinado com o
keystore de debug padr&atilde;o do Android (por isso o celular vai pedir pra
liberar "instalar de fontes desconhecidas" &mdash; &eacute; normal pra um APK
fora da Play Store).
