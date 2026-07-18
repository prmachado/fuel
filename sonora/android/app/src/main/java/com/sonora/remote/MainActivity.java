package com.sonora.remote;

import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.net.nsd.NsdManager;
import android.net.nsd.NsdServiceInfo;
import android.net.wifi.WifiManager;
import android.os.Bundle;
import android.view.KeyEvent;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;

public class MainActivity extends Activity {

    private static final String PREFS = "sonora_prefs";
    private static final String KEY_URL = "server_url";
    private static final String SERVICE_TYPE = "_sonora._tcp.";

    private WebView webView;
    private EditText urlInput;
    private TextView statusText;
    private SharedPreferences prefs;

    private NsdManager nsdManager;
    private NsdManager.DiscoveryListener discoveryListener;
    private WifiManager.MulticastLock multicastLock;
    private boolean discovering = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        int pad = (int) (8 * getResources().getDisplayMetrics().density);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);

        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setPadding(pad, pad, pad, pad);

        urlInput = new EditText(this);
        urlInput.setHint("http://192.168.0.x:3000");
        urlInput.setSingleLine(true);
        LinearLayout.LayoutParams inputParams = new LinearLayout.LayoutParams(
                0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        bar.addView(urlInput, inputParams);

        Button goButton = new Button(this);
        goButton.setText("Ir");
        bar.addView(goButton);

        Button searchButton = new Button(this);
        searchButton.setText("Procurar");
        bar.addView(searchButton);

        root.addView(bar);

        statusText = new TextView(this);
        statusText.setPadding(pad, 0, pad, pad);
        root.addView(statusText);

        webView = new WebView(this);
        LinearLayout.LayoutParams webParams = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f);
        root.addView(webView, webParams);

        setContentView(root);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        webView.setWebViewClient(new WebViewClient());

        nsdManager = (NsdManager) getSystemService(Context.NSD_SERVICE);
        WifiManager wifiManager = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
        if (wifiManager != null) {
            multicastLock = wifiManager.createMulticastLock("sonora_mdns");
            multicastLock.setReferenceCounted(true);
        }

        prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        String saved = prefs.getString(KEY_URL, "");
        if (!saved.isEmpty()) {
            urlInput.setText(saved);
            webView.loadUrl(saved);
        } else {
            startDiscovery();
        }

        goButton.setOnClickListener(v -> connect());
        searchButton.setOnClickListener(v -> startDiscovery());
    }

    private void connect() {
        String url = urlInput.getText().toString().trim();
        if (url.isEmpty()) return;
        if (!url.startsWith("http://") && !url.startsWith("https://")) {
            url = "http://" + url;
        }
        prefs.edit().putString(KEY_URL, url).apply();
        webView.loadUrl(url);
        statusText.setText("");
    }

    private void startDiscovery() {
        if (discovering) return;
        stopDiscoveryQuietly();

        statusText.setText("Procurando o Sonora na rede...");

        discoveryListener = new NsdManager.DiscoveryListener() {
            @Override
            public void onDiscoveryStarted(String serviceType) {
                discovering = true;
            }

            @Override
            public void onServiceFound(NsdServiceInfo serviceInfo) {
                nsdManager.resolveService(serviceInfo, new NsdManager.ResolveListener() {
                    @Override
                    public void onResolveFailed(NsdServiceInfo info, int errorCode) {
                        // ignora, usuario pode digitar manualmente
                    }

                    @Override
                    public void onServiceResolved(NsdServiceInfo info) {
                        String url = "http://" + info.getHost().getHostAddress() + ":" + info.getPort();
                        runOnUiThread(() -> {
                            urlInput.setText(url);
                            statusText.setText("Encontrado: " + url);
                            connect();
                            stopDiscovery();
                        });
                    }
                });
            }

            @Override
            public void onServiceLost(NsdServiceInfo serviceInfo) {
                // nada a fazer
            }

            @Override
            public void onDiscoveryStopped(String serviceType) {
                discovering = false;
            }

            @Override
            public void onStartDiscoveryFailed(String serviceType, int errorCode) {
                discovering = false;
                runOnUiThread(() -> statusText.setText(
                        "Nao foi possivel procurar na rede. Digite o IP manualmente."));
            }

            @Override
            public void onStopDiscoveryFailed(String serviceType, int errorCode) {
                discovering = false;
            }
        };

        if (multicastLock != null) {
            multicastLock.acquire();
        }
        try {
            nsdManager.discoverServices(SERVICE_TYPE, NsdManager.PROTOCOL_DNS_SD, discoveryListener);
        } catch (Exception e) {
            statusText.setText("Nao foi possivel procurar na rede. Digite o IP manualmente.");
        }

        // Para de procurar depois de 8s se nao achar nada, pra nao gastar bateria.
        webView.postDelayed(() -> {
            if (discovering && !hasConnected()) {
                stopDiscovery();
                if (statusText.getText().toString().startsWith("Procurando")) {
                    statusText.setText("Nao encontrado automaticamente. Digite o IP manualmente.");
                }
            }
        }, 8000);
    }

    private boolean hasConnected() {
        return webView.getUrl() != null && !webView.getUrl().equals("about:blank");
    }

    private void stopDiscovery() {
        stopDiscoveryQuietly();
    }

    private void stopDiscoveryQuietly() {
        if (discoveryListener != null && discovering) {
            try {
                nsdManager.stopServiceDiscovery(discoveryListener);
            } catch (Exception e) {
                // ja parado
            }
        }
        discovering = false;
        if (multicastLock != null && multicastLock.isHeld()) {
            multicastLock.release();
        }
    }

    @Override
    protected void onDestroy() {
        stopDiscoveryQuietly();
        super.onDestroy();
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_BACK && webView.canGoBack()) {
            webView.goBack();
            return true;
        }
        return super.onKeyDown(keyCode, event);
    }
}
