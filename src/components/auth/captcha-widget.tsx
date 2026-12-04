"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ShieldCheck, RefreshCw } from "lucide-react";

export type CaptchaProviderType = "turnstile" | "recaptcha-v2" | "recaptcha-v3";

export interface AuthSecuritySettings {
  loaded: boolean;
  captchaActive: boolean;
  captchaProvider: CaptchaProviderType;
  captchaSiteKey: string;
  googleLoginEnabled: boolean;
}

const DEFAULT_SETTINGS: AuthSecuritySettings = {
  loaded: false,
  captchaActive: false,
  captchaProvider: "turnstile",
  captchaSiteKey: "",
  googleLoginEnabled: true,
};

export function useAuthSecuritySettings(mode: "login" | "register"): AuthSecuritySettings {
  const [state, setState] = useState<AuthSecuritySettings>(DEFAULT_SETTINGS);

  useEffect(() => {
    let active = true;
    fetch("/api/data/settings?id=general")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active) return;
        const enabled = Boolean(data?.captchaEnabled);
        const siteKey = typeof data?.captchaSiteKey === "string" ? data.captchaSiteKey.trim() : "";
        const modeOn =
          mode === "register" ? data?.captchaOnRegister !== false : data?.captchaOnLogin !== false;
        const providerRaw = String(data?.captchaProvider || "turnstile");
        const provider: CaptchaProviderType =
          providerRaw === "recaptcha-v2" || providerRaw === "recaptcha-v3"
            ? providerRaw
            : "turnstile";

        setState({
          loaded: true,
          captchaActive: enabled && modeOn && siteKey.length > 0,
          captchaProvider: provider,
          captchaSiteKey: siteKey,
          googleLoginEnabled: data?.googleLoginEnabled !== false,
        });
      })
      .catch(() => {
        if (active) setState({ ...DEFAULT_SETTINGS, loaded: true });
      });

    return () => {
      active = false;
    };
  }, [mode]);

  return state;
}

function loadExternalScript(id: string, src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof document === "undefined") {
      resolve();
      return;
    }
    const existing = document.getElementById(id) as HTMLScriptElement | null;
    if (existing) {
      if (existing.dataset.loaded === "1") {
        resolve();
        return;
      }
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => reject(new Error("Script load failed")), { once: true });
      return;
    }
    const script = document.createElement("script");
    script.id = id;
    script.src = src;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      script.dataset.loaded = "1";
      resolve();
    };
    script.onerror = () => reject(new Error("Script load failed"));
    document.head.appendChild(script);
  });
}

interface CaptchaWidgetProps {
  settings: AuthSecuritySettings;
  mode: "login" | "register";
  onTokenChange: (token: string) => void;
  resetSignal?: number;
}

export function CaptchaWidget({
  settings,
  mode,
  onTokenChange,
  resetSignal = 0,
}: CaptchaWidgetProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | number | null>(null);
  const [isReady, setIsReady] = useState(false);

  const renderWidget = useCallback(async () => {
    if (!settings.captchaActive || !settings.captchaSiteKey) return;
    const isDark =
      typeof document !== "undefined" && document.documentElement.classList.contains("dark");

    try {
      if (settings.captchaProvider === "recaptcha-v2") {
        await loadExternalScript(
          "emv-recaptcha-v2-script",
          "https://www.google.com/recaptcha/api.js?render=explicit"
        );
        const grecaptcha = (window as any).grecaptcha;
        if (!grecaptcha?.render || !containerRef.current) return;
        grecaptcha.ready(() => {
          if (!containerRef.current) return;
          containerRef.current.innerHTML = "";
          widgetIdRef.current = grecaptcha.render(containerRef.current, {
            sitekey: settings.captchaSiteKey,
            theme: isDark ? "dark" : "light",
            callback: (token: string) => onTokenChange(token),
            "expired-callback": () => onTokenChange(""),
            "error-callback": () => onTokenChange(""),
          });
          setIsReady(true);
        });
      } else if (settings.captchaProvider === "recaptcha-v3") {
        await loadExternalScript(
          "emv-recaptcha-v3-script",
          `https://www.google.com/recaptcha/api.js?render=${encodeURIComponent(settings.captchaSiteKey)}`
        );
        const grecaptcha = (window as any).grecaptcha;
        if (!grecaptcha?.ready) return;
        grecaptcha.ready(async () => {
          try {
            const token = await grecaptcha.execute(settings.captchaSiteKey, { action: mode });
            onTokenChange(String(token || ""));
            setIsReady(true);
          } catch {
            onTokenChange("");
          }
        });
      } else {
        await loadExternalScript(
          "emv-turnstile-script",
          "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        );
        const turnstile = (window as any).turnstile;
        if (!turnstile?.render || !containerRef.current) return;
        containerRef.current.innerHTML = "";
        widgetIdRef.current = turnstile.render(containerRef.current, {
          sitekey: settings.captchaSiteKey,
          theme: isDark ? "dark" : "light",
          callback: (token: string) => onTokenChange(token),
          "expired-callback": () => onTokenChange(""),
          "error-callback": () => onTokenChange(""),
        });
        setIsReady(true);
      }
    } catch {
      setIsReady(false);
    }
  }, [settings.captchaActive, settings.captchaProvider, settings.captchaSiteKey, mode, onTokenChange]);

  useEffect(() => {
    void renderWidget();
  }, [renderWidget]);

  useEffect(() => {
    if (resetSignal === 0 || !settings.captchaActive) return;
    onTokenChange("");
    try {
      if (settings.captchaProvider === "recaptcha-v2" && widgetIdRef.current !== null) {
        (window as any).grecaptcha?.reset?.(widgetIdRef.current);
      } else if (settings.captchaProvider === "turnstile" && widgetIdRef.current !== null) {
        (window as any).turnstile?.reset?.(widgetIdRef.current);
      } else if (settings.captchaProvider === "recaptcha-v3") {
        void renderWidget();
      }
    } catch {}
  }, [resetSignal, settings.captchaActive, settings.captchaProvider, onTokenChange, renderWidget]);

  if (!settings.captchaActive) return null;

  return (
    <div className="rounded-xl border border-border bg-muted/35 p-3.5 space-y-2.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold text-foreground flex items-center gap-1.5">
          <ShieldCheck className="h-4 w-4 text-primary shrink-0" />
          <span>
            {settings.captchaProvider === "turnstile"
              ? "Security Verification"
              : "Google Captcha Verification"}
          </span>
        </span>
        {settings.captchaProvider === "recaptcha-v3" && (
          <button
            type="button"
            onClick={() => void renderWidget()}
            className="text-[11px] text-primary hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className="h-3 w-3" />
            Refresh
          </button>
        )}
      </div>

      {settings.captchaProvider === "recaptcha-v3" ? (
        <p className="text-[11px] text-muted-foreground leading-relaxed">
          {isReady
            ? "Verified protected session via Google reCAPTCHA v3."
            : "Initializing Google reCAPTCHA v3 protection..."}
        </p>
      ) : (
        <div ref={containerRef} className="min-h-[65px] flex items-center justify-center overflow-x-auto" />
      )}
    </div>
  );
}
