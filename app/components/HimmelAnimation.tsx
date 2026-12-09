"use client";
// Erzeugter Hintergrund ohne Video: Himmelsverlauf, ziehende Wolken (CSS) und Windpartikel (Canvas).
import { useEffect, useRef } from "react";

type Teilchen = { x: number; y: number; vx: number; alter: number; leben: number; px: number; py: number };

export default function HimmelAnimation({ ruhig = false }: { ruhig?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || ruhig) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let w = 0, h = 0, dpr = 1, laeuft = true, sichtbar = true, raf = 0, t = 0;
    let teilchen: Teilchen[] = [];

    const neu = (zufallX: boolean): Teilchen => {
      const x = zufallX ? Math.random() * w : -20;
      const y = Math.random() * h;
      return { x, y, px: x, py: y, vx: 1.1 + Math.random() * 1.6, alter: 0, leben: 160 + Math.random() * 220 };
    };

    const gross = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const anzahl = Math.min(240, Math.round((w * h) / 9000));
      teilchen = Array.from({ length: anzahl }, () => neu(true));
    };

    const bild = () => {
      raf = requestAnimationFrame(bild);
      if (!laeuft || !sichtbar || document.hidden) return;
      t += 0.012;
      // Spuren langsam ausblenden
      ctx.globalCompositeOperation = "destination-out";
      ctx.fillStyle = "rgba(0,0,0,0.09)";
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = "source-over";
      ctx.lineCap = "round";
      for (let i = 0; i < teilchen.length; i++) {
        const p = teilchen[i];
        p.px = p.x;
        p.py = p.y;
        // einfaches Strömungsfeld: Grundwind nach rechts, wellenförmige Auf- und Abwinde
        const vy = Math.sin(p.x * 0.006 + t) * 0.7 + Math.sin(p.y * 0.011 - t * 0.8) * 0.5;
        p.x += p.vx;
        p.y += vy;
        p.alter++;
        const a = Math.sin((p.alter / p.leben) * Math.PI) * 0.75;
        ctx.strokeStyle = `rgba(255,255,255,${a.toFixed(3)})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(p.px, p.py);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
        if (p.alter > p.leben || p.x > w + 20 || p.y < -20 || p.y > h + 20) teilchen[i] = neu(false);
      }
    };

    gross();
    const ro = new ResizeObserver(gross);
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => {
      sichtbar = e.isIntersecting;
    });
    io.observe(canvas);
    raf = requestAnimationFrame(bild);
    return () => {
      laeuft = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
    };
  }, [ruhig]);

  return (
    <div aria-hidden="true" className="vf-himmel" style={{ position: "absolute", inset: 0, overflow: "hidden", background: "linear-gradient(180deg, #2f78c6 0%, #6cb4ec 48%, #cfe6f7 100%)" }}>
      <div className={`vf-wolken vf-w1${ruhig ? " vf-still" : ""}`} />
      <div className={`vf-wolken vf-w2${ruhig ? " vf-still" : ""}`} />
      <div className={`vf-wolken vf-w3${ruhig ? " vf-still" : ""}`} />
      <canvas ref={ref} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
      <style>{`
        .vf-wolken { position: absolute; left: -40%; width: 180%; height: 38%; background:
          radial-gradient(ellipse 14% 40% at 10% 55%, rgba(255,255,255,.85), transparent 70%),
          radial-gradient(ellipse 18% 48% at 28% 45%, rgba(255,255,255,.8), transparent 70%),
          radial-gradient(ellipse 12% 36% at 46% 60%, rgba(255,255,255,.7), transparent 70%),
          radial-gradient(ellipse 20% 50% at 64% 42%, rgba(255,255,255,.85), transparent 70%),
          radial-gradient(ellipse 14% 40% at 84% 58%, rgba(255,255,255,.75), transparent 70%);
          filter: blur(14px); opacity: .9; will-change: transform; }
        .vf-w1 { top: 4%; animation: vf-zug 90s linear infinite; }
        .vf-w2 { top: 30%; opacity: .6; transform: scale(1.3); animation: vf-zug 140s linear infinite reverse; }
        .vf-w3 { top: 54%; opacity: .5; animation: vf-zug 200s linear infinite; }
        .vf-still { animation: none !important; }
        @keyframes vf-zug { from { transform: translateX(0); } to { transform: translateX(22%); } }
      `}</style>
    </div>
  );
}
