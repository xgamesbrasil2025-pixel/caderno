"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Download, X } from "lucide-react";

type InstallPrompt = Event & {
  prompt: () => Promise<unknown>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};
type Device = "ios" | "android" | "desktop";
const InstallContext = createContext<{ visible: boolean; install: () => void }>({ visible: false, install: () => undefined });

export function PwaInstallProvider({ children }: { children: ReactNode }) {
  const promptRef = useRef<InstallPrompt | null>(null);
  const guideRef = useRef<HTMLDialogElement | null>(null);
  const [visible, setVisible] = useState(false);
  const [device, setDevice] = useState<Device>("desktop");
  useEffect(() => {
    const ua = navigator.userAgent;
    const ios = /iPhone|iPad|iPod/i.test(ua) || (/Mac/i.test(navigator.platform) && navigator.maxTouchPoints > 1);
    setDevice(ios ? "ios" : /Android/i.test(ua) ? "android" : "desktop");
    const displayMode = window.matchMedia("(display-mode: standalone)");
    const installed = () => displayMode.matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
    const syncMode = () => setVisible(!installed());
    const onPrompt = (event: Event) => {
      event.preventDefault();
      promptRef.current = event as InstallPrompt;
      syncMode();
    };
    const onInstalled = () => {
      promptRef.current = null;
      setVisible(false);
      if (guideRef.current?.open) guideRef.current.close();
    };
    syncMode();
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    displayMode.addEventListener("change", syncMode);
    // Let the page work even when installation/service workers are unsupported.
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      void navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => undefined);
    }
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
      displayMode.removeEventListener("change", syncMode);
    };
  }, []);

  function showGuide() { if (guideRef.current && !guideRef.current.open) guideRef.current.showModal(); }
  async function install() {
    const prompt = promptRef.current;
    if (!prompt) { showGuide(); return; }
    promptRef.current = null;
    try {
      await prompt.prompt();
      const choice = await prompt.userChoice;
      if (choice.outcome === "accepted") setVisible(false);
    } catch { showGuide(); }
  }

  return <InstallContext.Provider value={{ visible, install: () => void install() }}>
    {children}
    <dialog ref={guideRef} className="pwa-install-dialog" aria-labelledby="pwa-guide-title" onClick={(event) => { if (event.target === event.currentTarget) guideRef.current?.close(); }}>
      <div className="pwa-install-dialog-inner">
        <button type="button" className="pwa-install-close" aria-label="Fechar instruções" onClick={() => guideRef.current?.close()}><X /></button>
        <img src="/pwa/icon-192.png" width={56} height={56} alt="" className="pwa-guide-icon" />
        <h2 id="pwa-guide-title">Instalar o Caderno PMBA</h2>
        {device === "ios" ? <ol><li>Abra esta página no Safari.</li><li>Toque em <strong>Compartilhar</strong>.</li><li>Escolha <strong>Adicionar à Tela de Início</strong> e confirme. Se aparecer a opção de abrir como app web, mantenha-a ativada.</li></ol> : device === "android" ? <ol><li>Abra esta página no Chrome.</li><li>Toque no menu de três pontos.</li><li>Selecione <strong>Instalar app</strong> ou <strong>Adicionar à tela inicial</strong> e confirme.</li></ol> : <ol><li>Abra esta página no Chrome ou Edge.</li><li>Procure o ícone de instalação na barra de endereço ou abra o menu do navegador.</li><li>Escolha a opção de <strong>instalar o aplicativo/site</strong> e confirme.</li></ol>}
        <p>Seu login e seus dados continuam os mesmos. O aplicativo precisa de internet para acessar e sincronizar seus estudos.</p>
        <button className="pwa-guide-confirm" type="button" onClick={() => guideRef.current?.close()}>Entendi</button>
      </div>
    </dialog>
  </InstallContext.Provider>;
}

export function PwaInstallButton({ variant = "login" }: { variant?: "login" | "nav" }) {
  const { visible, install } = useContext(InstallContext);
  if (!visible) return null;
  return <button type="button" title="Instalar aplicativo" aria-label="Instalar aplicativo" className={variant === "nav" ? "nav-button pwa-install-nav" : "pwa-install-login"} onClick={install}><Download aria-hidden="true" /><span>Instalar aplicativo</span></button>;
}
