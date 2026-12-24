export interface Invite { code: string; url: string }

export async function copyInvite(i: Invite, toast: (text: string) => void): Promise<void> {
  try {
    await navigator.clipboard.writeText(i.url || i.code);
    toast("Tautan undangan disalin.");
  } catch {
    toast(`Tidak bisa menyalin. Sebutkan kodenya: ${i.code}`);
  }
}

export async function shareInvite(i: Invite, toast: (text: string) => void): Promise<void> {
  if (!navigator.share) return copyInvite(i, toast);
  try {
    await navigator.share({ title: "Banjir Jakarta: Survival Armada", text: `Ikut armadaku, kodenya ${i.code}.`, url: i.url });
  } catch (e) {
    if (!(e instanceof DOMException && e.name === "AbortError")) await copyInvite(i, toast);
  }
}
