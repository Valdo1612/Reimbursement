/** Latar Aurora Gradient hitam + emas untuk seluruh halaman. */
export default function AuroraBackground() {
  return (
    <div className="aurora-stage" aria-hidden="true">
      <div
        className="aurora-blob animate-aurora"
        style={{
          width: "58vw",
          height: "58vw",
          minWidth: 420,
          minHeight: 420,
          top: "-18vw",
          left: "-10vw",
          background:
            "radial-gradient(circle at 35% 35%, rgba(246,181,30,0.55) 0%, rgba(185,122,10,0.28) 38%, transparent 70%)",
        }}
      />
      <div
        className="aurora-blob animate-aurora-slow"
        style={{
          width: "50vw",
          height: "50vw",
          minWidth: 360,
          minHeight: 360,
          top: "18%",
          right: "-16vw",
          background:
            "radial-gradient(circle at 50% 50%, rgba(255,217,122,0.4) 0%, rgba(201,138,16,0.2) 42%, transparent 72%)",
        }}
      />
      <div
        className="aurora-blob animate-aurora"
        style={{
          width: "46vw",
          height: "46vw",
          minWidth: 320,
          minHeight: 320,
          bottom: "-20vw",
          left: "22vw",
          animationDelay: "-6s",
          background:
            "radial-gradient(circle at 50% 50%, rgba(214,149,14,0.34) 0%, rgba(120,74,6,0.2) 45%, transparent 72%)",
        }}
      />
      <div className="aurora-grid" />
      <div className="aurora-noise" />
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(120% 90% at 50% 40%, transparent 40%, rgba(5,4,3,0.72) 100%)",
        }}
      />
    </div>
  );
}
