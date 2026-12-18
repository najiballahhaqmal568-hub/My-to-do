package app.mytodo.personal;

import android.app.KeyguardManager;
import android.content.SharedPreferences;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.os.Build;
import android.os.CancellationSignal;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.Button;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** A device-local screen lock. It does not change storage or notification visibility. */
@CapacitorPlugin(name = "AppLock")
public class AppLockPlugin extends Plugin {
    private SharedPreferences prefs;
    private Button cover;
    private CancellationSignal pending;
    private boolean resumed;

    private boolean available() {
        return Build.VERSION.SDK_INT >= 30 &&
            getContext().getSystemService(KeyguardManager.class).isDeviceSecure();
    }

    private boolean enabled() {
        return prefs.getBoolean("enabled", false);
    }

    @Override public void load() {
        prefs = getContext().getSharedPreferences("screenLock", 0);
        if (enabled()) lock();
    }

    private void lock() {
        if (cover != null) return;
        getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        bridge.getWebView().setVisibility(View.INVISIBLE);
        cover = new Button(getActivity());
        cover.setText("باز کردن  ·  Unlock");
        cover.setOnClickListener(v -> authenticate(null));
        getActivity().addContentView(cover, new ViewGroup.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    }

    @Override protected void handleOnResume() {
        resumed = true;
        if (cover != null) authenticate(null);
    }

    @Override protected void handleOnStop() {
        resumed = false;
        if (enabled()) lock();
    }

    @PluginMethod public void status(PluginCall call) {
        JSObject state = new JSObject();
        state.put("available", available());
        state.put("enabled", enabled());
        call.resolve(state);
    }

    @PluginMethod public void toggle(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (cover != null || pending != null || !resumed || !available()) {
                call.reject("Authentication unavailable");
                return;
            }
            authenticate(call);
        });
    }

    @android.annotation.TargetApi(30)
    private void authenticate(PluginCall change) {
        if (!available() || pending != null || !resumed) return;
        pending = new CancellationSignal();
        int methods = BiometricManager.Authenticators.BIOMETRIC_STRONG |
            BiometricManager.Authenticators.DEVICE_CREDENTIAL;
        new BiometricPrompt.Builder(getActivity())
            .setTitle("کارهای من · My To-Do")
            .setAllowedAuthenticators(methods)
            .build().authenticate(pending, getActivity().getMainExecutor(),
                new BiometricPrompt.AuthenticationCallback() {
                    @Override public void onAuthenticationError(int code, CharSequence message) {
                        pending = null;
                        if (change != null) change.reject(message.toString());
                    }

                    @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                        pending = null;
                        if (!resumed) {
                            if (change != null) change.reject("App backgrounded");
                            return;
                        }
                        if (change != null) {
                            prefs.edit().putBoolean("enabled", !enabled()).apply();
                            status(change);
                        }
                        if (enabled()) getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
                        else getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
                        if (cover != null) {
                            ((ViewGroup) cover.getParent()).removeView(cover);
                            cover = null;
                            bridge.getWebView().setVisibility(View.VISIBLE);
                        }
                    }
                });
    }
}
