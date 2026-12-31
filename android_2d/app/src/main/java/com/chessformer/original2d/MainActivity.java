package com.chessformer.original2d;

import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

public final class MainActivity extends Activity {
    private WebView gameView;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        requestWindowFeature(Window.FEATURE_NO_TITLE);
        getWindow().setFlags(
            WindowManager.LayoutParams.FLAG_FULLSCREEN,
            WindowManager.LayoutParams.FLAG_FULLSCREEN
        );
        applyImmersiveMode();

        gameView = new WebView(this);
        gameView.setBackgroundColor(Color.BLACK);
        gameView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        gameView.setVerticalScrollBarEnabled(false);
        gameView.setHorizontalScrollBarEnabled(false);
        gameView.setWebViewClient(new WebViewClient());
        gameView.setWebChromeClient(new WebChromeClient());

        WebSettings settings = gameView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setLoadsImagesAutomatically(true);
        settings.setBlockNetworkLoads(true);
        settings.setDefaultTextEncodingName("UTF-8");

        // The Scratch project stores its unlocked-level progress in a cloud variable.
        // Expose a private, synchronous SharedPreferences store so the offline game
        // can persist that variable even when WebView localStorage/cloud networking
        // is unavailable. The bridge is registered before the game HTML is loaded.
        gameView.addJavascriptInterface(
            new ProgressStorageBridge(getApplicationContext()),
            "AndroidProgressStore"
        );

        setContentView(gameView);
        gameView.loadUrl("file:///android_asset/index.html");
    }

    private void applyImmersiveMode() {
        final View decor = getWindow().getDecorView();
        int flags = View.SYSTEM_UI_FLAG_FULLSCREEN
            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
            | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
            | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION;
        decor.setSystemUiVisibility(flags);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            applyImmersiveMode();
        }
    }

    @Override
    protected void onPause() {
        if (gameView != null) {
            gameView.onPause();
        }
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (gameView != null) {
            gameView.onResume();
        }
        applyImmersiveMode();
    }

    @Override
    protected void onDestroy() {
        if (gameView != null) {
            gameView.stopLoading();
            gameView.loadUrl("about:blank");
            gameView.destroy();
            gameView = null;
        }
        super.onDestroy();
    }

    private static final class ProgressStorageBridge {
        private static final String PREFS_NAME = "chessformer_scratch_progress";
        private static final String CLOUD_STATE_KEY = "scratch_cloud_variables_v1";
        private static final int MAX_STATE_LENGTH = 65536;

        private final SharedPreferences preferences;

        ProgressStorageBridge(Context context) {
            preferences = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        }

        @JavascriptInterface
        public String loadCloudVariables() {
            return preferences.getString(CLOUD_STATE_KEY, null);
        }

        @JavascriptInterface
        public boolean saveCloudVariables(String json) {
            if (json == null || json.length() > MAX_STATE_LENGTH) {
                return false;
            }
            // commit() is intentional: it completes the small progress write before
            // Android can suspend or terminate the WebView process.
            return preferences.edit().putString(CLOUD_STATE_KEY, json).commit();
        }
    }
}
