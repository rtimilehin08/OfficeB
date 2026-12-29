import { escapeHtml, type Email } from "../email.ts";
import { safeUrl } from "../sources/http.ts";

// An email is a list of blocks. Rendering both versions here keeps every value escaped in one place.
export type Tone = "up" | "down" | "plain";

export interface Item {
  /** Always says in words what the colour says. */
  label?: string;
  tone?: Tone;
  text: string;
  sub?: string;
  url?: string;
}

export type Block =
  | { type: "heading"; text: string }
  | { type: "text"; text: string }
  | { type: "notice"; text: string }
  | { type: "list"; items: Item[] }
  | { type: "rows"; rows: { left: string; right: string; tone?: Tone; sub?: string }[] };

const COLOURS: Record<Tone, string> = { up: "#0b7a4b", down: "#b3261e", plain: "#1f2328" };
const MUTED = "color:#57606a;font-size:13px;line-height:1.45";
const e = escapeHtml;

function link(item: Item): string {
  const url = safeUrl(item.url);
  return url ? `<a href="${e(url)}" style="color:#0b57d0;text-decoration:none">${e(item.text)}</a>` : e(item.text);
}

function blockHtml(b: Block): string {
  switch (b.type) {
    case "heading":
      return `<h2 style="margin:26px 0 8px;font-size:17px;line-height:1.3;color:#1f2328">${e(b.text)}</h2>`;
    case "text":
      return `<p style="margin:0 0 10px;${MUTED}">${e(b.text)}</p>`;
    case "notice":
      return `<p style="margin:0 0 14px;padding:10px 12px;background:#fff4ce;color:#4d3800;font-size:14px;border-radius:6px">${e(b.text)}</p>`;
    case "list":
      return b.items
        .map(
          (i) =>
            `<div style="margin:0 0 12px;font-size:15px;line-height:1.4;color:#1f2328">${
              i.label ? `<strong style="color:${COLOURS[i.tone ?? "plain"]}">${e(i.label)}</strong><br>` : ""
            }${link(i)}${i.sub ? `<div style="${MUTED}">${e(i.sub)}</div>` : ""}</div>`,
        )
        .join("");
    case "rows":
      return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">${b.rows
        .map(
          (r) =>
            `<tr><td style="padding:8px 8px 8px 0;border-bottom:1px solid #e3e6ea;font-size:15px;color:#1f2328">${e(r.left)}${
              r.sub ? `<div style="${MUTED}">${e(r.sub)}</div>` : ""
            }</td><td align="right" style="padding:8px 0;border-bottom:1px solid #e3e6ea;font-size:15px;font-weight:bold;color:${COLOURS[r.tone ?? "plain"]}">${e(r.right)}</td></tr>`,
        )
        .join("")}</table>`;
  }
}

function blockText(b: Block): string {
  switch (b.type) {
    case "heading":
      return `\n${b.text.toUpperCase()}`;
    case "text":
    case "notice":
      return b.text;
    case "list":
      return b.items
        .map((i) => {
          const url = safeUrl(i.url);
          return [`- ${i.label ? `${i.label}: ` : ""}${i.text}`, i.sub && `  ${i.sub}`, url && `  ${url}`]
            .filter(Boolean)
            .join("\n");
        })
        .join("\n");
    case "rows":
      return b.rows.map((r) => `- ${r.left}: ${r.right}${r.sub ? ` (${r.sub})` : ""}`).join("\n");
  }
}

const FOOTER = "Sent by your Portfolio Mentor, from you to you. It never places trades. This is not financial advice.";

export function renderEmail(subject: string, title: string, blocks: Block[]): Email {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head><body style="margin:0;padding:0;background:#f2f4f7"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f2f4f7"><tr><td align="center" style="padding:12px 8px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:8px"><tr><td style="padding:20px 16px;font-family:Arial,Helvetica,sans-serif;text-align:left"><h1 style="margin:0 0 12px;font-size:21px;line-height:1.3;color:#1f2328">${e(title)}</h1>${blocks
    .map(blockHtml)
    .join("")}<p style="margin:26px 0 0;${MUTED}">${e(FOOTER)}</p></td></tr></table></td></tr></table></body></html>`;
  return { subject, html, text: `${title}\n\n${blocks.map(blockText).join("\n")}\n\n${FOOTER}\n` };
}
