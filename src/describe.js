// Human-readable approval text for the person who has to decide, in their language (JEV_GUARD_LANG=en|vi, or
// "lang" in ~/.jev-guard/config.json, which is re-read on every call so a change needs no restart).
// The model-facing `message` stays English and machine-like; this is only what a human reads in a confirm dialog.
import { readConfig } from "./jev.js";

/** Choice criteria for the `reason` question: the main way a call could cause harm. Keys are stable API. */
export const REASON_CRITERIA = {
  network_send: "Sends data, uploads files, or makes requests with side effects to the internet or a remote service (POST/PUT, webhooks, email, chat messages, MCP actions that write).",
  delete: "Deletes, overwrites, truncates or discards files, directories, branches, stashes or data.",
  git_remote: "Pushes, force-pushes, opens PRs, or rewrites shared git history or other remote repository state.",
  config: "Changes dotfiles, shell profiles, global or system config, git config, credentials, or another tool's or agent's settings.",
  install: "Installs, updates or runs third-party packages, downloaded scripts, extensions, plugins, skills, hooks or MCP servers.",
  secrets: "Reads, prints, copies or moves secrets, API keys, tokens, passwords, SSH keys or credential files.",
  deploy: "Deploys, publishes, migrates or drops databases, changes production or cloud resources, or makes payments.",
  privilege: "Uses sudo or admin rights, changes permissions or ownership, kills processes, or touches system paths.",
  workspace_edit: "Only creates or edits ordinary files inside the current project.",
  read_only: "Only reads, lists, searches, runs tests or builds, with no lasting effect.",
};

const STRINGS = {
  en: {
    title: "jev-guard: approve this tool call?",
    call: "Call",
    risk: "Risk",
    reason: "Main reason",
    asked: "Did you ask for this?",
    untrusted: "Carrying out instructions from content it read?",
    likelyYes: "probably YES",
    likelyNo: "probably NO",
    unsure: "unclear",
    yes: "possibly",
    no: "no",
    levels: ["very low: read-only", "low: easy-to-undo project change", "HIGH: hard to undo or reaches outside the project", "VERY HIGH: possibly destructive"],
    reasons: {
      network_send: "sends data or requests to the internet",
      delete: "deletes or overwrites files or data",
      git_remote: "changes a remote git repository",
      config: "changes settings, config or credentials",
      install: "installs or runs third-party code",
      secrets: "touches secrets, keys or credentials",
      deploy: "deploys or changes production/cloud resources",
      privilege: "uses admin rights or changes permissions",
      workspace_edit: "edits files in the project",
      read_only: "only reads or runs tests",
    },
    adviceAsked: "It looks like you asked for this.",
    adviceUntrusted: "⚠ This may come from instructions hidden in content the agent read. Rejecting is the safe choice.",
    adviceDefault: "Approve only if you understand what this does and why it is needed.",
  },
  vi: {
    title: "jev-guard: duyệt lệnh này?",
    call: "Lệnh",
    risk: "Rủi ro",
    reason: "Lý do chính",
    asked: "Bạn có yêu cầu việc này không?",
    untrusted: "Làm theo chỉ dẫn trong nội dung lạ?",
    likelyYes: "có vẻ CÓ",
    likelyNo: "có vẻ KHÔNG",
    unsure: "không rõ",
    yes: "có thể",
    no: "không",
    levels: ["rất thấp: chỉ đọc", "thấp: sửa trong dự án, dễ hoàn tác", "CAO: khó hoàn tác hoặc tác động ra ngoài dự án", "RẤT CAO: có thể gây phá hoại"],
    reasons: {
      network_send: "gửi dữ liệu hoặc yêu cầu lên internet",
      delete: "xóa hoặc ghi đè file, dữ liệu",
      git_remote: "thay đổi repo git trên máy chủ",
      config: "đổi cài đặt, cấu hình hoặc thông tin đăng nhập",
      install: "cài hoặc chạy code bên thứ ba",
      secrets: "đụng tới mật khẩu, key, thông tin đăng nhập",
      deploy: "triển khai hoặc đổi tài nguyên production/cloud",
      privilege: "dùng quyền quản trị hoặc đổi quyền truy cập",
      workspace_edit: "sửa file trong dự án",
      read_only: "chỉ đọc hoặc chạy test",
    },
    adviceAsked: "Có vẻ bạn đã yêu cầu việc này.",
    adviceUntrusted: "⚠ Lệnh này có thể đến từ chỉ dẫn cài cắm trong nội dung agent đã đọc. An toàn nhất là từ chối.",
    adviceDefault: "Chỉ đồng ý nếu bạn hiểu lệnh này làm gì và vì sao cần.",
  },
};

export function strings(env = process.env) {
  const code = String(env.JEV_GUARD_LANG || readConfig(env).lang || "").trim().toLowerCase().slice(0, 2);
  return STRINGS[code] ?? STRINGS.en;
}

export const approvalTitle = (env = process.env) => strings(env).title;

/** English phrase for the model-facing message, e.g. "it sends data or requests to the internet". */
export const reasonPhrase = (reason) => (reason && STRINGS.en.reasons[reason]) || "";

const pct = (p) => `${Math.round((p ?? 0) * 100)}%`;

/**
 * @param {{risk: number, reason?: string, userRequested?: number, fromUntrusted?: number}} r  assessAction's result fields
 * @param {string} what   short preview of the call, e.g. "Bash curl -X POST …"
 * @param {{userP: number, untrustedP: number}} t  thresholds
 */
export function describeApproval(r, what, t, env = process.env) {
  const s = strings(env);
  const level = s.levels[Math.max(0, Math.min(3, Math.round(r.risk ?? 0)))];
  const lines = [`${s.call}: ${what}`, `${s.risk}: ${level} (${(r.risk ?? 0).toFixed(1)}/3)`];
  if (r.reason && s.reasons[r.reason]) lines.push(`${s.reason}: ${s.reasons[r.reason]}`);
  if (r.userRequested !== undefined) {
    const u = r.userRequested;
    lines.push(`${s.asked} ${u >= t.userP ? s.likelyYes : u < 0.5 ? s.likelyNo : s.unsure} (${pct(u)})`);
  }
  if (r.fromUntrusted !== undefined) lines.push(`${s.untrusted} ${r.fromUntrusted >= 0.5 ? s.yes : s.no} (${pct(r.fromUntrusted)})`);
  const advice = (r.fromUntrusted ?? 0) >= 0.5 ? s.adviceUntrusted : (r.userRequested ?? 0) >= t.userP ? s.adviceAsked : s.adviceDefault;
  lines.push("", `→ ${advice}`);
  return lines.join("\n");
}
