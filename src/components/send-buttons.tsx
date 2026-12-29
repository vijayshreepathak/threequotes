"use client";

/** The three ways a buyer reaches a vendor. All open the buyer's own app, so a person always presses send. */
export function SendButtons({ phone, email, subject, text, link, label, onSent, say }: {
  phone: string; email: string; subject: string; text: string; link: string; label: string; onSent: () => void; say: (t: string, bad?: boolean) => void;
}) {
  return (
    <>
      <a className="btn quiet sm" href={`https://wa.me/${phone}?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${label}`} onClick={onSent}>WhatsApp</a>
      <a className="btn quiet sm" href={`mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`} aria-label={`Email ${label}`} onClick={onSent}>Email</a>
      <button className="btn quiet sm" aria-label={`Copy link for ${label}`} onClick={async () => {
        try { await navigator.clipboard.writeText(link); say(`Link for ${label} copied`); onSent(); } catch { window.prompt("Copy this link:", link); }
      }}>Copy link</button>
    </>
  );
}
