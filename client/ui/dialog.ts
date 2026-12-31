import { button, h, type Child } from "./dom.ts";

export interface Dialog {
  readonly el: HTMLElement;
  readonly body: HTMLElement;
  readonly isOpen: boolean;
  open(): void;
  close(): void;
}
export interface DialogOptions {
  title: string;
  className?: string;
  onOpen?: () => void;
  onClose?: () => void;
}

const FOCUSABLE = 'button:not([disabled]),input:not([disabled]),a[href],select,summary,[tabindex="0"]';

/** Tumpukan dialog. Hanya yang paling atas menerima papan ketik, sisanya dan layar di belakangnya dibuat inert. */
export class Dialogs {
  private readonly stack: { d: Dialog; back: Element | null }[] = [];
  constructor(private readonly host: HTMLElement, private readonly behind: HTMLElement, private readonly onChange: () => void) {}

  get top(): Dialog | null {
    return this.stack[this.stack.length - 1]?.d ?? null;
  }

  make(o: DialogOptions, ...children: Child[]): Dialog {
    const id = `dialog-${this.host.childElementCount}-${Math.random().toString(36).slice(2, 7)}`;
    const body = h("div", { class: "dialog-isi" }, ...children);
    const panel = h("div", { class: `dialog ${o.className ?? ""}`.trim(), role: "dialog", "aria-modal": "true", "aria-labelledby": id, tabindex: "-1" },
      h("header", { class: "dialog-kepala" }, h("h2", { id }, o.title), button("Tutup", () => d.close(), "teks")), body);
    const layer = h("div", { class: "dialog-lapis", hidden: true, onpointerdown: (e: PointerEvent) => { if (e.target === layer) d.close(); } }, panel);
    const stack = this.stack;
    const sync = (back?: Element | null): void => this.sync(back);
    const d: Dialog = {
      el: layer,
      body,
      get isOpen() { return stack.some((x) => x.d === d); },
      open: () => {
        if (d.isOpen) return;
        stack.push({ d, back: document.activeElement });
        this.host.append(layer);
        layer.hidden = false;
        o.onOpen?.();
        sync();
        (body.querySelector<HTMLElement>("[data-fokus]") ?? panel).focus();
      },
      close: () => {
        const i = stack.findIndex((x) => x.d === d);
        if (i < 0) return;
        // Dialog di atasnya ikut tertutup supaya tidak menggantung tanpa induk.
        while (stack.length > i + 1) stack[stack.length - 1].d.close();
        const [{ back }] = stack.splice(i, 1);
        layer.hidden = true;
        o.onClose?.();
        sync(back);
      }
    };
    return d;
  }

  closeAll(): void {
    this.stack[0]?.d.close();
  }

  /** Mengembalikan true jika tombolnya sudah diurus. */
  key(e: KeyboardEvent): boolean {
    const top = this.top;
    if (!top) return false;
    if (e.key === "Escape") {
      e.preventDefault();
      top.close();
      return true;
    }
    if (e.key === "Tab") {
      const list = [...top.el.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((x) => x.offsetParent !== null);
      const first = list[0];
      const last = list[list.length - 1];
      const now = document.activeElement;
      const inside = now instanceof Node && top.el.contains(now) && list.includes(now as HTMLElement);
      if (first && last && (!inside || now === (e.shiftKey ? first : last))) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      }
    }
    return false;
  }

  confirm(title: string, text: string, yes: string, onYes: () => void): void {
    const d: Dialog = this.make({ title, className: "dialog-kecil", onClose: () => setTimeout(() => d.el.remove()) },
      h("p", {}, text),
      h("div", { class: "baris" }, button(yes, () => { d.close(); onYes(); }, "bahaya"), button("Batal", () => d.close(), "biasa", { "data-fokus": true })));
    d.open();
  }

  /** Fokus dikembalikan setelah inert dilepas dan sebelum onChange, karena di permainan onChange justru melepasnya. */
  private sync(back?: Element | null): void {
    this.behind.inert = this.stack.length > 0;
    this.stack.forEach(({ d }, i) => { d.el.inert = i < this.stack.length - 1; });
    if (back instanceof HTMLElement && back.isConnected && back !== document.body) back.focus();
    this.onChange();
  }
}
