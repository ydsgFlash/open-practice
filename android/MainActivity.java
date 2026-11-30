package io.github.ydsgflash.openpractice;

import android.app.Activity;
import android.os.Bundle;
import android.content.Intent;
import android.net.Uri;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.ValueCallback;
import android.widget.Toast;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebResourceRequest;

public final class MainActivity extends Activity {
    private WebView page;
    private ValueCallback<Uri[]> fileSelection;
    private String pendingExport;
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        page = new WebView(this);
        page.getSettings().setJavaScriptEnabled(true);
        page.getSettings().setDomStorageEnabled(true);
        page.getSettings().setAllowFileAccess(false);
        page.getSettings().setAllowContentAccess(true);
        page.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                return !("https".equals(req.getUrl().getScheme()) &&
                    "app.local".equals(req.getUrl().getHost()));
            }
        });
        page.addJavascriptInterface(new OfflineFiles(), "OfflineFiles");
        page.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                                       FileChooserParams params) {
                if (fileSelection != null) fileSelection.onReceiveValue(null);
                fileSelection = callback;
                String[] accepted = params.getAcceptTypes();
                boolean progressOnly = accepted != null && accepted.length == 1
                    && "application/json".equals(accepted[0]);
                Intent pick = new Intent(Intent.ACTION_OPEN_DOCUMENT)
                    .setType(progressOnly ? "application/json" : "*/*");
                pick.addCategory(Intent.CATEGORY_OPENABLE);
                startActivityForResult(pick, 1);
                return true;
            }
        });
        setContentView(page);
        openQuiz();
    }
    public final class OfflineFiles {
        @JavascriptInterface public void reopen() { runOnUiThread(() -> openQuiz()); }
        @JavascriptInterface public void exportJson(String json, String fileName) {
            if (json == null || fileName == null) return;
            runOnUiThread(() -> {
                if (pendingExport != null) return;
                pendingExport = json;
                Intent save = new Intent(Intent.ACTION_CREATE_DOCUMENT).setType("application/json");
                save.addCategory(Intent.CATEGORY_OPENABLE);
                save.putExtra(Intent.EXTRA_TITLE,fileName);
                startActivityForResult(save, 2);
            });
        }
    }
    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
        if (request == 1 && fileSelection != null) {
            fileSelection.onReceiveValue(uri == null ? null : new Uri[]{uri});
            fileSelection = null;
        }
        if (request == 2 && pendingExport != null) {
            if (uri != null) {
                try (java.io.OutputStream out = getContentResolver().openOutputStream(uri)) {
                    out.write(pendingExport.getBytes("UTF-8"));
                } catch (java.io.IOException ex) {
                    Toast.makeText(this, "导出失败，请重试", Toast.LENGTH_SHORT).show();
                }
            }
            pendingExport = null;
        }
    }
    private void openQuiz() {
        try (java.io.InputStream in = getAssets().open("practice.html");
             java.io.ByteArrayOutputStream bytes = new java.io.ByteArrayOutputStream()) {
            byte[] buf = new byte[16384]; int n;
            while ((n = in.read(buf)) != -1) bytes.write(buf, 0, n);
            page.loadDataWithBaseURL("https://app.local/", bytes.toString("UTF-8"), "text/html", "UTF-8", null);
        } catch (java.io.IOException ex) { throw new IllegalStateException(ex); }
    }
    @Override public void onBackPressed() {
        if (page.canGoBack()) page.goBack(); else super.onBackPressed();
    }
}
